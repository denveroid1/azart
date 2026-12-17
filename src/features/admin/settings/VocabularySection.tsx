import { useState } from 'react';
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { WorkAttribute, WorkAttributeKind } from '@/shared/core/types.ts';
import type { VocabularyState } from '@/data/vocabulary/useVocabulary.ts';

// Vocabulary section in the admin Settings tab: two lists, styles and tags.
// All local UI state (which row is being edited, delete confirmation, the add form)
// lives here; the data and the mutations live in useVocabulary.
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
              <div key={kind}>
                <h4 className="vocabularyKindTitle">
                  {kind === 'style' ? t.vocabularyStyles : t.vocabularyTags}
                </h4>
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
                            <button
                              className="btnDark"
                              disabled={vocabularyBusy || !editRu.trim()}
                              onClick={() => void saveEdit(id)}
                            >
                              {t.vocabularySave}
                            </button>
                            <button className="btnLight" onClick={() => setEditingId(null)}>
                              {t.vocabularyCancel}
                            </button>
                          </div>
                        );
                      }
                      if (confirmDeleteId === id) {
                        return (
                          <div className="vocabularyRow" key={id}>
                            <span className="vocabularyRowLabels">
                              <strong>{entry.label_ru}</strong>
                              {entry.label_en && entry.label_en !== entry.label_ru && (
                                <span> · {entry.label_en}</span>
                              )}
                            </span>
                            <span className="vocabularyDeleteConfirm">
                              {t.vocabularyDeleteWarn}
                            </span>
                            <button
                              className="btnDark"
                              disabled={vocabularyBusy}
                              onClick={() => void confirmDelete(id)}
                            >
                              {t.vocabularyDeleteYes}
                            </button>
                            <button className="btnLight" onClick={() => setConfirmDeleteId(null)}>
                              {t.vocabularyCancel}
                            </button>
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
                              <span> · {entry.label_en}</span>
                            )}
                          </span>
                          <span
                            className={
                              entry.is_active === false
                                ? 'adminOrderStatus read'
                                : 'adminOrderStatus active'
                            }
                          >
                            {entry.is_active === false ? t.vocabularyInactive : t.vocabularyActive}
                          </span>
                          <span className="adminRowBtns">
                            <button
                              aria-label={t.vocabularyMoveUp}
                              disabled={index === 0 || vocabularyBusy}
                              onClick={() => void vocabularyApi.moveEntry(id, -1)}
                            >
                              ↑
                            </button>
                            <button
                              aria-label={t.vocabularyMoveDown}
                              disabled={index === list.length - 1 || vocabularyBusy}
                              onClick={() => void vocabularyApi.moveEntry(id, 1)}
                            >
                              ↓
                            </button>
                            <button onClick={() => startEdit(entry)}>✏️ {t.edit}</button>
                            <button className="danger" onClick={() => setConfirmDeleteId(id)}>
                              🗑️ {t.delete}
                            </button>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {addingKind === kind ? (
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
                    <button
                      className="btnDark"
                      disabled={vocabularyBusy || !addRu.trim()}
                      onClick={() => void saveAdd()}
                    >
                      {t.vocabularySave}
                    </button>
                    <button className="btnLight" onClick={() => setAddingKind(null)}>
                      {t.vocabularyCancel}
                    </button>
                  </div>
                ) : (
                  <button
                    className="btnLight vocabularyAddBtn"
                    onClick={() => {
                      setAddingKind(kind);
                      setAddRu('');
                      setAddEn('');
                    }}
                  >
                    {kind === 'style' ? t.vocabularyAddStyle : t.vocabularyAddTag}
                  </button>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
