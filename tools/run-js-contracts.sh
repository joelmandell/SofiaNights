#!/usr/bin/env bash
# Keep the release and quality gates in sync as new fixtures are added.
set -eu
cd "$(dirname "$0")/.."
for file in game/js/*.js tools/test-*.js; do
  node --check "$file"
done
for file in tools/test-*.js; do
  echo "Running $file"
  node "$file"
done
