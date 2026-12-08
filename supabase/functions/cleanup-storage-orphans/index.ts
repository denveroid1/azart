// AZart — Edge Function cleanup-storage-orphans.
// Серверная очистка Storage: удаляет файлы в бакете paintings, на которые
// не ссылается ни одна строка gallery. Надёжнее клиентской очереди:
// очередь живёт в localStorage одного браузера, а эта функция видит всё.
// Вызов — только с секретом CRON_SECRET в заголовке x-cron-secret.
// По умолчанию DRY RUN: ничего не удаляет, только возвращает список сирот.
// Реальное удаление — только с телом {"confirm": true} (так вызывает pg_cron).
// Deploy:
// supabase functions deploy cleanup-storage-orphans
// supabase secrets set CRON_SECRET=<длинный случайный секрет>
// ВНИМАНИЕ про JWT шлюза: Supabase по умолчанию проверяет JWT на входе,
// поэтому крон обязан слать Authorization: Bearer <anon key> — иначе шлюз
// ответит 401 ещё до проверки x-cron-secret. Альтернатива — деплой
// с --no-verify-jwt (тогда JWT не проверяет шлюз, а секрет проверяет функция):
// supabase functions deploy cleanup-storage-orphans --no-verify-jwt
// Расписание (SQL Editor, нужны расширения pg_cron + pg_net):
// select cron.schedule('azart-cleanup-storage', '0 3 * * *', $$
// select net.http_post(
// url := 'https://<ref>.supabase.co/functions/v1/cleanup-storage-orphans',
// headers := jsonb_build_object('Authorization', 'Bearer <anon key>', 'x-cron-secret', '<CRON_SECRET>', 'Content-Type', 'application/json'),
// body := '{"confirm": true}'::jsonb
// );
// $$);
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { pathFromUrl } from "./path-from-url.ts";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};
// Зеркало ORPHAN_MIN_AGE_HOURS из src/config.ts: функция деплоится отдельно,
// src/config.ts сюда не импортировать. При изменении менять в обоих местах.
const ORPHAN_MIN_AGE_HOURS = 6;
const MIN_AGE_MS = ORPHAN_MIN_AGE_HOURS * 3600 * 1000; // Do not touch files younger than 6 hours: between upload
// and the save_work write, they are not referenced yet, and cron during this window
// could delete an image belonging to a work that was just uploaded.
function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const secret = Deno.env.get("CRON_SECRET") || "";
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json(401, { ok: false, error: "unauthorized" });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // Все ссылки из gallery — с пагинацией: у PostgREST лимит 1000 строк по умолчанию,
  // и без range() часть ссылок при >1000 работ не попала бы в referenced, а живые
  // файлы были бы удалены как «сироты». Ошибка необратимая — пагинация обязательна.
  const referenced = new Set<string>();
  let from = 0;
  const PAGE = 1000;
  while (true) {
    const { data: rows, error: rowsErr } = await db.from("gallery").select("image_url, thumb_url").range(from, from + PAGE - 1);
    if (rowsErr) return json(200, { ok: false, error: "gallery", detail: rowsErr.message });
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
  // Ссылки из work_images (до 3 фото на работу) — тоже живые файлы.
  // Без этого крон удалил бы 2-е и 3-е фото как «сирот» — они не в gallery.
  let imgFrom = 0;
  while (true) {
    const { data: imgs, error: imgsErr } = await db.from("work_images").select("image_url, thumb_url").range(imgFrom, imgFrom + PAGE - 1);
    if (imgsErr) return json(200, { ok: false, error: "work_images", detail: imgsErr.message });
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
    const { data: objs, error } = await db.storage.from("paintings").list("", { limit: PAGE, offset });
    if (error) return json(200, { ok: false, error: "list", detail: error.message });
    if (!objs || !objs.length) break;
    for (const o of objs) {
      // Удаляем только файлы нашего именования (full_/thumb_) — папки и чужое не трогаем.
      if (!o.name || o.name.endsWith("/") || !/^(full|thumb)_/.test(o.name)) continue;
      totalCandidates++;
      const age = Date.parse(o.created_at || "");
      if (Number.isNaN(age) || Date.now() - age < MIN_AGE_MS) { skippedYoung++; continue; }
      if (!referenced.has(o.name)) orphans.push(o.name);
    }
    if (objs.length < PAGE) break;
    offset += PAGE;
  }
  // Предохранитель от неполной выборки и прочих катастроф: если «сирот» больше
  // половины всех файлов — ничего не удаляем, отдаём ошибку и разбираемся руками.
  if (orphans.length > totalCandidates / 2) {
    return json(200, { ok: false, error: "too_many_orphans", orphans, total: totalCandidates, skipped_young: skippedYoung });
  }
  let body: { confirm?: boolean } = {};
  try { body = await req.json(); } catch { /* пустое тело — dry run */ }
  if (body.confirm !== true) return json(200, { ok: true, dry_run: true, orphans, total: totalCandidates, skipped_young: skippedYoung });
  if (!orphans.length) return json(200, { ok: true, deleted: [], total: totalCandidates, skipped_young: skippedYoung });
  const { error: delErr } = await db.storage.from("paintings").remove(orphans);
  if (delErr) return json(200, { ok: false, error: "remove", detail: delErr.message });
  return json(200, { ok: true, deleted: orphans, total: totalCandidates, skipped_young: skippedYoung });
});
