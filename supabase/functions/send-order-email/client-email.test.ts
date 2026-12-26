import { assertEquals, assertMatch } from 'jsr:@std/assert';
import {
  buildClientConfirmationEmail,
  canSendClientAutoReply,
  escapeHtml,
  extractClientEmail,
} from './client-email.ts';

Deno.test('extractClientEmail: extracts normalized email from plain or mixed contact text', () => {
  assertEquals(extractClientEmail('Buyer@Example.COM'), 'buyer@example.com');
  assertEquals(
    extractClientEmail('Email: anna.z+art@gmail.com, +380991234567'),
    'anna.z+art@gmail.com',
  );
  assertEquals(extractClientEmail('Anna <Anna@Domain.co.uk>'), 'anna@domain.co.uk');
});

Deno.test(
  'extractClientEmail: returns null for phones, telegram handles and invalid addresses',
  () => {
    assertEquals(extractClientEmail('+380 99 123 45 67'), null);
    assertEquals(extractClientEmail('@annazubar'), null);
    assertEquals(extractClientEmail('user@localhost'), null);
    assertEquals(extractClientEmail('bad..dots@gmail.com'), null);
    assertEquals(extractClientEmail('.leading@gmail.com'), null);
    assertEquals(
      extractClientEmail('evil@example.com\r\nBcc:attacker@evil.com'),
      'evil@example.com',
    );
  },
);

Deno.test('canSendClientAutoReply: enforces verified domain for external buyers', () => {
  assertEquals(
    canSendClientAutoReply('AZart <onboarding@resend.dev>', 'buyer@example.com', 'anna@gmail.com'),
    false,
  );
  assertEquals(
    canSendClientAutoReply('AZart <onboarding@resend.dev>', 'Anna@Gmail.com', 'anna@gmail.com'),
    true,
  );
  assertEquals(
    canSendClientAutoReply('AZart <orders@annazubar.com>', 'buyer@example.com', 'anna@gmail.com'),
    true,
  );
  assertEquals(
    canSendClientAutoReply('AZart <orders@annazubar.com>', null, 'anna@gmail.com'),
    false,
  );
});

Deno.test('buildClientConfirmationEmail: escapes untrusted HTML and localizes RU/EN', () => {
  const ru = buildClientConfirmationEmail({
    name: '<script>alert(1)</script>',
    contact: 'buyer@example.com',
    workTitle: 'Закат & Море',
    budget: '200 €',
    message: 'Первая строка\nВторая <b>строка</b>',
    lang: 'ru',
  });
  assertEquals(ru.subject, 'AZart — заявка принята');
  assertMatch(ru.text, /Заявка принята|заявка принята/);
  assertMatch(ru.text, /Бюджет: 200 €/);
  assertEquals(ru.html.includes('<script>'), false);
  assertEquals(ru.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);
  assertEquals(ru.html.includes('Закат &amp; Море'), true);
  // Free-text message and raw contact are intentionally omitted to prevent spam relay abuse.
  assertEquals(ru.text.includes('Первая строка'), false);
  assertEquals(ru.html.includes('Первая строка'), false);
  assertEquals(ru.text.includes('buyer@example.com'), false);

  const en = buildClientConfirmationEmail({
    name: 'Kate',
    contact: 'kate@example.com',
    workTitle: '',
    budget: '',
    message: '',
    lang: 'en',
  });
  assertEquals(en.subject, 'AZart — request received');
  assertMatch(en.text, /Artwork: Custom artwork/);
  assertEquals(en.text.includes('Budget:'), false);
});

Deno.test('escapeHtml: escapes all HTML special characters', () => {
  assertEquals(escapeHtml(`&<>"'`), '&amp;&lt;&gt;&quot;&#39;');
});
