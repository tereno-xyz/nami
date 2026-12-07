#!/usr/bin/env bash
# Export the NAMI companion for the web console (Full motion).
# Output: packages/dashboard/assets/companion-web/ (served at /companion-web/).
# Needs Godot 4.3 and its web_nothreads_release export template.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../../packages/dashboard/assets/companion-web"
godot_bin="${GODOT:-godot}"

rm -rf "$out"
mkdir -p "$out"
"$godot_bin" --headless --path "$here" --import >/dev/null 2>&1 || true
"$godot_bin" --headless --path "$here" --export-release "Web" "$out/index.html"

# Pre-compressed copies; the dashboard serves them to clients that accept gzip.
for f in "$out"/index.wasm "$out"/index.js "$out"/index.pck; do
  [ -f "$f" ] && gzip -9 -k -f "$f"
done
ls -la "$out"
