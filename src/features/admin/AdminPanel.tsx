import { useEffect, useState } from 'react';
import type { Lang } from '@/shared/core/types.ts';
import type { AuthState } from '@/features/admin/auth/useAuth.ts';
import type { WorksState } from '@/data/works/useWorks.ts';
import type { WorkEditorState } from '@/features/admin/works/useWorkEditor.ts';
import type { SiteSettingsState } from '@/data/settings/useSiteSettings.ts';
import type { VocabularyState } from '@/data/vocabulary/useVocabulary.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import { APP_VERSION } from '@/version.ts';
import Modal from '@/shared/ui/Modal.tsx';
import { IcoImage, IcoMail, IcoPlus, IcoSettings } from '@/shared/ui/icons.tsx';
import LoginForm from '@/features/admin/auth/LoginForm.tsx';
import WorksTab from '@/features/admin/works/WorksTab.tsx';
import OrdersTab from '@/features/admin/orders/OrdersTab.tsx';
import SettingsTab from '@/features/admin/settings/SettingsTab.tsx';
import './AdminPanel.css';

// AdminPanel: ONLY shell + local tab state.
// Sections live in WorksTab/OrdersTab/SettingsTab; login lives in LoginForm;
// business logic (save/delete/move/auth) lives in hooks and is passed in auth/worksApi groups.
// Delete confirmation — VISIBLE bar inside the tab, not native confirm().
// onLogout/onClose/onGoHome handle navigation from App (logout needs pageBeforeAdmin from App).
export interface AdminPanelProps {
  open: boolean;
  t: Texts;
  lang: Lang;
  auth: AuthState;
  worksApi: WorksState;
  editor: WorkEditorState;
  settingsApi: SiteSettingsState;
  vocabularyApi: VocabularyState;
  onLogout: () => void;
  onClose: () => void;
  onGoHome: () => void;
}
export default function AdminPanel({
  open,
  t,
  lang,
  auth,
  worksApi,
  editor,
  settingsApi,
  vocabularyApi,
  onLogout,
  onClose,
  onGoHome,
}: AdminPanelProps) {
  const { session, authLoading, adminCheckDone, isAdminUser, orders } = auth;
  const unreadOrders = orders.filter((o) => !o.is_read).length;
  const [adminSection, setAdminSection] = useState<'works' | 'orders' | 'settings'>('works');
  // Escape closes the panel only when neither an order detail nor a work form is open above it.
  // Order details handle Escape themselves and close first (OrdersTab); the work form
  // uses .formModal. Check DOM classes rather than another component's state: order-detail state belongs to OrdersTab.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('.coaModal')) return;
      if (document.querySelector('.formModal')) return;
      if (document.querySelector('.orderDetailModal')) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <Modal
      open={open}
      label={t.manage}
      boxClassName={session ? 'admin adminWide' : 'admin loginModal'}
    >
      {session && (
        <div className="adminHeadRow">
          <div className="adminHeadTitle">
            <h2>{t.manage}</h2>
            <span className="adminVersion">v{APP_VERSION}</span>
          </div>
          {adminCheckDone && isAdminUser && (
            <span className="adminUser">
              <span className="adminAvatar">{(session?.user?.email || 'A')[0].toUpperCase()}</span>
              <span className="adminUserEmail">{session?.user?.email}</span>
              <button className="adminLogoutBtn" onClick={onLogout}>
                {t.logout}
              </button>
            </span>
          )}
          <button className="closeBtn" aria-label={t.closeWindow} onClick={onClose}>
            ✕
          </button>
        </div>
      )}
      {authLoading || (session && !adminCheckDone) ? (
        <p>{t.checkingSession}</p>
      ) : !session ? (
        <LoginForm t={t} auth={auth} onGoHome={onGoHome} onClose={onClose} />
      ) : !isAdminUser ? (
        <>
          <p>{t.noAccess}</p>
          <button className="btnDark" onClick={onLogout}>
            {t.logout}
          </button>
        </>
      ) : (
        <>
          <div className="adminSectionTabs">
            <span
              className="adminSectionTabsGroup"
              role="tablist"
              aria-label={t.worksTab + ' / ' + t.orders + ' / ' + t.settingsTab}
            >
              <button
                onClick={() => setAdminSection('works')}
                className={adminSection === 'works' ? 'active' : ''}
                role="tab"
                aria-selected={adminSection === 'works'}
              >
                <span className="adminTabIcon" aria-hidden="true">
                  <IcoImage />
                </span>
                {t.worksTab}
                <span className="adminTabBadge">{worksApi.works.length}</span>
              </button>
              <button
                onClick={() => setAdminSection('orders')}
                className={adminSection === 'orders' ? 'active' : ''}
                role="tab"
                aria-selected={adminSection === 'orders'}
              >
                <span className="adminTabIcon" aria-hidden="true">
                  <IcoMail />
                </span>
                {t.orders}
                {unreadOrders > 0 && (
                  <span className="adminTabBadge adminTabBadgeUnread">{unreadOrders}</span>
                )}
              </button>
              <button
                onClick={() => setAdminSection('settings')}
                className={adminSection === 'settings' ? 'active' : ''}
                role="tab"
                aria-selected={adminSection === 'settings'}
              >
                <span className="adminTabIcon" aria-hidden="true">
                  <IcoSettings />
                </span>
                {t.settingsTab}
              </button>
            </span>
            {adminSection === 'works' && (
              <button className="btnDark adminAddBtn" onClick={editor.openAddForm}>
                <IcoPlus />
                <span>{t.addWork}</span>
              </button>
            )}
            {adminSection === 'orders' && (
              <button className="btnDark adminAddBtn" onClick={auth.loadOrders}>
                {t.refreshOrders}
              </button>
            )}
          </div>
          {adminSection === 'settings' && (
            <SettingsTab t={t} settingsApi={settingsApi} vocabularyApi={vocabularyApi} />
          )}
          {adminSection === 'works' && (
            <WorksTab
              t={t}
              lang={lang}
              currency={settingsApi.settings.currency}
              worksApi={worksApi}
              editor={editor}
            />
          )}
          {adminSection === 'orders' && <OrdersTab t={t} lang={lang} auth={auth} />}
        </>
      )}
    </Modal>
  );
}
