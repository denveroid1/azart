// AZart — Edge Function cleanup-storage-orphans.
// Server-side Storage cleanup: removes files in the paintings bucket that
// are not referenced by any gallery row. More reliable than the client-side queue:
// the queue lives in one browser's localStorage, while this function can see everything.
// Call only with the CRON_SECRET secret in the x-cron-secret header.
// DRY RUN by default: deletes nothing and only returns the orphan list.
// Actual deletion requires the {"confirm": true} body (as sent by pg_cron).
// Deploy:
// supabase functions deploy cleanup-storage-orphans
// supabase secrets set CRON_SECRET=<long random secret>
// NOTE about gateway JWT: Supabase verifies JWTs at the gateway by default,
// so cron must send Authorization: Bearer <anon key>; otherwise, the gateway
// returns 401 before x-cron-secret is checked. Alternatively, deploy
// with --no-verify-jwt (the gateway then skips JWT verification and the function checks the secret):
// supabase functions deploy cleanup-storage-orphans --no-verify-jwt
// Schedule (SQL Editor; pg_cron + pg_net extensions are required):
// select cron.schedule('azart-cleanup-storage', '0 3 * * *', $$
// select net.http_post(
// url := 'https://<ref>.supabase.co/functions/v1/cleanup-storage-orphans',
// headers := jsonb_build_object('Authorization', 'Bearer <anon key>', 'x-cron-secret', '<CRON_SECRET>', 'Content-Type', 'application/json'),
// body := '{"confirm": true}'::jsonb
// );
// $$);
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { pathFromUrl } from './path-from-url.ts';
import { createCorsHeaders } from '../_shared/cors.ts';
import { removeInBatches } from './remove-in-batches.ts';

// Mirror of ORPHAN_MIN_AGE_HOURS from src/config.ts: this function is deployed separately,
// so do not import src/config.ts here. Update both locations if the value changes.
const ORPHAN_MIN_AGE_HOURS = 6;
const MIN_AGE_MS = ORPHAN_MIN_AGE_HOURS * 3600 * 1000; // Do not touch files younger than 6 hours: between upload
// and the save_work_with_images write, they are not referenced yet, and cron during this window
// could delete an image belonging to a work that was just uploaded.
function json(status: number, body: unknown, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}
serve(async (req) => {
  const cors = createCorsHeaders('POST, OPTIONS', ['x-cron-secret'], req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const reply = (status: number, body: unknown) => json(status, body, cors);
  const secret = Deno.env.get('CRON_SECRET') || '';
  if (!secret || req.headers.get('x-cron-secret') !== secret)
    return reply(401, { ok: false, error: 'unauthorized' });
  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  // Fetch all gallery references with pagination: PostgREST defaults to a 1,000-row limit,
  // and without range(), references beyond 1,000 works would be missing from referenced, causing live
  // files to be deleted as "orphans". This is irreversible, so pagination is mandatory.
  const referenced = new Set<string>();
  let from = 0;
  const PAGE = 1000;
  while (true) {
    const { data: rows, error: rowsErr } = await db
      .from('gallery')
      .select('image_url, thumb_url')
      .range(from, from + PAGE - 1);
    if (rowsErr) return reply(200, { ok: false, error: 'gallery', detail: rowsErr.message });
    if (!rows || !rows.length) break;
    for (const r of rows) {
      for (const u of [r.image_url, r.thumb_url]) {
        const p = pathFromUrl(u);
        if (p) referenced.add(p);
      }
    }
    if (rows.length < PAGE) break;
    from += PAGE;
  }
  // References in work_images (up to 3 photos per work) are live files too.
  // Without this, cron would delete the second and third photos as "orphans" because they are not in gallery.
  let imgFrom = 0;
  while (true) {
    const { data: imgs, error: imgsErr } = await db
      .from('work_images')
      .select('image_url, thumb_url')
      .range(imgFrom, imgFrom + PAGE - 1);
    if (imgsErr) return reply(200, { ok: false, error: 'work_images', detail: imgsErr.message });
    if (!imgs || !imgs.length) break;
    for (const r of imgs) {
      for (const u of [r.image_url, r.thumb_url]) {
        const p = pathFromUrl(u);
        if (p) referenced.add(p);
      }
    }
    if (imgs.length < PAGE) break;
    imgFrom += PAGE;
  }
  const orphans: string[] = [];
  let totalCandidates = 0;
  let skippedYoung = 0;
  let offset = 0;
  while (true) {
    const { data: objs, error } = await db.storage
      .from('paintings')
      .list('', { limit: PAGE, offset });
    if (error) return reply(200, { ok: false, error: 'list', detail: error.message });
    if (!objs || !objs.length) break;
    for (const o of objs) {
      // Delete only files using our naming convention (full_/thumb_); leave folders and unrelated files untouched.
      if (!o.name || o.name.endsWith('/') || !/^(full|thumb)_/.test(o.name)) continue;
      totalCandidates++;
      const age = Date.parse(o.created_at || '');
      if (Number.isNaN(age) || Date.now() - age < MIN_AGE_MS) {
        skippedYoung++;
        continue;
      }
      if (!referenced.has(o.name)) orphans.push(o.name);
    }
    if (objs.length < PAGE) break;
    offset += PAGE;
  }
  // Safety guard against incomplete queries and other disasters: if the orphan count exceeds
  // half of all files, delete nothing, return an error, and investigate manually.
  if (orphans.length > totalCandidates / 2) {
    return reply(200, {
      ok: false,
      error: 'too_many_orphans',
      orphans,
      total: totalCandidates,
      skipped_young: skippedYoung,
    });
  }
  let body: { confirm?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    /* empty body — dry run */
  }
  if (body.confirm !== true)
    return reply(200, {
      ok: true,
      dry_run: true,
      orphans,
      total: totalCandidates,
      skipped_young: skippedYoung,
    });
  if (!orphans.length)
    return reply(200, {
      ok: true,
      deleted: [],
      total: totalCandidates,
      skipped_young: skippedYoung,
    });
  const delErr = await removeInBatches(orphans, (batch) =>
    db.storage.from('paintings').remove(batch),
  );
  if (delErr) return reply(200, { ok: false, error: 'remove', detail: delErr.message });
  return reply(200, {
    ok: true,
    deleted: orphans,
    total: totalCandidates,
    skipped_young: skippedYoung,
  });
});
