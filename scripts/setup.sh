#!/usr/bin/env bash
# Installs the components of the pins into the pixi environment, in order,
# from their source at the pinned commit. A component already installed at
# its commit, with the same R and Python, is skipped, so running it again is
# quick; a new R or Python, as after `pixi update`, rebuilds everything.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$root/scripts/pins.sh"

: "${CONDA_PREFIX:?Run it through pixi: pixi run setup}"
build="$root/.build"
stamps="$CONDA_PREFIX/share/r-jupyter-preview"
mkdir -p "$build" "$stamps"

# What the components are built with: a change rebuilds them.
toolchain="R $(Rscript -e 'cat(format(getRversion()))'), Python $(python -c 'import platform; print(platform.python_version())')"

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

# Downloads the source of a repository at a commit, and prints its directory.
fetch() {
    local repo=$1 commit=$2 dir="$build/src/${1//\//-}-$2"
    if [[ ! -d "$dir" ]]; then
        mkdir -p "$dir.tmp"
        curl -fsSL "https://codeload.github.com/$repo/tar.gz/$commit" |
            tar -xz -C "$dir.tmp" --strip-components 1
        mv "$dir.tmp" "$dir"
    fi
    echo "$dir"
}

install_kernel() {
    # A build folder for each environment, as they share the sources.
    local src=$1 dir
    dir="$src/build-$(basename "$CONDA_PREFIX")"
    cmake -S "$src" -B "$dir" -G Ninja \
        -DCMAKE_BUILD_TYPE=Release \
        -DCMAKE_PREFIX_PATH="$CONDA_PREFIX" \
        -DCMAKE_INSTALL_PREFIX="$CONDA_PREFIX" \
        -DCMAKE_INSTALL_LIBDIR=lib
    cmake --build "$dir" --parallel
    cmake --install "$dir"
}

install_r() {
    R CMD INSTALL "$1"
}

install_extension() {
    # The environment has JupyterLab and the build tools: no isolated build,
    # and no dependencies from PyPI.
    python -m pip install --no-build-isolation --no-deps --quiet "$1"
}

pins | while read -r kind repo commit; do
    name="${repo#*/}"
    stamp="$stamps/$name"
    if [[ -f "$stamp" && "$(cat "$stamp")" == "$commit $toolchain" ]]; then
        echo "$name: installed at ${commit:0:7}"
        continue
    fi
    step "$name at ${commit:0:7}"
    src="$(fetch "$repo" "$commit")"
    "install_$kind" "$src"
    echo "$commit $toolchain" > "$stamp"
done

if [[ "${PREVIEW_SET:-}" == "additional" ]]; then
    step "Ready: pixi run -e additional preview"
else
    step "Ready: pixi run preview"
fi
