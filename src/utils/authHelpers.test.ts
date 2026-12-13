import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractLoginDisplay,
  formatAppErrorMessage,
  hashDemoPassword,
  mapFirebaseAuthError,
  normalizeLoginToEmail,
  validateCredentialInput,
  validateDisplayName,
  verifyDemoPassword,
} from './authHelpers.ts';

test('normalizeLoginToEmail converts short login to synthetic Becall email and keeps full emails', () => {
  assert.equal(normalizeLoginToEmail('Sardor'), 'sardor@login.becall.uz');
  assert.equal(normalizeLoginToEmail('  ali_01  '), 'ali_01@login.becall.uz');
  assert.equal(normalizeLoginToEmail('User@Example.com'), 'user@example.com');
  assert.throws(() => normalizeLoginToEmail('ab'), /3 tadan 40 tagacha/);
  assert.throws(() => normalizeLoginToEmail('bad login!'), /lotin harflari/);
});

test('extractLoginDisplay strips synthetic domain for clean display', () => {
  assert.equal(extractLoginDisplay('sardor@login.becall.uz'), 'sardor');
  assert.equal(extractLoginDisplay('sardor@login.becall.uz', 'sardor_1'), 'sardor_1');
  assert.equal(extractLoginDisplay('aknazarovmarat5@gmail.com'), 'aknazarovmarat5@gmail.com');
});

test('validateCredentialInput checks name, login, password length, and role', () => {
  const ok = validateCredentialInput({
    displayName: 'Sardor Sobirov',
    login: 'sardor1',
    password: 'secret123',
    role: 'operator',
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.normalizedEmail, 'sardor1@login.becall.uz');
    assert.equal(ok.loginName, 'sardor1');
  }

  const badPass = validateCredentialInput({
    displayName: 'Sardor',
    login: 'sardor1',
    password: '123',
    role: 'operator',
  });
  assert.equal(badPass.valid, false);
});

test('validateDisplayName trims valid names and rejects empty or oversized names', () => {
  const valid = validateDisplayName('  Sardor Sobirov  ');
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.name, 'Sardor Sobirov');
  }

  assert.equal(validateDisplayName('A').valid, false);
  assert.equal(validateDisplayName(' ').valid, false);
  assert.equal(validateDisplayName('x'.repeat(121)).valid, false);
});

test('mapFirebaseAuthError translates auth error codes to clear Uzbek guidance', () => {
  assert.match(
    mapFirebaseAuthError(new Error('Firebase: Error (auth/operation-not-allowed).')),
    /Email\/Password/,
  );
  assert.match(
    mapFirebaseAuthError(new Error('Firebase: Error (auth/invalid-credential).')),
    /Login yoki parol noto‘g‘ri/,
  );
});

test('hashDemoPassword and verifyDemoPassword hash with salt and verify accurately', async () => {
  const hash = await hashDemoPassword('becall2026');
  assert.ok(hash.includes(':'));
  assert.equal(await verifyDemoPassword('becall2026', hash), true);
  assert.equal(await verifyDemoPassword('wrongpass', hash), false);
});

test('formatAppErrorMessage converts raw FirestoreErrorInfo JSON into clean Uzbek messages', () => {
  const jsonErr = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'write',
      path: 'orders',
      authInfo: { userId: 'u1' },
    }),
  );
  assert.match(formatAppErrorMessage(jsonErr), /Ruxsat yetarli emas/);
  assert.doesNotMatch(formatAppErrorMessage(jsonErr), /authInfo/);

  assert.match(
    formatAppErrorMessage(new Error('Quota exceeded for free daily read units')),
    /Kunlik baza limiti/,
  );
  assert.match(
    formatAppErrorMessage(new Error('Failed to get document because the client is offline.')),
    /Internet aloqasini tekshiring/,
  );
});
