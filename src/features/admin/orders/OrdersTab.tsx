import { useEffect, useMemo, useRef, useState } from 'react';
import type { Lang, OrderRequest } from '@/shared/core/types.ts';
import type { AuthState } from '@/features/admin/auth/useAuth.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import OrderDetailModal from '@/features/admin/orders/OrderDetailModal.tsx';
import OrderBulkBar from '@/features/admin/orders/OrderBulkBar.tsx';

// Orders tab: search, list, selection, and single-order deletion confirmation.
// Order details are in OrderDetailModal; bulk actions are in OrderBulkBar
// (12.10: the tab had 477 lines; extraction made it smaller and simpler).
// All local tab state lives here, not in AdminPanel.
export interface OrdersTabProps {
  t: Texts;
  lang: Lang;
  auth: AuthState;
}
export default function OrdersTab({ t, lang, auth }: OrdersTabProps) {
  const { orders } = auth;
  const [pendingOrder, setPendingOrder] = useState<OrderRequest | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(() => new Set<string>());
  const [openOrder, setOpenOrder] = useState<OrderRequest | null>(null);
  const [singleOrderDeleting, setSingleOrderDeleting] = useState(false);
  const confirmRef = useRef<HTMLDivElement | null>(null);
  // The confirmation must be visible where the action was triggered: scroll to it when it appears.
  useEffect(() => {
    if (pendingOrder && confirmRef.current) {
      confirmRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [pendingOrder]);
  function openOrderDetail(o: OrderRequest) {
    setOpenOrder(o);
    if (!o.is_read) auth.handleMarkOrderRead(String(o.id));
  }
  // Live order for the detail window: use the latest auth state after a successful
  // mark-as-read update; otherwise, the snapshot in openOrder would keep showing "New".
  const liveOpenOrder = openOrder
    ? (orders.find((o) => String(o.id) === String(openOrder.id)) ?? openOrder)
    : null;
  // Same dead-id cleanup as works selection: order list can shrink after deletes.
  useEffect(() => {
    setSelectedOrderIds((prev) => {
      if (prev.size === 0) return prev;
      const alive = new Set(orders.map((o) => String(o.id)));
      if ([...prev].every((id) => alive.has(id))) return prev;
      return new Set([...prev].filter((id) => alive.has(id)));
    });
  }, [orders]);
  const orderList = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) =>
      [o.name, o.contact, o.work_title, o.message]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [orders, orderSearch]);
  // "Mark as read" applies only to unread items among the selected orders.
  // The button is enabled while at least one selected order is unread; no confirmation is needed (this is a safe, one-way action, like opening an order to mark it read).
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
        <input
          placeholder={t.searchOrders}
          value={orderSearch}
          onChange={(e) => setOrderSearch(e.target.value)}
        />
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
            <div className="adminEmptyIcon">✉️</div>
            <h3>{t.ordersEmpty}</h3>
          </div>
        )}
        {orderList.map((o) => (
          <div
            key={o.id}
            className="adminRow adminOrderRow"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                openOrderDetail(o);
              }
            }}
            onClick={() => openOrderDetail(o)}
          >
            <input
              type="checkbox"
              className="adminCheck"
              checked={selectedOrderIds.has(String(o.id))}
              onChange={() => toggleSelectOrder(o.id)}
              onClick={(e) => e.stopPropagation()}
            />
            <span className="adminRowTitle">
              <b>{o.name}</b>
              <small>
                {o.contact} • {o.work_title || t.custom}
              </small>
            </span>
            <span className={o.is_read ? 'adminOrderStatus read' : 'adminOrderStatus new'}>
              {o.is_read ? t.orderRead : t.orderNew}
            </span>
            <span className="adminRowBtns">
              <button
                className="danger"
                onClick={(e) => {
                  e.stopPropagation();
                  setPendingOrder(o);
                }}
              >
                🗑️ {t.orderDelete}
              </button>
            </span>
          </div>
        ))}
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
        />
      )}
    </>
  );
}
