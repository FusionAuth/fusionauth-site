// :snippet-start: fingerprint
import { createHmac, timingSafeEqual } from 'node:crypto';

// backend: after each code exchange or refresh, set this value in the fingerprint cookie
export function fingerprintFor(jti, key) {
  return createHmac('sha256', key).update(jti).digest('base64url');
}

// API: after verifying the signature and claims of the access token
export function fingerprintMatches(jti, cookieValue, key) {
  const expected = Buffer.from(fingerprintFor(jti, key));
  const actual = Buffer.from(cookieValue ?? '');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
// :snippet-end:
