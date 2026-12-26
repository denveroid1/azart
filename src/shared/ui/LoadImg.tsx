import { useState } from 'react';
import { IcoImageOff } from '@/shared/ui/icons.tsx';

// Image with an in-place spinner for lazy images: while loading, show a beige block with a spinner,
// then fade the image in. Priority images (hero LCP) render immediately with no hidden state or spinner.
// src is optional: both URLs in Work are optional (thumb_url || image_url = string | undefined),
// so without src we render an empty placeholder instead of failing typecheck.
// onError: if the image fails to load, the spinner does not spin forever; an error
// icon is shown. The <img> remains in the DOM so the layout (aspect-ratio) does not collapse.
// State is derived from src (loadedSrc === src), rather than reset by an effect.
// Do not set fetchPriority: in React 18 it is a non-standard prop and triggers a warning.
export default function LoadImg({
  src,
  alt,
  priority,
}: {
  src?: string;
  alt: string;
  priority?: boolean;
}) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src) return <span className="imgLoadWrap" />;
  const loaded = loadedSrc === src || Boolean(priority);
  const failed = failedSrc === src;
  return (
    <span className="imgLoadWrap">
      {!loaded && !failed && (
        <span className="imgLoader">
          <span className="btnSpinner btnSpinnerDark" />
        </span>
      )}
      <img
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        onLoad={() => setLoadedSrc(src)}
        onError={() => setFailedSrc(src)}
        className={loaded ? 'imgLoaded' : 'imgLoading'}
        aria-hidden={failed}
      />
      {failed && (
        <span className="imgLoadError" role="img" aria-label={alt}>
          <IcoImageOff />
        </span>
      )}
    </span>
  );
}
