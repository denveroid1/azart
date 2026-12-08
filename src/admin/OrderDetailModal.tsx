import { useEffect, useRef, useState } from 'react';
import type { Lang, OrderRequest } from '../types.ts';
import type { Texts } from '../i18n.ts';
import Modal from '../Modal.tsx';

// Order detail modal, extracted from OrdersTab (12.10) when the tab had grown to 477 lines.
// Owns its state: delete confirmation, deletion, and the "copied" indicator.
// Escape closes the modal here (previously handled by an effect in OrdersTab);
// AdminPanel still lets Escape through when .orderDetailModal is open.
export default function OrderDetailModal({ t, lang, order, onClose, onDeleteOrder }: {
  t: Texts;
  lang: Lang;
  order: OrderRequest;
  onClose: () => void;
  onDeleteOrder: (id: string) => Promise<void>;
}) {
  const [pendingDelete, setPendingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copiedContact, setCopiedContact] = useState(false);
  const copyTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  async function copyContact() {
    try {
      await navigator.clipboard.writeText(order.contact);
    } catch {
      // Copy failed (clipboard permission unavailable): the contact is visible
      // in the order details, so the user can select it manually.
    }
    setCopiedContact(true);
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopiedContact(false), 1500);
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
          <h2>{order.name}</h2>
          <span
            className={
              order.is_read ? 'adminOrderStatus read' : 'adminOrderStatus new'
            }
          >
            {order.is_read ? t.orderRead : t.orderNew}
          </span>
        </div>
        <button
          className="closeBtn"
          aria-label={t.closeWindow}
          onClick={onClose}
        >
          ✕
        </button>
      </div>
      <div className="orderDetailBody">
        <div className="orderDetailContact">
          <div className="orderDetailContactText">
            <span className="orderDetailLabel">{t.orderContactLabel}</span>
            <b>{order.contact}</b>
          </div>
          <button
            type="button"
            className="btnCopyContact"
            onClick={copyContact}
          >
            {copiedContact ? t.copied : t.copyContact}
          </button>
        </div>
        {order.message && (
          <blockquote className="orderDetailMessage">{order.message}</blockquote>
        )}
        <div className="orderDetailMeta">
          <div>
            <span className="orderDetailLabel">{t.orderTypeLabel}</span>
            <b>{order.work_title || t.custom}</b>
          </div>
          <div>
            <span className="orderDetailLabel">{t.orderDateLabel}</span>
            <span>
              {order.created_at
                ? new Date(order.created_at).toLocaleString(
                    lang === 'en' ? 'en-US' : 'ru-RU',
                    {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    },
                  )
                : ''}
            </span>
          </div>
          <div>
            <span className="orderDetailLabel">{t.orderStatusLabel}</span>
            <span>{order.is_read ? t.orderRead : t.orderNew}</span>
          </div>
          <div>
            <span className="orderDetailLabel">{t.orderSourceLabel}</span>
            <span>{t.orderSourceForm}</span>
          </div>
          {order.budget && (
            <div>
              <span className="orderDetailLabel">{t.orderBudget}</span>
              <b style={{ color: '#b85c3a' }}>{order.budget}</b>
            </div>
          )}
        </div>
      </div>
      {pendingDelete ? (
        <>
          <div className="adminConfirm" role="alert">
            <span>{t.confirmDeleteOrder}</span>
            <button
              className="btnYes"
              disabled={deleting}
              onClick={async () => {
                setDeleting(true);
                try {
                  await onDeleteOrder(String(order.id));
                } finally {
                  setDeleting(false);
                }
                setPendingDelete(false);
                onClose();
              }}
            >
              {deleting ? t.deletingOrders : t.yesDelete}
            </button>
            <button
              className="btnNo"
              disabled={deleting}
              onClick={() => setPendingDelete(false)}
            >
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
        </>
      ) : (
        <div className="orderDetailActions">
          <button
            type="button"
            className="btnDark"
            onClick={async () => {
              // Best-effort clipboard copy before opening mailto:
              // if copying fails, the email composer still opens,
              // and the contact is already in the To field.
              await copyContact();
              if (order.contact.includes('@')) {
                window.location.href =
                  'mailto:' +
                  order.contact +
                  '?subject=' +
                  encodeURIComponent(
                    'Re: AZart — ' + (order.work_title || t.custom),
                  ) +
                  '&body=' +
                  encodeURIComponent(
                    'Здравствуйте! Спасибо за заявку.' +
                      (order.message
                        ? ' Ваше сообщение: ' + order.message
                        : ''),
                  );
              }
            }}
          >
            {copiedContact ? t.copied : t.orderReply}
          </button>
          <button className="btnDanger" onClick={() => setPendingDelete(true)}>
            🗑️ {t.orderDelete}
          </button>
          <button className="btnLight" onClick={onClose}>
            {t.closeWindow}
          </button>
        </div>
      )}
    </Modal>
  );
}
