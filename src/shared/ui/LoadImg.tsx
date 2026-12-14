import { useState } from 'react';
// Image with an in-place spinner: while loading, show a beige block with a spinner,
// then fade the image in. The wrapper preserves layout: .card img is a descendant selector.
// src is optional: both URLs in Work are optional (thumb_url || image_url = string | undefined),
// so without src we render an empty placeholder instead of failing typecheck.
// onError: if the image fails to load, the spinner does not spin forever; an error
// icon is shown. The <img> remains in the DOM so the layout (aspect-ratio) does not collapse.
// State is derived from src (loadedSrc === src), rather than reset by an effect:
// the reset effect ran on initial mount and when onLoad fired first
// (for a cached image), leaving the spinner visible forever.
// Priority is for the hero (loading=eager instead of lazy); all others use lazy loading.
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
  const loaded = loadedSrc === src;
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
          🖼️
        </span>
      )}
    </span>
  );
}
