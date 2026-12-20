import { useState } from 'react';
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { WorkAttribute, WorkAttributeKind } from '@/shared/core/types.ts';
import type { VocabularyState } from '@/data/vocabulary/useVocabulary.ts';
import { IcoArrowDown, IcoArrowUp, IcoEdit, IcoPlus, IcoTrash } from '@/shared/ui/icons.tsx';

// Vocabulary section in the admin Settings tab: styles and tags.
// Matches the Works tab language: monochrome SVG icons, quiet inactive-only label,
// circular trash button, and compact 38px buttons.
export default function VocabularySection({
  t,
  vocabularyApi,
}: {
  t: Texts;
  vocabularyApi: VocabularyState;
}) {
  const { entries, vocabularyError, vocabularyBusy } = vocabularyApi;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRu, setEditRu] = useState('');
  const [editEn, setEditEn] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [addingKind, setAddingKind] = useState<WorkAttributeKind | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [addRu, setAddRu] = useState('');
  const [addEn, setAddEn] = useState('');

  function startEdit(entry: WorkAttribute) {
    setEditingId(String(entry.id));
    setEditRu(entry.label_ru);
    setEditEn(entry.label_en);
    setEditActive(entry.is_active !== false);
    setConfirmDeleteId(null);
  }

  async function saveEdit(id: string) {
    if (!editRu.trim()) return;
    const ok = await vocabularyApi.updateEntry(id, {
      label_ru: editRu.trim(),
      label_en: editEn.trim() || editRu.trim(),
      is_active: editActive,
    });
    if (ok) setEditingId(null);
  }

  async function saveAdd() {
    if (!addingKind || !addRu.trim()) return;
    const ok = await vocabularyApi.addEntry(addingKind, addRu, addEn);
    if (ok) {
      setAddingKind(null);
      setAddRu('');
      setAddEn('');
    }
  }

  async function confirmDelete(id: string) {
    const ok = await vocabularyApi.deleteEntry(id);
    if (ok) setConfirmDeleteId(null);
  }

  const kinds: WorkAttributeKind[] = ['style', 'tag'];

  return (
    <div className="settingsBlock">
      <h3>{t.vocabularyTitle}</h3>
      <p className="settingsHint">{t.vocabularyHint}</p>
      {vocabularyApi.demo ? (
        <p className="settingsHint">{t.vocabularyDemo}</p>
      ) : (
        <>
          {vocabularyError && (
            <p className="settingsError">
              {entries.length ? t.vocabularySaveFailed : t.vocabularyLoadFailed}
            </p>
          )}
          {kinds.map((kind) => {
            const list = entries
              .filter((e) => e.kind === kind)
              .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
            return (
              <div className="vocabularyGroup" key={kind}>
                <div className="vocabularyGroupHead">
                  <h4 className="vocabularyKindTitle">
                    {kind === 'style' ? t.vocabularyStyles : t.vocabularyTags}
                  </h4>
                  {addingKind !== kind && (
                    <button
                      type="button"
                      className="vocabularyAddBtn"
                      onClick={() => {
                        setAddingKind(kind);
                        setAddRu('');
                        setAddEn('');
                      }}
                    >
                      <IcoPlus />
                      <span>{kind === 'style' ? t.vocabularyAddStyle : t.vocabularyAddTag}</span>
                    </button>
                  )}
                </div>
                {list.length === 0 ? (
                  <p className="settingsHint">{t.vocabularyEmpty}</p>
                ) : (
                  <div className="vocabularyList">
                    {list.map((entry, index) => {
                      const id = String(entry.id);
                      if (editingId === id) {
                        return (
                          <div className="vocabularyRow vocabularyRowEdit" key={id}>
                            <input
                              value={editRu}
                              onChange={(e) => setEditRu(e.target.value)}
                              placeholder={t.vocabularyLabelRu}
                            />
                            <input
                              value={editEn}
                              onChange={(e) => setEditEn(e.target.value)}
                              placeholder={t.vocabularyLabelEn}
                            />
                            <label className="vocabularyActiveLabel">
                              <input
                                type="checkbox"
                                checked={editActive}
                                onChange={(e) => setEditActive(e.target.checked)}
                              />
                              {t.vocabularyActive}
                            </label>
                            <div className="vocabularyEditBtns">
                              <button
                                type="button"
                                className="settingsSaveBtn"
                                disabled={vocabularyBusy || !editRu.trim()}
                                onClick={() => void saveEdit(id)}
                              >
                                {t.vocabularySave}
                              </button>
                              <button
                                type="button"
                                className="vocabularyCancelBtn"
                                onClick={() => setEditingId(null)}
                              >
                                {t.vocabularyCancel}
                              </button>
                            </div>
                          </div>
                        );
                      }
                      if (confirmDeleteId === id) {
                        return (
                          <div className="vocabularyRow vocabularyRowConfirm" key={id}>
                            <span className="vocabularyRowLabels">
                              <strong>{entry.label_ru}</strong>
                              {entry.label_en && entry.label_en !== entry.label_ru && (
                                <span className="vocabularyEn"> · {entry.label_en}</span>
                              )}
                            </span>
                            <span className="vocabularyDeleteConfirm">
                              {t.vocabularyDeleteWarn}
                            </span>
                            <div className="vocabularyEditBtns">
                              <button
                                type="button"
                                className="vocabularyConfirmBtn"
                                disabled={vocabularyBusy}
                                onClick={() => void confirmDelete(id)}
                              >
                                {t.vocabularyDeleteYes}
                              </button>
                              <button
                                type="button"
                                className="vocabularyCancelBtn"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                {t.vocabularyCancel}
                              </button>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div
                          className={
                            'vocabularyRow' +
                            (entry.is_active === false ? ' vocabularyRowInactive' : '')
                          }
                          key={id}
                          draggable
                          onDragStart={() => setDragId(id)}
                          onDragOver={(e) => {
                            e.preventDefault();
                          }}
                          onDrop={() => {
                            if (dragId) void vocabularyApi.dropEntry(dragId, id);
                            setDragId(null);
                          }}
                        >
                          <span
                            className="dragHandle"
                            title={t.vocabularyDragHint}
                            aria-label={t.vocabularyDragHint}
                          >
                            ⋮⋮
                          </span>
                          <span className="vocabularyRowLabels">
                            <strong>{entry.label_ru}</strong>
                            {entry.label_en && entry.label_en !== entry.label_ru && (
                              <span className="vocabularyEn"> · {entry.label_en}</span>
                            )}
                            {entry.is_active === false && (
                              <span className="vocabularyInactiveLabel">
                                {' · '}
                                {t.vocabularyInactive.toLowerCase()}
                              </span>
                            )}
                          </span>
                          <span className="adminRowBtns">
                            <span className="adminRowMoveBtns">
                              <button
                                type="button"
                                className="adminIconBtn"
                                aria-label={t.vocabularyMoveUp}
                                title={t.vocabularyMoveUp}
                                disabled={index === 0 || vocabularyBusy}
                                onClick={() => void vocabularyApi.moveEntry(id, -1)}
                              >
                                <IcoArrowUp />
                              </button>
                              <button
                                type="button"
                                className="adminIconBtn"
                                aria-label={t.vocabularyMoveDown}
                                title={t.vocabularyMoveDown}
                                disabled={index === list.length - 1 || vocabularyBusy}
                                onClick={() => void vocabularyApi.moveEntry(id, 1)}
                              >
                                <IcoArrowDown />
                              </button>
                            </span>
                            <span className="adminRowActionBtns">
                              <button
                                type="button"
                                className="adminEditBtn"
                                aria-label={t.edit}
                                title={t.edit}
                                onClick={() => startEdit(entry)}
                              >
                                <IcoEdit />
                                <span>{t.edit}</span>
                              </button>
                              <button
                                type="button"
                                className="adminIconBtn danger"
                                aria-label={t.delete}
                                title={t.delete}
                                onClick={() => setConfirmDeleteId(id)}
                              >
                                <IcoTrash />
                              </button>
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {addingKind === kind && (
                  <div className="vocabularyRow vocabularyRowEdit">
                    <input
                      value={addRu}
                      onChange={(e) => setAddRu(e.target.value)}
                      placeholder={t.vocabularyLabelRu}
                    />
                    <input
                      value={addEn}
                      onChange={(e) => setAddEn(e.target.value)}
                      placeholder={t.vocabularyLabelEn}
                    />
                    <div className="vocabularyEditBtns">
                      <button
                        type="button"
                        className="settingsSaveBtn"
                        disabled={vocabularyBusy || !addRu.trim()}
                        onClick={() => void saveAdd()}
                      >
                        {t.vocabularySave}
                      </button>
                      <button
                        type="button"
                        className="vocabularyCancelBtn"
                        onClick={() => setAddingKind(null)}
                      >
                        {t.vocabularyCancel}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
