// Build a mailto URL only for a valid single email address.
// This prevents contact input from injecting additional mailto recipients or headers.
const LOCAL_PART_RE = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/i;
const DOMAIN_LABEL_RE = /^[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?$/i;

export function buildOrderMailto(contact: string, subject: string, body: string): string | null {
  const email = contact.trim();
  if (!email || email.length > 254 || /[\r\n]/.test(email)) return null;
  const at = email.lastIndexOf('@');
  if (at <= 0 || at !== email.indexOf('@')) return null;

  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (
    local.length > 64 ||
    !LOCAL_PART_RE.test(local) ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    domain.length > 253
  )
    return null;

  const labels = domain.split('.');
  if (
    labels.length < 2 ||
    labels.some((label) => !label || label.length > 63 || !DOMAIN_LABEL_RE.test(label)) ||
    !/^[A-Z]{2,}$/i.test(labels[labels.length - 1])
  )
    return null;

  const address = `${encodeURIComponent(local)}@${labels.join('.')}`;
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
