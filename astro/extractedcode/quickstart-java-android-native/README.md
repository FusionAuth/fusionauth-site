# FusionAuth QuickStart: Android Java

> [!WARNING]  
> This repository is generated from content that lives at [github.com/FusionAuth/fusionauth-site](https://github.com/FusionAuth/fusionauth-site/tree/main/astro/extractedcode/quickstart-java-android-native). Changes to files here _will be overwritten by that automation_. File an issue or pull request with [fusionauth-site](https://github.com/FusionAuth/fusionauth-site) instead.

This repository contains:

- a locally-hosted FusionAuth authorization server that runs in a container group
- Android app code for each step of the QuickStart

For full instructions, see the [FusionAuth Android Java QuickStart](https://fusionauth.io/docs/quickstarts/app/quickstart-java-android-native).

## Dependencies

* [Android Studio](https://developer.android.com/studio) Rabbit 2 (2026.2.2) or later
* [Docker](https://docs.docker.com/get-started/get-docker/) v23+

## Install and Start FusionAuth

1. Navigate to the `fusionauth-backend` directory.
1. Run the following Docker compose command:
   ```shell-session
   docker compose up -d
   ```
1. To access FusionAuth, visit [http://localhost:9011/admin](http://localhost:9011/admin) and log in with `admin@example.com` and the password `password`.

## Run the Android App

1. In Android Studio, open the `android-app-steps/<name-of-step>` folder.
1. Start an Android Emulator from the Device Manager and click **Run 'app'**.
1. Log in with `richard@example.com` and the password `password`.

The app reaches FusionAuth at `http://10.0.2.2:9011`, which is your computer's `localhost` as seen from the Android Emulator.
