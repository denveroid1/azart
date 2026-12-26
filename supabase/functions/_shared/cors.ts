// Shared CORS headers for Supabase Edge Functions.
const BASE_ALLOWED_HEADERS = ['authorization', 'x-client-info', 'apikey', 'content-type'];
export const DEFAULT_ALLOWED_ORIGINS = [
  'https://annazubar.com',
  'https://www.annazubar.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

function normalizeOrigin(value: string): string {
  return value.trim().toLowerCase().replace(/\/+$/, '');
}

function readConfiguredOrigins(): string[] {
  try {
    const raw = Deno.env.get('ALLOWED_ORIGINS');
    if (raw && raw.trim()) {
      return raw.split(',').map(normalizeOrigin).filter(Boolean);
    }
  } catch {
    // Allow unit tests to run without --allow-env.
  }
  return DEFAULT_ALLOWED_ORIGINS;
}

export function resolveAllowedOrigin(
  requestOrigin?: string | null,
  allowedOrigins?: string[],
): string | null {
  if (!requestOrigin) return null;
  const candidate = normalizeOrigin(requestOrigin);
  const list = (allowedOrigins ?? readConfiguredOrigins()).map(normalizeOrigin);
  return list.includes(candidate) ? requestOrigin : null;
}

export function createCorsHeaders(
  allowedMethods: string,
  extraAllowedHeaders: string[] = [],
  requestOrigin?: string | null,
  allowedOrigins?: string[],
): Record<string, string> {
  const origin = resolveAllowedOrigin(requestOrigin, allowedOrigins);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': [...BASE_ALLOWED_HEADERS, ...extraAllowedHeaders].join(', '),
    'Access-Control-Allow-Methods': allowedMethods,
    Vary: 'Origin',
  };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}
