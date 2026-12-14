// Tests of token sealing: what a database dump shows is ciphertext, and any changed byte is refused.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSealer, TamperedError } from '../src/subscriptions/sealing.ts';

const key = Buffer.alloc(32, 7);
const sealer = createSealer(key);
const TOKEN = 'test-access-token-not-a-real-one-0123456789';
const WHERE = 'user-1/github/access';

test('a sealed token opens back to itself and shows nothing of it', () => {
  const sealed = sealer.seal(TOKEN, WHERE);
  assert.equal(sealer.open(sealed, WHERE), TOKEN);
  assert.ok(!sealed.toString('latin1').includes(TOKEN.slice(4, 14)), 'no plaintext in the bytes');
  // A fresh IV each time: the same token never seals to the same bytes
  assert.notDeepEqual(sealer.seal(TOKEN, WHERE), sealed);
});

test('changing any single byte of a sealed token is detected and refused', () => {
  const sealed = sealer.seal(TOKEN, WHERE);
  for (let i = 0; i < sealed.length; i++) {
    const tampered = Buffer.from(sealed);
    tampered[i] = tampered[i]! ^ 0x01;
    assert.throws(() => sealer.open(tampered, WHERE), TamperedError, `byte ${i}`);
  }
});

test('a token moved to another user, Service or field is refused', () => {
  const sealed = sealer.seal(TOKEN, WHERE);
  for (const elsewhere of [
    'user-2/github/access',
    'user-1/gitlab/access',
    'user-1/github/refresh',
  ]) {
    assert.throws(() => sealer.open(sealed, elsewhere), TamperedError, elsewhere);
  }
});

test('a token sealed with another key, cut short or empty is refused', () => {
  const sealed = createSealer(Buffer.alloc(32, 8)).seal(TOKEN, WHERE);
  assert.throws(() => sealer.open(sealed, WHERE), TamperedError);
  assert.throws(() => sealer.open(sealer.seal(TOKEN, WHERE).subarray(0, 20), WHERE), TamperedError);
  assert.throws(() => sealer.open(new Uint8Array(), WHERE), TamperedError);
});

test('the error never repeats the token', () => {
  const sealed = sealer.seal(TOKEN, WHERE);
  sealed[sealed.length - 1] = sealed[sealed.length - 1]! ^ 0xff;
  assert.throws(
    () => sealer.open(sealed, WHERE),
    (error: Error) => !error.message.includes(TOKEN) && !error.message.includes(WHERE),
  );
});

test('a key that is not 32 bytes is refused at creation', () => {
  assert.throws(() => createSealer(Buffer.alloc(16)), /32-byte key/);
});
