// Compress supported raster photos to JPEG before uploading to Storage.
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
