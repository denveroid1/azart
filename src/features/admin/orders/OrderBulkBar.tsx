import { useEffect, useRef, useState } from 'react';
import type { Texts } from '@/shared/i18n/i18n.ts';
import { IcoCheck, IcoTrash } from '@/shared/ui/icons.tsx';

// Sticky navy bottom dock for bulk order actions — matches WorksTab (13.18.0).
// Rendered only when at least one order is selected.
export default function OrderBulkBar({
  t,
  selectedCount,
  unreadSelectedCount,
  onBulkDelete,
  onBulkMarkRead,
  onClearSelection,
}: {
  t: Texts;
  selectedCount: number;
  unreadSelectedCount: number;
  onBulkDelete: () => Promise<boolean>;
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

  useEffect(() => {
    if (selectedCount === 0) setPendingBulk(false);
  }, [selectedCount]);

  if (selectedCount === 0) return null;

  return (
    <div className="adminBulkDock">
      {pendingBulk && (
        <div className="adminConfirm adminConfirmBulk" role="alert" ref={confirmRef}>
          <span>{t.confirmBulkDeleteOrders.replace('{n}', String(selectedCount))}</span>
          <button
            className="btnYes"
            disabled={deleting}
            onClick={async () => {
              setDeleting(true);
              try {
                const deleted = await onBulkDelete();
                if (deleted) setPendingBulk(false);
              } finally {
                setDeleting(false);
              }
            }}
          >
            {deleting ? t.deletingOrders : t.yesDelete}
          </button>
          <button className="btnNo" disabled={deleting} onClick={() => setPendingBulk(false)}>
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
        <button type="button" className="btnBulkDelete" onClick={() => setPendingBulk(true)}>
          <IcoTrash />
          <span>{t.deleteSelected.replace('{n}', String(selectedCount))}</span>
        </button>
        <button
          type="button"
          className="btnLight adminBulkClear"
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
          <IcoCheck />
          <span>{t.markReadSelected.replace('{n}', String(unreadSelectedCount))}</span>
        </button>
        <button type="button" className="btnLight adminBulkClear" onClick={onClearSelection}>
          {t.clearSelection}
        </button>
      </div>
    </div>
  );
}
