import { expect, test } from '@jupyterlab/galata';
import * as fs from 'fs';
import * as path from 'path';

/**
 * The figures of jupyter.display's article, in JupyterLab's light and dark
 * themes: the cells of its demo notebook, TABLES_NOTEBOOK, written to
 * MEDIA_DIR. `pixi run -e additional media` takes them, with both set.
 */

const MEDIA_DIR = process.env.MEDIA_DIR ?? '';
const NOTEBOOK = process.env.TABLES_NOTEBOOK ?? '';

/** The article's gt table: gt can't be in the notebook, which runs in the browser. */
const GT = `library(gt)

head(mtcars[c("mpg", "cyl", "hp", "wt")], 4) |>
  gt(rownames_to_stub = TRUE) |>
  tab_header(title = "Four cars", subtitle = "Motor Trend, 1974") |>
  cols_label(mpg = "Miles per gallon", cyl = "Cylinders", hp = "Horsepower") |>
  data_color(columns = mpg, palette = "Blues")`;

const THEMES = { light: 'JupyterLab Light', dark: 'JupyterLab Dark' };

/** Each figure: the cells that start with these, from the first to the last. */
const FIGURES: Record<string, [string, string]> = {
  'data-frame': ['head(mtcars)', 'head(mtcars)'],
  large: ['display_options(', 'display_options('],
  grouped: ['starwars |>\n  filter', 'starwars |>\n  filter'],
  matrix: ['cars <- cor', 'cars <- cor'],
  html: ['library(htmltools)', 'library(htmltools)'],
  gt: ['library(gt)', 'library(gt)'],
  switch: ['display_disable(', 'display_enable('],
  correlations: ['display_use(', 'display_use('],
  methods: ['display_methods(', 'display_methods(']
};

test.use({
  autoGoto: false,
  // High enough for every cell to be rendered.
  viewport: { width: 1000, height: 6000 },
  deviceScaleFactor: 2
});

const STYLE = `
  .jp-Notebook .jp-Cell .jp-Collapser,
  .jp-Notebook .jp-Cell.jp-mod-selected,
  .jp-Notebook .jp-Cell.jp-mod-active {
    background: transparent !important;
  }
  .jp-cell-toolbar { display: none !important; }
`;

for (const [mode, theme] of Object.entries(THEMES)) {
  test(`@media articles, jupyter.display, ${mode}`, async ({
    page,
    tmpPath
  }) => {
    test.skip(
      MEDIA_DIR === '' || NOTEBOOK === '',
      'needs MEDIA_DIR and TABLES_NOTEBOOK'
    );
    test.setTimeout(120000);
    const notebook = JSON.parse(fs.readFileSync(NOTEBOOK, 'utf-8'));
    notebook.cells.push({
      id: 'gt',
      cell_type: 'code',
      execution_count: null,
      metadata: {},
      outputs: [],
      source: GT
    });
    const text = JSON.stringify(notebook);
    const sources: { type: string; source: string }[] = notebook.cells.map((c: any) => ({
      type: c.cell_type,
      source: Array.isArray(c.source) ? c.source.join('') : c.source
    }));
    await page.goto();
    await page.contents.uploadContent(text, 'text', `${tmpPath}/tables.ipynb`);
    await page.notebook.openByPath(`${tmpPath}/tables.ipynb`);
    await page.notebook.activate('tables.ipynb');
    await page.evaluate(
      theme =>
        (window as any).jupyterapp.commands.execute('apputils:change-theme', {
          theme
        }),
      theme
    );
    await page.waitForSelector(`body[data-jp-theme-name="${theme}"]`, {
      state: 'attached'
    });
    await page.addStyleTag({ content: STYLE });
    await page.evaluate(() =>
      (window as any).jupyterapp.commands.execute(
        'application:toggle-left-area'
      )
    );
    await page.locator('#jp-main-statusbar').getByText('Idle').waitFor();
    await page.evaluate(() =>
      (window as any).jupyterapp.commands.execute('notebook:run-all-cells')
    );

    const cells = page.locator(
      '.jp-NotebookPanel:not(.lm-mod-hidden) .jp-Cell'
    );
    const last = sources.map(c => c.type).lastIndexOf('code');
    await expect(cells.nth(last).locator('.jp-InputPrompt')).toHaveText(
      /^\[\d+\]:$/,
      { timeout: 60000 }
    );
    await expect(
      page.locator('[data-mime-type="application/vnd.jupyter.stderr"]')
    ).toHaveCount(0);
    // Isolated outputs, in iframes, take their height once loaded.
    await page.waitForTimeout(1500);

    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    const at = (start: string) => {
      const index = sources.findIndex(
        c => c.type === 'code' && c.source.startsWith(start)
      );
      expect(index, `a cell that starts with ${start}`).toBeGreaterThan(-1);
      return index;
    };
    for (const [name, [from, to]] of Object.entries(FIGURES)) {
      const first = (await cells.nth(at(from)).boundingBox())!;
      const end = (await cells.nth(at(to)).boundingBox())!;
      await page.screenshot({
        path: path.join(MEDIA_DIR, `${name}-${mode}.png`),
        clip: {
          x: first.x,
          y: first.y,
          width: first.width,
          height: end.y + end.height - first.y
        }
      });
    }
    await page.screenshot({
      path: path.join(MEDIA_DIR, `all-${mode}.png`)
    });
  });
}
