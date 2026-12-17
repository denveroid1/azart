export interface ClientConfirmationInput {
  name: string;
  contact: string;
  workTitle: string;
  budget: string;
  message: string;
  lang: 'ru' | 'en';
}

const LOCAL_PART_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const LABEL_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
const TLD_RE = /^[A-Za-z]{2,63}$/;
const CANDIDATE_RE = /([^\s<>,();:"'[\]]+@[^\s<>,();:"'[\]]+)/g;

// Extracts the first valid email address from a free-text contact string ("email or phone"),
// returning null for phone numbers, Telegram handles (@user), or malformed addresses.
export function extractClientEmail(contact: string): string | null {
  if (!contact) return null;
  for (const match of contact.matchAll(CANDIDATE_RE)) {
    const candidate = match[1].replace(/[.,:;!?]+$/, '');
    if (candidate.length > 254) continue;
    const at = candidate.indexOf('@');
    if (at <= 0 || at !== candidate.lastIndexOf('@')) continue;

    const local = candidate.slice(0, at);
    const domain = candidate.slice(at + 1);
    if (local.length > 64 || domain.length > 253) continue;
    if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) continue;
    if (!LOCAL_PART_RE.test(local)) continue;

    const labels = domain.split('.');
    if (labels.length < 2) continue;
    if (!labels.every((label) => LABEL_RE.test(label))) continue;
    if (!TLD_RE.test(labels[labels.length - 1])) continue;

    return `${local.toLowerCase()}@${domain.toLowerCase()}`;
  }
  return null;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isCustomSenderDomain(fromAddress: string): boolean {
  return !fromAddress.toLowerCase().includes('onboarding@resend.dev');
}

// Resend's onboarding@resend.dev sender can only deliver to the Resend account owner's email.
// External buyer addresses require a verified domain configured via RESEND_FROM.
export function canSendClientAutoReply(
  fromAddress: string,
  clientEmail: string | null,
  adminEmail: string,
): clientEmail is string {
  if (!clientEmail) return false;
  if (isCustomSenderDomain(fromAddress)) return true;
  return clientEmail.trim().toLowerCase() === adminEmail.trim().toLowerCase();
}

export function buildClientConfirmationEmail(input: ClientConfirmationInput): {
  subject: string;
  text: string;
  html: string;
} {
  const isEn = input.lang === 'en';
  const name = input.name.trim() || (isEn ? 'friend' : 'гость');
  const workLabel = input.workTitle.trim() || (isEn ? 'Custom artwork' : 'Заказная работа');
  const budget = input.budget.trim();
  const message = input.message.trim();
  const contact = input.contact.trim();

  const subject = isEn ? 'AZart — request received' : 'AZart — заявка принята';
  const greeting = isEn ? `Hello, ${name}!` : `Здравствуйте, ${name}!`;
  const lead = isEn
    ? 'Thank you for your interest in AZart. Your request has been received — Anna will review it and get back to you shortly.'
    : 'Спасибо за интерес к работам AZart. Ваша заявка принята — Анна рассмотрит её и свяжется с вами в ближайшее время.';
  const detailsHeading = isEn ? 'Request details' : 'Детали заявки';
  const workHeading = isEn ? 'Artwork' : 'Работа';
  const budgetHeading = isEn ? 'Budget' : 'Бюджет';
  const contactHeading = isEn ? 'Contact' : 'Контакт';
  const messageHeading = isEn ? 'Message' : 'Комментарий';
  const replyNote = isEn
    ? 'If you want to add anything, just reply to this email.'
    : 'Если захотите что-то добавить, просто ответьте на это письмо.';

  const textLines = [
    greeting,
    '',
    lead,
    '',
    `${detailsHeading}:`,
    `${workHeading}: ${workLabel}`,
    ...(budget ? [`${budgetHeading}: ${budget}`] : []),
    `${contactHeading}: ${contact}`,
    ...(message ? [`${messageHeading}: ${message}`] : []),
    '',
    replyNote,
    'https://annazubar.com',
  ];

  const rows: Array<[string, string, boolean]> = [
    [workHeading, workLabel, false],
    ...(budget ? ([[budgetHeading, budget, false]] as Array<[string, string, boolean]>) : []),
    [contactHeading, contact, false],
    ...(message ? ([[messageHeading, message, true]] as Array<[string, string, boolean]>) : []),
  ];

  const htmlRows = rows
    .map(([label, value, multiline]) => {
      const safeVal = multiline ? escapeHtml(value).replace(/\r?\n/g, '<br />') : escapeHtml(value);
      return `<tr><td style="padding:8px 12px 8px 0;color:#666666;font-size:13px;vertical-align:top;white-space:nowrap;">${escapeHtml(label)}</td><td style="padding:8px 0;color:#1e2a3a;font-size:14px;line-height:1.5;">${safeVal}</td></tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="${isEn ? 'en' : 'ru'}">
<body style="margin:0;padding:24px 12px;background:#faf6ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e2a3a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e8ddd0;border-radius:16px;padding:28px 28px 24px;">
    <div style="font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#e62e1b;margin-bottom:10px;">AZart</div>
    <h1 style="margin:0 0 12px;font-size:22px;line-height:1.25;color:#1e2f56;">${escapeHtml(greeting)}</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#2a3442;">${escapeHtml(lead)}</p>
    <div style="background:#faf6ef;border:1px solid #e8ddd0;border-radius:12px;padding:14px 18px;margin-bottom:18px;">
      <div style="font-size:13px;font-weight:700;color:#1e2f56;margin-bottom:6px;">${escapeHtml(detailsHeading)}</div>
      <table style="width:100%;border-collapse:collapse;">${htmlRows}</table>
    </div>
    <p style="margin:0 0 14px;font-size:13px;line-height:1.5;color:#666666;">${escapeHtml(replyNote)}</p>
    <a href="https://annazubar.com" style="display:inline-block;font-size:13px;font-weight:600;color:#1e2f56;text-decoration:none;">annazubar.com →</a>
  </div>
</body>
</html>`;

  return {
    subject,
    text: textLines.join('\n'),
    html,
  };
}
