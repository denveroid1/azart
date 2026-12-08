// Shared CORS headers for Supabase Edge Functions.
const BASE_ALLOWED_HEADERS = ['authorization', 'x-client-info', 'apikey', 'content-type'];

export function createCorsHeaders(
  allowedMethods: string,
  extraAllowedHeaders: string[] = [],
): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': [...BASE_ALLOWED_HEADERS, ...extraAllowedHeaders].join(', '),
    'Access-Control-Allow-Methods': allowedMethods,
  };
}
