// Форма заказа + Turnstile. Вынесено из App.tsx (12.8).
// Владеет полями формы, статусом отправки, капчей и копированием email.
// Виджет Turnstile рендерится, только когда открыта страница заказа
// (active) — в App это page === 'order'.
// Idempotency-ключ заявки: один на неизменённую форму. Если ответ
// функции потерялся по сети, повторная отправка той же формы шлёт тот же ключ,
// и сервер возвращает уже сохранённую заявку вместо второй. Правка полей — новый ключ.
import { useEffect, useRef, useState } from 'react';
import type { Lang, OrderFormState, Work } from '../types.ts';
import { supabase, isSupabaseConfigured } from '../supabaseClient.ts';
import { workTitle } from '../i18n.ts';
import { TURNSTILE_SITE_KEY, getTurnstileApi, loadTurnstileScript } from '../turnstile.ts';
import { navigate } from '../router.ts';
import { COPIED_EMAIL_RESET_MS } from '../config.ts';
import { errorMessage, httpStatusOf } from '../errors.ts';

// Реальные значения — 'err' | 'info' (CSS-классы .orderStatus.err/.info).
// 'error'/'success' в коде нигде не ставятся — в union их нет намеренно.
export type OrderStatus = { type: 'err' | 'info'; text: string };

const getEmail = () => ['azart', 'annazubar'].join('') + '@' + ['gmail', '.com'].join('');

type OrderT = {
  fillNameContact: string;
  captchaRequired: string;
  custom: string;
  orderFunctionDown: string;
  mailDraft: string;
  orderFailed: string;
};

export function useOrderForm({
  t,
  lang,
  works,
  active,
}: {
  t: OrderT;
  lang: Lang;
  works: Work[];
  active: boolean;
}) {
  const [order, setOrder] = useState<OrderFormState>({
    name: '',
    contact: '',
    workId: 'custom',
    work: '',
    message: '',
    budget: '',
  });
  const [orderStatus, setOrderStatus] = useState<OrderStatus | null>(null);
  const [orderSending, setOrderSending] = useState(false);
  const [orderSent, setOrderSent] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const orderKeyRef = useRef<{ key: string; snapshot: string } | null>(null);
  const [turnstileFailed, setTurnstileFailed] = useState(false);
  const turnstileBoxRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetRef = useRef<string | null>(null);

  useEffect(() => {
    if (!active || !TURNSTILE_SITE_KEY) return;
    let cancelled = false;
    loadTurnstileScript().then(() => {
      if (cancelled) return;
      const w = getTurnstileApi();
      const el = turnstileBoxRef.current;
      if (!w || !el || turnstileWidgetRef.current) return;
      turnstileWidgetRef.current = w.render(el, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: 'light',
        size: 'flexible',
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
      });
    }).catch(() => {
      // Turnstile недоступен — submitOrder сообщит об этом.
      setTurnstileFailed(true);
    });
    return () => {
      cancelled = true;
      const w = getTurnstileApi();
      if (w && turnstileWidgetRef.current) {
        try {
          w.remove(turnstileWidgetRef.current);
        } catch {
          // remove() при размонтировании: виджет и так уходит вместе
          // с контейнером, повторного remove не будет, утечки нет.
        }
        turnstileWidgetRef.current = null;
      }
    };
  }, [active]);

  function openOrder(w?: Work) {
    if (w) {
      setOrder((o) => ({ ...o, workId: String(w.id), work: workTitle(w, lang) }));
    } else {
      setOrder((o) => ({ ...o, workId: 'custom', work: '' }));
    }
    setOrderStatus(null);
    setOrderSent(false);
    navigate('/order');
    window.scrollTo(0, 0);
  }

  // Сброс капчи после ЛЮБОЙ ошибки (и после успеха — ниже).
  // Токен Turnstile одноразовый: если отправка упала (сеть, 500, истёкший токен),
  // повтор со старым токеном получил бы 403. Сбрасываем — повтор получит свежий токен.
  function resetTurnstile() {
    setTurnstileToken('');
    const w = getTurnstileApi();
    if (w && turnstileWidgetRef.current) {
      try {
        w.reset(turnstileWidgetRef.current);
      } catch {
        // reset() не удался (виджет уже удалён): токен уже сброшен
        // в состоянии выше, а отправка без токена заблокирована —
        // устаревший токен никуда не уйдёт.
      }
    }
  }

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    setOrderStatus(null);
    if (!order.name.trim() || !order.contact.trim()) {
      setOrderStatus({ type: 'err', text: t.fillNameContact });
      return;
    }
    // Turnstile (если настроен): без токена заявка не уйдёт — это и есть защита от ботов.
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setOrderStatus({ type: 'err', text: t.captchaRequired });
      return;
    }
    const selectedWork = works.find((w) => String(w.id) === String(order.workId));
    const workLabel =
      order.workId === 'custom'
        ? t.custom
        : selectedWork
          ? workTitle(selectedWork, lang)
          : order.work;
    setOrderSending(true);
    try {
      if (isSupabaseConfigured && supabase) {
        // Единственный путь заявки — Edge Function. Прямой INSERT в order_requests закрыт RLS,
        // поэтому дублей быть не может: функция вставляет один раз, а ошибка письма не откатывает вставку.
        const snapshot = JSON.stringify(order);
        if (!orderKeyRef.current || orderKeyRef.current.snapshot !== snapshot) {
          orderKeyRef.current = {
            key: crypto.randomUUID
              ? crypto.randomUUID()
              : 'key-' + Date.now() + '-' + Math.random().toString(36).slice(2),
            snapshot,
          };
        }
        const payload = {
          name: order.name.trim(),
          contact: order.contact.trim(),
          work_id: selectedWork ? String(selectedWork.id) : null,
          work_title: workLabel,
          message: order.message || '',
          budget: order.budget || '',
          lang,
          status: 'new',
          idempotency_key: orderKeyRef.current.key,
          turnstile_token: turnstileToken || undefined,
        };
        const { data, error: fnErr } = await supabase.functions.invoke('send-order-email', {
          body: payload,
        });
        if (fnErr) {
          // @supabase/functions-js: у FunctionsHttpError НЕТ поля .status — код ответа
          // лежит в error.context.status (это Response). Старое условие .status === undefined
          // было всегда истинно, и любая HTTP-ошибка (403 капча, 500, 404) маскировалась
          // под «функция недоступна» + mailto-черновик, а настоящая причина терялась.
          // Только реальный сбой fetch (нет HTTP-ответа) — повод деградировать к черновику:
          // прямая вставка с фронта запрещена намеренно (публичный INSERT закрыт от ботов и дублей).
          const httpStatus = httpStatusOf(fnErr);
          if (httpStatus === undefined) {
            const email = getEmail();
            window.location.href =
              'mailto:' + email + '?subject=' + encodeURIComponent('AZart — ' + workLabel);
            setOrderStatus({ type: 'info', text: t.orderFunctionDown });
            resetTurnstile();
            return;
          }
          throw fnErr;
        }
        if (!data || data.ok !== true) {
          throw new Error((data && data.error) || 'order failed');
        }
        orderKeyRef.current = null; // заявка сохранена — следующая форма получит новый ключ
        setOrderStatus(null);
        setOrderSent(true);
        setOrder({ name: '', contact: '', workId: 'custom', work: '', message: '', budget: '' });
        // Сбросить капчу, чтобы повторная заявка прошла свежую проверку.
        resetTurnstile();
      } else {
        const email = getEmail();
        window.location.href =
          'mailto:' + email + '?subject=' + encodeURIComponent('AZart — ' + workLabel);
        setOrderStatus({ type: 'info', text: t.mailDraft });
      }
    } catch (err) {
      resetTurnstile();
      const httpStatus = httpStatusOf(err);
      setOrderStatus({
        type: 'err',
        text:
          t.orderFailed +
          (httpStatus !== undefined ? 'HTTP ' + httpStatus + ': ' : '') +
          errorMessage(err),
      });
    } finally {
      setOrderSending(false);
    }
  }

  function copyEmail() {
    const em = getEmail();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(em).catch(() => {
        // Копия не удалась (нет разрешения на буфер): адрес виден рядом
        // с кнопкой, пользователь выделит его вручную, а «Скопировано» —
        // лишь transient-подтверждение нажатия.
      });
    }
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), COPIED_EMAIL_RESET_MS);
  }

  // Сброс статуса при уходе со страницы (goTo в App).
  function clearStatus() {
    setOrderStatus(null);
    setOrderSent(false);
  }

  return {
    order,
    setOrder,
    orderStatus,
    orderSending,
    orderSent,
    setOrderSent,
    copiedEmail,
    turnstileToken,
    turnstileFailed,
    turnstileBoxRef,
    resetTurnstile,
    openOrder,
    submitOrder,
    copyEmail,
    clearStatus,
  };
}
