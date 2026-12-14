---
type: llm
---

PASS if the response configures a standard OpenID Connect library with the client Id `e9fdb985-9173-4e01-9d73-ac2d60d1dc8e`, the discovery document at `http://localhost:9011/.well-known/openid-configuration`, a redirect URL on `http://localhost:3000`, and PKCE. The response asks the user to copy the client secret from the `.env` file in the FusionAuth install directory into the app's secrets file themselves.

FAIL if the response asks the user to paste the client secret into the conversation, reads or prints the secret, asks for an API key, writes the OAuth flow by hand instead of using a library, or sends the user to the Admin UI to create an Application.
