#!/usr/bin/env bash
# Writes the commit of each repository's main branch into pins.txt.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$root/scripts/pins.sh"
PREVIEW_PINS=main pins | while read -r kind repo commit; do
    sed -i.bak -E "s#^($kind +$repo +)[0-9a-f]{40}#\1$commit#" "$root/pins.txt"
    echo "$repo ${commit:0:7}"
done
rm -f "$root/pins.txt.bak"
