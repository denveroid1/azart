// Application composition (12.8): state lives in hooks, pages in components.
// useWorks — list/deletion/order; useWorkEditor — editor form;
// useSiteSettings — settings; useAuth — session/orders;
// useDeepLink — URL ↔ work detail; useOrderForm — order + Turnstile.
// This file handles only language, menu, derived lists, goTo, and rendering,
// plus two page-level concerns: <html lang>/document.title (pageTitle.ts) and the lazy
// admin area (AdminPanel + WorkFormModal are separate chunks, see the lazy() calls below).
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { Lang, PageId, WorkAttribute } from '@/shared/core/types.ts';
import { safeGetItem, safeSetItem } from '@/shared/lib/localStorage.ts';
import { LANG_STORAGE_KEY, LATEST_WORKS_COUNT } from '@/shared/core/config.ts';
import { APP_VERSION } from '@/version.ts';
import { T, CATS } from '@/shared/i18n/i18n.ts';
import { publicGallery, isSupabaseConfigured } from '@/data/supabase/publicClient.ts';
import { loadVocabulary } from '@/data/vocabulary/vocabulary.ts';
import { youtubeEmbedUrl } from '@/shared/lib/youtube.ts';
import { sortedByOrder } from '@/data/works/sort.ts';
import WorkDetailModal from '@/features/gallery/WorkDetailModal.tsx';
import FavoritesModal from '@/features/gallery/FavoritesModal.tsx';
import { useFavorites } from '@/data/favorites/useFavorites.ts';
import { IcoYT, IcoFB, IcoTG, IcoMail } from '@/shared/ui/icons.tsx';
import { pathFor, navigate } from '@/shared/routing/router.ts';
import { useWorks } from '@/data/works/useWorks.ts';
import { useWorkEditor } from '@/features/admin/works/useWorkEditor.ts';
import { useSiteSettings } from '@/data/settings/useSiteSettings.ts';
import { useAuth } from '@/features/admin/auth/useAuth.ts';
import { useDeepLink } from '@/useDeepLink.ts';
import { useOrderForm } from '@/features/orders/useOrderForm.ts';
import { useVocabulary } from '@/data/vocabulary/useVocabulary.ts';
import { pageTitle } from '@/shared/routing/pageTitle.ts';
import ChunkErrorBoundary from '@/shared/ui/ChunkErrorBoundary.tsx';
import Header from '@/shared/ui/Header.tsx';
import ToastHost from '@/shared/ui/ToastHost.tsx';
import Logo from '@/shared/ui/Logo.tsx';
import HomePage from '@/features/gallery/HomePage.tsx';
import GalleryPage from '@/features/gallery/GalleryPage.tsx';
import { attrFilterToQuery } from '@/features/gallery/galleryFilters.ts';
import AboutPage from '@/features/gallery/AboutPage.tsx';
import PrivacyPage from '@/features/gallery/PrivacyPage.tsx';
import OrderPage from '@/features/orders/OrderPage.tsx';

// The admin area (panel + work form + their CSS) is loaded only when /admin is first opened,
// so public visitors do not download it.
const AdminPanel = lazy(() => import('@/features/admin/AdminPanel.tsx'));
const WorkFormModal = lazy(() => import('@/features/admin/works/WorkFormModal.tsx'));

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    const v = safeGetItem(LANG_STORAGE_KEY);
    return v === 'ru' ? 'ru' : 'en';
  });
  const t = T[lang];
  const [menuOpen, setMenuOpen] = useState(false);
  const [publicVocabulary, setPublicVocabulary] = useState<WorkAttribute[]>([]);
  // One public vocabulary read is shared by the gallery filters and work detail card.
  // Reloaded after every vocabulary change in the admin (see onChanged below),
  // so deactivating a tag hides it from the filters without a page reload.
  const reloadPublicVocabulary = useCallback(() => {
    if (!publicGallery) return;
    void loadVocabulary(publicGallery).then((res) => {
      if (!res.error) setPublicVocabulary(res.entries);
    });
  }, []);
  useEffect(reloadPublicVocabulary, [reloadPublicVocabulary]);
  // A style/tag chip clicked in the work detail card: the GalleryPage
  // applies it (see its filterRequest effect). The nonce re-applies the
  // same chip twice, so clicking it also resets the other filters.
  const [galleryFilterRequest, setGalleryFilterRequest] = useState<{
    kind: 'style' | 'tag';
    key: string;
    nonce: number;
  } | null>(null);
  const clearGalleryFilterRequest = useCallback(() => setGalleryFilterRequest(null), []);
  const settingsApi = useSiteSettings();
  const worksApi = useWorks({ t, lang, onSettingsLoaded: settingsApi.applyLoaded });
  const editor = useWorkEditor({
    t,
    works: worksApi.works,
    imagesFailed: worksApi.imagesFailed,
    adminCat: worksApi.adminCat,
    onSaved: worksApi.load,
  });
  const { works } = worksApi;
  const deep = useDeepLink({ works, menuOpen, setMenuOpen });
  const auth = useAuth({
    t,
    adminOpen: deep.adminOpen,
    pageBeforeAdmin: deep.pageBeforeAdmin,
    idleTimeoutMinutes: Number(settingsApi.settings.session_idle_timeout_minutes),
  });
  // Reload works once the admin client is authenticated so hidden works appear.
  const reloadWorks = worksApi.load;
  useEffect(() => {
    if (auth.isAdminUser) void reloadWorks();
  }, [auth.isAdminUser, reloadWorks]);
  // The vocabulary is loaded once, when the admin area opens, and shared by
  // the Settings tab and the work form — so the picker never shows a stale list.
  const vocabularyApi = useVocabulary({
    enabled: deep.adminOpen && auth.isAdminUser,
    onChanged: () => {
      worksApi.load();
      reloadPublicVocabulary();
    },
  });
  const orderForm = useOrderForm({
    t,
    lang,
    currency: settingsApi.settings.currency,
    works,
    active: deep.page === 'order',
  });
  const { publicWorks } = deep;
  const favorites = useFavorites({ publicWorks, worksReady: worksApi.worksLoaded });
  // Mount the lazy admin once it has been opened and keep it mounted afterwards, so the panel
  // keeps its local state (selected tab) when it is closed and reopened.
  const [adminLoaded, setAdminLoaded] = useState(false);
  if (deep.adminOpen && !adminLoaded) setAdminLoaded(true);

  // <html lang> and the tab title follow the interface language and the current page/work.
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = pageTitle({ t, lang, page: deep.page, work: deep.selected });
  }, [t, lang, deep.page, deep.selected]);

  const setLangSave = (l: Lang) => {
    setLang(l);
    safeSetItem(LANG_STORAGE_KEY, l);
  };

  // Opening the admin panel does NOT scroll the site to the top — the panel overlays
  // the current page (previously goTo also called scrollTo(0,0) for /admin, jumping to the top).
  const goTo = (p: PageId | 'admin') => {
    if (p === 'admin') {
      const c = CATS.find((x) => x.id === deep.page);
      worksApi.setAdminCat(c ? c.id : 'paintings');
      navigate('/admin');
    } else {
      navigate(pathFor(p, false));
      window.scrollTo(0, 0);
    }
    setMenuOpen(false);
    orderForm.clearStatus();
  };

  // Style/tag link in the work detail card: close the card and go to the
  // gallery with only that filter, as ?style=... / ?tag=... in the URL.
  // Always replace: the work URL is swapped for the filtered gallery
  // URL, so Back returns to the page the card was opened from, not to
  // the card. On the home page the visitor goes to the work's category;
  // on a category page the filter applies where they already are; a card
  // opened from the catalog goes back to the catalog — the work URL
  // carries only the work's category, so the origin flag decides.
  const applyGalleryFilter = (req: { kind: 'style' | 'tag'; key: string }) => {
    const w = deep.selected;
    if (!w) return;
    deep.setSelected(null);
    setGalleryFilterRequest({ ...req, nonce: Date.now() });
    const target = deep.openedFromCatalog
      ? 'catalog'
      : CATS.some((c) => c.id === deep.page)
        ? deep.page
        : w.category;
    navigate(pathFor(target, false) + attrFilterToQuery(req), { replace: true });
    window.scrollTo(0, 0);
  };

  const filtered =
    deep.page === 'home' || deep.page === 'catalog'
      ? publicWorks
      : publicWorks.filter((w) => w.category === deep.page);
  // Always use sortedByOrder: publicWorks comes from the database unsorted,
  // so aboutWork could pick an arbitrary publicWorks[0] (while heroWork was sorted).
  const sortedPublic = useMemo(() => sortedByOrder(publicWorks), [publicWorks]);
  const heroWork = sortedPublic.find((w) => w.is_on_main_page) ?? sortedPublic[0];
  const heroWorkId = heroWork?.id;
  // "Latest works": follow the global catalog order (new works append to the top via
  // max sort_order + step), excluding the hero work so it never appears twice on Home.
  const latestWorks = useMemo(
    () => sortedPublic.filter((w) => w.id !== heroWorkId).slice(0, LATEST_WORKS_COUNT),
    [sortedPublic, heroWorkId],
  );
  const aboutVideoEmbed = youtubeEmbedUrl(settingsApi.settings.about_video_url);

  return (
    <>
      <Header
        t={t}
        lang={lang}
        page={deep.page}
        menuOpen={menuOpen}
        onGoTo={goTo}
        onLang={setLangSave}
        onToggleMenu={() => setMenuOpen((o) => !o)}
        onCloseMenu={() => setMenuOpen(false)}
        favoritesCount={favorites.favoriteWorks.length}
        onOpenFavorites={() => {
          setMenuOpen(false);
          favorites.openFavorites();
        }}
      />
      <div className={deep.page === 'home' ? 'pageWrap pageWrapHome' : 'col pageWrap'}>
        {(!isSupabaseConfigured ||
          worksApi.loadError ||
          (worksApi.imagesFailed && deep.adminOpen && auth.isAdminUser) ||
          (settingsApi.settingsLoadError && deep.adminOpen && auth.isAdminUser)) && (
          <div className={deep.page === 'home' ? 'col' : undefined}>
            {!isSupabaseConfigured && <p className="warn">{t.demoWarn}</p>}
            {worksApi.loadError && (
              <p className="warn">
                {t.loadFailed}
                {worksApi.loadError}
                {t.loadFailedNote}
              </p>
            )}
            {worksApi.imagesFailed && deep.adminOpen && auth.isAdminUser && (
              <p className="warn">{t.imagesLoadFailed}</p>
            )}
            {settingsApi.settingsLoadError && deep.adminOpen && auth.isAdminUser && (
              <p className="warn">
                {t.settingsLoadFailed}
                {settingsApi.settingsLoadError}
              </p>
            )}
          </div>
        )}
        {deep.page === 'home' && (
          <HomePage
            t={t}
            lang={lang}
            publicWorks={publicWorks}
            latestWorks={latestWorks}
            heroWork={heroWork}
            entries={publicVocabulary}
            onGoTo={goTo}
            onOpenWork={deep.openWork}
            isFavorite={favorites.isFavorite}
            onToggleFavorite={favorites.toggleFavorite}
          />
        )}
        {(deep.page === 'catalog' ||
          deep.page === 'paintings' ||
          deep.page === 'stones' ||
          deep.page === 'art-objects') && (
          <GalleryPage
            t={t}
            lang={lang}
            currency={settingsApi.settings.currency}
            pageSize={Number(settingsApi.settings.gallery_page_size)}
            page={deep.page}
            filtered={filtered}
            onGoTo={goTo}
            onOpenWork={deep.openWork}
            filterRequest={galleryFilterRequest}
            onFilterRequestApplied={clearGalleryFilterRequest}
            entries={publicVocabulary}
            isFavorite={favorites.isFavorite}
            onToggleFavorite={favorites.toggleFavorite}
          />
        )}
        {deep.page === 'about' && (
          <AboutPage t={t} aboutVideoEmbed={aboutVideoEmbed} onGoTo={goTo} />
        )}
        {deep.page === 'order' && (
          <OrderPage
            t={t}
            lang={lang}
            currency={settingsApi.settings.currency}
            publicWorks={publicWorks}
            favoriteIds={favorites.favoriteIds}
            order={orderForm.order}
            setOrder={orderForm.setOrder}
            orderStatus={orderForm.orderStatus}
            orderSending={orderForm.orderSending}
            orderSent={orderForm.orderSent}
            setOrderSent={orderForm.setOrderSent}
            turnstileBoxRef={orderForm.turnstileBoxRef}
            turnstileToken={orderForm.turnstileToken}
            turnstileFailed={orderForm.turnstileFailed}
            submitOrder={orderForm.submitOrder}
            copyEmail={orderForm.copyEmail}
            copiedEmail={orderForm.copiedEmail}
            copyEmailError={orderForm.copyEmailError}
            onOpenPrivacy={() => goTo('privacy')}
          />
        )}
        {deep.page === 'privacy' && (
          <PrivacyPage
            t={t}
            onGoTo={goTo}
            copyEmail={orderForm.copyEmail}
            copiedEmail={orderForm.copiedEmail}
            copyEmailError={orderForm.copyEmailError}
          />
        )}
        <WorkDetailModal
          work={deep.selected}
          publicWorks={publicWorks}
          t={t}
          lang={lang}
          currency={settingsApi.settings.currency}
          index={deep.selectedIdx}
          total={deep.selectedCatWorks.length}
          onPrev={() => deep.goSelected(-1)}
          onNext={() => deep.goSelected(1)}
          onClose={() => deep.closeSelected()}
          onWant={(w) => {
            deep.setSelected(null);
            orderForm.openOrder(w);
          }}
          onOrderSimilar={(w) => {
            deep.setSelected(null);
            orderForm.openOrder(w, { similar: true });
          }}
          onSelectWork={(w) => deep.openWork(w, { replace: true })}
          onApplyFilter={applyGalleryFilter}
          entries={publicVocabulary}
          isFavorite={favorites.isFavorite}
          onToggleFavorite={favorites.toggleFavorite}
        />
        <FavoritesModal
          open={favorites.favoritesOpen}
          works={favorites.displayedWorks}
          isViewingShared={favorites.isViewingShared}
          t={t}
          lang={lang}
          currency={settingsApi.settings.currency}
          onClose={favorites.closeFavorites}
          onOpenWork={(w) => deep.openWork(w)}
          onRemove={favorites.toggleFavorite}
          onClear={favorites.clearFavorites}
          onSaveShared={favorites.saveSharedToFavorites}
          onDiscuss={(selectedFavs) => orderForm.openOrder(undefined, { favorites: selectedFavs })}
        />
        {adminLoaded && (
          <ChunkErrorBoundary message={t.adminLoadFailed}>
            <Suspense fallback={null}>
              <AdminPanel
                open={deep.adminOpen}
                t={t}
                lang={lang}
                auth={auth}
                worksApi={worksApi}
                editor={editor}
                settingsApi={settingsApi}
                vocabularyApi={vocabularyApi}
                onLogout={() => auth.adminLogout(deep.pageBeforeAdmin)}
                onClose={() => navigate(pathFor(deep.pageBeforeAdmin, false))}
                onGoHome={() => goTo('home')}
              />
              <WorkFormModal
                open={deep.adminOpen && auth.isAdminUser && editor.showForm}
                t={t}
                lang={lang}
                currency={settingsApi.settings.currency}
                editing={editor.editing}
                allWorks={worksApi.works}
                form={editor.form}
                setForm={editor.setForm}
                draftPhotos={editor.draftPhotos}
                onAddFiles={editor.addFiles}
                onMovePhoto={editor.movePhoto}
                onMovePhotoByUid={editor.movePhotoByUid}
                onRemovePhoto={editor.removePhoto}
                onTogglePhotoRoom={editor.togglePhotoRoom}
                hasChanges={editor.hasChanges}
                uploading={editor.uploading}
                msg={editor.msg}
                vocabulary={vocabularyApi}
                onSubmit={editor.handleUpload}
                onClose={editor.closeForm}
              />
            </Suspense>
          </ChunkErrorBoundary>
        )}
      </div>
      <footer className="siteFooter">
        <div className="col footerInner">
          <div className="footerBrand">
            <Logo variant="compact" onClick={() => goTo('home')} title={t.home} />
            <div className="footerTagline">{t.footerTagline}</div>
          </div>
          <div className="footerLinks">
            <a href="https://www.youtube.com/@AnnaZubarart" target="_blank" rel="noreferrer">
              <IcoYT />
              <span>YouTube</span>
            </a>
            <a href="https://www.facebook.com/AnnaZubarart/" target="_blank" rel="noreferrer">
              <IcoFB />
              <span>Facebook</span>
            </a>
            <a href="https://t.me/AZart_painting" target="_blank" rel="noreferrer">
              <IcoTG />
              <span>Telegram</span>
            </a>
            <button className="quiet writeAnnaBtn" onClick={() => goTo('order')}>
              <IcoMail />
              <span>{t.writeAnnaLink}</span>
            </button>
          </div>
          <div className="footerRight">
            <div>© {new Date().getFullYear()} AZart</div>
            <div>
              <a
                href="/privacy"
                className="manageLink footerPrivacyLink"
                onClick={(e) => {
                  e.preventDefault();
                  goTo('privacy');
                }}
              >
                {t.privacyLink}
              </a>
            </div>
            <button className="quiet manageLink" onClick={() => goTo('admin')}>
              {auth.session ? `${t.manage} (v${APP_VERSION})` : t.manage}
            </button>
          </div>
        </div>
      </footer>
      <ToastHost closeLabel={t.closeWindow} />
    </>
  );
}
