// AZart — Edge Function send-order-email.
// The ONLY order submission path: the frontend (App.tsx -> submitOrder) calls this function only.
// Direct INSERT into order_requests from the browser is blocked by RLS (see supabase.sql) —
// so duplicates cannot be created: the function inserts the request once (service_role),
// and an email delivery error does NOT roll back the insert or return 500.
//
// Spam protection: Cloudflare Turnstile. If TURNSTILE_SECRET is set, the token
// is verified through siteverify BEFORE insertion; with verification enabled, a missing token returns 403.
// Without the secret, verification does NOT work: every request logs a warning.
// TURNSTILE_REQUIRED=true — fail-closed: without the secret, the function rejects all requests (503),
// so a forgotten secret cannot leave the form open to bots.
//
// Deploy (requires Supabase CLI + supabase link):
// supabase functions deploy send-order-email
// supabase secrets set RESEND_API_KEY=<key from resend.com> ADMIN_EMAIL=azartannazubar@gmail.com RESEND_FROM="AZart <orders@annazubar.com>" TURNSTILE_SECRET=<secret from Cloudflare> TURNSTILE_REQUIRED=true
// Without RESEND_API_KEY, no email is sent, but the order is still saved (email: 'skipped').
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import {
  buildClientConfirmationEmail,
  canSendClientAutoReply,
  extractClientEmail,
} from './client-email.ts';
import { parseIdempotencyKey, duplicateResponse } from './idempotency.ts';
import { findExistingOrder, insertOrderOnce } from './insert-order-once.ts';
import { createCorsHeaders } from '../_shared/cors.ts';
import { isValidTurnstileResponse } from '../_shared/turnstile.ts';
import { readJsonBody, RequestBodyTooLargeError } from '../_shared/request-body.ts';

const MAX_REQUEST_BODY_BYTES = 16 * 1024;

serve(async (req) => {
  const cors = createCorsHeaders('POST, OPTIONS', [], req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    let body: Record<string, unknown>;
    try {
      body = await readJsonBody<Record<string, unknown>>(req, MAX_REQUEST_BODY_BYTES);
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError) {
        return new Response(JSON.stringify({ error: 'request body too large' }), {
          status: 413,
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }
      if (error instanceof SyntaxError) {
        return new Response(JSON.stringify({ error: 'invalid JSON body' }), {
          status: 400,
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }
      throw error;
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return new Response(JSON.stringify({ error: 'JSON object required' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    const name = String(body.name ?? '').slice(0, 100);
    const contact = String(body.contact ?? '').slice(0, 200);
    if (!name.trim() || !contact.trim()) {
      return new Response(JSON.stringify({ error: 'name/contact required' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Idempotency runs BEFORE Turnstile. Turnstile tokens are single-use: if
    // the response to the first submission is lost, a retry with the same key would get 403
    // before the key could be checked. Therefore, first find and return the request by key,
    // and verify CAPTCHA only for new requests.
    const idempotency_key = parseIdempotencyKey(body.idempotency_key);
    const findOrderByKey = async (key: string) => {
      const { data, error } = await supabase
        .from('order_requests')
        .select('id')
        .eq('idempotency_key', key)
        .maybeSingle();
      if (error) throw error;
      return data?.id ?? null;
    };
    const existingOrderId = await findExistingOrder(idempotency_key, findOrderByKey);
    if (existingOrderId) return duplicateResponse(existingOrderId, cors);

    // Turnstile: verify BEFORE insertion so bots cannot flood the table.
    const turnstileSecret = Deno.env.get('TURNSTILE_SECRET');
    const turnstileRequired = Deno.env.get('TURNSTILE_REQUIRED') === 'true';

    // Allowed hostnames are configurable through Supabase secrets.
    // Production hostnames are used as a safe default when the variable is absent.
    const allowedHostnames = (
      Deno.env.get('TURNSTILE_ALLOWED_HOSTNAMES') || 'annazubar.com,www.annazubar.com'
    )
      .split(',')
      .map((hostname) => hostname.trim().toLowerCase())
      .filter(Boolean);

    if (!turnstileSecret) {
      console.warn(
        'TURNSTILE_SECRET is not set — Turnstile check skipped. Set the secret in Supabase secrets; with TURNSTILE_REQUIRED=true requests are rejected until it is set.',
      );
      if (turnstileRequired) {
        return new Response(JSON.stringify({ error: 'turnstile not configured' }), {
          status: 503,
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }
    }

    if (turnstileSecret) {
      const token = String(body.turnstile_token ?? '');
      if (!token) {
        return new Response(JSON.stringify({ error: 'turnstile required' }), {
          status: 403,
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }
      const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(10_000),
        body: new URLSearchParams({ secret: turnstileSecret, response: token }),
      });
      const verifyJson = await verifyRes.json().catch(() => null);

      // Accept tokens only when Cloudflare confirms the expected site and the order-form action.
      // This prevents a valid token issued for another hostname or widget action from being reused.
      if (!verifyRes.ok || !isValidTurnstileResponse(verifyJson, 'order', allowedHostnames)) {
        return new Response(JSON.stringify({ error: 'turnstile failed' }), {
          status: 403,
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }
    }

    // work_id must be a UUID or null: bot garbage (non-UUID) would make insertion into the UUID column fail with 500.
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const work_id =
      typeof body.work_id === 'string' && UUID_RE.test(body.work_id) ? body.work_id : null;
    const lang: 'ru' | 'en' = body.lang === 'en' ? 'en' : 'ru';
    const payload = {
      name: name.trim(),
      contact: contact.trim(),
      work_id,
      work_title: String(body.work_title ?? '').slice(0, 200),
      message: String(body.message ?? '').slice(0, 2000),
      budget: String(body.budget ?? '').slice(0, 100),
      lang,
      status: 'new',
      idempotency_key,
    };
    const persisted = await insertOrderOnce(idempotency_key, {
      findByKey: findOrderByKey,
      insert: async () => {
        const { data, error } = await supabase
          .from('order_requests')
          .insert(payload)
          .select('id')
          .single();
        return { id: data?.id ?? null, error };
      },
    });
    if (persisted.duplicate) return duplicateResponse(persisted.orderId, cors);
    console.log('order saved', persisted.orderId);

    // Email is handled in a separate try/catch: its failure must NOT return 500,
    // or the frontend would assume the request was not saved and submit it again.
    let email: 'sent' | 'failed' | 'skipped' = 'skipped';
    let emailStatus: number | null = null;
    let clientEmailResult: 'sent' | 'failed' | 'skipped' = 'skipped';
    let clientEmailStatus: number | null = null;
    const apiKey = Deno.env.get('RESEND_API_KEY');
    if (apiKey) {
      const configuredAdminEmail = Deno.env.get('ADMIN_EMAIL')?.trim();
      if (!configuredAdminEmail) {
        console.warn('ADMIN_EMAIL is not set — falling back to default recipient');
      }
      const adminEmail = configuredAdminEmail || 'azartannazubar@gmail.com';
      // Resend: verify your own domain for production and set RESEND_FROM accordingly.
      // onboarding@resend.dev is a test sender; emails are delivered only to your own address.
      const fromAddress = Deno.env.get('RESEND_FROM')?.trim() || 'AZart <onboarding@resend.dev>';
      const clientEmail = extractClientEmail(payload.contact);

      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(10_000),
          body: JSON.stringify({
            from: fromAddress,
            to: [adminEmail],
            ...(clientEmail ? { reply_to: clientEmail } : {}),
            subject: `AZart — новая заявка: ${payload.work_title || 'заказная работа'}`,
            text: `Имя: ${payload.name}\nКонтакт: ${payload.contact}\nРабота: ${payload.work_title || '—'}\nБюджет: ${payload.budget || '—'}\nЯзык: ${payload.lang}\n\n${payload.message || ''}`,
          }),
        });
        emailStatus = res.status;
        if (!res.ok) {
          email = 'failed';
          const errText = await res.text().catch(() => '');
          console.error('resend failed', res.status, errText.slice(0, 500));
        } else {
          email = 'sent';
          console.log('resend ok', res.status);
        }
      } catch (e) {
        email = 'failed';
        console.error('resend error', String(e));
      }

      if (canSendClientAutoReply(fromAddress, clientEmail, adminEmail)) {
        try {
          const confirmation = buildClientConfirmationEmail({
            name: payload.name,
            contact: payload.contact,
            workTitle: payload.work_title,
            budget: payload.budget,
            message: payload.message,
            lang: payload.lang,
          });
          const clientRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(10_000),
            body: JSON.stringify({
              from: fromAddress,
              to: [clientEmail],
              reply_to: adminEmail,
              subject: confirmation.subject,
              text: confirmation.text,
              html: confirmation.html,
            }),
          });
          clientEmailStatus = clientRes.status;
          if (!clientRes.ok) {
            clientEmailResult = 'failed';
            const errText = await clientRes.text().catch(() => '');
            console.error('resend client failed', clientRes.status, errText.slice(0, 500));
          } else {
            clientEmailResult = 'sent';
            console.log('resend client ok', clientRes.status);
          }
        } catch (e) {
          clientEmailResult = 'failed';
          console.error('resend client error', String(e));
        }
      } else if (clientEmail) {
        console.log('client auto-reply skipped: set RESEND_FROM to a verified domain sender');
      }
    }
    return new Response(
      JSON.stringify({
        ok: true,
        email,
        email_status: emailStatus,
        client_email: clientEmailResult,
        client_email_status: clientEmailStatus,
      }),
      {
        headers: { ...cors, 'Content-Type': 'application/json' },
      },
    );
  } catch (e) {
    // Internal details (database errors, stack text) stay in the function logs;
    // the client, and through it the visitor, only gets a generic message.
    console.error('send-order-email failed', e);
    return new Response(JSON.stringify({ error: 'internal error' }), {
      status: 500,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }
});
