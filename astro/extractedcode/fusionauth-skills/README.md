# FusionAuth

Install [FusionAuth](https://fusionauth.io) on your machine, add FusionAuth login to your app, and get answers about FusionAuth from the official docs.

The plugin contains the following components:

* The `install-fusionauth-docker` skill installs FusionAuth with Docker Compose, including PostgreSQL and OpenSearch. The skill writes a Kickstart file that creates an admin user and a Local development Application, and confirms that FusionAuth is healthy.
* The `integrate-fusionauth` skill adds FusionAuth login to your app with the FusionAuth QuickStart for your framework as a reference.
* The FusionAuth Docs MCP server answers questions about FusionAuth from the FusionAuth docs, GitHub issues, and YouTube videos.

## Use the Plugin

To install FusionAuth, ask your agent to install or run FusionAuth on your machine. The skill needs a local shell and Docker 23 or later, so the skill works in Claude Code, Codex, and other harnesses that run commands on your machine. The skill asks for an email address for the admin user, and stores the email address, a random admin password, and a random client secret in the `.env` file next to `docker-compose.yml`. After the install, log in to the Admin UI at http://localhost:9011/admin with that email address and password. Apps on `localhost` can log in with the Local development Application, which accepts any `localhost` redirect URL, so use the Application only for local development. Keep `.env` and the `kickstart` directory out of source control.

To add login to an app, ask your agent to add FusionAuth login to your app, such as "Add FusionAuth login to my Next.js app." The skill picks the matching QuickStart from the FusionAuth docs and applies the QuickStart's steps to your code. When the install skill set up FusionAuth, the skill uses the Local development Application, and asks you to copy the client secret from `.env` into your app's secrets file yourself. Otherwise, the skill asks you to create the Application in the Admin UI.

To learn about FusionAuth, ask a question such as "How do I add Login with Google to a FusionAuth application?" The agent queries the FusionAuth Docs MCP server and answers with links to the docs.

## Data

The install skill copies the Docker Compose file that ships with the plugin, and pulls the FusionAuth, PostgreSQL, and OpenSearch images from Docker Hub. The plugin version matches the FusionAuth release that the compose file pins. The skill writes a Kickstart file with the admin email address, a random admin password, a random client secret, and a random API key that FusionAuth uses once, on the first start, to create the admin user and the Local development Application. The skill also writes the email address, password, and client secret to `.env`. These files stay on your machine, and the skills don't read the key, the password, or the secret back, or send them anywhere. To check for the Local development Application, the integration skill loads the public FusionAuth login page at `http://localhost:9011/oauth2/authorize`, with no credentials. FusionAuth then runs on your machine and stores data in Docker volumes. The skill sets the optional `INSTALLATION_SOURCE` environment variable to your harness and model name, which tells FusionAuth that the install was AI-assisted.

The integration skill reads QuickStarts from `fusionauth.io` and installs the libraries each QuickStart names from your language's package registry.

The MCP server sends your questions to `https://ai.fusionauth.io/mcp/docs?client=plugin`. The MCP server needs no account or sign-in.

For how FusionAuth handles your data, see the [FusionAuth Privacy Policy](https://fusionauth.io/privacy-policy).

## Source

FusionAuth maintains this plugin in the [FusionAuth docs repository](https://github.com/FusionAuth/fusionauth-site/tree/main/astro/extractedcode/fusionauth-skills). Changes to this repository come from that folder, so open issues and pull requests there.
