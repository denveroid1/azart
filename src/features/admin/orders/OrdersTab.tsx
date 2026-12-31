import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ORDER_STATUSES,
  type Lang,
  type OrderRequest,
  type OrderStatus,
} from '@/shared/core/types.ts';
import type { AuthState } from '@/features/admin/auth/useAuth.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import { IcoMail, IcoSearch, IcoTrash } from '@/shared/ui/icons.tsx';
import OrderDetailModal from '@/features/admin/orders/OrderDetailModal.tsx';
import OrderBulkBar from '@/features/admin/orders/OrderBulkBar.tsx';
import { normalizeOrderStatus } from '@/features/admin/orders/orderReplies.ts';

// Orders tab: matches the Works tab language (search icon, quiet unread-only badge,
// date metadata, circular icon trash, and navy sticky bulk dock when selected).
export interface OrdersTabProps {
  t: Texts;
  lang: Lang;
  auth: AuthState;
}

function formatShortDate(iso: string | undefined, lang: Lang): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(lang === 'en' ? 'en-GB' : 'ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function orderStatusText(t: Texts, status: OrderStatus): string {
  if (status === 'replied') return t.orderStatusReplied;
  if (status === 'done') return t.orderStatusDone;
  return t.orderStatusNew;
}

export default function OrdersTab({ t, lang, auth }: OrdersTabProps) {
  const { orders } = auth;
  const [pendingOrder, setPendingOrder] = useState<OrderRequest | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(() => new Set<string>());
  const [openOrder, setOpenOrder] = useState<OrderRequest | null>(null);
  const [singleOrderDeleting, setSingleOrderDeleting] = useState(false);
  const confirmRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (pendingOrder && confirmRef.current) {
      confirmRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [pendingOrder]);

  function openOrderDetail(o: OrderRequest) {
    setOpenOrder(o);
    if (!o.is_read) auth.handleMarkOrderRead(String(o.id));
  }

  // Keep detail modal reactive after mark-as-read updates auth state.
  const liveOpenOrder = openOrder
    ? (orders.find((o) => String(o.id) === String(openOrder.id)) ?? openOrder)
    : null;

  const unreadCount = useMemo(() => orders.filter((o) => !o.is_read).length, [orders]);
  const orderList = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (unreadOnly && o.is_read) return false;
      if (statusFilter !== 'all' && normalizeOrderStatus(o.status) !== statusFilter) return false;
      if (!q) return true;
      return [o.name, o.contact, o.work_title, o.message]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [orders, orderSearch, statusFilter, unreadOnly]);

  // Selection must only hold currently visible orders: drop deleted or filtered-out IDs
  // so the counter and bulk footer never act on hidden rows.
  useEffect(() => {
    setSelectedOrderIds((prev) => {
      if (prev.size === 0) return prev;
      const visible = new Set(orderList.map((o) => String(o.id)));
      if ([...prev].every((id) => visible.has(id))) return prev;
      return new Set([...prev].filter((id) => visible.has(id)));
    });
  }, [orderList]);

  const unreadSelectedOrderIds = useMemo(
    () =>
      new Set(
        [...selectedOrderIds].filter((id) => {
          const o = orders.find((x) => String(x.id) === id);
          return o && !o.is_read;
        }),
      ),
    [selectedOrderIds, orders],
  );

  function toggleSelectOrder(id: string) {
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(String(id))) next.delete(String(id));
      else next.add(String(id));
      return next;
    });
  }

  function toggleSelectAllOrders() {
    const ids = orderList.map((o) => String(o.id));
    setSelectedOrderIds((prev) => {
      const all = ids.length > 0 && ids.every((id) => prev.has(id));
      if (all) return new Set([...prev].filter((id) => !ids.includes(id)));
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return next;
    });
  }

  return (
    <>
      <div className="adminFilterRow adminOrderFilterRow">
        <div className="adminSearchWrap">
          <IcoSearch />
          <input
            placeholder={t.searchOrders}
            value={orderSearch}
            onChange={(e) => setOrderSearch(e.target.value)}
          />
        </div>
        <select
          className="orderStatusSelect adminOrderStatusFilter"
          value={statusFilter}
          aria-label={t.orderStatusLabel}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
        >
          <option value="all">{t.orderStatusAll}</option>
          {ORDER_STATUSES.map((st) => (
            <option key={st} value={st}>
              {orderStatusText(t, st)}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={unreadOnly}
          className={`adminUnreadToggle${unreadOnly ? ' isActive' : ''}`}
          onClick={() => setUnreadOnly((v) => !v)}
        >
          {unreadCount > 0 ? `${t.orderUnreadOnly} (${unreadCount})` : t.orderUnreadOnly}
        </button>
      </div>
      <div className="adminSelectAll">
        <label>
          <input
            type="checkbox"
            checked={
              orderList.length > 0 && orderList.every((o) => selectedOrderIds.has(String(o.id)))
            }
            onChange={toggleSelectAllOrders}
          />{' '}
          {t.selectAll}
        </label>
        <span>{t.selectedCount.replace('{n}', String(selectedOrderIds.size))}</span>
      </div>
      {pendingOrder && (
        <div className="adminConfirm" role="alert" ref={confirmRef}>
          <span>{t.confirmDeleteOrder}</span>
          <button
            className="btnYes"
            disabled={singleOrderDeleting}
            onClick={async () => {
              setSingleOrderDeleting(true);
              try {
                const deleted = await auth.handleDeleteOrder(String(pendingOrder.id));
                if (deleted) setPendingOrder(null);
              } finally {
                setSingleOrderDeleting(false);
              }
            }}
          >
            {singleOrderDeleting ? t.deletingOrders : t.yesDelete}
          </button>
          <button
            className="btnNo"
            disabled={singleOrderDeleting}
            onClick={() => setPendingOrder(null)}
          >
            {t.cancelEdit}
          </button>
        </div>
      )}
      {singleOrderDeleting && (
        <div className="adminProgress" role="status">
          <div className="adminProgressLabel">{t.deletingOrders}</div>
          <div className="adminProgressTrack">
            <div className="adminProgressBar" />
          </div>
        </div>
      )}
      <section className="adminListPanel adminListFull">
        {orderList.length === 0 && (
          <div className="adminEmptyState">
            <div className="adminEmptyIcon" aria-hidden="true">
              <IcoMail />
            </div>
            <h3>{t.ordersEmpty}</h3>
          </div>
        )}
        {orderList.map((o) => {
          const shortDate = formatShortDate(o.created_at, lang);
          const status = normalizeOrderStatus(o.status);
          return (
            <div
              key={o.id}
              className={`adminRow adminOrderRow${!o.is_read ? ' isUnread' : ''}`}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter') openOrderDetail(o);
              }}
              onClick={() => openOrderDetail(o)}
            >
              <input
                type="checkbox"
                className="adminCheck"
                checked={selectedOrderIds.has(String(o.id))}
                onChange={() => toggleSelectOrder(o.id)}
                onClick={(e) => e.stopPropagation()}
                aria-label={o.name}
              />
              <span className="adminRowTitle">
                <span className="adminRowHeading">
                  <b>{o.name}</b>
                  {!o.is_read ? (
                    <span className="adminOrderNewLabel">
                      <span className="adminStatusDot" aria-hidden="true" />
                      {t.orderNew}
                    </span>
                  ) : (
                    status !== 'new' && (
                      <span className={`adminOrderStatus status-${status}`}>
                        {orderStatusText(t, status)}
                      </span>
                    )
                  )}
                </span>
                <small className="adminRowMeta">
                  <span>{o.contact}</span>
                  <span className="adminMetaDot" aria-hidden="true">
                    ·
                  </span>
                  <span>{o.work_title || t.custom}</span>
                  {shortDate && (
                    <>
                      <span className="adminMetaDot" aria-hidden="true">
                        ·
                      </span>
                      <span className="adminOrderDate">{shortDate}</span>
                    </>
                  )}
                </small>
              </span>
              <span className="adminRowBtns" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="adminIconBtn danger"
                  aria-label={t.orderDelete}
                  title={t.orderDelete}
                  onClick={() => setPendingOrder(o)}
                >
                  <IcoTrash />
                </button>
              </span>
            </div>
          );
        })}
      </section>
      <OrderBulkBar
        t={t}
        selectedCount={selectedOrderIds.size}
        unreadSelectedCount={unreadSelectedOrderIds.size}
        onBulkDelete={async () => {
          const deleted = await auth.handleBulkDeleteOrders(selectedOrderIds);
          if (deleted) setSelectedOrderIds(new Set());
          return deleted;
        }}
        onBulkMarkRead={async () => {
          await auth.handleBulkMarkOrdersRead(unreadSelectedOrderIds);
        }}
        onClearSelection={() => setSelectedOrderIds(new Set())}
      />
      {liveOpenOrder && (
        <OrderDetailModal
          t={t}
          lang={lang}
          order={liveOpenOrder}
          onClose={() => setOpenOrder(null)}
          onDeleteOrder={async (id) => auth.handleDeleteOrder(id)}
          onUpdateOrderStatus={(id, status) => auth.handleUpdateOrderStatus(id, status)}
        />
      )}
    </>
  );
}
