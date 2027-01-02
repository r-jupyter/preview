import { expect, test } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';
import * as fs from 'fs';
import * as path from 'path';

/**
 * The README's screenshots, in docs/: run by `pixi run media`, not by the
 * checks.
 */

const NOTEBOOK = 'preview.ipynb';
const DOCS = path.resolve(__dirname, '..', '..', 'docs');

test.use({ autoGoto: false, viewport: { width: 1280, height: 760 } });

async function cellIndex(page: IJupyterLabPageFixture, start: string) {
  const sources: string[] = await page.evaluate(() =>
    (window as any).jupyterapp.shell.currentWidget.content.widgets.map(
      (cell: any) => cell.model.sharedModel.getSource()
    )
  );
  const index = sources.findIndex(source => source.startsWith(start));
  if (index < 0) {
    throw new Error(`No cell starts with ${start}`);
  }
  return index;
}

const cell = (page: IJupyterLabPageFixture, index: number) =>
  page.locator('.jp-NotebookPanel:not(.lm-mod-hidden) .jp-Cell').nth(index);

/**
 * Outlines the status items, so they can be found in a small picture, and
 * hides notifications, which the status bar section doesn't send: those
 * left from before, and JupyterLab's question about its news.
 */
const MEDIA_STYLE = `
  #jp-main-statusbar .jp-r-StatusItem {
    outline: 2px solid #f37726;
    outline-offset: 1px;
    border-radius: 2px;
  }
  .Toastify { display: none !important; }
`;

/** Shows the cell that starts with this text at the top of the notebook. */
async function scrollTo(page: IJupyterLabPageFixture, start: string) {
  const index = await cellIndex(page, start);
  await page.evaluate(i => {
    const panel = (window as any).jupyterapp.shell.currentWidget;
    const node = panel.content.widgets[i].node as HTMLElement;
    panel.content.node.scrollTop = node.offsetTop - 8;
  }, index);
  await page.waitForTimeout(300);
  return index;
}

/** Runs a cell, and waits for it. */
async function run(page: IJupyterLabPageFixture, start: string) {
  const index = await cellIndex(page, start);
  await page.notebook.selectCells(index);
  await page.keyboard.press('Control+Enter');
  await expect(cell(page, index).locator('.jp-InputPrompt')).toHaveText(
    /^\[\d+\]:$/,
    { timeout: 60000 }
  );
  return cell(page, index);
}

test('@media the preview notebook', async ({ page, tmpPath }) => {
  test.setTimeout(240000);
  fs.mkdirSync(DOCS, { recursive: true });
  await page.goto();
  await page.contents.uploadFile(
    path.resolve(__dirname, '..', '..', NOTEBOOK),
    `${tmpPath}/${NOTEBOOK}`
  );
  await page.notebook.openByPath(`${tmpPath}/${NOTEBOOK}`);
  await page.notebook.activate(NOTEBOOK);
  // More room for the notebook.
  await page.evaluate(() =>
    (window as any).jupyterapp.commands.execute(
      'application:toggle-left-area'
    )
  );
  await page.locator('#jp-main-statusbar').getByText('Idle').waitFor();
  // What works in this notebook.
  await run(page, 'library(jupyter)');
  await run(page, 'jupyter_sitrep()');
  // Once both outputs are there, from the startup message down: with its
  // cell active, so that JupyterLab doesn't scroll back to the sitrep's.
  const attached = await cellIndex(page, 'library(jupyter)');
  await page.notebook.selectCells(attached);
  await cell(page, attached).evaluate(node =>
    node.scrollIntoView({ block: 'start' })
  );
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(DOCS, 'sitrep.png') });

  // Tables and HTML.
  await run(page, 'frontend_has(');
  await run(page, 'head(penguins)');
  await run(page, 'htmltools::');
  // The table's cell, with its code and the table.
  const table = cell(page, await cellIndex(page, 'head(penguins)'));
  await table.locator('table.dataframe').waitFor();
  await table.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await table.screenshot({ path: path.join(DOCS, 'display.png') });

  // The Display panel, next to the table whose options it shows.
  await run(page, 'display_options(');
  await page.evaluate(() =>
    (window as any).jupyterapp.shell.activateById('r-jupyter-display')
  );
  await page
    .locator(
      '#r-jupyter-display .jp-r-DisplayClass[data-class="data.frame"] [data-option="max_rows"] input'
    )
    .waitFor();
  await scrollTo(page, 'display_options(');
  await page.screenshot({ path: path.join(DOCS, 'display-panel.png') });
  await page.evaluate(() =>
    (window as any).jupyterapp.shell.collapseRight()
  );

  // Notifications.
  await scrollTo(page, 'frontend_has(');
  await run(page, 'notify("Hello from R"');
  await run(page, 'notify_info(');
  await run(page, 'n <- notify_progress(');
  await page.locator('.Toastify').getByText('Models fitted').waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(DOCS, 'notifications.png') });

  // The status bar.
  await page.addStyleTag({ content: MEDIA_STYLE });
  // While the cell runs.
  const index = await scrollTo(page, 'item <- status_item(');
  await page.notebook.selectCells(index);
  await page.keyboard.press('Control+Enter');
  await page
    .locator('#jp-main-statusbar .jp-r-StatusItem')
    .getByText(/Simulating: [4-7]\d%/)
    .waitFor();
  await page.screenshot({ path: path.join(DOCS, 'statusbar.png') });
  await expect(cell(page, index).locator('.jp-InputPrompt')).toHaveText(
    /^\[\d+\]:$/,
    { timeout: 60000 }
  );

  // A page opened later gets the item.
  const other = await page.context().newPage();
  await other.setViewportSize({ width: 1280, height: 760 });
  await other.goto(page.url());
  await other.locator('.jp-NotebookPanel').waitFor();
  await other.addStyleTag({ content: MEDIA_STYLE });
  await other.evaluate(() =>
    (window as any).jupyterapp.commands.execute(
      'application:toggle-left-area'
    )
  );
  await other
    .locator('#jp-main-statusbar .jp-r-StatusItem')
    .getByText('Simulation done')
    .waitFor();
  await other.screenshot({ path: path.join(DOCS, 'statusbar-other-page.png') });
  await other.close();

  await run(page, 'simulate <- function');
  await run(page, 'item$remove()');

  // An error.
  const error = await run(page, 'check_age <- function');
  await expect(error.locator('.jp-RErrors')).toBeVisible();
  await error.locator('.jp-RErrors-toggle').click();
  await error.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await error.screenshot({ path: path.join(DOCS, 'error.png') });
});

// In the additional environment: `pixi run -e additional media`.
test('@media progress', async ({ page, tmpPath }) => {
  test.skip(process.env.PREVIEW_SET !== 'additional', 'needs jupyter.progress');
  const notebook = 'additional.ipynb';
  await page.goto();
  await page.contents.uploadFile(
    path.resolve(__dirname, '..', '..', notebook),
    `${tmpPath}/${notebook}`
  );
  await page.notebook.openByPath(`${tmpPath}/${notebook}`);
  await page.notebook.activate(notebook);
  await page.evaluate(() =>
    (window as any).jupyterapp.commands.execute(
      'application:toggle-left-area'
    )
  );
  await page.locator('#jp-main-statusbar').getByText('Idle').waitFor();
  await run(page, 'jupyter::setup("progress")');
  await run(page, 'squares <- function(');
  const index = await scrollTo(
    page,
    'jupyter.progress::cell_progress(c("cell", "notifications", "statusbar"))'
  );
  await page.notebook.selectCells(index);
  await page.keyboard.press('Control+Enter');
  await page
    .locator('.Toastify__toast')
    .filter({ hasText: /Squaring \d+ \([67]\d%\)/ })
    .waitFor();
  await page.screenshot({ path: path.join(DOCS, 'progress.png') });
});
