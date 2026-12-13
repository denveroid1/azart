// Validate the fields returned by Cloudflare Turnstile Siteverify.
export function isValidTurnstileResponse(
  value: unknown,
  expectedAction: string,
  allowedHostnames: readonly string[],
): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const result = value as Record<string, unknown>;
  const hostname =
    typeof result.hostname === 'string'
      ? result.hostname.toLowerCase().replace(/\.$/, '')
      : '';
  return (
    result.success === true &&
    result.action === expectedAction &&
    allowedHostnames.some((allowed) => allowed.toLowerCase() === hostname)
  );
}
