import { useState } from 'react';
// Картинка со спиннером на своём месте: пока грузится — бежевый блок со спиннером,
// потом плавное появление. Обёртка не ломает раскладку: .card img — descendant-селектор.
// src опциональный: в типе Work оба URL опциональные (thumb_url || image_url = string | undefined),
// поэтому без src рисуем пустую заглушку вместо падения typecheck.
// onError: если картинка не загрузилась — спиннер не крутится вечно, а показывается
// иконка ошибки; сам <img> остаётся в DOM, чтобы не схлопнулась геометрия (aspect-ratio).
// Состояние выводится из src (loadedSrc === src), а не сбрасывается эффектом:
// эффект сброса срабатывал и при первом монтировании, и если onLoad успевал
// сработать раньше (картинка из кеша), сброс оставлял спиннер навсегда.
// Priority — для Hero (loading=eager вместо lazy), остальным — lazy.
// fetchPriority не ставим: в React 18 это нестандартный проп и даст warning.
export default function LoadImg({ src, alt, priority }: { src?: string; alt: string; priority?: boolean }) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src) return <span className="imgLoadWrap" />;
  const loaded = loadedSrc === src;
  const failed = failedSrc === src;
  return (
    <span className="imgLoadWrap">
      {!loaded && !failed && (<span className="imgLoader"><span className="btnSpinner btnSpinnerDark" /></span>)}
      <img src={src} alt={alt} loading={priority ? 'eager' : 'lazy'} onLoad={() => setLoadedSrc(src)} onError={() => setFailedSrc(src)} className={loaded ? 'imgLoaded' : 'imgLoading'} aria-hidden={failed} />
      {failed && (<span className="imgLoadError" role="img" aria-label={alt}>🖼️</span>)}
    </span>
  );
}
