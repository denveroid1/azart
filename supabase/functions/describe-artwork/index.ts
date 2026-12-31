// AZart — Edge Function describe-artwork.
// The "Generate title and description" button in the work form (WorkFormModal):
// the frontend sends a resized photo here (base64 JPEG), the function asks Gemini
// and returns a draft title and description in RU/EN, plus the style and tags
// the model picks style and tags from the work_attributes vocabulary. The prompt
// forces the model to describe only what is actually visible — no invented objects.
// Nothing is saved —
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
// buildVocabularyBlock lists the vocabulary for the prompt, sanitizeAttributes
// drops any key the model invented instead of picking from that list.
import { buildVocabularyBlock, sanitizeAttributes, type VocabularyEntry } from './vocabulary.ts';
import { createCorsHeaders } from '../_shared/cors.ts';
import { readJsonBody, RequestBodyTooLargeError } from '../_shared/request-body.ts';
const MAX_BODY_BYTES = 9000000; // base64 photo after resizing is up to ~8 MB, with some headroom
const PROMPT =
  "You are a curator writing for an art gallery website. Look at this artwork and write a title and description that are true ONLY of this work. First, look carefully: name only objects, colors, shapes and composition that are actually visible in the image. Do NOT invent anything that is not there: no figures, animals, petals, silhouettes, seasons or stories unless they are clearly visible. Every sentence must say something that would be false about a different painting - no generic filler like 'shimmering', 'enveloping the space', 'an atmosphere of tranquility', 'fairytale coziness'. Title: 2 to 5 words, taken from what is actually in the work, evocative and artistic, like 'Танец под луной' - never a literal list of objects, never starting with 'Картина с' or 'Натюрморт с'. Description: 2 to 3 sentences. First sentence: what is actually depicted - the objects, the colors, the composition. Then: one sentence about the mood, but only through visible things - the colors, the light, the contrast. Never end with abstract words like 'atmosphere', 'solitude', 'fairytale coziness', 'tranquility'. If small details are ambiguous (dots could be leaves, sparks or stars), describe their shape and color - 'yellow dots' - instead of naming them petals, stars or snow. Do NOT write 'на картине изображено', 'мы видим', 'на фото'. Never start with 'На этой картине', 'На картине', 'изображена', 'изображено', 'изображён', 'depicts' or 'the painting shows'. Start directly with what is there. Do not invent an artist name, price or dimensions. Return ONLY a JSON object, no markdown, no code fences, with exactly these keys: title_ru, title_en, description_ru, description_en, style_key, tag_keys. The English title and description should be equally grounded and poetic, not a word-for-word translation.";
function json(status: number, body: unknown, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}
serve(async (req) => {
  const cors = createCorsHeaders('POST, OPTIONS', [], req.headers.get('origin'));
  const reply = (status: number, body: unknown) => json(status, body, cors);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { ok: false, error: 'method' });
  // 1. Authorization: JWT from header -> user -> check whether the user is in admins.
  // supabase.functions.invoke automatically attaches the session token on the frontend.
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || '';
  if (!token) return reply(401, { ok: false, error: 'unauthorized' });
  const anon = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
  const {
    data: { user },
    error: userErr,
  } = await anon.auth.getUser(token);
  if (userErr || !user) return reply(401, { ok: false, error: 'unauthorized' });
  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const { data: admin } = await db
    .from('admins')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!admin) return reply(403, { ok: false, error: 'forbidden' });
  const key = Deno.env.get('GEMINI_API_KEY') || '';
  if (!key) return reply(500, { ok: false, error: 'no_key' });
  // 2. Enforce the body limit while streaming, even when Content-Length is absent or incorrect.
  let body: { image?: string; mimeType?: string; medium?: string; excludeId?: string | null };
  try {
    body = await readJsonBody<typeof body>(req, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError)
      return reply(413, { ok: false, error: 'too_large' });
    if (error instanceof SyntaxError) return reply(400, { ok: false, error: 'bad_image' });
    throw error;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return reply(400, { ok: false, error: 'bad_image' });
  const image = typeof body.image === 'string' ? body.image : '';
  const mimeType =
    typeof body.mimeType === 'string' && body.mimeType ? body.mimeType : 'image/jpeg';
  if (!image || image.length > 8000000) return reply(400, { ok: false, error: 'bad_image' });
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
    if (body.medium === 'paintings' || body.medium === 'stones' || body.medium === 'art-objects')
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
  // The vocabulary the model may choose from: active entries of work_attributes.
  // Only the key and the labels are sent — the model returns keys, never labels.
  // If the database is unavailable, proceed without it: sanitizeAttributes then
  // drops any key the model invented, so the form keeps its own values.
  let vocabulary: VocabularyEntry[] = [];
  try {
    const { data: rows } = await db
      .from('work_attributes')
      .select('kind,key,label_ru,label_en')
      .eq('is_active', true)
      .order('kind', { ascending: true })
      .order('sort_order', { ascending: true });
    vocabulary = (rows || []).filter(
      (r): r is VocabularyEntry => !!r && typeof r.key === 'string' && typeof r.kind === 'string',
    );
  } catch {
    vocabulary = [];
  }
  const vocabularyBlock = buildVocabularyBlock(vocabulary);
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
        signal: AbortSignal.timeout(25_000),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: PROMPT + ' ' + mediumLine + ' ' + examplesBlock + ' ' + vocabularyBlock },
                { inline_data: { mime_type: mimeType, data: image } },
              ],
            },
          ],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
        }),
      },
    );
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === 'TimeoutError';
    return reply(isTimeout ? 504 : 502, {
      ok: false,
      error: 'upstream',
      ...(isTimeout ? { detail: 'Gemini request timed out' } : {}),
    });
  }
  if (res.status === 429) return reply(429, { ok: false, error: 'quota' });
  if (!res.ok) {
    // Diagnostics: the Google error text (without the key) is returned as-is for the frontend to display.
    let detail = 'Gemini HTTP ' + res.status;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody && errBody.error && errBody.error.message) detail = errBody.error.message;
    } catch {
      /* body is not JSON — preserve the HTTP status */
    }
    return reply(502, { ok: false, error: 'upstream', detail: detail.slice(0, 300) });
  }
  let data: Record<string, unknown>;
  try {
    data = await res.json();
  } catch {
    return reply(502, { ok: false, error: 'upstream', detail: 'Gemini returned non-JSON' });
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
    return reply(502, {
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
    return reply(502, {
      ok: false,
      error: 'bad_json',
      detail: 'Gemini returned empty fields: ' + rawText.slice(0, 200),
    });
  // Style and tags are validated against the vocabulary loaded above: an invented
  // key never reaches the form, which keeps its own values instead.
  const attributes = sanitizeAttributes(parsed, vocabulary);
  return reply(200, { ok: true, ...out, ...attributes });
});
