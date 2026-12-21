#!/usr/bin/env bash
# Opens the notebook of the environment in JupyterLab: preview.ipynb, or
# additional.ipynb in the additional environment.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
if [[ "${PREVIEW_SET:-}" == "additional" ]]; then
    exec jupyter lab additional.ipynb
fi
exec jupyter lab preview.ipynb
