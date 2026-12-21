# Reads the pins: prints "kind repository commit" for each component, from
# pins.txt, then pins-additional.txt in the additional environment
# (PREVIEW_SET=additional). With PREVIEW_PINS=main, the commit is the current
# main branch of each repository, to try the preview with what is merged
# rather than what is pinned.

pin_files() {
    local root
    root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
    echo "$root/pins.txt"
    if [[ "${PREVIEW_SET:-}" == "additional" ]]; then
        echo "$root/pins-additional.txt"
    fi
}

pins() {
    pin_files | while read -r file; do
        grep -vE '^\s*(#|$)' "$file"
    done | while read -r kind repo commit; do
        if [[ "${PREVIEW_PINS:-}" == "main" ]]; then
            commit="$(git ls-remote "https://github.com/$repo.git" refs/heads/main | cut -f1)"
        fi
        echo "$kind $repo $commit"
    done
}
