import { useEffect, useRef, useState } from 'react';
import type { Texts } from '../i18n.ts';

// Массовые действия по заявкам: вынесено из OrdersTab (12.10).
// Владеет своим состоянием: подтверждение массового удаления, удаление,
// отметка прочитанными. Родитель передаёт только счётчики и сами действия
// (auth.*), а очистку выбора делает в своём onBulkDelete — как раньше:
// после массового удаления выбор сбрасывался в OrdersTab.
// Подтверждение должно быть видно там, где нажали: при появлении —
// скроллим к нему (эффект переехал сюда же из OrdersTab).
export default function OrderBulkBar({ t, selectedCount, unreadSelectedCount, onBulkDelete, onBulkMarkRead, onClearSelection }: {
  t: Texts;
  selectedCount: number;
  unreadSelectedCount: number;
  onBulkDelete: () => Promise<void>;
  onBulkMarkRead: () => Promise<void>;
  onClearSelection: () => void;
}) {
  const [pendingBulk, setPendingBulk] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const confirmRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (pendingBulk && confirmRef.current) {
      confirmRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [pendingBulk]);
  // Нет выбора — нет подтверждения (и сбрасываем зависшее подтверждение).
  useEffect(() => {
    if (selectedCount === 0) setPendingBulk(false);
  }, [selectedCount]);
  return (
    <>
      {pendingBulk && selectedCount > 0 && (
        <div className="adminConfirm adminConfirmBulk" role="alert" ref={confirmRef}>
          <span>{t.confirmBulkDeleteOrders.replace('{n}', String(selectedCount))}</span>
          <button
            className="btnYes"
            disabled={deleting}
            onClick={async () => {
              setDeleting(true);
              try {
                await onBulkDelete();
              } finally {
                setDeleting(false);
                setPendingBulk(false);
              }
            }}
          >
            {deleting ? t.deletingOrders : t.yesDelete}
          </button>
          <button
            className="btnNo"
            disabled={deleting}
            onClick={() => setPendingBulk(false)}
          >
            {t.cancelEdit}
          </button>
        </div>
      )}
      {deleting && (
        <div className="adminProgress" role="status">
          <div className="adminProgressLabel">{t.deletingOrders}</div>
          <div className="adminProgressTrack">
            <div className="adminProgressBar" />
          </div>
        </div>
      )}
      {markingRead && (
        <div className="adminProgress" role="status">
          <div className="adminProgressLabel">{t.markingOrdersRead}</div>
          <div className="adminProgressTrack">
            <div className="adminProgressBar" />
          </div>
        </div>
      )}
      <div className="adminBulkBar">
        <button
          className="btnBulkDelete"
          disabled={selectedCount === 0}
          onClick={() => {
            if (selectedCount > 0) setPendingBulk(true);
          }}
        >
          {t.deleteSelected.replace('{n}', String(selectedCount))}
        </button>
        <button
          className="btnLight"
          disabled={unreadSelectedCount === 0 || markingRead}
          onClick={async () => {
            setMarkingRead(true);
            try {
              await onBulkMarkRead();
            } finally {
              setMarkingRead(false);
            }
          }}
        >
          {t.markReadSelected.replace('{n}', String(unreadSelectedCount))}
        </button>
        {selectedCount > 0 && (
          <button className="btnLight" onClick={onClearSelection}>
            {t.clearSelection}
          </button>
        )}
      </div>
    </>
  );
}
