# Session Expiry Warning Example

A React application that warns an idle user before the application logs the user out. The [Warn Users Before a Session Expires](https://fusionauth.io/docs/authentication/sessions/warn-before-session-expires) guide explains the code.

The application uses the [FusionAuth React SDK](https://fusionauth.io/docs/sdks/react-sdk) and the FusionAuth hosted backend. After 25 idle minutes, a dialog asks the user to stay logged in. After 30 idle minutes, the application logs the user out of the application and of FusionAuth. Activity in any tab counts for every tab.

## Project Contents

* `docker-compose.yml` and `kickstart/` start and configure a local FusionAuth instance.
* `app/` contains the React application.
* `tests/` contains browser tests that run the application against FusionAuth.

## Run the Application

You need Docker and Node.js `20.19` or later.

```shell-session
docker compose up -d
cd app
npm install
npm run dev
```

Open `http://localhost:3000` and log in as `richard@example.com` with the password `password`.

To see the warning without waiting, set shorter timeouts in seconds:

```shell-session
VITE_IDLE_TIMEOUT_SECONDS=60 VITE_WARNING_SECONDS=30 npm run dev
```

## Run the Tests

The tests check that the warning appears, that the user can stay logged in, that an unanswered warning or a failed automatic refresh logs the user out of FusionAuth, and that activity in one tab keeps another tab logged in.

```shell-session
bash tests/test.sh
```

The script needs only Docker.
