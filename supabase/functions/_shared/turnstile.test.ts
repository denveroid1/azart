import { assertEquals } from 'jsr:@std/assert';
import { isValidTurnstileResponse } from './turnstile.ts';

const allowed = ['annazubar.com', 'www.annazubar.com'];

Deno.test('accepts a successful order token for the apex hostname', () => {
  assertEquals(
    isValidTurnstileResponse(
      { success: true, hostname: 'annazubar.com', action: 'order' },
      'order',
      allowed,
    ),
    true,
  );
});

Deno.test('accepts the www hostname case-insensitively', () => {
  assertEquals(
    isValidTurnstileResponse(
      { success: true, hostname: 'WWW.ANNAZUBAR.COM', action: 'order' },
      'order',
      allowed,
    ),
    true,
  );
});

Deno.test('rejects failed, wrong-action, and wrong-hostname responses', () => {
  assertEquals(
    isValidTurnstileResponse(
      { success: false, hostname: 'annazubar.com', action: 'order' },
      'order',
      allowed,
    ),
    false,
  );
  assertEquals(
    isValidTurnstileResponse(
      { success: true, hostname: 'annazubar.com', action: 'login' },
      'order',
      allowed,
    ),
    false,
  );
  assertEquals(
    isValidTurnstileResponse(
      { success: true, hostname: 'evil.example', action: 'order' },
      'order',
      allowed,
    ),
    false,
  );
});

Deno.test('rejects missing or malformed Siteverify fields', () => {
  assertEquals(isValidTurnstileResponse(null, 'order', allowed), false);
  assertEquals(isValidTurnstileResponse({}, 'order', allowed), false);
  assertEquals(
    isValidTurnstileResponse(
      { success: true, hostname: 'annazubar.com' },
      'order',
      allowed,
    ),
    false,
  );
});
