// Compress photos before uploading to Storage; dimensions come from config.ts
// (IMAGE_FULL_MAX_SIDE_PX / IMAGE_THUMB_MAX_SIDE_PX) and are passed in as parameters.
// Extracted from App.tsx unchanged. No Node test: this requires DOM APIs
// (createImageBitmap, canvas), which are unavailable in Node, as are other
// browser helpers. Behavior: on any decode/render failure,
// return the original file rather than an error.
export async function compressImage(f: File, maxSide: number, quality: number): Promise<File> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(f);
  } catch {
    return f;
  }
  // Bmp.close() in finally releases the decoded bitmap
  // even on an early return (no ctx / no blob), preventing memory leaks with large photos.
  try {
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = bmp.width * scale;
    c.height = bmp.height * scale;
    const ctx = c.getContext('2d');
    if (!ctx) return f;
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', quality));
    if (!blob) return f;
    return new File([blob], f.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' });
  } finally {
    bmp.close();
  }
}
