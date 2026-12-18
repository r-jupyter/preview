"""Checks that the preview is installed and works: the xr kernel and the
JupyterLab extensions are there, and the preview notebook runs on the
kernel. The last cell fails on purpose, and its error must carry the
structure the errors extension shows. Writes the notebook it ran to
.build/preview.ipynb."""

import json
import re
import subprocess
import sys
from pathlib import Path

import nbformat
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
    "@r-jupyter/jupyterlab-frontend-capabilities",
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

notebook = nbformat.read(root / "preview.ipynb", as_version=4)
# Without JupyterLab, no errors extension asks the kernel for the structure
# of errors: the option asks for it instead.
notebook.cells.insert(
    0,
    nbformat.v4.new_code_cell(
        "options(xeusr.error_data = TRUE)", metadata={"tags": ["check"]}
    ),
)
client = NotebookClient(
    notebook, kernel_name="xr", timeout=120, resources={"metadata": {"path": str(root)}}
)
try:
    client.execute()
    check(True, "the preview notebook runs")
except Exception as error:  # noqa: BLE001
    check(False, f"the preview notebook runs: {error}")

out = root / ".build" / "preview.ipynb"
out.parent.mkdir(exist_ok=True)
nbformat.write(notebook, out)

code = [cell for cell in notebook.cells if cell.cell_type == "code"]
for cell in code:
    errors = [o for o in cell.get("outputs", []) if o.output_type == "error"]
    expected = "raises-exception" in cell.metadata.get("tags", [])
    first = cell.source.splitlines()[0] if cell.source else ""
    check(bool(errors) == expected, f"{'fails' if expected else 'runs'}: {first}")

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

print()
if failures:
    print(f"{len(failures)} check(s) failed. The notebook that ran: {out}")
    sys.exit(1)
print(f"All checks pass. The notebook that ran: {out}")
