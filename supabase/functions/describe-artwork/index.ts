// AZart — Edge Function describe-artwork.
// Кнопка «Сгенерировать название и описание» в форме работы (WorkFormModal):
// фронт шлёт сюда уменьшенное фото (base64 JPEG), функция спрашивает Gemini
// и возвращает черновик названия и описания RU/EN. Ничего не сохраняет —
// фронт только подставляет значения в поля.
// БЕЗОПАСНОСТЬ: функция принимает только админов (таблица admins).
// Без проверки любой посетитель с публичным anon-ключом из бандла мог бы слать
// сюда картинки за счёт ключа Gemini и выбрать бесплатную квоту.
// ВНИМАНИЕ про бесплатный тариф: на бесплатном тарифе Google AI Studio присланные
// данные могут использоваться для улучшения продуктов Google. Перед отправкой
// неопубликованных работ проверьте актуальные условия Google AI Studio.
// Ключ: https://aistudio.google.com/apikey (Google-аккаунт, карта не нужна).
// Deploy (нужен Supabase CLI + supabase link):
// supabase functions deploy describe-artwork
// supabase secrets set GEMINI_API_KEY=<ключ из AI Studio> GEMINI_MODEL=gemini-3.5-flash-lite
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { extractJson } from "./extract-json.ts";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const MAX_BODY = 9000000; // base64 фото после уменьшения — до ~8М, запас сверху
const PROMPT = "You are a curator writing for an art gallery website. Look at this artwork and invent a poetic, gallery-worthy title and description - the kind of text that makes a visitor stop and feel something, not a museum inventory entry. Title: 2 to 5 words, evocative and artistic, like 'Танец под луной' - never a literal list of objects, never starting with 'Картина с' or 'Натюрморт с'. Description: 2 to 3 sentences in a warm, sensory tone: the mood, the light, the feeling, what moment or interior this work belongs to. Do NOT write 'на картине изображено', 'мы видим', 'на фото'. Never start with 'На этой картине', 'На картине', 'изображена', 'изображено', 'изображён', 'depicts' or 'the painting shows'. Start directly with the mood or feeling. Do not invent an artist name, price or dimensions. Return ONLY a JSON object, no markdown, no code fences, with exactly these keys: title_ru, title_en, description_ru, description_en. The English title and description should be equally poetic, not a word-for-word translation."
function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
// Вырезает JSON-объект из ответа модели, даже если она обернула его в текст.
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { ok: false, error: "method" });
  // 1. Авторизация: JWT из заголовка -> пользователь -> есть ли он в admins.
  // supabase.functions.invoke на фронте сам прикладывает токен сессии.
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!token) return json(200, { ok: false, error: "unauthorized" });
  const anon = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data: { user }, error: userErr } = await anon.auth.getUser(token);
  if (userErr || !user) return json(200, { ok: false, error: "unauthorized" });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: admin } = await db.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!admin) return json(200, { ok: false, error: "forbidden" });
  const key = Deno.env.get("GEMINI_API_KEY") || "";
  if (!key) return json(200, { ok: false, error: "no_key" });
  // 2. Лимит тела ДО разбора JSON: сначала дешёвая проверка Content-Length,
  // потом фактическая длина (заголовок может врать).
  const contentLength = Number(req.headers.get("content-length") || "0");
  if (contentLength > MAX_BODY) return json(200, { ok: false, error: "too_large" });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json(200, { ok: false, error: "too_large" });
  let body: { image?: string; mimeType?: string; medium?: string; excludeId?: string | null };
  try { body = JSON.parse(raw); } catch { return json(200, { ok: false, error: "bad_image" }); }
  const image = body.image || "";
  // Носитель — ФАКТ из селектора категории в форме, а не догадка модели:
  // раньше промпт «если это камень — скажи» заставлял модель видеть камень в фактуре холста.
  const mediumLine = body.medium === "stones"
    ? "The work is a painting on a natural stone. Mention this gently in the descriptions."
    : body.medium === "paintings"
    ? "The work is a painting on canvas. Never call it a stone, rock or pebble."
    : "Do not guess the medium. Never mention stone, rock, canvas or any carrier.";
  // RAG: образцы голоса Анны — последние работы из той же категории.
  // База знаний — сама таблица gallery. Если база недоступна — работаем без образцов.
  let examplesBlock = "";
  try {
    let q = db.from("gallery").select("title_ru, description_ru").neq("status", "hidden").order("created_at", { ascending: false }).limit(4);
    if (body.medium === "paintings" || body.medium === "stones" || body.medium === "various") q = q.eq("category", body.medium);
    if (body.excludeId) q = q.neq("id", body.excludeId);
    const { data: rows } = await q;
    const examples = (rows || []).filter((r) => r.title_ru && r.description_ru);
    if (examples.length > 0) {
      examplesBlock = "Here are examples of how this artist titles and describes her works. Match their voice, rhythm and length. Do NOT copy their titles or reuse their wording. Examples: " + examples.map((e) => "«" + e.title_ru + "» - " + String(e.description_ru).slice(0, 220)).join(" || ");
    }
  } catch { examplesBlock = ""; }
  const mimeType = body.mimeType || "image/jpeg";
  if (!image || image.length > 8000000) return json(200, { ok: false, error: "bad_image" });
  // 3. Модель — из секрета GEMINI_MODEL (фолбэк — текущая), ключ — в заголовке
  // x-goog-api-key, а не в URL, чтобы не попадал в логи.
  const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite";
  let res: Response;
  try {
    res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT + ' ' + mediumLine + ' ' + examplesBlock }, { inline_data: { mime_type: mimeType, data: image } }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.9 },
      }),
    });
  } catch { return json(200, { ok: false, error: "upstream" }); }
  if (res.status === 429) return json(200, { ok: false, error: "quota" });
  if (!res.ok) {
    // Диагностика: текст ошибки Google (без ключа) — фронт покажет его как есть.
    let detail = "Gemini HTTP " + res.status;
    try {
      const errBody = await res.json() as { error?: { message?: string } };
      if (errBody && errBody.error && errBody.error.message) detail = errBody.error.message;
    } catch { /* тело не JSON — оставляем HTTP-статус */ }
    return json(200, { ok: false, error: "upstream", detail: detail.slice(0, 300) });
  }
  let data: Record<string, unknown>;
  try { data = await res.json(); } catch { return json(200, { ok: false, error: "upstream", detail: "Gemini вернул не-JSON" }); }
  const candidates = data.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }> | undefined;
  const rawText = (candidates && candidates[0] && candidates[0].content && candidates[0].content.parts && candidates[0].content.parts[0] && candidates[0].content.parts[0].text) || "";
  let parsed: Record<string, unknown> | null = null;
  try { parsed = JSON.parse(extractJson(rawText)); } catch { return json(200, { ok: false, error: "bad_json", detail: "Gemini вернул не-JSON: " + rawText.slice(0, 200) }); }
  const pick = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : "");
  const out = { title_ru: pick(parsed.title_ru), title_en: pick(parsed.title_en), description_ru: pick(parsed.description_ru), description_en: pick(parsed.description_en) };
  if (!out.title_ru && !out.title_en && !out.description_ru && !out.description_en) return json(200, { ok: false, error: "bad_json", detail: "Gemini вернул пустые поля: " + rawText.slice(0, 200) });
  return json(200, { ok: true, ...out });
});
