// Bilingual Privacy Policy page (/privacy).
import { T } from '@/shared/i18n/i18n.ts';
import type { Lang, PageId } from '@/shared/core/types.ts';

type PrivacyPageProps = {
  t: (typeof T)[Lang];
  onGoTo: (p: PageId) => void;
  copyEmail: () => void;
  copiedEmail: boolean;
  copyEmailError?: string | null;
};

export default function PrivacyPage({
  t,
  onGoTo,
  copyEmail,
  copiedEmail,
  copyEmailError,
}: PrivacyPageProps) {
  const sections = [
    { title: t.privacySec1Title, body: t.privacySec1Body },
    { title: t.privacySec2Title, body: t.privacySec2Body },
    { title: t.privacySec3Title, body: t.privacySec3Body },
    { title: t.privacySec4Title, body: t.privacySec4Body },
    { title: t.privacySec5Title, body: t.privacySec5Body, hasContactActions: true },
  ];

  return (
    <section className="catPage privacyPage">
      <div className="catHead">
        <h1 className="catTitle">{t.privacyTitle}</h1>
        <div className="catRule"></div>
        <p className="catSub">{t.privacySubtitle}</p>
      </div>
      <div className="privacyCard">
        <div className="privacyMeta">{t.privacyUpdated}</div>
        <p className="privacyIntro">{t.privacyIntro}</p>
        <div className="privacySections">
          {sections.map((sec) => (
            <div key={sec.title} className="privacySection">
              <h2>{sec.title}</h2>
              <p>{sec.body}</p>
              {sec.hasContactActions && (
                <div className="privacyContactActions">
                  <button type="button" className="btnLight" onClick={copyEmail}>
                    {copiedEmail ? t.emailCopied : copyEmailError || '✉ ' + t.writeAnna}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="aboutCtas">
        <button className="btnDark" onClick={() => onGoTo('order')}>
          {t.privacyBackToOrder} →
        </button>
        <button className="btnLight" onClick={() => onGoTo('catalog')}>
          {t.viewGallery}
        </button>
      </div>
    </section>
  );
}
