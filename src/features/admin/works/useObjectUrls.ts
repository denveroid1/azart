// Object URLs for previewing the chosen files. A new list creates new URLs; the previous ones
// are revoked when the list changes and on unmount, so the browser can free the memory.
// Extracted from WorkFormModal (12.11.3).
import { useEffect, useMemo } from 'react';

export function useObjectUrls(files: File[]): string[] {
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(
    () => () => {
      for (const u of urls) URL.revokeObjectURL(u);
    },
    [urls],
  );
  return urls;
}
