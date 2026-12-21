#!/usr/bin/env bash
# Writes the commit of each repository's main branch into pins.txt and
# pins-additional.txt.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$root/scripts/pins.sh"
PREVIEW_SET=additional PREVIEW_PINS=main pins | while read -r kind repo commit; do
    for file in "$root/pins.txt" "$root/pins-additional.txt"; do
        sed -i.bak -E "s#^($kind +$repo +)[0-9a-f]{40}#\1$commit#" "$file"
        rm -f "$file.bak"
    done
    echo "$repo ${commit:0:7}"
done
