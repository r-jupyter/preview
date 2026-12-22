import { expect, test } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';
import * as fs from 'fs';
import * as path from 'path';

/**
 * The figures about progress in the articles of jupyter.progress,
 * jupyter.notifications and jupyter.statusbar, in JupyterLab's light and
 * dark themes. They need the three packages and their extensions, which only
 * this repository has together: `pixi run -e additional media`, with
 * MEDIA_DIR set to where to write them, in a folder for each package. The
 * code of the cells is the articles'.
 */

const MEDIA_DIR = process.env.MEDIA_DIR ?? '';

/**
 * jupyter.progress's article about writing a handler, handler.Rmd: its figure
 * runs the code of its chunks, rather than a copy.
 */
const HANDLER_ARTICLE = process.env.HANDLER_ARTICLE ?? '';

/** The code of these chunks of an R Markdown file. */
function chunks(file: string, labels: string[]) {
  const source = fs.readFileSync(file, 'utf-8');
  return labels
    .map(label => {
      const found = source.match(
        new RegExp('```\\{r ' + label + '\\}\\n([^]*?)```')
      );
      if (found === null) {
        throw new Error(`No chunk ${label} in ${file}`);
      }
      return found[1];
    })
    .join('\n');
}

const THEMES = { light: 'JupyterLab Light', dark: 'JupyterLab Dark' };

const FIT = `fit_models <- function(n) {
  p <- progressr::progressor(n)
  for (i in seq_len(n)) {
    Sys.sleep(0.1)
    p(sprintf("Model %d", i))
  }
}`;

const FIT_BROKEN = `fit_models <- function(n) {
  p <- progressr::progressor(n)
  for (i in seq_len(n)) {
    Sys.sleep(0.1)
    p(sprintf("Model %d", i))
    if (i == 64) stop("Model 64 doesn't converge")
  }
}
fit_models(100)`;

const NOTIFY = `library(jupyter.notifications)

n <- notify_progress("Fitting models")
for (i in 1:10) {
  Sys.sleep(0.5)
  n$update(progress = i / 10)
}
n$update("Models fitted", type = "success", emoji = "✅")
n$release()`;

const BY_HAND = `library(jupyter.statusbar)

fit_models <- function(n) {
  item <- local_status_item("Fitting models", progress = 0)
  for (i in seq_len(n)) {
    Sys.sleep(0.1)
    item$update(sprintf("Model %d of %d", i, n), progress = i / n)
  }
}
fit_models(100)`;

const PURRR = 'purrr::walk(1:100, \\(i) Sys.sleep(0.1), .progress = TRUE)';

test.use({
  autoGoto: false,
  viewport: { width: 1000, height: 420 },
  deviceScaleFactor: 2
});

/** No active cell: its highlight and toolbar hidden. */
const STYLE = `
  .jp-Notebook .jp-Cell .jp-Collapser {
    background: transparent !important;
  }
  .jp-Notebook .jp-Cell.jp-mod-selected,
  .jp-Notebook .jp-Cell.jp-mod-active {
    background: transparent !important;
  }
  .jp-cell-toolbar { display: none !important; }
`;

const cell = (page: IJupyterLabPageFixture, index: number) =>
  page.locator('.jp-NotebookPanel:not(.lm-mod-hidden) .jp-Cell').nth(index);

const toast = (page: IJupyterLabPageFixture, text: string | RegExp) =>
  page.locator('.Toastify__toast').filter({ hasText: text });

/** Opens a new notebook with these cells, in a theme. */
async function open(
  page: IJupyterLabPageFixture,
  tmpPath: string,
  theme: string,
  cells: string[]
) {
  const name = 'analysis.ipynb';
  const notebook = {
    cells: cells.map((source, i) => ({
      id: `cell-${i}`,
      cell_type: 'code',
      execution_count: null,
      metadata: {},
      outputs: [],
      source
    })),
    metadata: {
      kernelspec: { display_name: 'R', language: 'R', name: 'xr' }
    },
    nbformat: 4,
    nbformat_minor: 5
  };
  await page.goto();
  await page.contents.uploadContent(
    JSON.stringify(notebook),
    'text',
    `${tmpPath}/${name}`
  );
  await page.notebook.openByPath(`${tmpPath}/${name}`);
  await page.notebook.activate(name);
  await page.evaluate(
    theme =>
      (window as any).jupyterapp.commands.execute('apputils:change-theme', {
        theme
      }),
    theme
  );
  // Playwright takes the body for hidden: it has no size of its own.
  await page.waitForSelector(`body[data-jp-theme-name="${theme}"]`, {
    state: 'attached'
  });
  await page.addStyleTag({ content: STYLE });
  // More room for the notebook.
  await page.evaluate(() =>
    (window as any).jupyterapp.commands.execute('application:toggle-left-area')
  );
  await page.locator('#jp-main-statusbar').getByText('Idle').waitFor();
  // JupyterLab's own, such as its question about news.
  await page.evaluate(() =>
    (window as any).jupyterapp.commands.execute('apputils:dismiss-notification')
  );
}

async function start(page: IJupyterLabPageFixture, index: number) {
  await page.notebook.selectCells(index);
  await page.keyboard.press('Control+Enter');
}

async function finished(page: IJupyterLabPageFixture, index: number) {
  await expect(cell(page, index).locator('.jp-InputPrompt')).toHaveText(
    /^\[\d+\]:$/,
    { timeout: 60000 }
  );
}

for (const [mode, theme] of Object.entries(THEMES)) {
  /** The notebook, its toasts, and with `statusbar` the status bar. */
  const screenshot = async (
    page: IJupyterLabPageFixture,
    name: string,
    statusbar = false
  ) => {
    const file = path.join(MEDIA_DIR, `${name}-${mode}.png`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.mouse.move(0, 0);
    // Toasts slide in.
    await page.waitForTimeout(800);
    const box = await page
      .locator('.jp-NotebookPanel:not(.lm-mod-hidden)')
      .boundingBox();
    if (box === null) {
      throw new Error('No notebook to take');
    }
    const { width, height } = page.viewportSize()!;
    await page.screenshot({
      path: file,
      clip: statusbar
        ? { x: 0, y: box.y, width, height: height - box.y }
        : { ...box, width: width - box.x }
    });
  };

  test(`@media articles, jupyter.progress, ${mode}`, async ({
    page,
    tmpPath
  }) => {
    test.skip(MEDIA_DIR === '', 'needs MEDIA_DIR');
    await open(page, tmpPath, theme, [
      'jupyter::setup("progress", quiet = TRUE)',
      PURRR,
      'jupyter.progress::cell_progress(c("cell", "notifications", "statusbar"))\n' +
        PURRR
    ]);
    await start(page, 0);
    await finished(page, 0);
    await start(page, 1);
    await expect(cell(page, 1).locator('.jp-r-ProgressBar')).toHaveCount(1);
    await page.waitForTimeout(4000);
    await screenshot(page, 'jupyter.progress/cell');
    await finished(page, 1);

    await start(page, 2);
    await toast(page, /\(6\d%\)/).waitFor({ timeout: 30000 });
    await screenshot(page, 'jupyter.progress/everywhere', true);
    await finished(page, 2);
  });

  test(`@media articles, a handler of your own, ${mode}`, async ({
    page,
    tmpPath
  }) => {
    test.skip(
      MEDIA_DIR === '' || HANDLER_ARTICLE === '',
      'needs MEDIA_DIR and HANDLER_ARTICLE'
    );
    await open(page, tmpPath, theme, [
      chunks(HANDLER_ARTICLE, ['html', 'output', 'handler']),
      'jupyter::setup(progress = handler_html(), quiet = TRUE)',
      `${FIT}\nfit_models(100)`
    ]);
    for (const index of [0, 1]) {
      await start(page, index);
      await finished(page, index);
    }
    // The article shows the code of the package: the figure, what it does.
    await page.addStyleTag({
      content:
        '.jp-Cell[data-windowed-list-index="0"] { display: none !important; }'
    });
    await start(page, 2);
    const output = cell(page, 2).locator('.jp-OutputArea-output');
    await output.getByText(/^\s*6\d\/100/).waitFor({ timeout: 30000 });
    await screenshot(page, 'jupyter.progress/handler');
    await finished(page, 2);
    await expect(output).toHaveCount(0);
  });

  test(`@media articles, jupyter.notifications, ${mode}`, async ({
    page,
    tmpPath
  }) => {
    test.skip(MEDIA_DIR === '', 'needs MEDIA_DIR');
    await open(page, tmpPath, theme, [
      'jupyter::setup(progress = "notifications", quiet = TRUE)',
      `${FIT}\nfit_models(100)`,
      FIT_BROKEN
    ]);
    await start(page, 0);
    await finished(page, 0);
    await start(page, 1);
    await toast(page, /Model \d+ \(6\d%\)/).waitFor({ timeout: 30000 });
    await screenshot(page, 'jupyter.notifications/progress-running');
    await toast(page, /done in/).waitFor({ timeout: 30000 });
    await screenshot(page, 'jupyter.notifications/progress-done');
    await page.evaluate(() =>
      (window as any).jupyterapp.commands.execute(
        'apputils:dismiss-notification'
      )
    );
    await start(page, 2);
    await toast(page, /stopped after/).waitFor({ timeout: 30000 });
    await cell(page, 2).evaluate(node => node.scrollIntoView({ block: 'end' }));
    await screenshot(page, 'jupyter.notifications/progress-stopped');
  });

  test(`@media articles, jupyter.notifications by hand, ${mode}`, async ({
    page,
    tmpPath
  }) => {
    test.skip(MEDIA_DIR === '', 'needs MEDIA_DIR');
    await open(page, tmpPath, theme, [NOTIFY]);
    await start(page, 0);
    await toast(page, 'Fitting models (50%)').waitFor({ timeout: 30000 });
    await screenshot(page, 'jupyter.notifications/progress-by-hand');
    await finished(page, 0);
  });

  test(`@media articles, jupyter.statusbar, ${mode}`, async ({
    page,
    tmpPath
  }) => {
    test.skip(MEDIA_DIR === '', 'needs MEDIA_DIR');
    const item = page.locator('#jp-main-statusbar .jp-r-StatusItem');
    await open(page, tmpPath, theme, [BY_HAND]);
    await start(page, 0);
    await item.getByText(/Model 6\d of 100/).waitFor({ timeout: 30000 });
    await screenshot(page, 'jupyter.statusbar/progress-by-hand', true);
    await finished(page, 0);
    await expect(item).toHaveCount(0);
  });

  test(`@media articles, jupyter.statusbar with jupyter.progress, ${mode}`, async ({
    page,
    tmpPath
  }) => {
    test.skip(MEDIA_DIR === '', 'needs MEDIA_DIR');
    const item = page.locator('#jp-main-statusbar .jp-r-StatusItem');
    await open(page, tmpPath, theme, [
      'jupyter::setup(progress = c("cell", "statusbar"), quiet = TRUE)',
      `${FIT}\nfit_models(100)`
    ]);
    await start(page, 0);
    await finished(page, 0);
    await start(page, 1);
    await item.getByText(/6\d%/).waitFor({ timeout: 30000 });
    await screenshot(page, 'jupyter.statusbar/progress-automatic', true);
    await finished(page, 1);
  });
}
