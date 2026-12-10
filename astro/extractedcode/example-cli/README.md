# FusionAuth CLI Examples

The tested commands and files for the [FusionAuth CLI](https://fusionauth.io/docs/cli/) guides.

## Project Contents

* `commands` holds one file per command block in the guides, grouped by guide. The files use placeholders such as `<api-key>` and `<theme-id>`, the same as the guides.
* `config` holds the Application JSON and the Kickstart file from [Manage Configuration](https://fusionauth.io/docs/cli/configuration).
* `ci` holds the GitHub Actions workflow from [Audit an Instance](https://fusionauth.io/docs/cli/audit).
* `.env` holds the connection settings from [Connect to an Instance](https://fusionauth.io/docs/cli/#connect-to-an-instance).
* `tests` runs every command against a FusionAuth instance.

## Run the Tests

The tests install the newest `@fusionauth/cli` from npm, start an instance with `kickstart:install` and `kickstart:start`, fill in the placeholders, and run each command file. The tests then stop and delete the instance with `kickstart:stop` and `kickstart:kill`. Run the tests from the `fusionauth-site` repository:

```shell
bash astro/extractedcode/example-cli/tests/test.sh
```

The tests need Docker, `curl`, `jq`, and `npm`, and free ports `9011`, `9200`, and `9600`. When the installed Node.js is older than the CLI requires, the tests download Node.js 24.

The tests skip the following command files, because the commands need a terminal:

* `commands/local/kickstart-install.sh` prompts for the admin user. The tests run `kickstart-install-unattended.sh` instead.

The tests run `commands/configuration/application-create-spa.sh` and `commands/local/kickstart-kill.sh` without a terminal first, and check that the commands ask for `--yes`. The tests then run the commands with `--yes`.
