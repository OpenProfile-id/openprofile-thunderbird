#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./extension/manifest.json').version")
[[ "$version" =~ ^[0-9]+[.][0-9]+[.][0-9]+$ ]]
mkdir -p dist
file="dist/openprofile-thunderbird-$version.xpi"
git archive --format=zip --output="$file" HEAD:extension
unzip -tq "$file" >/dev/null
unzip -p "$file" manifest.json | cmp - extension/manifest.json
echo "$file"
