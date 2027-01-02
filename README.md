# preview

Try what [r-jupyter](https://github.com/r-jupyter) has merged but not
released yet, on your own computer: the
[xeus-r](https://github.com/jupyter-xeus/xeus-r) kernel,
with the R packages and the JupyterLab extensions around it, and a notebook
that shows them.

Released versions will have a demo of their own. This is for what comes
next: it changes when the repositories do, and may break.

## Run it with pixi

[pixi](https://pixi.sh) installs everything the preview needs, R,
JupyterLab, compilers and Node.js included, inside this folder. You need
nothing else, on macOS (Apple silicon or Intel) or Linux (x86-64). Windows
isn't supported yet.

### 1. Install pixi

If `pixi --version` doesn't print a version:

```bash
curl -fsSL https://pixi.sh/install.sh | sh
```

or, with Homebrew, `brew install pixi`. Then open a new terminal, so that
`pixi` is on your `PATH`. Other ways: [pixi's installation
page](https://pixi.sh/latest/installation/).

### 2. Get the preview

```bash
git clone https://github.com/r-jupyter/preview
cd preview
```

### 3. Run it

```bash
pixi run preview
```

The first time, this:

1. installs R, JupyterLab, xeus-r, and the R packages and extensions that are released into `.pixi/`;
2. installs the others at the commits in [pins.txt](pins.txt);
3. starts JupyterLab, and opens a copy of `preview.ipynb` in your browser.
   What you run and change there is not kept: each preview starts from the
   notebook again.

It takes a few minutes. The next times, it starts
JupyterLab right away.

In the notebook, run the cells one by one (<kbd>Shift</kbd>+<kbd>Enter</kbd>),
and watch the notifications, at the bottom right, and the status bar, at the
bottom of the window, as much as the cells' outputs. **Run All** works too, and
stops at the error at the end, on purpose.

### 4. Stop it

In JupyterLab, **File › Shut Down**, or press <kbd>Ctrl</kbd>+<kbd>C</kbd>
twice in the terminal.

### The tasks

| Command | What it does |
| --- | --- |
| `pixi run preview` | Installs what is missing, then opens the notebook in JupyterLab |
| `pixi run setup` | Installs what is missing, or changed in `pins.txt`, and stops there |
| `pixi run check` | Runs the notebook without a browser, and checks the result |
| `pixi run ui-check` | Runs the notebook in JupyterLab, with Playwright |
| `pixi run media` | Takes the README's screenshots again |
| `pixi task list` | Lists them |

Each runs in the core environment. Add `-e additional` for [the additional
features](#additional-features): `pixi run -e additional preview`.

### If something goes wrong

- `pixi run setup` prints each step: the last one before the error says
  which component failed.
- To start over, delete what the preview installed, and run it again:

  ```bash
  rm -rf .pixi .jupyter .build
  pixi run preview
  ```

- Please [open an issue](https://github.com/r-jupyter/preview/issues), with
  your system and the output of `pixi run setup`.

## What it has

| Feature | R package | JupyterLab extension |
| --- | --- | --- |
| Errors as panels | [jupyter.errors](https://github.com/r-jupyter/jupyter.errors) | [jupyterlab-r-errors](https://github.com/r-jupyter/jupyterlab-r-errors) |
| Tables and HTML | [jupyter.display](https://github.com/r-jupyter/jupyter.display) | [jupyterlab-r-display](https://github.com/r-jupyter/jupyterlab-r-display), optional |
| Notifications | [jupyter.notifications](https://github.com/r-jupyter/jupyter.notifications) | [jupyterlab-r-notifications](https://github.com/r-jupyter/jupyterlab-r-notifications) |
| Status bar items | [jupyter.statusbar](https://github.com/r-jupyter/jupyter.statusbar) | [jupyterlab-r-statusbar](https://github.com/r-jupyter/jupyterlab-r-statusbar) |
| What works in this notebook | [jupyter](https://github.com/r-jupyter/jupyter), [hera](https://github.com/r-jupyter/hera) | what the extensions above announce |

It also installs [jupyterlab-r](https://github.com/r-jupyter/jupyterlab-r),
which will install all the extensions in one line once they are released. The
checks make sure that it lists the extensions the preview installs.

### What works in this notebook

`library(jupyter)` attaches the r-jupyter packages. When a notebook connects,
JupyterLab tells the kernel which protocols its extensions speak, and
`jupyter_sitrep()` checks each feature from end to end, the R package and the
extension:

![library(jupyter) and jupyter_sitrep() in the notebook, with each feature checked](docs/sitrep.png)

### Tables and HTML

jupyter.display shows data frames, tibbles and matrices as tables, with
their dimensions and column types, and htmltools tags as HTML, in a page of
their own. JupyterLab renders them without an extension:

![head(penguins) as a table, with its dimensions and column types](docs/display.png)

`display_options()` and `display_disable()` change how values show, such as
the most rows of a table. The optional extension jupyterlab-r-display adds a
**Display** panel to JupyterLab's right sidebar, which shows the same
settings and changes them:

![The Display panel, next to a table of 6 of its 344 rows](docs/display-panel.png)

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

An R error shows as a panel, with its chained causes. The backtrace opens with a
click, as here:

![An R error with its cause and backtrace](docs/error.png)

What is released comes from conda-forge, and the rest from its repository, at
the commit in [pins.txt](pins.txt).
Progress comes later
([#6](https://github.com/r-jupyter/preview/issues/6)).

## Additional features

Some packages are not part of `library(jupyter)`: a notebook attaches them
when it needs them, and most need JupyterLab extensions of their own. They
have an environment of their own too, with the core features and them, and
a notebook, `additional.ipynb`:

```bash
pixi run -e additional preview
```

| Feature | R package | JupyterLab extension |
| --- | --- | --- |
| Jupyter widgets | [jupyter.widgets](https://github.com/r-jupyter/jupyter.widgets) | [jupyterlab_widgets](https://github.com/jupyter-widgets/ipywidgets), as for Python |
| htmlwidgets | [jupyter.htmlwidgets](https://github.com/r-jupyter/jupyter.htmlwidgets) | [jupyterlab-r-htmlwidget](https://github.com/r-jupyter/jupyterlab-r-htmlwidget) |
| Cell progress | [jupyter.progress](https://github.com/r-jupyter/jupyter.progress) | [jupyterlab-r-progress](https://github.com/r-jupyter/jupyterlab-r-progress) |
| Clickable code | [jupyter.run](https://github.com/r-jupyter/jupyter.run) | [jupyterlab-r-run](https://github.com/r-jupyter/jupyterlab-r-run) |
| Code completion | [jupyter.completion](https://github.com/r-jupyter/jupyter.completion) | [jupyterlab-r-completion](https://github.com/r-jupyter/jupyterlab-r-completion), for the prompt of `browser()` |

jupyter.widgets has the widgets of ipywidgets, as R6 objects in sync with
the page, and `interact()`, which makes controls for a function's arguments
and shows what it prints and plots. jupyter.htmlwidgets shows htmlwidgets,
such as DT tables or leaflet maps, live. jupyter.progress is a progressr
handler: progress reported with progressr, or with cli and purrr through
it, shows as a thin bar on the cell that runs, and nothing in its output. A
long computation can also show as a notification, which says how it ended, and
in the status bar.

jupyter.run makes links of code in outputs: a click runs it in a new cell. Links of
a saved or shared notebook only insert the cell. The panels of errors have such
links too, for the code that an error says to run.

jupyter.completion completes code from what is in the R session: the columns of a
pipeline, the arguments that go through `...`, the members of objects. Packages
can complete the arguments of their own functions. With its extension, it also
completes at the prompt of `browser()`, which shows as a cell, with the calls that led
there. It needs xeus-r and hera
1.1.0, which aren't released: this environment builds the kernel, which takes a
few minutes more the first time. The core environment has the released ones.

![Progress as a bar on the cell, as a notification and in the status bar](docs/progress.png)

They come from their repositories, at the commits in
[pins-additional.txt](pins-additional.txt). The core environment doesn't
install them, so its checks show that the core features work without them.

## Keep it current

```bash
git pull
pixi run setup
```

`setup` installs what changed in `pins.txt`, and skips the rest;
`pixi run -e additional setup` does the same for the additional
environment, with `pins-additional.txt`. `pixi run
preview` runs it too.

To try what is merged now, rather than what is pinned, with the main branch
of each repository in the pins:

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
tables and HTML, the notifications, the status bar, also on a page opened later, and the error
panel. With `-e additional`, both run `additional.ipynb`, and check the
widgets, which R and the page both change, an htmlwidget, the links that run
code, and code completion.

`pixi run media` takes the screenshots above again, the same way.

CI runs both on Linux, in both environments, with the pinned commits and with
the main branches, on each change and each week, when it runs on macOS too: it
is where the repositories are tested together.
