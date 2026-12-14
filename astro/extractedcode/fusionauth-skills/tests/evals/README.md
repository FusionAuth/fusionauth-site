# Skill Evals

Eval cases for the FusionAuth plugin's skills, for [`claude plugin eval`](https://code.claude.com/docs/en/plugin-evals). The cases live under `tests/`, so the published plugin doesn't ship them.

Each case gives Claude read-only tools, so no run starts Docker or changes files. The cases check that the right skill loads, and that the answer follows the skill: the Kickstart setup, the Local development Application, the rule that the user copies the client secret, and the guidance on token validation, token storage, and logout.

Run the suite from the plugin folder, `astro/extractedcode/fusionauth-skills`:

```shell-session
claude plugin eval . --eval-dir tests/evals --runs 1 --no-publish
```

Every run calls the model and counts against your plan or API bill. `--runs 1` keeps a check cheap. Drop the flag to use three runs per case, which makes the with-plugin and without-plugin scores more reliable.
