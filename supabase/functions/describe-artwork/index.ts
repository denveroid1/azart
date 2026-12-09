// AZart — Edge Function describe-artwork.
// The "Generate title and description" button in the work form (WorkFormModal):
// the frontend sends a resized photo here (base64 JPEG), the function asks Gemini
// and returns a draft title and description in RU/EN. Nothing is saved —
// the frontend only inserts the values into the fields.
// SECURITY: the function accepts admins only (admins table).
// Without this check, any visitor with the public anon key from the bundle could send
// images here using our Gemini API key and consume its free quota.
// NOTE about the free tier: on the Google AI Studio free tier, submitted
// data may be used to improve Google products. Before submitting
// unpublished artwork, check the current Google AI Studio terms.
// API key: https://aistudio.google.com/apikey (Google account; no payment card required).
// Deploy (requires Supabase CLI + supabase link):
// supabase functions deploy describe-artwork
// supabase secrets set GEMINI_API_KEY=<key from AI Studio> GEMINI_MODEL=gemini-3.5-flash-lite
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
// extractJson pulls a JSON object out of the model response, even if it is wrapped in text.
import { extractJson } from './extract-json.ts';
import { createCorsHeaders } from '../_shared/cors.ts';
import { readJsonBody, RequestBodyTooLargeError } from '../_shared/request-body.ts';
const cors = createCorsHeaders('POST, OPTIONS');
const MAX_BODY_BYTES = 9000000; // base64 photo after resizing is up to ~8 MB, with some headroom
const PROMPT =
  "You are a curator writing for an art gallery website. Look at this artwork and invent a poetic, gallery-worthy title and description - the kind of text that makes a visitor stop and feel something, not a museum inventory entry. Title: 2 to 5 words, evocative and artistic, like 'Танец под луной' - never a literal list of objects, never starting with 'Картина с' or 'Натюрморт с'. Description: 2 to 3 sentences in a warm, sensory tone: the mood, the light, the feeling, what moment or interior this work belongs to. Do NOT write 'на картине изображено', 'мы видим', 'на фото'. Never start with 'На этой картине', 'На картине', 'изображена', 'изображено', 'изображён', 'depicts' or 'the painting shows'. Start directly with the mood or feeling. Do not invent an artist name, price or dimensions. Return ONLY a JSON object, no markdown, no code fences, with exactly these keys: title_ru, title_en, description_ru, description_en. The English title and description should be equally poetic, not a word-for-word translation.";
function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}
serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { ok: false, error: 'method' });
  // 1. Authorization: JWT from header -> user -> check whether the user is in admins.
  // supabase.functions.invoke automatically attaches the session token on the frontend.
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || '';
  if (!token) return json(200, { ok: false, error: 'unauthorized' });
  const anon = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
  const {
    data: { user },
    error: userErr,
  } = await anon.auth.getUser(token);
  if (userErr || !user) return json(200, { ok: false, error: 'unauthorized' });
  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const { data: admin } = await db
    .from('admins')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!admin) return json(200, { ok: false, error: 'forbidden' });
  const key = Deno.env.get('GEMINI_API_KEY') || '';
  if (!key) return json(200, { ok: false, error: 'no_key' });
  // 2. Enforce the body limit while streaming, even when Content-Length is absent or incorrect.
  let body: { image?: string; mimeType?: string; medium?: string; excludeId?: string | null };
  try {
    body = await readJsonBody<typeof body>(req, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError)
      return json(200, { ok: false, error: 'too_large' });
    if (error instanceof SyntaxError) return json(200, { ok: false, error: 'bad_image' });
    throw error;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return json(200, { ok: false, error: 'bad_image' });
  const image = body.image || '';
  // The medium is a FACT from the form's category selector, not a model guess:
  // previously, the prompt "if this is a stone, say so" made the model see stones in canvas textures.
  const mediumLine =
    body.medium === 'stones'
      ? 'The work is a painting on a natural stone. Mention this gently in the descriptions.'
      : body.medium === 'paintings'
        ? 'The work is a painting on canvas. Never call it a stone, rock or pebble.'
        : 'Do not guess the medium. Never mention stone, rock, canvas or any carrier.';
  // RAG: examples of Anna's voice are the latest works from the same category.
  // The knowledge base is the gallery table itself. If the database is unavailable, proceed without examples.
  let examplesBlock = '';
  try {
    let q = db
      .from('gallery')
      .select('title_ru, description_ru')
      .neq('status', 'hidden')
      .order('created_at', { ascending: false })
      .limit(4);
    if (body.medium === 'paintings' || body.medium === 'stones' || body.medium === 'various')
      q = q.eq('category', body.medium);
    if (body.excludeId) q = q.neq('id', body.excludeId);
    const { data: rows } = await q;
    const examples = (rows || []).filter((r) => r.title_ru && r.description_ru);
    if (examples.length > 0) {
      examplesBlock =
        'Here are examples of how this artist titles and describes her works. Match their voice, rhythm and length. Do NOT copy their titles or reuse their wording. Examples: ' +
        examples
          .map((e) => '«' + e.title_ru + '» - ' + String(e.description_ru).slice(0, 220))
          .join(' || ');
    }
  } catch {
    examplesBlock = '';
  }
  const mimeType = body.mimeType || 'image/jpeg';
  if (!image || image.length > 8000000) return json(200, { ok: false, error: 'bad_image' });
  // 3. The model comes from the GEMINI_MODEL secret (with the current model as fallback); the key is sent in the
  // x-goog-api-key header, not the URL, so it does not end up in logs.
  const model = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
  let res: Response;
  try {
    res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: PROMPT + ' ' + mediumLine + ' ' + examplesBlock },
                { inline_data: { mime_type: mimeType, data: image } },
              ],
            },
          ],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.9 },
        }),
      },
    );
  } catch {
    return json(200, { ok: false, error: 'upstream' });
  }
  if (res.status === 429) return json(200, { ok: false, error: 'quota' });
  if (!res.ok) {
    // Diagnostics: the Google error text (without the key) is returned as-is for the frontend to display.
    let detail = 'Gemini HTTP ' + res.status;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody && errBody.error && errBody.error.message) detail = errBody.error.message;
    } catch {
      /* body is not JSON — preserve the HTTP status */
    }
    return json(200, { ok: false, error: 'upstream', detail: detail.slice(0, 300) });
  }
  let data: Record<string, unknown>;
  try {
    data = await res.json();
  } catch {
    return json(200, { ok: false, error: 'upstream', detail: 'Gemini returned non-JSON' });
  }
  const candidates = data.candidates as
    Array<{ content?: { parts?: Array<{ text?: string }> } }> | undefined;
  const rawText =
    (candidates &&
      candidates[0] &&
      candidates[0].content &&
      candidates[0].content.parts &&
      candidates[0].content.parts[0] &&
      candidates[0].content.parts[0].text) ||
    '';
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(extractJson(rawText));
  } catch {
    return json(200, {
      ok: false,
      error: 'bad_json',
      detail: 'Gemini returned non-JSON: ' + rawText.slice(0, 200),
    });
  }
  const pick = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '');
  const out = {
    title_ru: pick(parsed.title_ru),
    title_en: pick(parsed.title_en),
    description_ru: pick(parsed.description_ru),
    description_en: pick(parsed.description_en),
  };
  if (!out.title_ru && !out.title_en && !out.description_ru && !out.description_en)
    return json(200, {
      ok: false,
      error: 'bad_json',
      detail: 'Gemini returned empty fields: ' + rawText.slice(0, 200),
    });
  return json(200, { ok: true, ...out });
});
