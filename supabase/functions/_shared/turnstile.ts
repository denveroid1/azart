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

  let normalizedHostname = hostname;
  if (normalizedHostname.endsWith('.')) {
    normalizedHostname = normalizedHostname.slice(0, -1);
  }

  const hostnameAllowed = allowedHostnames.some(
    (allowed) => allowed.toLowerCase() === normalizedHostname,
  );

  return (
    result.success === true &&
    result.action === expectedAction &&
    hostnameAllowed
  );
}
