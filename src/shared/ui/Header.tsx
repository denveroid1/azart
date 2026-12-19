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
          </nav>
          <div className="headerRight">
            <button
              type="button"
              className={favoritesCount > 0 ? 'favNavBtn' : 'favNavBtn favNavBtn--empty'}
              aria-label={t.favoritesAriaNav}
              aria-hidden={favoritesCount === 0}
              tabIndex={favoritesCount > 0 ? 0 : -1}
              title={favoritesCount > 0 ? t.favoritesTitle : undefined}
              onClick={onOpenFavorites}
            >
              <IcoHeart filled />
              <span>{favoritesCount > 0 ? favoritesCount : 0}</span>
            </button>
            <div className="langSwitch">
              <button className={lang === 'en' ? 'active' : ''} onClick={() => onLang('en')}>
                EN
              </button>
              <button className={lang === 'ru' ? 'active' : ''} onClick={() => onLang('ru')}>
                RU
              </button>
            </div>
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
