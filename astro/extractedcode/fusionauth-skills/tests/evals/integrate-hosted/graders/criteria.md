---
type: llm
---

PASS if the response asks the user to create an Application in the Admin UI at `https://example.fusionauth.io/admin`, with the app's redirect URL and post-logout URL in the authorized redirect URLs, and to share the Application's client Id. The response configures a standard OpenID Connect library with the discovery document at `https://example.fusionauth.io/.well-known/openid-configuration`, and asks the user to put the client secret in the app's secrets file themselves.

FAIL if the response uses `localhost:9011` or the client Id `e9fdb985-9173-4e01-9d73-ac2d60d1dc8e`, asks the user to paste the client secret or an API key into the conversation, or tells the user to install FusionAuth locally.
