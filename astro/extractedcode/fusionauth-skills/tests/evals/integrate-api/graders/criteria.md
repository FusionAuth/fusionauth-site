---
type: llm
---

PASS if the response has the API verify each access token with a JWT library against the keys at `http://localhost:9011/.well-known/jwks.json`, and check the `iss`, `aud`, and `exp` claims, with `aud` set to the client Id. The response keeps tokens out of `localStorage` in the React app, and prefers a backend that keeps tokens in `HttpOnly` cookies. For logout, the response revokes the refresh token by posting it to `http://localhost:9011/api/logout` as `refreshToken` before redirecting to `/oauth2/logout`.

FAIL if the response decodes tokens without verifying the signature, skips the `aud` or `iss` check, stores tokens in `localStorage`, or logs out with `/oauth2/logout` alone while refresh tokens stay valid.
