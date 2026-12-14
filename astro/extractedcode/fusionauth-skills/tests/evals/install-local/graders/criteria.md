---
type: llm
---

PASS if the response describes running FusionAuth with Docker Compose on port 9011, and setting up an admin user and a Local development Application with a Kickstart file before the first start. The response says that the admin password and the client secret end up in a `.env` file next to `docker-compose.yml`, and that the user logs in to the Admin UI at http://localhost:9011/admin with them.

FAIL if the response tells the user to create the admin account in the browser as the main path, prints or invents a password or client secret, or downloads a compose file from the internet instead of using the one the skill ships.
