// Pure cleanup-storage-orphans helper: extract a file path in the paintings bucket from a URL.
// Extracted into a separate module for Deno tests (see path-from-url.test.ts).
// Returns null if no path can be extracted from the URL: such a URL must not
// block cleanup (otherwise a live file could be deleted as an "orphan").
export function pathFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = '/paintings/';
  const i = url.indexOf(marker);
  if (i < 0) return null;
  // A malformed % in a URL made decodeURIComponent throw URIError and stopped
  // the entire cleanup. The comment promised null for such URLs; that is now the behavior.
  let p: string;
  try {
    p = decodeURIComponent(
      url
        .slice(i + marker.length)
        .split('?')[0]
        .split('#')[0],
    );
  } catch {
    return null;
  }
  return p || null;
}
