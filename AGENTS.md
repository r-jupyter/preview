# AGENTS.md

Instructions for coding agents and contributors. This file is public.

## What this is

A preview of what r-jupyter has merged but not released: the R packages and
the JupyterLab extensions, installed together in a pixi environment, with
those that are released, from conda-forge, and `preview.ipynb` to show them. Released
versions will have their own demo; this repository is not it.

- `pins.txt`: each component that is not released, in install order, at a
  commit.
- Two pixi environments: `default`, the core features, those
  `library(jupyter)` attaches, and `additional`, the core features and
  the packages a notebook attaches on its own, such as jupyter.widgets and
  jupyter.htmlwidgets, with `pins-additional.txt` and `additional.ipynb`.
  `PREVIEW_SET=additional`, set by the environment, switches the scripts
  to them. The core environment never installs the additional components.
- The kernel and hera are the released ones in the core environment. The
  additional one builds those of their main branches, over the released ones,
  as jupyter.completion needs 1.1.0. Once 1.1.0 is on conda-forge, remove these
  two pins, `install_kernel()` and what it builds with in `pixi.toml`.
- `scripts/setup.sh`: installs them into the environment, skipping those
  already at their commit (stamps in `$CONDA_PREFIX/share/r-jupyter-preview`).
- `scripts/check.py`: what CI checks without a frontend: what is installed,
  and the notebook runs on the kernel.
- `ui-tests/tests/preview.spec.ts`: the notebook in JupyterLab, cell by
  cell, and what each feature shows there.
- `preview.ipynb`: the tour, in R, one section per feature. `pixi run
  preview` opens a copy, in `.build/notebooks/`, so a run leaves the
  notebooks unchanged;
  `additional.ipynb`, the tour of the additional features
  (`ui-tests/tests/additional.spec.ts`).
- `ui-tests/tests/settings.spec.ts`: a setting of JupyterLab, where progress
  shows, and the R option that follows it.
- `ui-tests/tests/display.spec.ts`: the figures of jupyter.display's article,
  from its demo notebook: as below, with `TABLES_NOTEBOOK=<file>` too.
- `ui-tests/tests/articles.spec.ts`: the figures about progress of the
  articles of jupyter.progress, jupyter.notifications and jupyter.statusbar,
  with `MEDIA_DIR=<folder> pixi run -e additional media`.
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
- A component joins when its R package and its extension are both merged:
  in the core environment if `library(jupyter)` attaches it, in the
  additional one otherwise.
  Once released, it leaves the pins, and comes from conda-forge.
