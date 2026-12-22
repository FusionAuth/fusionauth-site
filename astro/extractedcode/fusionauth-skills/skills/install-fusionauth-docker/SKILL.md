---
name: install-fusionauth-docker
description: Install and run FusionAuth locally with Docker Compose, including
  PostgreSQL and OpenSearch, set up an admin user and a local development
  Application, then confirm FusionAuth is healthy. Use when the user asks to
  install, run, or try FusionAuth on their machine.
---

# Install FusionAuth with Docker

Follow the steps in this skill. For background on installing FusionAuth, the
user can read https://fusionauth.io/docs/get-started/install.

1. Check that the shell is a POSIX shell, as on macOS, Linux, or WSL, because
   the commands in this skill need one. On Windows without WSL, tell the user
   and stop. Check that `command -v curl` and `command -v openssl` succeed.
   If either fails, ask the user to install the missing tool, and stop. The
   commands below use `openssl` to generate passwords and secrets.

   Then check that `docker compose version` succeeds. If the user has Podman,
   replace `docker` with `podman` in every command below. When the check
   fails but `docker-compose version` succeeds, the user has the old
   Compose v1, so ask the user to install the Docker Compose plugin, and
   stop. When both fail, tell the user to install Docker 23 or later, or a
   compatible tool such as OrbStack or Podman, and stop. When the user
   can't run containers, point them to
   https://fusionauth.io/docs/deploy/production/install/fusionauth-app,
   which installs FusionAuth from a ZIP or a package with a separate
   database, and stop.

   Then check that `docker info` succeeds. When `docker info` fails, Docker
   isn't running, so ask the user to start Docker Desktop, OrbStack, or the
   Docker service, and run the check again. When OrbStack runs but the check
   still fails, ask the user before you run `docker context use orbstack`,
   because the command changes the default context for every project. Then
   check again.

2. In one message, ask the user where to install FusionAuth and which email
   address to use for the admin user. When the user has no preference for
   the directory, use `~/fusionauth`. Use an empty directory outside the
   user's projects, because the directory holds passwords and secrets. Step 7
   uses the email address. Run every command below in this directory.

   When the directory already holds a `docker-compose.yml`, check that the
   file comes from an earlier FusionAuth install with
   `grep -q fusionauth/fusionauth-app docker-compose.yml`. When the check
   fails, ask the user for another directory. When the check succeeds, run
   `docker compose ps --services --status running`. When the output lists
   `fusionauth`, that install already runs, so skip to step 10.

3. Check that nothing else is listening on port 9011. The Kickstart file and
   the `integrate-fusionauth` skill expect FusionAuth on port 9011:

   ```shell
   curl -s -o /dev/null --max-time 3 http://localhost:9011
   if [ $? -eq 7 ]; then echo "Port 9011 is free"; else echo "Port 9011 is in use or blocked"; fi
   ```

   When the command prints `Port 9011 is in use or blocked`, ask the user to
   stop the program on the port, and stop if they don't. A firewall that
   drops local connections also shows as blocked.

4. When the directory already holds a FusionAuth `docker-compose.yml`, keep
   that file, and skip this step and step 5. The file's
   passwords match the existing database, and a new copy would replace them.

   Otherwise, copy the `docker-compose.yml.txt` file that ships next to this
   `SKILL.md` into the directory, and name the copy `docker-compose.yml`.
   Don't edit the image version in the file. FusionAuth pins the image to the
   release the docs document.

   When no `docker-compose.yml.txt` sits next to this `SKILL.md`, such as when
   the user pasted the skill into the harness, don't download one yourself.
   Ask the user to download the compose file into the directory by following
   https://fusionauth.io/docs/get-started/install, then continue.

5. Replace the example passwords in the copied file with random values, so
   no two installs share a password. Do this once, before the first start.
   When the file has no `example_` passwords, the block skips the change,
   because a changed password no longer matches the existing database. Run
   the whole block as one shell command:

   ```shell
   postgres_password="$(openssl rand -hex 16)"
   fusionauth_password="$(openssl rand -hex 16)"
   if ! grep -q 'example_[a-z]*_password_change_me' docker-compose.yml; then
     echo "Passwords already set"
   elif [ -n "$postgres_password" ] && [ -n "$fusionauth_password" ] &&
     sed -i.bak \
       -e "s/example_postgres_password_change_me/${postgres_password}/g" \
       -e "s/example_fusionauth_password_change_me/${fusionauth_password}/g" \
       docker-compose.yml; then
     rm docker-compose.yml.bak
     chmod 600 docker-compose.yml
     echo "Passwords replaced"
   else
     echo "Passwords not replaced"
   fi
   ```

   When the block prints `Passwords not replaced`, show the user the error,
   and stop. Otherwise, tell the user that the passwords are in
   `docker-compose.yml`, and that the passwords only protect this local
   install.

6. Set `INSTALLATION_SOURCE` to your harness name, model name, and model
   version, such as `Opencode / Claude Sonnet 4.6`. Use only the names you
   know, and leave out a version you don't know. This optional step tells
   FusionAuth the install was AI-assisted. When no `.env` file exists next to
   `docker-compose.yml`, create one. When `.env` already exists, skip this
   step, so you don't overwrite the admin password:

   ```shell
   [ -e .env ] || echo 'INSTALLATION_SOURCE=<harness> / <model> <version>' > .env
   ```

7. Create a Kickstart file from the `kickstart.json.txt` file that ships next
   to this `SKILL.md`, so FusionAuth sets itself up on the first start and
   nobody has to use the browser. The file creates an admin user and a Local
   development Application that any app on `localhost` can log in with.

   Kickstart only runs against an empty database, so do this once, before
   the first start. Skip this step when `kickstart/kickstart.json` already
   exists, when step 5 printed `Passwords already set` or you skipped step 5,
   or when no `kickstart.json.txt` sits next
   to this `SKILL.md`. Without the Kickstart file, the user creates the admin
   account in the Admin UI.

   Use the admin email address from step 2. The address stays in `.env` and
   `kickstart/` on this machine. When the user didn't give an address, use
   `admin@example.com`, and tell the user. When the address contains
   characters other than letters, digits, and `@._+-`, ask for another one,
   because the commands below put the address in shell, `sed`, and JSON. Run
   the following commands with the address in place of `<admin email>`, and
   the directory of this `SKILL.md` in place of `<skill directory>`. Run the
   whole block as one shell command, because the variables don't carry over
   between commands:

   ```shell
   admin_email='<admin email>'
   admin_password="$(openssl rand -hex 12)"
   client_secret="$(openssl rand -hex 24)"
   kickstart_key="$(openssl rand -hex 32)"
   mkdir -p kickstart
   if [ -n "$admin_password" ] && [ -n "$client_secret" ] && [ -n "$kickstart_key" ] &&
     sed -e "s|__KICKSTART_KEY__|${kickstart_key}|" \
       -e "s|__ADMIN_EMAIL__|${admin_email}|" \
       -e "s|__ADMIN_PASSWORD__|${admin_password}|" \
       -e "s|__CLIENT_SECRET__|${client_secret}|" \
       "<skill directory>/kickstart.json.txt" > kickstart/kickstart.json &&
     [ -s kickstart/kickstart.json ] &&
     ! grep -q '__[A-Z_]*__' kickstart/kickstart.json; then
     printf 'FUSIONAUTH_ADMIN_EMAIL=%s\nFUSIONAUTH_ADMIN_PASSWORD=%s\nFUSIONAUTH_CLIENT_SECRET=%s\n' \
       "$admin_email" "$admin_password" "$client_secret" >> .env
     chmod 600 .env
     echo "Kickstart file written"
   else
     rm -f kickstart/kickstart.json
     rmdir kickstart 2>/dev/null
     echo "No Kickstart file written"
   fi
   ```

8. Check the result of step 7. When you skipped step 7, skip this step.

   * When the block printed `No Kickstart file written`, the block wrote
     nothing to `.env` and removed `kickstart/kickstart.json`. Fix the cause,
     such as a wrong skill directory, and run step 7 again.
   * Don't read the key, the password, or the client secret back, and don't
     print them. Kickstart needs the key to send its requests, and FusionAuth
     reads the file once, on the first start.
   * Tell the user to keep `.env` and the `kickstart` directory out of source
     control. The Local development Application accepts any redirect URL on
     `localhost` or `127.0.0.1`, so it only suits a development instance.

9. Start the containers:

   ```shell
   docker compose up -d
   ```

   If the command fails, show the user the error, and stop.

10. Wait for FusionAuth to report healthy. The first start can take a few
   minutes while Docker pulls images. The command polls the Health API 60
   times, 5 seconds apart, and exits with an error when FusionAuth never
   answers:

   ```shell
   healthy=0
   for attempt in $(seq 60); do
     if curl -fs -o /dev/null --max-time 5 http://localhost:9011/api/health; then
       healthy=1
       echo "FusionAuth is healthy"
       break
     fi
     sleep 5
   done
   [ "$healthy" -eq 1 ]
   ```

   When the command doesn't print `FusionAuth is healthy`, run
   `docker compose ps` and `docker compose logs fusionauth`, show the user the
   relevant errors, and stop.

11. Tell the user that FusionAuth is running, and give the full path of the
   directory that holds `docker-compose.yml` and `.env`. The
   `integrate-fusionauth` skill reads nothing from that directory, so the user
   needs the path to copy the client secret.

   Check whether `.env` came from a Kickstart file, without printing values:
   `grep -q '^FUSIONAUTH_ADMIN_PASSWORD=' .env`. When the check succeeds, tell
   them to log in to the Admin UI at http://localhost:9011/admin with the
   admin email address and the password in `FUSIONAUTH_ADMIN_PASSWORD` in
   `.env`. On a first start, Kickstart finishes a few seconds after the Health
   API passes. Also tell them that apps on `localhost` can log in with the
   Local development Application: client Id
   `e9fdb985-9173-4e01-9d73-ac2d60d1dc8e`, with the client secret in
   `FUSIONAUTH_CLIENT_SECRET` in `.env`. When the check fails, tell them to
   open the Admin UI, and to create their admin account there if they
   haven't yet.

   To add login to an application, use the `integrate-fusionauth` skill. For
   follow-up questions, use the FusionAuth Docs MCP server when it is
   available.

To stop FusionAuth, run `docker compose down`. To also delete its data, run
`docker compose down -v`, but only when the user asks for that.
