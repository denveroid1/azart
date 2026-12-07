// Сжатие фото перед загрузкой в Storage: размеры — из config.ts
// (IMAGE_FULL_MAX_SIDE_PX / IMAGE_THUMB_MAX_SIDE_PX), сюда приходят параметрами.
// Вынесено из App.tsx как есть. Node-теста нет: нужны DOM API
// (createImageBitmap, canvas) — в node их нет, как и у остальных
// браузерных хелперов. Поведение: при любом сбое декодирования /
// отрисовки возвращается исходный файл, а не ошибка.
export async function compressImage(f: File, maxSide: number, quality: number): Promise<File> {
  let bmp: ImageBitmap; try { bmp = await createImageBitmap(f); } catch { return f; }
  // Bmp.close() в finally — декодированный битмап освобождается
  // даже при раннем return (нет ctx / нет blob), не течёт память на больших фото.
  try {
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = bmp.width * scale; c.height = bmp.height * scale;
    const ctx = c.getContext('2d');
    if(!ctx) return f;
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', quality));
    if(!blob) return f;
    return new File([blob], f.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' });
  } finally { bmp.close(); }
}
