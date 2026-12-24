#!/usr/bin/env bash
# clear-test-files.sh <folder>: removes what the Mac's tests left in it more than a day ago, and nothing else (test-mac.sh).
set -euo pipefail
FOLDER=${1:-}
[ -n "$FOLDER" ] && [ -d "$FOLDER" ] || exit 0
H='[0-9A-F]'
H4="$H$H$H$H"
UUID="$H4$H4-$H4-$H4-$H4-$H4$H4$H4"
old() { find "$FOLDER" -mindepth 1 -maxdepth 1 -mtime +0 "$@" -print0; }
{
  old -type d -name "fullvision-tests-$UUID"
  old -type d -name "add-work-$UUID"
  old -type f -name "$UUID.pdf"
  # Any app may make a folder named by a UUID. The tests' have a store in them.
  old -type d -name "$UUID" | while IFS= read -r -d '' one; do
    if [ -f "$one/store.sqlite" ]; then printf '%s\0' "$one"; fi
  done
} | xargs -0 rm -rf --
