# FusionAuth

> [!WARNING]
> This repository is generated from content that lives at [github.com/FusionAuth/fusionauth-site](https://github.com/FusionAuth/fusionauth-site/tree/main/astro/extractedcode/fusionauth-skills). Changes to files here _will be overwritten by that automation_. File an issue or pull request with [fusionauth-site](https://github.com/FusionAuth/fusionauth-site) instead.

Install [FusionAuth](https://fusionauth.io) on your machine, add FusionAuth login to your app, and get answers about FusionAuth from the official docs.

The plugin contains the following components:

* The `install-fusionauth-docker` skill installs FusionAuth with Docker Compose, including PostgreSQL and OpenSearch. The skill writes a Kickstart file that creates an admin user and a Local development Application, and confirms that FusionAuth is healthy.
* The `integrate-fusionauth` skill adds FusionAuth login to your app with OpenID Connect and your framework's standard library.
* The FusionAuth Docs MCP server answers questions about FusionAuth from the FusionAuth docs, YouTube channel, community forum, GitHub issues, and Terraform provider code.

## Use the Plugin

To install FusionAuth, ask your agent to install or run FusionAuth on your machine. The skill needs a POSIX shell, as on macOS, Linux, or WSL, and Docker 23 or later, so the skill works in Claude Code, Codex, and other harnesses that run commands on your machine. The skill asks for an email address for the admin user, and stores the email address, a random admin password, and a random client secret in the `.env` file next to `docker-compose.yml`. After the install, log in to the Admin UI at http://localhost:9011/admin with that email address and password. Apps on `localhost` can log in and sign up with the Local development Application, which accepts any redirect URL on `localhost` or `127.0.0.1`, so use the Application only for local development. The local instance has no email server, so verification and password reset emails don't send until you set up SMTP. Keep `.env` and the `kickstart` directory out of source control.

To add login to an app, ask your agent to add FusionAuth login to your app, such as "Add FusionAuth login to my Next.js app." The skill configures your framework's standard OpenID Connect library, and asks you to copy the client secret into your app's secrets file yourself. With FusionAuth from the install skill, the skill uses the Local development Application. With a hosted FusionAuth instance, or a redirect URL that the Local development Application doesn't accept, the skill asks for your instance URL and asks you to create an Application in the Admin UI.

To learn about FusionAuth, ask a question such as "How do I add Login with Google to a FusionAuth application?" The agent queries the FusionAuth Docs MCP server and answers with links to the docs.

## Data

The install skill copies the Docker Compose file that ships with the plugin, and pulls the FusionAuth, PostgreSQL, and OpenSearch images from Docker Hub. The plugin version matches the FusionAuth release that the compose file pins. FusionAuth runs on your machine and stores data in Docker volumes.

The install skill writes a Kickstart file with the admin email address, a random admin password, a random client secret, and a random API key. FusionAuth reads the file once, on the first start, to create the admin user and the Local development Application. The skill also writes the email address, the password, and the client secret to `.env`.

These files stay on your machine. The skills don't read the key, the password, or the client secret back, and don't send them anywhere. When the integration skill needs the client secret, the skill asks you to copy the secret into your app yourself.

The install skill sets the optional `INSTALLATION_SOURCE` environment variable to your harness and model name, which tells FusionAuth that the install was AI-assisted.

The integration skill loads the public FusionAuth login page at `http://localhost:9011/oauth2/authorize`, with no credentials, to check for the Local development Application. The skill installs an OpenID Connect library for your framework from your language's package registry.

The MCP server sends your questions to `https://ai.fusionauth.io/mcp/docs?client=plugin`. The MCP server needs no account or sign-in.

For how FusionAuth handles your data, see the [FusionAuth Privacy Policy](https://fusionauth.io/privacy-policy).
