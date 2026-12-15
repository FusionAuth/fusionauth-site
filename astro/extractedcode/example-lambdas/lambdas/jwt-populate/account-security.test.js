import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadLambdaFile } from '../../harness/index.js';
import { fixture } from '../../fixtures/index.js';

function run(user) {
  const lambda = loadLambdaFile(new URL('./account-security.js', import.meta.url), 'JWTPopulate');
  return lambda.invoke({ jwt: fixture('jwt'), user, registration: fixture('registration') }, { context: { scopes: [] } }).jwt;
}

const email = (verified, verifiedReason) => ({ type: 'email', value: 'richard@example.com', primary: true, verified, verifiedReason });
const phone = (verified, verifiedReason) => ({ type: 'phoneNumber', value: '+15555550123', primary: false, verified, verifiedReason });

test('lists no MFA methods for a user without any', () => {
  assert.deepEqual(run(fixture('user')).mfa_methods, []);
});

test('lists each MFA method type', () => {
  const user = fixture('user', {
    twoFactor: {
      methods: [
        { id: 'M1AB', method: 'authenticator' },
        { id: 'M2AB', method: 'email', email: 'richard@example.com' },
      ],
      recoveryCodes: [],
    },
  });
  assert.deepEqual(run(user).mfa_methods, ['authenticator', 'email']);
});

test('lists an email the tenant never asked the user to verify', () => {
  // the fixture user has verified: true at the top level, but the email identity is unverified
  assert.deepEqual(run(fixture('user')).unverified_identities, ['email']);
});

test('lists unverified email and phone identities', () => {
  const user = fixture('user', { identities: [email(false, 'Pending'), phone(false, 'Import')] });
  assert.deepEqual(run(user).unverified_identities, ['email', 'phoneNumber']);
});

test('leaves out identities that an identity provider vouched for', () => {
  const user = fixture('user', { identities: [email(false, 'Trusted'), phone(false, 'Pending')] });
  assert.deepEqual(run(user).unverified_identities, ['phoneNumber']);
});

test('leaves out verified identities and usernames', () => {
  const user = fixture('user', {
    identities: [
      email(true, 'Completed'),
      phone(true, 'Implicit'),
      { type: 'username', value: 'richard', primary: false, verified: false, verifiedReason: 'Unverifiable' },
    ],
  });
  assert.deepEqual(run(user).unverified_identities, []);
});
