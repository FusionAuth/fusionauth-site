---
name: integrate-fusionauth
description: Add FusionAuth login to an application with OpenID Connect and the
  framework's standard OIDC library. Use when the user asks to add login,
  sign-up, or OAuth or OIDC authentication to an app with FusionAuth running
  on their machine.
---

# Integrate FusionAuth into an Application

This skill connects an app to FusionAuth on `localhost` with the OpenID
Connect authorization code flow. Everything the app needs is in this skill.

1. Work out the app's framework and type (server-rendered web app, single-page
   app, native app, or API) from files such as `package.json`,
   `requirements.txt`, `go.mod`, or `Gemfile`. If you can't tell, ask the
   user.

2. Check that FusionAuth responds at http://localhost:9011/api/health. When
   FusionAuth doesn't respond, install FusionAuth with the
   `install-fusionauth-docker` skill first.

3. Pick the redirect URL for the app's login callback, on the app's own
   `localhost` port, such as `http://localhost:3000/auth/callback`. Use the
   callback path that the OIDC library expects. Then check that the Local
   development Application from the `install-fusionauth-docker` skill accepts
   the redirect URL. The check loads the public login page and sends no
   credentials:

   ```shell
   curl -sG http://localhost:9011/oauth2/authorize \
     --data-urlencode client_id=e9fdb985-9173-4e01-9d73-ac2d60d1dc8e \
     --data-urlencode response_type=code \
     --data-urlencode "redirect_uri=<redirect URL>" \
     | grep -q 'name="loginId"' && echo "Local development Application ready"
   ```

   When the check prints nothing, ask the user to log in to the Admin UI at
   http://localhost:9011/admin and create an Application with the redirect
   URL in **Authorized redirect URLs**, and to register the user who tests
   the login for the Application. Then ask for the Application's client Id,
   which isn't a secret, and use the client Id in place of the one below.

4. Configure the app with the framework's standard, maintained OpenID Connect
   or OAuth library. Don't write the OAuth flow by hand. Use these values:

   * Discovery document:
     `http://localhost:9011/.well-known/openid-configuration`. Prefer
     discovery over typing each endpoint.
   * Client Id: `e9fdb985-9173-4e01-9d73-ac2d60d1dc8e`.
   * Client secret: ask the user to copy the value of
     `FUSIONAUTH_CLIENT_SECRET` from the `.env` file next to
     `docker-compose.yml` into the app's secrets file, under the name the
     library reads. When the user created the Application in the Admin UI,
     the secret is on the Application's OAuth tab. Don't ask for the secret,
     and don't read the value yourself. A single-page or native app needs no
     client secret.
   * Scopes: `openid email profile offline_access`. The `offline_access`
     scope returns a refresh token.
   * PKCE: use PKCE with the `S256` method. A single-page or native app must
     use PKCE.
   * Logout: send the browser to `http://localhost:9011/oauth2/logout`, with
     the `client_id` query parameter and a `post_logout_redirect_uri` on the
     app's `localhost` port.

5. Keep the client secret out of source control. Check that `.gitignore`
   covers the file that holds the client secret.

6. Run the app, and ask the user to log in and log out once to confirm the
   flow works. The admin user from the `install-fusionauth-docker` skill can
   log in, with the email address and password in the `.env` file next to
   `docker-compose.yml`.

For a complete example app in the user's framework, point the user to the
FusionAuth QuickStarts at https://fusionauth.io/docs/quickstarts. For
questions about FusionAuth, use the FusionAuth Docs MCP server when it is
available.
