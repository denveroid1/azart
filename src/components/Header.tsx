// Header: logo, navigation, language switcher, YouTube, and menu toggle.
// Extracted from App.tsx (12.8). Menu state remains in App (Escape in useDeepLink
// closes the menu before the detail card, as before); this component receives only flags and callbacks.
import { CATS, catName, T } from '../i18n.ts';
import type { Lang, PageId } from '../types.ts';

type HeaderProps = {
  t: (typeof T)[Lang];
  lang: Lang;
  page: PageId;
  menuOpen: boolean;
  onGoTo: (p: PageId) => void;
  onLang: (l: Lang) => void;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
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
}: HeaderProps) {
  return (
    <>
      <header>
        <div className="col headerInner">
          <div
            className="logoBlock"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onGoTo('home');
              }
            }}
            onClick={() => onGoTo('home')}
            title={t.home}
          >
            <div className="logo">
              <span className="az">AZ</span>
              <span className="art">art</span>
            </div>
            <div className="logoSub">
              <span className="logoName">ANNA ZUBAR</span>
              <span className="logoTag">Art works</span>
            </div>
          </div>
          <nav className={menuOpen ? 'open' : ''}>
            <button onClick={() => onGoTo('home')} className={page === 'home' ? 'active' : ''}>
              {t.home}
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
