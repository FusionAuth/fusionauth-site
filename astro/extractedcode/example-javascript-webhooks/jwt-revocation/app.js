import crypto from 'node:crypto';
import express from 'express';
import * as jose from 'jose';
import { isRevoked, recordRevocation } from './revocations.js';

const port = process.env.PORT || 3031;
const fusionAuthURL = process.env.FUSIONAUTH_URL || 'http://localhost:9011';
const issuer = process.env.FUSIONAUTH_ISSUER || 'https://example.com';
const applicationId = process.env.APPLICATION_ID || 'e9fdb985-9173-4e01-9d73-ac2d60d1dc8e';
// must match the Authorization header configured on the FusionAuth webhook
const webhookSecret = process.env.WEBHOOK_SECRET || 'a3c1f0e2b9d84c7e8f6a5b4c3d2e1f0a9b8c7d6e5f4a3b2c';

const jwks = jose.createRemoteJWKSet(new URL(`${fusionAuthURL}/.well-known/jwks.json`));

const app = express();
app.use(express.json());

function isFromFusionAuth(req) {
  const received = Buffer.from(req.header('Authorization') || '');
  const expected = Buffer.from(webhookSecret);
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}

// :snippet-start: revocationwebhook
app.post('/webhook', (req, res) => {
  if (!isFromFusionAuth(req)) {
    res.sendStatus(401);
    return;
  }
  const event = req.body.event;
  if (event.type === 'jwt.refresh-token.revoke') {
    recordRevocation(event);
  }
  res.sendStatus(200);
});
// :snippet-end:

// :snippet-start: rejectrevoked
async function requireValidJWT(req, res, next) {
  const token = (req.header('Authorization') || '').replace(/^Bearer /, '');
  try {
    const { payload } = await jose.jwtVerify(token, jwks, { issuer, audience: applicationId, algorithms: ['RS256'] });
    if (isRevoked(payload)) {
      res.sendStatus(401);
      return;
    }
    req.claims = payload;
    next();
  } catch {
    res.sendStatus(401);
  }
}

app.get('/api/todos', requireValidJWT, (req, res) => {
  res.json({ user: req.claims.sub, todos: [] });
});
// :snippet-end:

app.listen(port, () => {
  console.log(`jwt revocation listener running on port ${port}`);
});
