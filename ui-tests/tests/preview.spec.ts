import { expect, test } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';
import * as path from 'path';

/**
 * The preview notebook, run as a user would, cell by cell, in JupyterLab:
 * what each feature shows outside the cells, as much as their outputs.
 */

const NOTEBOOK = 'preview.ipynb';

/**
 * The features jupyter_sitrep() must report as working: the core features of
 * jupyter, with their extensions, which the preview installs.
 */
const FEATURES = ['Errors', 'Notifications', 'Rich display', 'Status bar'];

/** The index of the first cell whose source starts with this text. */
async function cellIndex(page: IJupyterLabPageFixture, start: string) {
  const sources = await page.evaluate(() => {
    const panel = (window as any).jupyterapp.shell.currentWidget;
    return panel.content.widgets.map((cell: any) =>
      cell.model.sharedModel.getSource()
    );
  });
  const index = sources.findIndex((source: string) =>
    source.startsWith(start)
  );
  if (index < 0) {
    throw new Error(`No cell starts with ${start}`);
  }
  return index;
}

const cell = (page: IJupyterLabPageFixture, index: number) =>
  page.locator('.jp-NotebookPanel:not(.lm-mod-hidden) .jp-Cell').nth(index);

/** Runs the cell that starts with this text, waits for it, and returns it. */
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

const statusItems = (page: IJupyterLabPageFixture) =>
  page.locator('#jp-main-statusbar .jp-r-StatusItem');
const toasts = (page: IJupyterLabPageFixture) => page.locator('.Toastify');

test.use({ autoGoto: false });

test('the preview notebook', async ({ page, tmpPath }) => {
  await page.goto();
  await page.contents.uploadFile(
    path.resolve(__dirname, '..', '..', NOTEBOOK),
    `${tmpPath}/${NOTEBOOK}`
  );
  await page.notebook.openByPath(`${tmpPath}/${NOTEBOOK}`);
  await page.notebook.activate(NOTEBOOK);
  await page.locator('#jp-main-statusbar').getByText('Idle').waitFor();

  // JupyterLab told the kernel what its extensions speak: library(jupyter)
  // and jupyter_sitrep() check each feature with it.
  const attached = await run(page, 'library(jupyter)');
  await expect(attached.locator('.r-jupyter-report')).toBeVisible();
  for (const feature of FEATURES) {
    await expect(attached.locator('.r-jupyter-report')).toContainText(
      // The mark can be followed by a character that asks for text, not an emoji.
      new RegExp(`✔\\uFE0E? ${feature}`)
    );
  }
  const sitrep = await run(page, 'jupyter_sitrep()');
  for (const feature of FEATURES) {
    await expect(sitrep.locator('.r-jupyter-report')).toContainText(
      new RegExp(`✔\\uFE0E? ${feature}: `)
    );
  }
  await expect(
    (await run(page, 'frontend_has(')).locator('.jp-OutputArea-output')
  ).toContainText('TRUE');

  // Tables and HTML, without an extension.
  const table = await run(page, 'head(penguins)');
  await expect(table.locator('table.dataframe caption')).toHaveText(
    'A data frame: 6 × 8'
  );
  const tags = await run(page, 'htmltools::');
  await expect(
    tags.frameLocator('iframe').getByText('Penguins of the Palmer Archipelago')
  ).toBeVisible();

  // The options of tables, in R and in the Display panel of
  // jupyterlab-r-display.
  const longer = await run(page, 'display_options(');
  await expect(longer.locator('table.dataframe caption')).toHaveText(
    'A data frame: 344 × 8'
  );
  await page.evaluate(() =>
    (window as any).jupyterapp.shell.activateById('r-jupyter-display')
  );
  await expect(
    page.locator(
      '#r-jupyter-display .jp-r-DisplayClass[data-class="data.frame"] [data-option="max_rows"] input'
    )
  ).toHaveValue('6');

  // Notifications, outside the cell's output.
  await run(page, 'notify("Hello from R"');
  await expect(toasts(page).getByText('Hello from R')).toBeVisible();
  await run(page, 'n <- notify_progress(');
  await expect(toasts(page).getByText('Models fitted')).toBeVisible();

  // A status item, also on a page opened once it is shown.
  await run(page, 'item <- status_item(');
  await expect(statusItems(page)).toHaveText('Simulation done');

  const other = await page.context().newPage();
  await other.goto(page.url());
  await other.locator('.jp-NotebookPanel').waitFor();
  await expect(
    other.locator('#jp-main-statusbar .jp-r-StatusItem')
  ).toHaveText('Simulation done');
  await other.close();

  await expect(
    (await run(page, 'simulate <- function')).locator('.jp-OutputArea-output')
  ).toContainText('done');
  await expect(statusItems(page)).toHaveText('Simulation done');
  await run(page, 'item$remove()');
  await expect(statusItems(page)).toHaveCount(0);

  // An error as a panel, with its message.
  const error = await run(page, 'check_age <- function');
  await expect(error.locator('.jp-RErrors')).toBeVisible();
  await expect(error.locator('.jp-RErrors')).toContainText(
    "Can't import the people."
  );
  // Its backtrace opens with a click.
  const frames = error.locator('.jp-RErrors-frame');
  await expect(frames.filter({ visible: true })).toHaveCount(0);
  await error.locator('.jp-RErrors-toggle').click();
  await expect(frames.filter({ visible: true }).first()).toBeVisible();
});
