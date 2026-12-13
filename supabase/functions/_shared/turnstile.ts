// Validate the fields returned by Cloudflare Turnstile Siteverify.
export function isValidTurnstileResponse(
  value: unknown,
  expectedAction: string,
  allowedHostnames: readonly string[],
): boolean {
  if (value === null || typeof value !== 'object') return false;
  const result = value as Record<string, unknown>;
  const hostname =
    typeof result.hostname === 'string' ? result.hostname.toLowerCase() : '';
  const normalizedHostname = hostname.endsWith('.')
    ? hostname.slice(0, -1)
    : hostname;
  return (
    result.success === true &&
    result.action === expectedAction &&
    allowedHostnames.some((allowed) => allowed.toLowerCase() === normalizedHostname)
  );
}
