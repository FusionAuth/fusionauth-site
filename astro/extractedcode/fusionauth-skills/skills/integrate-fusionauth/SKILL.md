---
name: integrate-fusionauth
description: Add FusionAuth login to an application by following the official
  FusionAuth QuickStart for its framework. Use when the user asks to add login,
  sign-up, or OAuth or OIDC authentication to an app with FusionAuth, or asks
  which FusionAuth QuickStart fits their stack.
---

# Integrate FusionAuth into an Application

The FusionAuth QuickStarts are the source of truth for these steps. This skill
picks the right QuickStart and applies it to the user's code.

1. Work out the app's framework and type (web, single-page app, native app, or
   API) from files such as `package.json`, `requirements.txt`, `go.mod`, or
   `Gemfile`. If you can't tell, ask the user.

2. Read https://fusionauth.io/docs/llms-quickstarts.txt and pick the QuickStart
   for that framework. If none matches, use the overview page for the app type
   from the same list, and tell the user that no QuickStart covers their
   framework.

3. Fetch the QuickStart's `.md` URL and read all of it before you change code.

4. When FusionAuth doesn't respond at http://localhost:9011/api/health, follow
   the QuickStart's install steps. When FusionAuth responds, skip the
   QuickStart's install steps, because a second instance can't bind port 9011.
   Configure the running instance through the API instead.

   The `install-fusionauth-docker` skill stores an API key as
   `FUSIONAUTH_API_KEY` in the `.env` file next to `docker-compose.yml`. When
   you can't find a key, ask the user for one. When the user has no API key,
   ask the user to create the Application in the Admin UI with the
   QuickStart's redirect and logout URLs, and to give you its client Id and
   client secret, then go to step 5.

   Create the Application with the QuickStart's redirect and logout URLs:

   ```shell
   api_key="$(grep '^FUSIONAUTH_API_KEY=' <install directory>/.env | cut -d= -f2)"
   curl -fsS -X POST http://localhost:9011/api/application \
     -H "Authorization: $api_key" \
     -H "Content-Type: application/json" \
     -d '{"application": {"name": "<app name>", "oauthConfiguration": {
       "authorizedRedirectURLs": ["<redirect URL>"],
       "logoutURL": "<logout URL>",
       "enabledGrants": ["authorization_code", "refresh_token"],
       "generateRefreshTokens": true, "requireRegistration": true}}}'
   ```

   The response holds the client Id in
   `application.oauthConfiguration.clientId` and the client secret in
   `application.oauthConfiguration.clientSecret`. Register the user who tests
   the login with `POST /api/user/registration/<user Id>` and a body of
   `{"registration": {"applicationId": "<application Id>"}}`. To find the user
   Id, call `GET /api/user?email=<email>`. The install skill stores the admin
   email address as `FUSIONAUTH_ADMIN_EMAIL` in `.env`.

   The QuickStart's Kickstart file lists any other settings the QuickStart
   expects, such as the tenant issuer. Send the same API requests, but look up
   the default tenant Id with `GET /api/tenant` first, because the Id in the
   file only matches the QuickStart's own instance.

5. Apply the QuickStart's code steps to the user's existing app instead of
   creating the example app. Keep the user's structure and naming, and pin the
   library versions the QuickStart names.

6. Keep the client secret out of source control. Put it in the environment or
   the app's existing secrets file, and check that `.gitignore` covers that
   file.

7. Run the app and ask the user to log in once to confirm the flow works.

For questions the QuickStart doesn't answer, use the FusionAuth Docs MCP server
when it is available, or the docs index at https://fusionauth.io/docs/llms.txt.
