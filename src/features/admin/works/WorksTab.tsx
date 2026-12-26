import { useEffect, useMemo, useRef, useState } from 'react';
import type { Lang, Work, WorkStatus } from '@/shared/core/types.ts';
import type { WorksState } from '@/data/works/useWorks.ts';
import type { WorkEditorState } from '@/features/admin/works/useWorkEditor.ts';
import { CATS, catName, workTitle } from '@/shared/i18n/i18n.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import { sortedByOrder } from '@/data/works/sort.ts';
import { formatPrice, type SiteCurrency } from '@/shared/lib/price.ts';
import {
  IcoArrowDown,
  IcoArrowUp,
  IcoCertificate,
  IcoEdit,
  IcoPalette,
  IcoSearch,
  IcoTrash,
} from '@/shared/ui/icons.tsx';
import CertificateModal from '@/features/admin/works/CertificateModal.tsx';

// Works tab: filters, selection, delete confirmation, and drag-and-drop.
// All local tab state lives here, not in AdminPanel.
export interface WorksTabProps {
  t: Texts;
  lang: Lang;
  currency: SiteCurrency;
  worksApi: WorksState;
  editor: WorkEditorState;
}
export default function WorksTab({ t, lang, currency, worksApi, editor }: WorksTabProps) {
  const { works } = worksApi;
  const [adminSearch, setAdminSearch] = useState('');
  type AdminStatusFilter = 'all' | WorkStatus;
  const [adminStatus, setAdminStatus] = useState<AdminStatusFilter>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());
  // Selection must not retain "dead" IDs: single-item deletion does not clear the selection,
  // so the "Selected: N" counter and "Delete selected" button remained forever. Clean up whenever the list changes.
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const alive = new Set(works.map((w) => String(w.id)));
      if ([...prev].every((id) => alive.has(id))) return prev;
      return new Set([...prev].filter((id) => alive.has(id)));
    });
  }, [works]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Work | null>(null);
  const [pendingBulk, setPendingBulk] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [singleDeleting, setSingleDeleting] = useState(false);
  const [certWork, setCertWork] = useState<Work | null>(null);
  const confirmRef = useRef<HTMLDivElement | null>(null);
  // The confirmation must be visible where the action was triggered: scroll to it when it appears.
  useEffect(() => {
    if ((pendingBulk || pendingDelete) && confirmRef.current) {
      confirmRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [pendingBulk, pendingDelete]);
  // No selection means no confirmation (also clear any stale confirmation).
  useEffect(() => {
    if (selectedIds.size === 0) setPendingBulk(false);
  }, [selectedIds.size]);
  const adminList = useMemo(() => {
    let list =
      worksApi.adminCat === 'all'
        ? [...works]
        : works.filter((w) => w.category === worksApi.adminCat);
    if (adminStatus !== 'all') list = list.filter((w) => w.status === adminStatus);
    if (adminSearch.trim())
      list = list.filter((w) =>
        workTitle(w, lang).toLowerCase().includes(adminSearch.trim().toLowerCase()),
      );
    return sortedByOrder(list);
  }, [works, worksApi.adminCat, adminStatus, adminSearch, lang]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(String(id))) next.delete(String(id));
      else next.add(String(id));
      return next;
    });
  }
  function toggleSelectAll() {
    const ids = adminList.map((w) => String(w.id));
    setSelectedIds((prev) => {
      const all = ids.length > 0 && ids.every((id) => prev.has(id));
      if (all) return new Set([...prev].filter((id) => !ids.includes(id)));
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return next;
    });
  }
  return (
    <>
      <div className="adminFilterRow">
        <div className="tabs">
          <button
            onClick={() => worksApi.setAdminCat('all')}
            className={worksApi.adminCat === 'all' ? 'active' : ''}
          >
            {t.all} ({works.length})
          </button>
          {CATS.map((c) => (
            <button
              key={c.id}
              onClick={() => worksApi.setAdminCat(c.id)}
              className={worksApi.adminCat === c.id ? 'active' : ''}
            >
              {catName(c, lang)} ({works.filter((w) => w.category === c.id).length})
            </button>
          ))}
        </div>
        <div className="adminSearchWrap">
          <IcoSearch />
          <input
            placeholder={t.searchAdmin}
            value={adminSearch}
            onChange={(e) => setAdminSearch(e.target.value)}
          />
        </div>
        <select
          value={adminStatus}
          onChange={(e) => setAdminStatus(e.target.value as AdminStatusFilter)}
        >
          <option value="all">{t.statusAll}</option>
          <option value="available">{t.available}</option>
          <option value="sold">{t.sold}</option>
          <option value="hidden">{t.hidden}</option>
        </select>
      </div>
      <div className="adminSelectAll">
        <label>
          <input
            type="checkbox"
            checked={adminList.length > 0 && adminList.every((w) => selectedIds.has(String(w.id)))}
            onChange={toggleSelectAll}
          />{' '}
          {t.selectAll}
        </label>
        <span>{t.selectedCount.replace('{n}', String(selectedIds.size))}</span>
      </div>
      {pendingDelete && (
        <div className="adminConfirm" role="alert" ref={confirmRef}>
          <span>{t.confirmDelete.replace('{title}', workTitle(pendingDelete, lang))}</span>
          <button
            className="btnYes"
            disabled={singleDeleting}
            onClick={async () => {
              setSingleDeleting(true);
              try {
                const deleted = await worksApi.handleDelete(pendingDelete);
                if (deleted) setPendingDelete(null);
              } finally {
                setSingleDeleting(false);
              }
            }}
          >
            {singleDeleting ? t.deletingWork : t.yesDelete}
          </button>
          <button
            className="btnNo"
            disabled={singleDeleting}
            onClick={() => setPendingDelete(null)}
          >
            {t.cancelEdit}
          </button>
        </div>
      )}
      {singleDeleting && (
        <div className="adminProgress" role="status">
          <div className="adminProgressLabel">{t.deletingWork}</div>
          <div className="adminProgressTrack">
            <div className="adminProgressBar" />
          </div>
        </div>
      )}
      <section className="adminListPanel adminListFull">
        {adminList.length === 0 && (
          <div className="adminEmptyState">
            <div className="adminEmptyIcon" aria-hidden="true">
              <IcoPalette />
            </div>
            <h3>{t.soon}</h3>
            <p>{t.adminEmptyText}</p>
          </div>
        )}
        {adminList.map((w, idx) => {
          const sold = w.status === 'sold';
          const hidden = w.status === 'hidden';
          const priceText = formatPrice(w.price, currency, lang);
          const categoryLabel = catName(CATS.find((c) => c.id === w.category) || CATS[0], lang);
          return (
            <div
              key={w.id}
              className="adminRow"
              draggable
              onDragStart={() => setDragId(w.id)}
              onDragOver={(e) => {
                e.preventDefault();
              }}
              onDrop={() => {
                if (dragId) worksApi.onDrop(w, dragId);
                setDragId(null);
              }}
              onClick={() => editor.openEditForm(w)}
            >
              <input
                type="checkbox"
                className="adminCheck"
                checked={selectedIds.has(String(w.id))}
                onChange={() => toggleSelect(w.id)}
                onClick={(e) => e.stopPropagation()}
                aria-label={workTitle(w, lang)}
              />
              <span
                className="dragHandle"
                title={t.dragHint}
                aria-label={t.dragHint}
                onClick={(e) => e.stopPropagation()}
              >
                ⋮⋮
              </span>
              {w.thumb_url || w.image_url ? (
                <img
                  className="adminThumb"
                  alt={workTitle(w, lang)}
                  src={w.thumb_url || w.image_url}
                />
              ) : (
                <div className="adminThumb adminThumbEmpty" aria-hidden="true">
                  —
                </div>
              )}
              <span className="adminRowTitle">
                <span className="adminRowHeading">
                  <b>
                    {workTitle(w, lang)} <span className="adminRowNum">#{idx + 1}</span>
                  </b>
                  {w.is_category_main ? (
                    <span className="adminFlag catMain">{t.badgeCategoryMain}</span>
                  ) : null}
                  {w.is_on_main_page ? (
                    <span className="adminFlag mainPage">{t.badgeMainPage}</span>
                  ) : null}
                </span>
                <small className="adminRowMeta">
                  <span>{categoryLabel}</span>
                  <span className="adminMetaDot" aria-hidden="true">
                    ·
                  </span>
                  {sold ? (
                    <>
                      <span className="adminStatusSold">
                        <span className="adminStatusDot" aria-hidden="true" />
                        {t.sold}
                      </span>
                      {priceText ? <span className="adminPriceSold">{priceText}</span> : null}
                    </>
                  ) : hidden ? (
                    <>
                      <span className="adminStatusHidden">{t.hidden}</span>
                      {priceText ? (
                        <>
                          <span className="adminMetaDot" aria-hidden="true">
                            ·
                          </span>
                          <span className="adminPrice">{priceText}</span>
                        </>
                      ) : null}
                    </>
                  ) : priceText ? (
                    <span className="adminPrice">{priceText}</span>
                  ) : (
                    <span className="adminPriceReq">{t.priceRequest}</span>
                  )}
                </small>
              </span>
              <span className="adminRowBtns" onClick={(e) => e.stopPropagation()}>
                <span className="adminRowMoveBtns">
                  <button
                    type="button"
                    className="adminIconBtn"
                    onClick={() => worksApi.move(w, -1)}
                    aria-label={t.up}
                    title={t.up}
                  >
                    <IcoArrowUp />
                  </button>
                  <button
                    type="button"
                    className="adminIconBtn"
                    onClick={() => worksApi.move(w, 1)}
                    aria-label={t.down}
                    title={t.down}
                  >
                    <IcoArrowDown />
                  </button>
                </span>
                <span className="adminRowActionBtns">
                  <button
                    type="button"
                    className="adminEditBtn"
                    onClick={() => editor.openEditForm(w)}
                  >
                    <IcoEdit />
                    <span>{t.edit}</span>
                  </button>
                  <button
                    type="button"
                    className="adminIconBtn adminCoaBtn"
                    onClick={() => setCertWork(w)}
                    aria-label={t.coaBtn}
                    title={t.coaBtn}
                  >
                    <IcoCertificate />
                  </button>
                  <button
                    type="button"
                    className="adminIconBtn danger"
                    onClick={() => setPendingDelete(w)}
                    aria-label={t.delete}
                    title={t.delete}
                  >
                    <IcoTrash />
                  </button>
                </span>
              </span>
            </div>
          );
        })}
      </section>
      {selectedIds.size > 0 && (
        <div className="adminBulkDock">
          {pendingBulk && (
            <div className="adminConfirm adminConfirmBulk" role="alert" ref={confirmRef}>
              <span>{t.confirmBulkDelete.replace('{n}', String(selectedIds.size))}</span>
              <button
                className="btnYes"
                disabled={bulkDeleting}
                onClick={async () => {
                  setBulkDeleting(true);
                  try {
                    const deleted = await worksApi.handleBulkDelete(selectedIds);
                    if (deleted) {
                      setSelectedIds(new Set());
                      setPendingBulk(false);
                    }
                  } finally {
                    setBulkDeleting(false);
                  }
                }}
              >
                {bulkDeleting ? t.deletingWorks : t.yesDelete}
              </button>
              <button
                className="btnNo"
                disabled={bulkDeleting}
                onClick={() => setPendingBulk(false)}
              >
                {t.cancelEdit}
              </button>
            </div>
          )}
          {bulkDeleting && (
            <div className="adminProgress" role="status">
              <div className="adminProgressLabel">{t.deletingWorks}</div>
              <div className="adminProgressTrack">
                <div className="adminProgressBar" />
              </div>
            </div>
          )}
          <div className="adminBulkBar">
            <button type="button" className="btnBulkDelete" onClick={() => setPendingBulk(true)}>
              <IcoTrash />
              <span>{t.deleteSelected.replace('{n}', String(selectedIds.size))}</span>
            </button>
            <button
              type="button"
              className="btnLight adminBulkClear"
              onClick={() => setSelectedIds(new Set())}
            >
              {t.clearSelection}
            </button>
          </div>
        </div>
      )}
      <CertificateModal
        work={certWork}
        allWorks={works}
        uiLang={lang}
        t={t}
        onClose={() => setCertWork(null)}
      />
    </>
  );
}
