"""Cheap checks for every skills/<name>/SKILL.md (frontmatter, line length, step numbers, no pinned FusionAuth version), the plugin manifests, the bundled compose file, and the Kickstart template."""

import json
import re
import sys
from pathlib import Path

# limits from the Agent Skills spec
NAME = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
MAX_NAME, MAX_DESCRIPTION = 64, 1024
# the docs page shows each skill in a code block that doesn't wrap
MAX_LINE = 80
KICKSTART_PLACEHOLDERS = ("__KICKSTART_KEY__", "__ADMIN_EMAIL__", "__ADMIN_PASSWORD__", "__CLIENT_SECRET__")
# a three-part version would go stale; the compose file carries the pin
VERSION = re.compile(r"(?<![\d.])\d+\.\d+\.\d+(?![\d.]*\d)")
FENCE = re.compile(r"^ *(```|~~~)")
STEP = re.compile(r"^(\d+)\. ")


def frontmatter(text):
    match = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    if not match:
        return None
    fields, key = {}, None
    for line in match[1].splitlines():
        # indented lines continue the previous value, as in YAML
        if line.startswith(" ") and key:
            fields[key] = f"{fields[key]} {line.strip()}".strip()
            continue
        key, sep, value = line.partition(":")
        key = key.strip() if sep else None
        if key:
            fields[key] = value.strip()
    return fields


def check(skill):
    errors = []
    directory = skill.parent.name
    text = skill.read_text()

    fields = frontmatter(text)
    if fields is None:
        return ["missing frontmatter between --- lines at the top of the file"]
    name, description = fields.get("name", ""), fields.get("description", "")
    if name != directory:
        errors.append(f'frontmatter name "{name}" must match its directory "{directory}"')
    if not NAME.match(name) or len(name) > MAX_NAME:
        errors.append(f'frontmatter name "{name}" must be lowercase words joined by hyphens, at most {MAX_NAME} characters')
    if not description:
        errors.append("frontmatter description is missing")
    elif len(description) > MAX_DESCRIPTION:
        errors.append(f"frontmatter description is {len(description)} characters, more than {MAX_DESCRIPTION}")

    in_code, step = False, 0
    for number, line in enumerate(text.splitlines(), 1):
        if FENCE.match(line):
            in_code = not in_code
        elif not in_code and len(line) > MAX_LINE:
            errors.append(f"line {number} is {len(line)} characters; wrap it at {MAX_LINE} so it reads on the docs page")
        # agents read the raw file, so steps count up instead of the docs' all-"1." style
        if not in_code and (item := STEP.match(line)):
            step += 1
            if int(item[1]) != step:
                errors.append(f"line {number} is step {item[1]}; number it {step}")
        elif not in_code and line[:1] not in ("", " "):
            # unindented text ends the list, so the next list starts at 1
            step = 0
        for version in VERSION.findall(line):
            errors.append(f"line {number} names version {version}; link to docs that track the pinned release instead")
    return errors


def server_urls(servers):
    return {name: server.get("url") for name, server in servers.items()}


def check_manifests():
    errors = []
    try:
        claude = json.loads(Path(".claude-plugin/plugin.json").read_text())
        openai = json.loads(Path("plugin.json").read_text())
        claude_mcp = json.loads(Path(".mcp.json").read_text())["mcpServers"]
        openai_mcp = json.loads(Path("mcp.json").read_text())["mcpServers"]
    except (OSError, ValueError, KeyError) as error:
        return [f"can't read a manifest: {error}"]
    for key in ("name", "description", "license", "repository"):
        if claude.get(key) != openai.get(key):
            errors.append(f'"{key}" differs between .claude-plugin/plugin.json and plugin.json')
    # both directories need a version; scripts/update_fusionauth_version.sh sets it to the pinned FusionAuth release
    if not claude.get("version") or claude.get("version") != openai.get("version"):
        errors.append('"version" must be set and match in .claude-plugin/plugin.json and plugin.json; run scripts/update_fusionauth_version.sh')
    openai_privacy = openai.get("extensions", {}).get("com.openai", {}).get("interface", {}).get("privacyPolicyURL")
    if not claude.get("privacyPolicyUrl") or claude.get("privacyPolicyUrl") != openai_privacy:
        errors.append('"privacyPolicyUrl" in .claude-plugin/plugin.json must be set and match "privacyPolicyURL" in plugin.json')
    if server_urls(claude_mcp) != server_urls(openai_mcp):
        errors.append("MCP servers differ between .mcp.json and mcp.json")
    return errors + check_compose() + check_kickstart() + check_openai_limits(openai.get("extensions", {}).get("com.openai", {}))


def check_compose():
    # the install skill copies this file instead of downloading one, so the plugin runs the reviewed version
    bundled = Path("skills/install-fusionauth-docker/docker-compose.yml.txt")
    if not bundled.is_file():
        return [f"{bundled} is missing; the install skill copies it"]
    # the Claude directory blocks a plugin that reads credentials from the user's environment, so only INSTALLATION_SOURCE may stay a variable
    variables = set(re.findall(r"\$\{([A-Za-z_][A-Za-z0-9_]*)", bundled.read_text())) - {"INSTALLATION_SOURCE"}
    if variables:
        return [f"{bundled} reads {', '.join(sorted(variables))} from the environment; run scripts/update_fusionauth_version.sh to regenerate it"]
    # the install skill replaces these placeholders with random passwords
    missing = [p for p in ("example_postgres_password_change_me", "example_fusionauth_password_change_me") if p not in bundled.read_text()]
    if missing:
        return [f"{bundled} lacks {', '.join(missing)}; the install skill replaces them, so run scripts/update_fusionauth_version.sh to regenerate it"]
    return []


def check_kickstart():
    # the install skill fills in these placeholders, and the integrate skill relies on the Application Id
    template = Path("skills/install-fusionauth-docker/kickstart.json.txt")
    if not template.is_file():
        return [f"{template} is missing; the install skill copies it"]
    text = template.read_text()
    errors = [f"{template} lacks {p}; the install skill replaces it" for p in KICKSTART_PLACEHOLDERS if p not in text]
    install = Path("skills/install-fusionauth-docker/SKILL.md").read_text()
    errors += [f"skills/install-fusionauth-docker/SKILL.md doesn't replace {p}, which {template} uses" for p in KICKSTART_PLACEHOLDERS if p not in install]
    errors += [f"{template} has {p}, which nothing replaces" for p in sorted(set(re.findall(r"__[A-Z_]+__", text)) - set(KICKSTART_PLACEHOLDERS))]
    try:
        kickstart = json.loads(text)
    except json.JSONDecodeError as error:
        return errors + [f"{template} isn't valid JSON: {error}"]
    application_id = kickstart.get("variables", {}).get("applicationId", "")
    for skill in ("install-fusionauth-docker", "integrate-fusionauth"):
        if application_id not in Path(f"skills/{skill}/SKILL.md").read_text():
            errors.append(f"skills/{skill}/SKILL.md doesn't name the Local development Application Id {application_id} from {template}")
    return errors


def check_openai_limits(extension):
    # limits the OpenAI portal enforces, which otherwise only show up after an upload
    errors = []
    interface, review = extension.get("interface", {}), extension.get("review", {})
    for key in ("displayName", "shortDescription"):
        if len(interface.get(key, "")) > 30:
            errors.append(f'interface "{key}" in plugin.json is longer than 30 characters')
    prompts = interface.get("defaultPrompt", [])
    if len(prompts) > 3 or any(len(prompt) > 128 for prompt in prompts):
        errors.append('interface "defaultPrompt" in plugin.json needs at most 3 prompts of at most 128 characters')
    for key in ("websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"):
        if not interface.get(key, "").startswith("https://"):
            errors.append(f'interface "{key}" in plugin.json must be an HTTPS URL')
    for key in ("logo", "composerIcon"):
        path = interface.get(key, "")
        if not path.startswith("./") or not Path(path).is_file():
            errors.append(f'interface "{key}" in plugin.json must be a ./ path to an image in the plugin')
    cases = review.get("test_cases", {})
    if len(cases.get("positive", [])) != 5 or len(cases.get("negative", [])) != 3:
        errors.append('review "test_cases" in plugin.json needs exactly 5 positive and 3 negative cases')
    if not review.get("demo_recording_url"):
        errors.append('review "demo_recording_url" in plugin.json is required for MCP review')
    if not extension.get("publication", {}).get("release_notes"):
        errors.append('publication "release_notes" in plugin.json is required for MCP review')
    return errors


def main():
    skills = sorted(Path("skills").glob("*/SKILL.md"))
    if not skills:
        print("No skills/<name>/SKILL.md files found.", file=sys.stderr)
        return 1
    failed = False
    for skill in skills:
        errors = check(skill)
        if errors:
            failed = True
            print(f"FAIL {skill}")
            for error in errors:
                print(f"  {error}")
        else:
            print(f"ok   {skill}")
    errors = check_manifests()
    if errors:
        failed = True
        print("FAIL plugin manifests")
        for error in errors:
            print(f"  {error}")
    else:
        print("ok   plugin manifests")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
