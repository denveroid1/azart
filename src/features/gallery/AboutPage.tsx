// About page: portrait card, bio, process steps, and video split with CTAs.
// Extracted from App.tsx (12.8). Video URL comes from settings (about_video_url),
// and App computes the embed URL using youtubeEmbedUrl.
import { T } from '@/shared/i18n/i18n.ts';
import type { Lang, PageId } from '@/shared/core/types.ts';

const YOUTUBE_HANDLE = '@AnnaZubarart';
const YOUTUBE_URL = 'https://www.youtube.com/@AnnaZubarart';

function renderWithYouTubeHandle(text: string) {
  const idx = text.indexOf(YOUTUBE_HANDLE);
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <a className="inlineLink" href={YOUTUBE_URL} target="_blank" rel="noreferrer">
        {YOUTUBE_HANDLE}
      </a>
      {text.slice(idx + YOUTUBE_HANDLE.length)}
    </>
  );
}

type AboutPageProps = {
  t: (typeof T)[Lang];
  aboutVideoEmbed: string | null | undefined;
  onGoTo: (p: PageId) => void;
};

export default function AboutPage({ t, aboutVideoEmbed, onGoTo }: AboutPageProps) {
  const ctas = (
    <div className="aboutCtas">
      <button className="btnDark" onClick={() => onGoTo('catalog')}>
        {t.viewGallery} →
      </button>
      <button className="btnLight" onClick={() => onGoTo('order')}>
        {t.aboutOrderCta}
      </button>
    </div>
  );

  return (
    <section className="catPage aboutPage">
      <div className="catHead">
        <h1 className="catTitle">{t.about}</h1>
        <div className="catRule"></div>
        <p className="catSub">{t.heroBadge}</p>
      </div>
      <div className="aboutHero">
        <figure className="aboutPortraitCard">
          <img
            className="aboutPortrait"
            alt={t.aboutArtistName}
            src="/about-anna.jpg"
            width={800}
            height={800}
          />
          <figcaption className="aboutPortraitCap">
            <span className="aboutPortraitName">{t.aboutArtistName}</span>
            <span className="aboutPortraitRole">{t.aboutPhotoCap}</span>
          </figcaption>
        </figure>
        <div className="aboutHeroText">
          <p className="aboutHeroBio">{t.aboutText}</p>
          <p className="aboutHeroBio">{t.aboutText2}</p>
          <p className="aboutHeroBio">{renderWithYouTubeHandle(t.aboutText3)}</p>
        </div>
      </div>
      <div className="aboutSteps">
        <div className="aboutSectionHead">
          <h2>{t.aboutStepsTitle}</h2>
          <div className="catRule"></div>
        </div>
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
      {aboutVideoEmbed ? (
        <div className="aboutVideo">
          <div className="aboutVideoFrame">
            <iframe
              src={aboutVideoEmbed}
              title={t.aboutVideoT}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
          <div className="aboutVideoInfo">
            <h2>{t.aboutVideoT}</h2>
            <div className="catRule"></div>
            <p className="aboutVideoNote">{renderWithYouTubeHandle(t.aboutVideoNote)}</p>
            <a className="aboutVideoLink" href={YOUTUBE_URL} target="_blank" rel="noreferrer">
              {t.aboutVideoChannel}
            </a>
            {ctas}
          </div>
        </div>
      ) : (
        ctas
      )}
    </section>
  );
}
