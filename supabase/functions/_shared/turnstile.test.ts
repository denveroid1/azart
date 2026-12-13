import { assertEquals } from 'jsr:@std/assert';
import { isValidTurnstileResponse } from './turnstile.ts';

const allowed = ['annazubar.com', 'www.annazubar.com'];
const validApex = { success: true, hostname: 'annazubar.com', action: 'order' };
const validWww = { success: true, hostname: 'WWW.ANNAZUBAR.COM', action: 'order' };
const failed = { success: false, hostname: 'annazubar.com', action: 'order' };
const wrongAction = { success: true, hostname: 'annazubar.com', action: 'login' };
const wrongHost = { success: true, hostname: 'evil.example', action: 'order' };
const missingAction = { success: true, hostname: 'annazubar.com' };

Deno.test('accepts a successful order token for the apex hostname', () => {
  assertEquals(isValidTurnstileResponse(validApex, 'order', allowed), true);
});

Deno.test('accepts the www hostname case-insensitively', () => {
  assertEquals(isValidTurnstileResponse(validWww, 'order', allowed), true);
});

Deno.test('rejects failed, wrong-action, and wrong-hostname responses', () => {
  assertEquals(isValidTurnstileResponse(failed, 'order', allowed), false);
  assertEquals(isValidTurnstileResponse(wrongAction, 'order', allowed), false);
  assertEquals(isValidTurnstileResponse(wrongHost, 'order', allowed), false);
});

Deno.test('rejects missing or malformed Siteverify fields', () => {
  assertEquals(isValidTurnstileResponse(null, 'order', allowed), false);
  assertEquals(isValidTurnstileResponse({}, 'order', allowed), false);
  assertEquals(isValidTurnstileResponse(missingAction, 'order', allowed), false);
});
