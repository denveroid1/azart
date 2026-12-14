import { IMAGE_FULL_JPEG_QUALITY, IMAGE_FULL_MAX_SIDE_PX } from '@/shared/core/config.ts';

// Image helpers for the browser: compressImage shrinks supported raster photos to JPEG before
// uploading to Storage; blobToBase64Scaled prepares a photo for the AI description request.
// No Node test: both need DOM APIs (createImageBitmap, canvas).
const SUPPORTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function isSupportedImageFile(file: File): boolean {
  return SUPPORTED_IMAGE_TYPES.has(file.type.toLowerCase());
}

export async function compressImage(f: File, maxSide: number, quality: number): Promise<File> {
  if (!isSupportedImageFile(f)) {
    throw new Error('Unsupported image format. Use JPEG, PNG or WebP.');
  }
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(f);
  } catch {
    throw new Error('Could not decode the selected image. Please choose another file.');
  }
  try {
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * scale));
    c.height = Math.max(1, Math.round(bmp.height * scale));
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Could not process the selected image in this browser.');
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      c.toBlob(resolve, 'image/jpeg', quality),
    );
    if (!blob || blob.size === 0) {
      throw new Error('Image compression failed. Please try another image.');
    }
    return new File([blob], f.name.replace(/\.[^/.]+$/, '') + '.jpg', {
      type: 'image/jpeg',
      lastModified: f.lastModified,
    });
  } finally {
    bmp.close();
  }
}

// Resizes the photo so its longest side is IMAGE_FULL_MAX_SIDE_PX and encodes it as base64 JPEG:
// there is no need to send 5–10 MB phone photos to Gemini; this reduces traffic and speeds up responses.
export async function blobToBase64Scaled(blob: Blob): Promise<{ image: string; mimeType: string }> {
  const bmp = await createImageBitmap(blob);
  // Bmp.close() in finally + FileReader instead of a String.fromCharCode loop
  // (the loop created an intermediate string for every byte, which is slow for large photos).
  try {
    const maxSide = IMAGE_FULL_MAX_SIDE_PX;
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.drawImage(bmp, 0, 0, w, h);
    const out: Blob | null = await new Promise((res) =>
      canvas.toBlob(res, 'image/jpeg', IMAGE_FULL_JPEG_QUALITY),
    );
    if (!out) throw new Error('no blob');
    const dataUrl: string = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error ?? new Error('read failed'));
      r.readAsDataURL(out);
    });
    return { image: dataUrl.split(',', 2)[1] ?? '', mimeType: 'image/jpeg' };
  } finally {
    bmp.close();
  }
}
