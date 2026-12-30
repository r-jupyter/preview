import { expect, test } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';
import * as path from 'path';

/**
 * The notebook of the additional features, run as a user would, cell by
 * cell, in JupyterLab: widgets that R and the page both change, an
 * htmlwidget, progress, links that run code, and code completion. The additional environment only: PREVIEW_SET=additional.
 */

const NOTEBOOK = 'additional.ipynb';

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

test.use({ autoGoto: false });

test('the additional features', async ({ page, tmpPath }) => {
  // Its computations, long enough to show their progress, take most of a
  // minute by themselves.
  test.setTimeout(240000);
  await page.goto();
  await page.contents.uploadFile(
    path.resolve(__dirname, '..', '..', NOTEBOOK),
    `${tmpPath}/${NOTEBOOK}`
  );
  await page.notebook.openByPath(`${tmpPath}/${NOTEBOOK}`);
  await page.notebook.activate(NOTEBOOK);
  await page.locator('#jp-main-statusbar').getByText('Idle').waitFor();

  await run(page, 'library(jupyter.widgets)');

  // A slider, which R reads and sets.
  const slider = await run(page, 'slider <- IntSlider(');
  const readout = slider.locator('.widget-readout');
  await expect(readout).toHaveText('5');
  await run(page, 'slider$value <- 8');
  await expect(readout).toHaveText('8');

  // interact(): a plot, drawn again by R when a control changes.
  const interact = await run(page, 'interact(');
  const plot = interact.locator('.widget-output img');
  await expect(plot).toBeVisible();
  const before = await plot.getAttribute('src');
  await interact.locator('.widget-dropdown select').selectOption({
    label: 'tomato'
  });
  await expect(plot).not.toHaveAttribute('src', before ?? '');

  // dlink(), through R.
  const temperatures = await run(page, 'celsius <- FloatSlider(');
  await expect(temperatures.locator('.widget-text input')).toHaveValue('68');

  // Progress: a bar on the cell while it runs, gone when it ends, and
  // nothing in its output.
  await run(page, 'jupyter::setup("progress")');
  for (const start of ['purrr::walk(', 'squares <- function(']) {
    const index = await cellIndex(page, start);
    await page.notebook.selectCells(index);
    await page.keyboard.press('Control+Enter');
    const running = cell(page, index);
    await expect(running.locator('.jp-r-ProgressBar')).toHaveCount(1, {
      timeout: 30000
    });
    await expect(running.locator('.jp-InputPrompt')).toHaveText(
      /^\[\d+\]:$/,
      { timeout: 60000 }
    );
    await expect(running.locator('.jp-r-ProgressBar')).toHaveCount(0);
  }
  await expect(
    cell(page, await cellIndex(page, 'purrr::walk(')).locator(
      '.jp-OutputArea-output'
    )
  ).toHaveCount(0);
  await expect(
    cell(page, await cellIndex(page, 'squares <- function(')).locator(
      '.jp-OutputArea-output'
    )
  ).toHaveText('[1] 22140');

  // The same progress on the cell and as a notification, which says how it
  // ended.
  const toast = (text: string | RegExp) =>
    page.locator('.Toastify__toast').filter({ hasText: text });
  const both = await cellIndex(
    page,
    'jupyter.progress::cell_progress(c("cell", "notifications"))'
  );
  await page.notebook.selectCells(both);
  await page.keyboard.press('Control+Enter');
  await expect(toast(/Running R code: Squaring \d+ \(\d+%\)/)).toBeVisible({
    timeout: 30000
  });
  await expect(cell(page, both).locator('.jp-r-ProgressBar')).toHaveCount(1);
  await expect(toast(/Running R code: done in/)).toBeVisible({ timeout: 30000 });

  // An error stops it.
  await run(page, 'roots <- function(');
  await expect(toast(/Running R code: stopped after/)).toBeVisible();

  // And in the status bar, while it runs.
  const inStatusBar = page.locator('#jp-main-statusbar .jp-r-StatusItem');
  const three = await cellIndex(
    page,
    'jupyter.progress::cell_progress(c("cell", "notifications", "statusbar"))'
  );
  await page.notebook.selectCells(three);
  await page.keyboard.press('Control+Enter');
  await expect(inStatusBar).toHaveText(/^Running R code: \d+%$/, { timeout: 30000 });
  await expect(inStatusBar.getByRole('progressbar')).toHaveCount(1);
  await expect(cell(page, three).locator('.jp-r-ProgressBar')).toHaveCount(1);
  await expect(inStatusBar).toHaveCount(0, { timeout: 30000 });

  // An htmlwidget, live, in a frame of its own.
  const table = await run(page, 'DT::datatable(');
  await expect(
    table.frameLocator('iframe').getByText('Adelie').first()
  ).toBeVisible({ timeout: 30000 });

  // Clickable code: a link that R made runs in a new cell, below.
  await run(page, 'jupyter::setup("run")');
  const link = (await run(page, 'run_link(')).locator('a[href^="x-r-run:"]');
  await link.hover();
  await expect(link).toHaveAttribute('title', /^Run in a new cell:/);
  await link.click();
  const summary = cell(page, await cellIndex(page, 'summary(penguins)'));
  await expect(summary.locator('.jp-OutputArea-output')).toContainText('Adelie');

  // The code in a message of cli, by its text or as it is.
  const message = await run(page, 'cli::cli_inform(');
  const species = message.locator('a', { hasText: 'species' }).last();
  await species.hover();
  await expect(species).toHaveAttribute(
    'title',
    'Run in a new cell:\nlevels(penguins$species)'
  );
  await message.locator('a', { hasText: 'nrow(penguins)' }).click();
  const count = cell(page, await cellIndex(page, 'nrow(penguins)'));
  await expect(count.locator('.jp-OutputArea-output')).toContainText('[1] 344');

  // And the code that an error says to run, in its panel.
  const panel = (await run(page, 'open_project <- function(')).locator(
    '.jp-RErrors'
  );
  await panel.locator('a[href^="x-r-run:"]').click();
  const directory = cell(page, await cellIndex(page, 'base::getwd()'));
  await expect(directory.locator('.jp-OutputArea-output')).toContainText('[1] "/');

  // Completion: a column that the pipeline makes, which no variable has yet.
  await run(page, 'library(jupyter.completion)');
  await run(page, 'paint <- function(');
  const typing = await cellIndex(page, '# Type here');
  const editor = cell(page, typing).locator('.cm-content');
  const completer = page.locator('.jp-Completer:visible');
  const type = async (code: string) => {
    await page.notebook.enterCellEditingMode(typing);
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.insertText(code);
  };
  await type('penguins |> transform(ratio = bill_len / bill_dep) |> subset(rat');
  await page.keyboard.press('Tab');
  await expect(completer.getByText('ratio')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(editor).toContainText('subset(ratio');

  // What packages and notebooks register.
  await type('paint(');
  await page.keyboard.press('Tab');
  await expect(completer.getByText('"steelblue"')).toBeVisible();
  await page.keyboard.press('Escape');

  // The help of an argument that goes through `...`.
  await type('sapply(penguins, quantile, probs = ');
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('.jp-Tooltip')).toContainText('probabilities');

  // At the prompt of browser(), which looks like a cell.
  const stop = await cellIndex(page, 'report <- function(');
  await page.notebook.selectCells(stop);
  await page.keyboard.press('Control+Enter');
  const debug = cell(page, stop);
  // The box that waits: one that was answered stays for a while.
  const prompt = debug.locator('.jp-r-Prompt:not(.jp-OutputArea-stdin-hiding)');
  await expect(prompt.locator('.jp-OutputPrompt')).toHaveText('Browse[1]>');
  await expect(prompt.locator('li')).toHaveText(['report()', 'heaviest()']);
  await expect(prompt.locator('input')).toBeFocused();
  await page.keyboard.type('max(birds$ra');
  await page.keyboard.press('Tab');
  const found = page.locator('.jp-r-PromptCompleter');
  await expect(found.getByRole('option').first()).toContainText('ratio');
  await page.keyboard.press('Enter');
  await expect(prompt.locator('input')).toHaveValue('max(birds$ratio');
  await page.keyboard.type(', na.rm = TRUE)');
  await page.keyboard.press('Enter');
  await expect(debug.locator('.jp-r-PromptAnswer pre')).toHaveText(
    'max(birds$ratio, na.rm = TRUE)'
  );
  await expect(prompt.locator('input')).toHaveValue('');
  await expect(prompt.locator('input')).toBeFocused();
  await page.keyboard.type('c');
  await page.keyboard.press('Enter');
  await expect(debug.locator('.jp-InputPrompt')).toHaveText(/^\[\d+\]:$/);
  await expect(debug.locator('.jp-OutputArea')).toContainText('Gentoo');
});
