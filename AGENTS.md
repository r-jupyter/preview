# AGENTS.md

Instructions for coding agents and contributors. This file is public.

## What this is

A preview of what r-jupyter has merged but not released: xeus-r built
from source, the R packages and the JupyterLab extensions, installed
together in a pixi environment, with `preview.ipynb` to show them. Released
versions will have their own demo; this repository is not it.

- `pins.txt`: each component, in install order, at a commit.
- `scripts/setup.sh`: installs them into the environment, skipping those
  already at their commit (stamps in `$CONDA_PREFIX/share/r-jupyter-preview`).
- `scripts/check.py`: what CI checks without a frontend: what is installed,
  and the notebook runs on the kernel.
- `ui-tests/tests/preview.spec.ts`: the notebook in JupyterLab, cell by
  cell, and what each feature shows there.
- `preview.ipynb`: the tour, in R, one section per feature.
- `docs/`: the README's screenshots, taken by `pixi run media`
  (`ui-tests/tests/media.spec.ts`). Take them again when the notebook or
  what it shows changes. Screenshots, not GIFs.

## Rules

- **Pins are commits of main branches**, never of forks or of pull
  requests. Move them with `pixi run pin`, after `PREVIEW_PINS=main pixi run
  check` passes, and say in the commit what changed.
- **Don't work around a component's bug here.** Fix it where it lives, and
  pin it once merged. CI's run with the main branches is there to find
  them.
- **The notebook shows what a user would do**, with each package's public
  API. A feature in the notebook is checked in `scripts/check.py` and in
  `ui-tests/`. The UI test finds cells by how their source starts: keep
  those starts when editing the notebook.
- **Keep the environment apart** from the user's own R and Jupyter setup
  (`[activation.env]` in `pixi.toml`).
- A component joins when its R package and its extension are both merged.
  It leaves for the demo once released.
