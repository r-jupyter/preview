"""Checks that the preview is installed and works: the xr kernel and the
JupyterLab extensions are there, and the notebook of the environment runs
on the kernel. In the core environment, preview.ipynb: its last cell fails
on purpose, and its error must carry the structure the errors extension
shows. In the additional environment (PREVIEW_SET=additional),
additional.ipynb, with its widgets. Writes the notebook it ran to .build/."""

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import nbformat
from jupyter_client.manager import start_new_kernel
from nbclient import NotebookClient

root = Path(__file__).resolve().parent.parent
failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


kernels = json.loads(
    subprocess.run(
        ["jupyter", "kernelspec", "list", "--json"],
        check=True, capture_output=True, text=True,
    ).stdout
)["kernelspecs"]
check("xr" in kernels, "the xr kernel is installed")

extensions = subprocess.run(
    ["jupyter", "labextension", "list"],
    check=True, capture_output=True, text=True,
)
listing = extensions.stdout + extensions.stderr
for name in [
    "@r-jupyter/jupyterlab-display",
    "@r-jupyter/jupyterlab-errors",
    "@r-jupyter/jupyterlab-notifications",
    "@r-jupyter/jupyterlab-statusbar",
]:
    line = next((l for l in listing.splitlines() if name + " " in l), "")
    check("enabled" in line and "OK" in line, f"{name} is enabled")

# jupyterlab-r, the metapackage of the extensions, lists those the preview
# installs.
from importlib.metadata import PackageNotFoundError, requires, version

try:
    required = [
        re.split(r"[<>=!~ ;\[]", r, maxsplit=1)[0] for r in requires("jupyterlab-r")
    ]
    missing = []
    for name in required:
        try:
            version(name)
        except PackageNotFoundError:
            missing.append(name)
    check(not missing, f"jupyterlab-r's extensions are installed {missing or ''}".strip())
except PackageNotFoundError:
    check(False, "jupyterlab-r is installed")

def run_notebook(name, setup=None):
    """Runs a notebook on the kernel, writes it to .build/, and returns it
    with its code cells."""
    notebook = nbformat.read(root / name, as_version=4)
    if setup:
        notebook.cells.insert(
            0, nbformat.v4.new_code_cell(setup, metadata={"tags": ["check"]})
        )
    client = NotebookClient(
        notebook, kernel_name="xr", timeout=120, resources={"metadata": {"path": str(root)}}
    )
    try:
        client.execute()
        check(True, f"{name} runs")
    except Exception as error:  # noqa: BLE001
        check(False, f"{name} runs: {error}")
    out = root / ".build" / name
    out.parent.mkdir(exist_ok=True)
    nbformat.write(notebook, out)

    code = [cell for cell in notebook.cells if cell.cell_type == "code"]
    for cell in code:
        errors = [o for o in cell.get("outputs", []) if o.output_type == "error"]
        expected = "raises-exception" in cell.metadata.get("tags", [])
        first = cell.source.splitlines()[0] if cell.source else ""
        check(bool(errors) == expected, f"{'fails' if expected else 'runs'}: {first}")
    return notebook, code, out


def outputs(code, start):
    cell = next((c for c in code if c.source.startswith(start)), None)
    return cell.get("outputs", []) if cell else []


def check_core():
    # Without JupyterLab, no errors extension asks the kernel for the
    # structure of errors: the option asks for it instead.
    notebook, code, out = run_notebook(
        "preview.ipynb", setup="options(xeusr.error_data = TRUE)"
    )

    # Headless, no frontend announces anything: the sitrep says so, and lists
    # the features of the R packages.
    sitrep = next((c for c in code if c.source.startswith("jupyter_sitrep()")), None)
    results = [
        o for o in (sitrep.get("outputs", []) if sitrep else [])
        if o.output_type == "execute_result"
    ]
    check(
        any("text/html" in o.get("data", {}) for o in results),
        "jupyter_sitrep() shows as HTML",
    )
    text = "".join(o.get("data", {}).get("text/plain", "") for o in results)
    check("R is running in the xeus-r kernel" in text, "jupyter_sitrep() finds the kernel")
    for feature in ["Errors", "Notifications", "Rich display", "Status bar"]:
        check(f"{feature}: " in text, f"jupyter_sitrep() lists {feature}")

    # jupyter.display: a data frame is a table, and htmltools tags a page of
    # their own, as the cells' results.
    def result_html(start):
        cell = next((c for c in code if c.source.startswith(start)), None)
        return "".join(
            o.get("data", {}).get("text/html", "")
            for o in (cell.get("outputs", []) if cell else [])
            if o.output_type == "execute_result"
        )

    table = result_html("head(penguins)")
    check('<table class="dataframe">' in table, "a data frame is an HTML table")
    check("A data frame: 6 \u00d7 8" in table, "the table has its dimensions")
    longer = result_html("display_options(")
    check("A data frame: 344 \u00d7 8" in longer, "display_options() sets the rows of tables")
    check(longer.count("<tr") < 20, "a larger table shows its first and last rows")
    check(
        result_html("htmltools::").startswith("<!doctype html>"),
        "htmltools tags are an HTML page",
    )

    last = code[-1].get("outputs", [])
    structured = [o for o in last if "application/vnd.r-jupyter.error+json" in o.get("data", {})]
    check(bool(structured), "the error carries its structure for jupyterlab-r-errors")

    return out


WIDGET_VIEW = "application/vnd.jupyter.widget-view+json"


def check_completion():
    """Asks the kernel to complete code, as a frontend does."""
    manager, client = start_new_kernel(kernel_name="xr")
    try:
        client.execute_interactive("library(jupyter.completion)", timeout=60)
        code = "penguins |> transform(ratio = bill_len / bill_dep) |> subset(rat"
        reply = client.complete(code, len(code), reply=True, timeout=30)["content"]
        check("ratio" in reply["matches"], "a column made in a pipeline is completed")
        code = "sapply(penguins, quantile, pro"
        reply = client.complete(code, len(code), reply=True, timeout=30)["content"]
        check("probs = " in reply["matches"], "arguments are completed through ...")
        code = "sapply(penguins, quantile, probs = "
        reply = client.inspect(code, len(code), reply=True, timeout=30)["content"]
        check(
            "probabilities" in reply.get("data", {}).get("text/plain", ""),
            "an argument is described",
        )
    finally:
        client.stop_channels()
        manager.shutdown_kernel(now=True)


def check_additional():
    listing_line = next(
        (l for l in listing.splitlines() if "@jupyter-widgets/jupyterlab-manager " in l), ""
    )
    check(
        "enabled" in listing_line and "OK" in listing_line,
        "@jupyter-widgets/jupyterlab-manager is enabled",
    )
    line = next(
        (l for l in listing.splitlines() if "@r-jupyter/jupyterlab-htmlwidget " in l), ""
    )
    check("enabled" in line and "OK" in line, "@r-jupyter/jupyterlab-htmlwidget is enabled")
    line = next(
        (l for l in listing.splitlines() if "@r-jupyter/jupyterlab-progress " in l), ""
    )
    check("enabled" in line and "OK" in line, "@r-jupyter/jupyterlab-progress is enabled")
    line = next((l for l in listing.splitlines() if "@r-jupyter/jupyterlab-run " in l), "")
    check("enabled" in line and "OK" in line, "@r-jupyter/jupyterlab-run is enabled")
    line = next(
        (l for l in listing.splitlines() if "@r-jupyter/jupyterlab-completion " in l), ""
    )
    check("enabled" in line and "OK" in line, "@r-jupyter/jupyterlab-completion is enabled")

    check_completion()

    notebook, code, out = run_notebook("additional.ipynb")

    # Widgets show as views of their models, whose state nbclient keeps in
    # the notebook's metadata.
    for start in ["slider <- IntSlider(", "interact(", "celsius <- FloatSlider("]:
        check(
            any(WIDGET_VIEW in o.get("data", {}) for o in outputs(code, start)),
            f"a widget shows: {start}",
        )
    state = (
        notebook.metadata.get("widgets", {})
        .get("application/vnd.jupyter.widget-state+json", {})
        .get("state", {})
    )
    models = [m for m in state.values() if m.get("model_name") == "OutputModel"]
    check(
        any(
            "image/png" in o.get("data", {})
            for m in models
            for o in m.get("state", {}).get("outputs", [])
        ),
        "interact() shows the plot in its output",
    )
    texts = [
        m["state"].get("value")
        for m in state.values()
        if m.get("model_name") == "FloatTextModel"
    ]
    check(68 in texts, "dlink() converts 20 \u00b0C to 68 \u00b0F")

    # Progress goes to the frontend, never to the output: no text bar.
    check(not outputs(code, "purrr::walk("), "purrr's progress leaves no output")
    result = "".join(
        o.get("data", {}).get("text/plain", "")
        for o in outputs(code, "squares <- function(")
    )
    check(
        result.strip() == "[1] 22140",
        "progressr's progress leaves only the result",
    )

    # Without the extension's announcement, an htmlwidget says what it needs.
    check(bool(outputs(code, "DT::datatable(")), "an htmlwidget shows")

    # Nor is there a link: no frontend said that it handles them.
    link = "".join(
        o.get("data", {}).get("text/html", "") for o in outputs(code, "run_link(")
    )
    check(
        "<code>summary(penguins)</code>" in link and "<a" not in link,
        "without the extension, run_link() shows the code",
    )
    message = "".join(
        o.get("text", "")
        for o in outputs(code, "cli::cli_inform(")
        if o["output_type"] == "stream"
    )
    check(
        "`nrow(penguins)`" in message and "\x1b]" not in message,
        "a message of cli is saved as text, without links",
    )
    return out


out = check_additional() if os.environ.get("PREVIEW_SET") == "additional" else check_core()

print()
if failures:
    print(f"{len(failures)} check(s) failed. The notebook that ran: {out}")
    sys.exit(1)
print(f"All checks pass. The notebook that ran: {out}")
