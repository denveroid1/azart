import { useEffect, useRef, useState } from 'react';
import type { Texts } from '../i18n.ts';

// Bulk order actions, extracted from OrdersTab (12.10).
// Owns its state: bulk-delete confirmation, deletion,
// and mark-as-read. The parent passes only counters and actions
// (auth.*); selection is cleared in its own onBulkDelete, as before:
// after bulk deletion, OrdersTab cleared the selection.
// The confirmation must be visible where the action was triggered: when it appears,
// scroll to it (the effect was moved here from OrdersTab).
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
  // No selection means no confirmation (also clear any stale confirmation).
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
