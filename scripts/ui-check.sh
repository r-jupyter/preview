#!/usr/bin/env bash
# Runs the notebook of the environment in JupyterLab with Playwright
# (ui-tests/): preview.ipynb, or additional.ipynb in the additional
# environment.
# PLAYWRIGHT_WITH_DEPS=1 also installs the browser's system libraries, as CI
# needs on Linux.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../ui-tests"
jlpm install
if [[ -n "${PLAYWRIGHT_WITH_DEPS:-}" ]]; then
    jlpm playwright install chromium --only-shell --with-deps
else
    jlpm playwright install chromium --only-shell
fi
# The README's media are `pixi run media`.
if [[ "${PREVIEW_SET:-}" == "additional" ]]; then
    specs=(tests/additional.spec.ts tests/settings.spec.ts)
else
    specs=(tests/preview.spec.ts)
fi
jlpm playwright test --grep-invert @media "${specs[@]}" "$@"
