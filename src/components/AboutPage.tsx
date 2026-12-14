// About page: portrait, uniqueness, process steps, and video.
// Extracted from App.tsx (12.8). Video URL comes from settings (about_video_url),
// and App computes the embed URL using youtubeEmbedUrl.
import { T } from '@/shared/i18n/i18n.ts';
import type { Lang, PageId } from '@/shared/core/types.ts';

type AboutPageProps = {
  t: (typeof T)[Lang];
  aboutVideoEmbed: string | null | undefined;
  onGoTo: (p: PageId) => void;
};

export default function AboutPage({ t, aboutVideoEmbed, onGoTo }: AboutPageProps) {
  return (
    <section className="catPage aboutPage">
      <div className="catHead">
        <h1 className="catTitle">{t.about}</h1>
        <div className="catRule"></div>
        <p className="catSub">{t.heroBadge}</p>
      </div>
      <div className="aboutHero">
        <img
          className="aboutPortrait"
          alt="Anna Zubar"
          src="/about-anna.jpg"
          width={440}
          height={440}
        />
        <div className="aboutHeroText">
          <p className="aboutHeroBio">{t.aboutText}</p>
          <p className="aboutHeroBio">{t.aboutText2}</p>
          <p className="aboutHeroBio">{t.aboutText3}</p>
        </div>
      </div>
      <div className="aboutUnique">
        <h2>{t.aboutUniqueT}</h2>
        <p>{t.aboutUniqueD}</p>
      </div>
      <div className="aboutSteps">
        <h2>{t.aboutStepsTitle}</h2>
        <div className="aboutStepsGrid">
          <div className="aboutStep">
            <b>1</b>
            <h3>{t.aboutStep1T}</h3>
            <p>{t.aboutStep1D}</p>
          </div>
          <div className="aboutStep">
            <b>2</b>
            <h3>{t.aboutStep2T}</h3>
            <p>{t.aboutStep2D}</p>
          </div>
          <div className="aboutStep">
            <b>3</b>
            <h3>{t.aboutStep3T}</h3>
            <p>{t.aboutStep3D}</p>
          </div>
        </div>
      </div>
      {aboutVideoEmbed && (
        <div className="aboutVideo">
          <div className="aboutRandomHead">
            <h2>{t.aboutVideoT}</h2>
            <a
              className="btnLight aboutRandomBtn"
              href="https://www.youtube.com/@AnnaZubarart"
              target="_blank"
              rel="noreferrer"
            >
              {t.aboutVideoChannel}
            </a>
          </div>
          <div className="aboutVideoFrame">
            <iframe
              src={aboutVideoEmbed}
              title={t.aboutVideoT}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
          <p className="aboutRandomNote">{t.aboutVideoNote}</p>
        </div>
      )}
      <div className="aboutCtas">
        <button className="btnDark" onClick={() => onGoTo('paintings')}>
          {t.viewGallery} →
        </button>
        <button className="btnLight" onClick={() => onGoTo('order')}>
          {t.custom}
        </button>
      </div>
    </section>
  );
}
