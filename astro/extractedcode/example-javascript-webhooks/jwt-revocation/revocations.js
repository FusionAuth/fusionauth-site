// :snippet-start: revocationstore
// each map holds { revokedAt, expiresAt } in milliseconds
const byRefreshToken = new Map(); // refresh token Id
const byUser = new Map(); // `${userId}:${applicationId}`
const byApplication = new Map(); // Application Id

function remember(map, key, revokedAt, ttlSeconds) {
  // after expiresAt, every JWT issued before the revocation has expired anyway
  const expiresAt = revokedAt + ttlSeconds * 1000;
  const current = map.get(key);
  if (!current || current.revokedAt < revokedAt) {
    map.set(key, { revokedAt, expiresAt });
  }
}

// call with the body of a jwt.refresh-token.revoke event
export function recordRevocation(event) {
  const revokedAt = event.createInstant;
  const ttls = event.applicationTimeToLiveInSeconds;
  if (event.refreshToken) {
    // one refresh token
    remember(byRefreshToken, event.refreshToken.id, revokedAt, ttls[event.refreshToken.applicationId]);
  } else if (event.userId) {
    // all of a user's refresh tokens, for each Application in the map
    for (const [applicationId, ttl] of Object.entries(ttls)) {
      remember(byUser, `${event.userId}:${applicationId}`, revokedAt, ttl);
    }
  } else if (event.applicationId) {
    // all refresh tokens for an Application
    for (const [applicationId, ttl] of Object.entries(ttls)) {
      remember(byApplication, applicationId, revokedAt, ttl);
    }
  }
}

// call with the claims of a JWT that passed signature verification
export function isRevoked(claims) {
  const issuedAt = claims.iat * 1000;
  return [
    byRefreshToken.get(claims.sid),
    byUser.get(`${claims.sub}:${claims.applicationId}`),
    byApplication.get(claims.applicationId),
  ].some((revocation) => revocation && issuedAt <= revocation.revokedAt);
}

function removeExpired() {
  const now = Date.now();
  for (const map of [byRefreshToken, byUser, byApplication]) {
    for (const [key, revocation] of map) {
      if (revocation.expiresAt < now) {
        map.delete(key);
      }
    }
  }
}

setInterval(removeExpired, 60 * 1000).unref();
// :snippet-end:
