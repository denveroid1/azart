// Единственное место с unsafe-кастом в приложении.
// Граница Supabase: supabase-js возвращает untyped-данные (unknown),
// а наши типы — Work/WorkImage/OrderRequest. Каст неизбежен, но он
// должен быть ровно один, с именем, которое видно в поиске, —
// а не россыпь кастов по модулям. Приведения к any в коде нет вообще.
// Если каст понадобился в новом месте — сначала проверить, нельзя ли
// сузить через рантайм-проверку (Array.isArray / 'key' in obj).
export function unsafeCast<T>(value: unknown): T {
  return value as T;
}
