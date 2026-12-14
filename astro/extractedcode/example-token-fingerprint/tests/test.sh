#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

if command -v node >/dev/null 2>&1; then
  node --test tests/fingerprint.test.js
elif command -v docker >/dev/null 2>&1; then
  docker run --rm -v "$PROJECT_DIR:/work" -w /work node:22-alpine node --test tests/fingerprint.test.js
else
  echo "Node.js or Docker is required to test this example." >&2
  exit 1
fi
