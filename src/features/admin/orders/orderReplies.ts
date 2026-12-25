import type { Lang, OrderRequest, OrderStatus } from '@/shared/core/types.ts';

export const REPLY_TEMPLATE_IDS = ['received', 'available', 'sold', 'custom', 'shipped'] as const;
export type ReplyTemplateId = (typeof REPLY_TEMPLATE_IDS)[number];

export function normalizeOrderStatus(raw?: string | null): OrderStatus {
  if (raw === 'replied' || raw === 'done') return raw;
  return 'new';
}

export function normalizeOrderLang(raw?: string | null, fallback: Lang = 'ru'): Lang {
  if (raw === 'en' || raw === 'ru') return raw;
  return fallback;
}

export function defaultReplyTemplate(
  order: Pick<OrderRequest, 'work_id' | 'work_title'>,
): ReplyTemplateId {
  return order.work_id || order.work_title?.trim() ? 'received' : 'custom';
}

export function buildOrderReply(
  order: Pick<OrderRequest, 'name' | 'work_title' | 'message'>,
  templateId: ReplyTemplateId,
  lang: Lang,
): { subject: string; body: string } {
  const name = (order.name || '').trim();
  const title = (order.work_title || '').trim();
  const isEn = lang === 'en';
  const workLabel = title || (isEn ? 'custom work' : 'индивидуальный заказ');
  const subject = `Re: AZart — ${workLabel}`;
  const greeting = isEn
    ? name
      ? `Hello ${name}!`
      : 'Hello!'
    : name
      ? `Здравствуйте, ${name}!`
      : 'Здравствуйте!';
  const signOff = isEn ? 'Best regards,\nAnna Zubar, AZart' : 'С уважением,\nАнна Зубарь, AZart';
  const quotedTitleRu = title ? `«${title}»` : 'эту работу';
  const quotedTitleEn = title ? `"${title}"` : 'this artwork';

  let text: string;
  if (isEn) {
    switch (templateId) {
      case 'available':
        text =
          `Thank you for your interest in ${quotedTitleEn}! It is currently available. ` +
          'Please share your city/country so I can send delivery options and payment details.';
        break;
      case 'sold':
        text =
          `Thank you for your interest in ${quotedTitleEn}. Unfortunately, it is already sold. ` +
          'I would be happy to create a similar piece or suggest available works from the gallery.';
        break;
      case 'custom':
        text =
          'Thank you for reaching out about a custom artwork! ' +
          'Could you share your preferred size, color palette, budget, and timeline?';
        break;
      case 'shipped':
        text =
          `Great news — ${quotedTitleEn} is ready and has been handed over for delivery. ` +
          'Tracking number: [tracking number].';
        break;
      default:
        text =
          `Thank you for your request regarding ${quotedTitleEn}. ` +
          'I received your message and will get back to you with details shortly.';
        break;
    }
  } else {
    switch (templateId) {
      case 'available':
        text =
          `Спасибо за интерес к работе ${quotedTitleRu}! Она сейчас в наличии. ` +
          'Напишите, пожалуйста, ваш город/страну, и я пришлю варианты доставки и детали оплаты.';
        break;
      case 'sold':
        text =
          `Спасибо за интерес к работе ${quotedTitleRu}. К сожалению, она уже продана. ` +
          'Буду рада создать похожую работу в этой гамме или подобрать свободные варианты.';
        break;
      case 'custom':
        text =
          'Спасибо за заявку на индивидуальную работу! ' +
          'Уточните, пожалуйста, желаемый размер, цветовую гамму, бюджет и сроки.';
        break;
      case 'shipped':
        text =
          `Отличные новости — работа ${quotedTitleRu} готова и передана в доставку. ` +
          'Трек-номер: [трек-номер].';
        break;
      default:
        text =
          `Спасибо за заявку на ${quotedTitleRu}. ` +
          'Я получила ваше сообщение и скоро вернусь с подробностями.';
        break;
    }
  }

  return { subject, body: `${greeting}\n\n${text}\n\n${signOff}` };
}
