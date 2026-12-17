// Header: logo, navigation, language switcher, YouTube, and menu toggle.
// Extracted from App.tsx (12.8). Menu state remains in App (Escape in useDeepLink
// closes the menu before the detail card, as before); this component receives only flags and callbacks.
import { CATS, catName, T } from '@/shared/i18n/i18n.ts';
import type { Lang, PageId } from '@/shared/core/types.ts';
import Logo from '@/shared/ui/Logo.tsx';
import { IcoHeart } from '@/shared/ui/icons.tsx';

type HeaderProps = {
  t: (typeof T)[Lang];
  lang: Lang;
  page: PageId;
  menuOpen: boolean;
  onGoTo: (p: PageId) => void;
  onLang: (l: Lang) => void;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  favoritesCount: number;
  onOpenFavorites: () => void;
};

export default function Header({
  t,
  lang,
  page,
  menuOpen,
  onGoTo,
  onLang,
  onToggleMenu,
  onCloseMenu,
  favoritesCount,
  onOpenFavorites,
}: HeaderProps) {
  return (
    <>
      <header>
        <div className="col headerInner">
          <Logo
            variant="full"
            subtitle={t.footerTagline}
            onClick={() => onGoTo('home')}
            title={t.home}
          />
          <nav className={menuOpen ? 'open' : ''}>
            <button onClick={() => onGoTo('home')} className={page === 'home' ? 'active' : ''}>
              {t.home}
            </button>
            <button
              onClick={() => onGoTo('catalog')}
              className={page === 'catalog' ? 'active' : ''}
            >
              {t.catalogNav}
            </button>
            {CATS.map((c) => (
              <button
                key={c.id}
                onClick={() => onGoTo(c.id)}
                className={page === c.id ? 'active' : ''}
              >
                {catName(c, lang)}
              </button>
            ))}
            <button onClick={() => onGoTo('about')} className={page === 'about' ? 'active' : ''}>
              {t.aboutNav}
            </button>
            <button onClick={() => onGoTo('order')} className={page === 'order' ? 'active' : ''}>
              {t.contacts}
            </button>
            <div className="navLang">
              <div className="langSwitch">
                <button
                  className={lang === 'en' ? 'active' : ''}
                  onClick={() => {
                    onLang('en');
                    onCloseMenu();
                  }}
                >
                  EN
                </button>
                <button
                  className={lang === 'ru' ? 'active' : ''}
                  onClick={() => {
                    onLang('ru');
                    onCloseMenu();
                  }}
                >
                  RU
                </button>
              </div>
            </div>
            <a
              className="navYt"
              href="https://www.youtube.com/@AnnaZubarart"
              target="_blank"
              rel="noreferrer"
              onClick={() => onCloseMenu()}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="2.5" y="5.5" width="19" height="13" rx="3.5" />
                <path d="M10.5 9.5l4.5 2.5-4.5 2.5z" fill="currentColor" stroke="none" />
              </svg>
              <span>YouTube</span>
            </a>
          </nav>
          <div className="headerRight">
            {favoritesCount > 0 && (
              <button
                type="button"
                className="favNavBtn"
                aria-label={t.favoritesAriaNav}
                title={t.favoritesTitle}
                onClick={onOpenFavorites}
              >
                <IcoHeart filled />
                <span>{favoritesCount}</span>
              </button>
            )}
            <div className="langSwitch">
              <button className={lang === 'en' ? 'active' : ''} onClick={() => onLang('en')}>
                EN
              </button>
              <button className={lang === 'ru' ? 'active' : ''} onClick={() => onLang('ru')}>
                RU
              </button>
            </div>
            <a
              className="ytBtn"
              href="https://www.youtube.com/@AnnaZubarart"
              target="_blank"
              rel="noreferrer"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="2.5" y="5.5" width="19" height="13" rx="3.5" />
                <path d="M10.5 9.5l4.5 2.5-4.5 2.5z" fill="currentColor" stroke="none" />
              </svg>
              <span>YouTube</span>
            </a>
            <button
              className={menuOpen ? 'burger open' : 'burger'}
              aria-label={t.menu}
              aria-expanded={menuOpen}
              onClick={onToggleMenu}
            >
              <span />
              <span />
              <span />
            </button>
          </div>
        </div>
      </header>
      {menuOpen && <div className="menuBackdrop" onClick={() => onCloseMenu()} />}
    </>
  );
}
