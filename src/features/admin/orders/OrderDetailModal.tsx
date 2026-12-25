import { useEffect, useRef, useState } from 'react';
import {
  ORDER_STATUSES,
  type Lang,
  type OrderRequest,
  type OrderStatus,
} from '@/shared/core/types.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import Modal from '@/shared/ui/Modal.tsx';
import { IcoTrash } from '@/shared/ui/icons.tsx';
import { buildOrderMailto } from '@/features/admin/orders/mailto.ts';
import {
  REPLY_TEMPLATE_IDS,
  buildOrderReply,
  defaultReplyTemplate,
  normalizeOrderLang,
  normalizeOrderStatus,
  type ReplyTemplateId,
} from '@/features/admin/orders/orderReplies.ts';

function statusLabel(t: Texts, status: OrderStatus): string {
  if (status === 'replied') return t.orderStatusReplied;
  if (status === 'done') return t.orderStatusDone;
  return t.orderStatusNew;
}

function templateLabel(t: Texts, id: ReplyTemplateId): string {
  if (id === 'available') return t.replyTplAvailable;
  if (id === 'sold') return t.replyTplSold;
  if (id === 'custom') return t.replyTplCustom;
  if (id === 'shipped') return t.replyTplShipped;
  return t.replyTplReceived;
}

// Order detail modal unified with AdminPanel and WorkFormModal (--bg header, crisp body, --navy footer).
export default function OrderDetailModal({
  t,
  lang,
  order,
  onClose,
  onDeleteOrder,
  onUpdateOrderStatus,
}: {
  t: Texts;
  lang: Lang;
  order: OrderRequest;
  onClose: () => void;
  onDeleteOrder: (id: string) => Promise<boolean>;
  onUpdateOrderStatus: (id: string, status: OrderStatus) => Promise<boolean>;
}) {
  const [pendingDelete, setPendingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [copiedContact, setCopiedContact] = useState(false);
  const [copiedReply, setCopiedReply] = useState(false);
  const [replyTemplate, setReplyTemplate] = useState<ReplyTemplateId>(() =>
    defaultReplyTemplate(order),
  );
  const [replyLang, setReplyLang] = useState<Lang>(() => normalizeOrderLang(order.lang, lang));
  const [replyBody, setReplyBody] = useState(
    () =>
      buildOrderReply(order, defaultReplyTemplate(order), normalizeOrderLang(order.lang, lang))
        .body,
  );
  const copyTimer = useRef<number | null>(null);
  const replyCopyTimer = useRef<number | null>(null);

  const currentStatus = normalizeOrderStatus(order.status);
  const showUnreadBadge = !order.is_read && currentStatus === 'new';

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      if (replyCopyTimer.current) window.clearTimeout(replyCopyTimer.current);
    },
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function applyTemplate(nextTpl: ReplyTemplateId, nextLang: Lang) {
    setReplyTemplate(nextTpl);
    setReplyLang(nextLang);
    setReplyBody(buildOrderReply(order, nextTpl, nextLang).body);
  }

  async function copyContact() {
    try {
      await navigator.clipboard.writeText(order.contact);
    } catch {
      // Clipboard unavailable: the contact stays selectable right in the modal.
    }
    setCopiedContact(true);
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopiedContact(false), 1500);
  }

  async function copyReplyText() {
    try {
      await navigator.clipboard.writeText(replyBody);
    } catch {
      // Clipboard unavailable: the textarea stays selectable right in the modal.
    }
    setCopiedReply(true);
    if (replyCopyTimer.current) window.clearTimeout(replyCopyTimer.current);
    replyCopyTimer.current = window.setTimeout(() => setCopiedReply(false), 1500);
  }

  async function handleStatusChange(nextStatus: OrderStatus) {
    if (nextStatus === currentStatus || statusSaving) return;
    setStatusSaving(true);
    try {
      await onUpdateOrderStatus(String(order.id), nextStatus);
    } finally {
      setStatusSaving(false);
    }
  }

  async function handleReply() {
    const reply = buildOrderReply(order, replyTemplate, replyLang);
    const mailto = buildOrderMailto(order.contact, reply.subject, replyBody);
    if (mailto) {
      await copyContact();
      window.location.href = mailto;
    } else {
      await copyReplyText();
    }
    if (currentStatus === 'new') {
      await handleStatusChange('replied');
    }
  }

  return (
    <Modal
      open
      label={order.name}
      className="orderDetailModal"
      boxClassName="orderDetailBox"
      onOverlayClick={onClose}
    >
      <div className="orderDetailHead">
        <span className="orderDetailAvatar" aria-hidden="true">
          {(order.name || '?').trim().charAt(0).toUpperCase()}
        </span>
        <div className="orderDetailHeadText">
          <div className="orderDetailTitleRow">
            <h2>{order.name}</h2>
            <span
              className={
                showUnreadBadge
                  ? 'adminOrderStatus new'
                  : `adminOrderStatus status-${currentStatus}`
              }
            >
              {showUnreadBadge && <span className="adminStatusDot" aria-hidden="true" />}
              {showUnreadBadge ? t.orderNew : statusLabel(t, currentStatus)}
            </span>
          </div>
        </div>
        <button className="closeBtn" aria-label={t.closeWindow} onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="orderDetailBody">
        <div className="orderDetailContact">
          <div className="orderDetailContactText">
            <span className="orderDetailLabel">{t.orderContactLabel}</span>
            <b>{order.contact}</b>
          </div>
          <button type="button" className="btnCopyContact" onClick={copyContact}>
            {copiedContact ? t.copied : t.copyContact}
          </button>
        </div>
        {order.message && <blockquote className="orderDetailMessage">{order.message}</blockquote>}
        <div className={order.budget ? 'orderDetailMeta' : 'orderDetailMeta isThree'}>
          <div>
            <span className="orderDetailLabel">{t.orderTypeLabel}</span>
            <b>{order.work_title || t.custom}</b>
          </div>
          <div>
            <span className="orderDetailLabel">{t.orderDateLabel}</span>
            <span>
              {order.created_at
                ? new Date(order.created_at).toLocaleString(lang === 'en' ? 'en-US' : 'ru-RU', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : ''}
            </span>
          </div>
          <div>
            <span className="orderDetailLabel">{t.orderSourceLabel}</span>
            <span>{t.orderSourceForm}</span>
          </div>
          {order.budget && (
            <div>
              <span className="orderDetailLabel">{t.orderBudget}</span>
              <b className="orderDetailBudget">{order.budget}</b>
            </div>
          )}
        </div>
        <div className="orderDetailStatusRow">
          <span className="orderDetailLabel">{t.orderStatusLabel}</span>
          <div
            className={statusSaving ? 'orderStatusSegment isSaving' : 'orderStatusSegment'}
            role="group"
            aria-label={t.orderStatusLabel}
          >
            {ORDER_STATUSES.map((st) => {
              const active = currentStatus === st;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={statusSaving}
                  aria-pressed={active}
                  className={active ? `isActive is-${st}` : undefined}
                  onClick={() => void handleStatusChange(st)}
                >
                  {statusLabel(t, st)}
                </button>
              );
            })}
          </div>
        </div>
        <div className="orderDetailReplyBox">
          <span className="orderDetailLabel">{t.replyTemplateLabel}</span>
          <div className="orderDetailReplyControls">
            <select
              className="orderStatusSelect"
              value={replyTemplate}
              aria-label={t.replyTemplateLabel}
              onChange={(e) => applyTemplate(e.target.value as ReplyTemplateId, replyLang)}
            >
              {REPLY_TEMPLATE_IDS.map((id) => (
                <option key={id} value={id}>
                  {templateLabel(t, id)}
                </option>
              ))}
            </select>
            <div className="orderDetailReplyLang" role="group" aria-label={t.replyLangLabel}>
              <button
                type="button"
                aria-pressed={replyLang === 'ru'}
                className={replyLang === 'ru' ? 'isActive' : undefined}
                onClick={() => applyTemplate(replyTemplate, 'ru')}
              >
                RU
              </button>
              <button
                type="button"
                aria-pressed={replyLang === 'en'}
                className={replyLang === 'en' ? 'isActive' : undefined}
                onClick={() => applyTemplate(replyTemplate, 'en')}
              >
                EN
              </button>
            </div>
            <button type="button" className="btnCopyReply" onClick={copyReplyText}>
              {copiedReply ? t.copied : t.copyReplyText}
            </button>
          </div>
          <textarea
            className="orderDetailReplyTextarea"
            rows={7}
            value={replyBody}
            aria-label={t.replyTemplateLabel}
            onChange={(e) => setReplyBody(e.target.value)}
          />
        </div>
      </div>
      {pendingDelete ? (
        <div className="orderDetailFooter">
          <div className="adminConfirm" role="alert">
            <span>{t.confirmDeleteOrder}</span>
            <button
              className="btnYes"
              disabled={deleting}
              onClick={async () => {
                setDeleting(true);
                try {
                  const deleted = await onDeleteOrder(String(order.id));
                  if (deleted) {
                    setPendingDelete(false);
                    onClose();
                  }
                } finally {
                  setDeleting(false);
                }
              }}
            >
              {deleting ? t.deletingOrders : t.yesDelete}
            </button>
            <button className="btnNo" disabled={deleting} onClick={() => setPendingDelete(false)}>
              {t.cancelEdit}
            </button>
          </div>
          {deleting && (
            <div className="adminProgress" role="status">
              <div className="adminProgressLabel">{t.deletingOrders}</div>
              <div className="adminProgressTrack">
                <div className="adminProgressBar" />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="orderDetailActions">
          <button
            type="button"
            className="workFormSaveBtn orderDetailReplyBtn"
            onClick={() => void handleReply()}
          >
            {t.orderReply}
          </button>
          <button
            type="button"
            className="workFormCancelBtn orderDetailDeleteBtn"
            onClick={() => setPendingDelete(true)}
          >
            <IcoTrash />
            <span>{t.orderDelete}</span>
          </button>
          <button type="button" className="workFormCancelBtn orderDetailCloseBtn" onClick={onClose}>
            {t.closeWindow}
          </button>
        </div>
      )}
    </Modal>
  );
}
