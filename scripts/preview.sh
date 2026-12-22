#!/usr/bin/env bash
# Opens a copy of the notebook of the environment in JupyterLab:
# preview.ipynb, or additional.ipynb in the additional environment. The
# copies are in .build/notebooks/, which git ignores: what you run and change
# there is not kept, and the next preview starts from the notebooks again.
# Arguments are passed on to JupyterLab.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dir="$root/.build/notebooks"
rm -rf "$dir"
mkdir -p "$dir"
cp "$root/preview.ipynb" "$root/additional.ipynb" "$dir/"
notebook=preview.ipynb
if [[ "${PREVIEW_SET:-}" == "additional" ]]; then
    notebook=additional.ipynb
fi
cd "$dir"
exec jupyter lab --ServerApp.root_dir="$dir" "$notebook" "$@"
