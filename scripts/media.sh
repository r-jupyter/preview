#!/usr/bin/env bash
# Takes the README's screenshots, in docs/, from the preview notebook run in
# JupyterLab: ui-tests/tests/media.spec.ts.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../ui-tests"
jlpm install
jlpm playwright install chromium --only-shell
jlpm playwright test --grep @media
