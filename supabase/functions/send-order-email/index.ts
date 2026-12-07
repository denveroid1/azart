// AZart — Edge Function send-order-email.
// ЕДИНСТВЕННЫЙ путь заявки: фронт (App.tsx -> submitOrder) ходит только сюда.
// Прямой INSERT в order_requests из браузера закрыт RLS (см. supabase.sql) —
// поэтому дублей быть не может: функция вставляет заявку один раз (service_role),
// а ошибка отправки письма НЕ откатывает вставку и НЕ возвращает 500.
//
// Защита от спама: Cloudflare Turnstile. Если задан TURNSTILE_SECRET — токен
// проверяется через siteverify ДО вставки; без токена при включённой проверке — 403.
// Без секрета проверка НЕ работает: каждый запрос пишет предупреждение в лог.
// TURNSTILE_REQUIRED=true — fail-closed: без секрета функция отклоняет все заявки (503),
// чтобы забытый секрет не оставил форму открытой для ботов.
//
// Deploy (нужен Supabase CLI + supabase link):
// supabase functions deploy send-order-email
// supabase secrets set RESEND_API_KEY=<ключ из resend.com> ADMIN_EMAIL=azartannazubar@gmail.com TURNSTILE_SECRET=<секрет из Cloudflare> TURNSTILE_REQUIRED=true
// Без RESEND_API_KEY письмо не отправляется, но заявка сохраняется (email: 'skipped').
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { parseIdempotencyKey, isUniqueViolation, duplicateResponse } from "./idempotency.ts";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    const name = String(body.name ?? "").slice(0, 100);
    const contact = String(body.contact ?? "").slice(0, 200);
    if (!name.trim() || !contact.trim()) {
      return new Response(JSON.stringify({ error: "name/contact required" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    // Idempotency — ДО Turnstile. Токен Turnstile одноразовый: если
    // ответ на первую отправку потерялся, повтор с тем же ключом получил бы 403
    // ещё до проверки ключа. Поэтому сначала ищем заявку по ключу и возвращаем
    // её, а капчу проверяем только для новых заявок.
    const idempotency_key = parseIdempotencyKey(body.idempotency_key);
    if (idempotency_key) {
      const { data: existing } = await supabase.from("order_requests").select("id").eq("idempotency_key", idempotency_key).maybeSingle();
      if (existing) return duplicateResponse(existing.id, cors);
    }
    // Turnstile: проверяем ДО вставки, чтобы боты не забивали таблицу.
    const turnstileSecret = Deno.env.get("TURNSTILE_SECRET");
    const turnstileRequired = Deno.env.get("TURNSTILE_REQUIRED") === "true";
    if (!turnstileSecret) {
      console.warn("TURNSTILE_SECRET is not set — Turnstile check skipped. Set the secret in Supabase secrets; with TURNSTILE_REQUIRED=true requests are rejected until it is set.");
      if (turnstileRequired) {
        return new Response(JSON.stringify({ error: "turnstile not configured" }), {
          status: 503,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
    }
    if (turnstileSecret) {
      const token = String(body.turnstile_token ?? "");
      if (!token) {
        return new Response(JSON.stringify({ error: "turnstile required" }), {
          status: 403,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret: turnstileSecret, response: token }),
      });
      const verifyJson = await verifyRes.json().catch(() => ({}));
      if (!verifyJson.success) {
        return new Response(JSON.stringify({ error: "turnstile failed" }), {
          status: 403,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
    }
    // work_id — uuid или null: мусор от ботов (не-uuid) ронял бы вставку в uuid-колонку 500-й.
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const work_id = typeof body.work_id === 'string' && UUID_RE.test(body.work_id) ? body.work_id : null;
    const payload = {
      name: name.trim(),
      contact: contact.trim(),
      work_id,
      work_title: String(body.work_title ?? "").slice(0, 200),
      message: String(body.message ?? "").slice(0, 2000),
      budget: String(body.budget ?? "").slice(0, 100),
      lang: body.lang === "en" ? "en" : "ru",
      status: "new",
      idempotency_key,
    };
    const { data: inserted, error } = await supabase.from("order_requests").insert(payload).select("id").single();
    if (error) {
      // Гонка: два параллельных повтора с одним ключом — второй получает 23505
      // (уникальный индекс). Возвращаем уже сохранённую заявку, а не 500.
      if (isUniqueViolation(error) && idempotency_key) {
        const { data: existing } = await supabase.from("order_requests").select("id").eq("idempotency_key", idempotency_key).maybeSingle();
        if (existing) return duplicateResponse(existing.id, cors);
      }
      throw error;
    }
    console.log("order saved", inserted?.id ?? null);
    // Письмо — в отдельном try/catch: его падение НЕ должно дать 500,
    // иначе фронт решил бы, что заявка не сохранилась, и продублировал бы её.
    let email: "sent" | "failed" | "skipped" = "skipped";
    let emailStatus: number | null = null;
    const apiKey = Deno.env.get("RESEND_API_KEY");
    if (apiKey) {
      try {
        const adminEmail = Deno.env.get("ADMIN_EMAIL") ?? "azartannazubar@gmail.com";
        // Resend: для продакшена верифицируй свой домен и поменяй from на него.
        // onboarding@resend.dev — тестовый отправитель, письма идут только на твой email.
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: "AZart <onboarding@resend.dev>",
            to: [adminEmail],
            subject: `AZart — новая заявка: ${payload.work_title || "заказная работа"}`,
            text: `Имя: ${payload.name}\nКонтакт: ${payload.contact}\nРабота: ${payload.work_title || "—"}\nБюджет: ${payload.budget || "—"}\nЯзык: ${payload.lang}\n\n${payload.message || ""}`,
          }),
        });
        emailStatus = res.status;
        if (!res.ok) {
          email = "failed";
          const errText = await res.text().catch(() => "");
          console.log("resend failed", res.status, errText.slice(0, 500));
        } else {
          email = "sent";
          console.log("resend ok", res.status);
        }
      } catch (e) {
        email = "failed";
        console.log("resend error", String(e));
      }
    }
    return new Response(JSON.stringify({ ok: true, email, email_status: emailStatus }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
