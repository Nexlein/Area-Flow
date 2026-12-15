// Tests of password hashing: Argon2id with OWASP parameters, a salt per hash, and a refused malformed hash.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword, verifyPassword } from '../src/accounts/passwords.ts';

test('a hash verifies its own password only', async () => {
  const hash = await hashPassword('correct horse battery');

  assert.equal(await verifyPassword('correct horse battery', hash), true);
  assert.equal(await verifyPassword('correct horse batterY', hash), false);
});

test('the hash names Argon2id and its OWASP parameters', async () => {
  assert.match(
    await hashPassword('pw'),
    /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[\w+/]{22}\$[\w+/]{43}$/,
  );
});

test('the same password hashes differently each time (a salt per hash)', async () => {
  assert.notEqual(await hashPassword('pw'), await hashPassword('pw'));
});

test('verification reads the parameters from the hash, so they can be raised later', async () => {
  const hash = await hashPassword('pw');

  assert.equal(await verifyPassword('pw', hash.replace('t=2', 't=1')), false);
});

for (const hash of [
  '',
  'plain',
  '$argon2i$v=19$m=19456,t=2,p=1$c2FsdA$dGFn',
  '$2b$10$bcrypthash',
]) {
  test(`a malformed hash never verifies: ${JSON.stringify(hash)}`, async () => {
    assert.equal(await verifyPassword('pw', hash), false);
  });
}
