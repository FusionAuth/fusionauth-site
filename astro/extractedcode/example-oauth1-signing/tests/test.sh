#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

run() {
  rm -rf build
  javac -d build src/*.java tests/*.java
  java -cp build OAuth1AuthorizationHeaderBuilderTest
}

if command -v javac >/dev/null 2>&1; then
  run
elif command -v docker >/dev/null 2>&1; then
  docker run --rm -v "$PROJECT_DIR:/work" -w /work eclipse-temurin:21-jdk \
    bash -c 'rm -rf build && javac -d build src/*.java tests/*.java && java -cp build OAuth1AuthorizationHeaderBuilderTest'
else
  echo "A JDK or Docker is required to test this example." >&2
  exit 1
fi
