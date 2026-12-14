import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { fingerprintFor, fingerprintMatches } from '../src/fingerprint.js';

const key = randomBytes(32);
const jti = 'a4fd9b2c-3d6e-4f1a-9b8c-2e7d5f0a1b3c';
const fingerprint = fingerprintFor(jti, key);

test('a matching cookie passes', () => assert.ok(fingerprintMatches(jti, fingerprint, key)));
test('a missing cookie fails', () => assert.ok(!fingerprintMatches(jti, undefined, key)));
test('a tampered cookie fails', () => assert.ok(!fingerprintMatches(jti, 'x' + fingerprint.slice(1), key)));
test('a short cookie fails without throwing', () => assert.ok(!fingerprintMatches(jti, fingerprint.slice(0, 10), key)));
test('a cookie for another token fails', () => assert.ok(!fingerprintMatches('b4fd9b2c-3d6e-4f1a-9b8c-2e7d5f0a1b3c', fingerprint, key)));
test('a cookie made with another key fails', () => assert.ok(!fingerprintMatches(jti, fingerprintFor(jti, randomBytes(32)), key)));
