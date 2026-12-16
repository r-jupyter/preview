# Reads pins.txt: prints "kind repository commit" for each component. With
# PREVIEW_PINS=main, the commit is the current main branch of each repository,
# to try the preview with what is merged rather than what is pinned.

pins() {
    local root
    root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
    grep -vE '^\s*(#|$)' "$root/pins.txt" | while read -r kind repo commit; do
        if [[ "${PREVIEW_PINS:-}" == "main" ]]; then
            commit="$(git ls-remote "https://github.com/$repo.git" refs/heads/main | cut -f1)"
        fi
        echo "$kind $repo $commit"
    done
}
