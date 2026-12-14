---
name: integrate-fusionauth
description: Add FusionAuth login to an application by following the official
  FusionAuth QuickStart for its framework. Use when the user asks to add login,
  sign-up, or OAuth or OIDC authentication to an app with FusionAuth, or asks
  which FusionAuth QuickStart fits their stack.
---

# Integrate FusionAuth into an Application

This skill picks the FusionAuth QuickStart for the app's framework, and uses
the QuickStart as a reference for the changes to the user's code.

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

   Check whether the instance has the Local development Application that the
   `install-fusionauth-docker` skill creates, and whether the Application
   accepts the QuickStart's redirect URL. The check loads the public login
   page and sends no credentials:

   ```shell
   curl -sG http://localhost:9011/oauth2/authorize \
     --data-urlencode client_id=e9fdb985-9173-4e01-9d73-ac2d60d1dc8e \
     --data-urlencode response_type=code \
     --data-urlencode "redirect_uri=<redirect URL>" \
     | grep -q 'name="loginId"' && echo "Local development Application ready"
   ```

   When the check prints the message, use the client Id
   `e9fdb985-9173-4e01-9d73-ac2d60d1dc8e` and the issuer
   `http://localhost:9011`. Ask the user to copy the value of
   `FUSIONAUTH_CLIENT_SECRET` from the `.env` file next to
   `docker-compose.yml` into the app's secrets file, under the name the
   QuickStart uses. Don't read the value yourself. A single-page or mobile app
   that uses PKCE needs no client secret. The admin user can already log in to
   the Application, with the email address and password in that `.env` file.

   When the check prints nothing, ask the user to log in to the Admin UI at
   http://localhost:9011/admin and create an Application with the
   QuickStart's redirect and logout URLs. Ask the user to register the user
   who tests the login for the new Application. The QuickStart's Kickstart
   file lists any other settings the QuickStart expects, such as the tenant
   issuer, so ask the user to apply those settings in the Admin UI too. Ask
   the user for the Application's client Id, which isn't a secret. Don't ask
   for the client secret. Tell the user the name and file the QuickStart uses
   for the client secret, and ask the user to paste the secret into that file
   themselves.

5. Apply the QuickStart's code steps to the user's existing app instead of
   creating the example app. Keep the user's structure and naming, and pin the
   library versions the QuickStart names.

6. Keep the client secret out of source control. Check that `.gitignore`
   covers the file that holds the client secret.

7. Run the app and ask the user to log in once to confirm the flow works.

For questions the QuickStart doesn't answer, use the FusionAuth Docs MCP server
when it is available, or the docs index at https://fusionauth.io/docs/llms.txt.
