import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildOrderMailto } from '@/features/admin/orders/mailto.ts';

test('buildOrderMailto: encodes the address, subject, and body', () => {
  assert.equal(
    buildOrderMailto('anna+order@example.com', 'Re: AZart', 'Hello & thank you'),
    'mailto:anna%2Border@example.com?subject=Re%3A%20AZart&body=Hello%20%26%20thank%20you',
  );
});

test('buildOrderMailto: rejects malformed or multi-recipient contact input', () => {
  for (const value of [
    '',
    'not-an-email',
    'anna@example.com?bcc=attacker@example.com',
    'anna@example.com,attacker@example.com',
    'anna@example.com\r\nBcc: attacker@example.com',
    'anna..name@example.com',
    'anna@-example.com',
    'anna@example',
  ]) {
    assert.equal(buildOrderMailto(value, 'Subject', 'Body'), null, value);
  }
});
