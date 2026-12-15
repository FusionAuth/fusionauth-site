#!/usr/bin/env bash
# starts claude code in a fresh demo dir with a copy of the plugin from this checkout
set -euo pipefail
SOURCE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# neutral paths, so the recording shows no home directory
PLUGIN=/tmp/fusionauth-plugin
WORK=/tmp/fusionauth-demo
rm -rf "$PLUGIN" "$WORK" && mkdir -p "$PLUGIN" "$WORK"
cp -R "$SOURCE/.claude-plugin" "$SOURCE/.mcp.json" "$SOURCE/skills" "$SOURCE/README.md" "$SOURCE/LICENSE.txt" "$PLUGIN/"
cd "$WORK"
# drop vars inherited from a parent claude session
for var in $(env | grep -o '^CLAUDE[A-Z_]*' | sort -u); do unset "$var"; done
# claude.ai connectors at the same URL would hide the plugin's MCP server
export ENABLE_CLAUDEAI_MCP_SERVERS=false
# no update banner on camera
export DISABLE_UPDATES=1
P=mcp__plugin_fusionauth_fusionauth-docs
exec claude --plugin-dir "$PLUGIN" --permission-mode default \
  --allowedTools "Bash" "Read" "Write" "WebFetch(domain:fusionauth.io)" "Skill" \
  "${P}__ask_fusionauth_question" "${P}__search_fusionauth_sources"
