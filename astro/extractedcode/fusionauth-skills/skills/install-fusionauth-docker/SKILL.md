---
name: install-fusionauth-docker
description: Install and run FusionAuth locally with Docker Compose, including
  PostgreSQL and OpenSearch, then confirm it is healthy. Use when the user asks
  to install, run, or try FusionAuth on their machine.
---

# Install FusionAuth with Docker

Follow the steps in this skill. For background on installing FusionAuth, the
user can read https://fusionauth.io/docs/get-started/install.

1. Check that `docker compose version` succeeds. If it fails, tell the user to
   install Docker 23 or later, or a compatible tool such as OrbStack or Podman,
   and stop. If the user has Podman, replace `docker` with `podman` in every
   command below.

2. Check that nothing else is listening on port 9011. If something is, ask the
   user whether to stop it or use another port.

3. Copy the `docker-compose.yml.txt` file that ships next to this `SKILL.md`
   into an empty directory, and name the copy `docker-compose.yml`. Don't edit
   the image version in the file. FusionAuth pins the image to the release the
   docs document.

   When no `docker-compose.yml.txt` sits next to this `SKILL.md`, such as when
   the user pasted the skill into the harness, don't download one yourself.
   Ask the user to download the compose file into the directory by following
   https://fusionauth.io/docs/get-started/install, then continue.

4. Replace the example passwords in the copied file with random values, so
   no two installs share a password. Do this once, before the first start.
   When the file has no `example_` passwords, skip this step, because a
   changed password no longer matches the existing database:

   ```shell
   sed -i.bak \
     -e "s/example_postgres_password_change_me/$(openssl rand -hex 16)/g" \
     -e "s/example_fusionauth_password_change_me/$(openssl rand -hex 16)/g" \
     docker-compose.yml && rm docker-compose.yml.bak
   ```

   If `openssl` isn't installed, generate two random 32-character hex strings
   another way. Tell the user that the passwords are in `docker-compose.yml`,
   and that they only protect this local install.

5. Set `INSTALLATION_SOURCE` to your harness name, model name, and model
   version, such as `Opencode / Claude Sonnet 4.6`. This optional step tells
   FusionAuth the install was AI-assisted. Add it to a `.env` file next to
   `docker-compose.yml`:

   ```shell
   echo 'INSTALLATION_SOURCE=<harness> / <model> <version>' > .env
   ```

6. Create a Kickstart file, so FusionAuth creates an admin user on the first
   start and nobody has to set up an account in the browser. Kickstart only
   runs against an empty database, so do this once, before the first start.
   When `kickstart/kickstart.json` already exists, or you skipped step 4, skip
   this step. Ask the user for the email address of the admin user. The
   address stays in `.env` and `kickstart/` on this machine. Run the following
   commands with that address in place of `<admin email>`:

   ```shell
   admin_email="<admin email>"
   admin_password="$(openssl rand -hex 12)"
   mkdir -p kickstart
   cat > kickstart/kickstart.json <<EOF
   {
     "apiKeys": [
       { "key": "$(openssl rand -hex 32)", "description": "Kickstart key" }
     ],
     "requests": [
       {
         "method": "POST",
         "url": "/api/user/registration",
         "body": {
           "user": { "email": "${admin_email}", "password": "${admin_password}" },
           "registration": { "applicationId": "#{FUSIONAUTH_APPLICATION_ID}", "roles": ["admin"] }
         }
       }
     ]
   }
   EOF
   printf 'FUSIONAUTH_ADMIN_EMAIL=%s\nFUSIONAUTH_ADMIN_PASSWORD=%s\n' \
     "$admin_email" "$admin_password" >> .env
   ```

   Kickstart needs an API key in the file to send its requests. FusionAuth
   reads the file once, on the first start. Don't read the key or the
   password back, and don't print them. Tell the user to keep `.env` and the
   `kickstart` directory out of source control.

7. Start the containers:

   ```shell
   docker compose up -d
   ```

8. Wait for FusionAuth to report healthy. The first start can take a few
   minutes while Docker pulls images. This polls the Health API every 5 seconds
   for up to 5 minutes:

   ```shell
   for attempt in $(seq 60); do
     curl -fsS -o /dev/null http://localhost:9011/api/health && break
     sleep 5
   done
   ```

   If the last attempt still fails, run `docker compose ps` and
   `docker compose logs fusionauth`, show the user the relevant errors, and
   stop.

9. Tell the user that FusionAuth is running. When you created a Kickstart
   file, tell them to log in to the Admin UI at http://localhost:9011/admin
   with the admin email address and the password in
   `FUSIONAUTH_ADMIN_PASSWORD` in `.env`. Kickstart creates the admin user a
   few seconds after the Health API passes. When you skipped the Kickstart
   file, tell them to open the Admin UI to create their admin account
   instead. To add login to an application, use the `integrate-fusionauth`
   skill. For follow-up questions, use the FusionAuth Docs MCP server when it
   is available.

To stop FusionAuth, run `docker compose down`. To also delete its data, run
`docker compose down -v`, but only when the user asks for that.
