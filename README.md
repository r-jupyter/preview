# preview

Try what [r-jupyter](https://github.com/r-jupyter) has merged but not
released yet, on your own computer: the
[xeus-r](https://github.com/jupyter-xeus/xeus-r) kernel, built from source,
with the R packages and the JupyterLab extensions around it, and a notebook
that shows them.

Released versions will have a demo of their own. This is for what comes
next: it changes when the repositories do, and may break.

## Try it

You need [pixi](https://pixi.sh), on macOS or Linux. It installs everything
else, compilers included, in this folder only.

```bash
git clone https://github.com/r-jupyter/preview
cd preview
pixi run preview
```

The first run builds xeus-r and the extensions, which takes a few minutes.
Then JupyterLab opens `preview.ipynb`: run its cells, and watch the status
bar and the notifications as much as the cells.

## What it has

| Feature | R package | JupyterLab extension |
| --- | --- | --- |
| Errors as panels | the kernel, [xeus-r](https://github.com/jupyter-xeus/xeus-r) | [jupyterlab-r-errors](https://github.com/r-jupyter/jupyterlab-r-errors) |
| Notifications | [jupyter.notifications](https://github.com/r-jupyter/jupyter.notifications) | [jupyterlab-r-notifications](https://github.com/r-jupyter/jupyterlab-r-notifications) |
| Status bar items | [jupyter.statusbar](https://github.com/r-jupyter/jupyter.statusbar) | [jupyterlab-r-statusbar](https://github.com/r-jupyter/jupyterlab-r-statusbar) |
| What the frontend supports | [hera](https://github.com/r-jupyter/hera) | [jupyterlab-frontend-capabilities](https://github.com/r-jupyter/jupyterlab-frontend-capabilities) |

### What JupyterLab tells R

When a notebook connects, JupyterLab tells the kernel which protocols its
extensions speak, and R packages read it with hera:

![The protocols JupyterLab announced, listed from R](docs/capabilities.png)

### Notifications

`notify()` and its variants show JupyterLab notifications, outside the
cell, and a notification can show progress while the code runs:

![Notifications sent from R](docs/notifications.png)

### The status bar

`status_item()` puts a text in JupyterLab's status bar, and updates it while
the cell runs, here at "Simulating: 40%", bottom right:

![A status item updated while the cell runs](docs/statusbar.png)

A page opened later, here a second browser tab, gets the items already
shown:

![The same item on a page opened later](docs/statusbar-other-page.png)

The status items are outlined in orange in these screenshots only.

### Errors

An R error shows as a panel, with its chained causes and the backtrace:

![An R error with its cause and backtrace](docs/error.png)

Each comes from its repository, at the commit in [pins.txt](pins.txt).
Widgets, htmlwidgets and progress bars come later:
[#1](https://github.com/r-jupyter/preview/issues/1).

## Keep it current

```bash
git pull
pixi run setup
```

`setup` installs what changed in `pins.txt`, and skips the rest. `pixi run
preview` runs it too.

To try what is merged now, rather than what is pinned, with the main branch
of each repository:

```bash
PREVIEW_PINS=main pixi run setup
```

and `pixi run setup` to go back to the pins.

## Apart from your own setup

The preview has its own R, JupyterLab, settings, kernels and extensions, in
`.pixi/` and `.jupyter/`. It doesn't read your R library, `.Rprofile` or
`.Renviron`, nor your Jupyter settings, and changes none of them. To remove
it, delete the folder.

## Checks

```bash
pixi run check
```

checks that the kernel and the extensions are installed, and runs the
notebook. Then

```bash
pixi run ui-check
```

runs it in JupyterLab, with [Playwright](https://playwright.dev), and checks
what each feature shows there: what the frontend tells the kernel, the
notifications, the status bar, also on a page opened later, and the error
panel.

`pixi run media` takes the screenshots above again, the same way.

CI runs both on Linux and macOS, with the pinned commits and with the main
branches, each week and on each change: it is where the repositories are
tested together.
