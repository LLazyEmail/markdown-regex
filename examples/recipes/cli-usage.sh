#!/usr/bin/env bash
# Recipe: use the JSON CLI from a shell script or CI step.
#
# Requires `jq` for the counting step. Self-checking: exits non-zero if the
# output changes.
#
# Run: pnpm run build && bash examples/recipes/cli-usage.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

doc="$(mktemp)"
trap 'rm -f "$doc"' EXIT
cat > "$doc" <<'MD'
# Guide

## Install

Read the [docs](https://example.com/docs).

```md
[ignored](https://inside-code.test)
```
MD

echo "== links (file argument) =="
node dist/cli.js links "$doc"

echo "== headers (stdin) =="
cat "$doc" | node dist/cli.js headers -

links=$(node dist/cli.js links "$doc" | jq 'length')
headers=$(node dist/cli.js headers "$doc" | jq 'length')
test "$links" = "1"
test "$headers" = "2"
echo "OK: $links link, $headers headers"
