import { expect, test } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';
import type { Page } from '@playwright/test';

/**
 * JupyterLab's settings and R: where progress shows, a setting of
 * jupyterlab-r-progress, drives the option of jupyter.progress. The
 * additional environment only: PREVIEW_SET=additional.
 *
 * With the server's settings and kernels rather than galata's mocks, which
 * forget the settings with the page.
 */
test.use({
  autoGoto: false,
  mockSettings: false,
  kernels: null,
  // Galata waits for the launcher, which a restored notebook replaces.
  waitForApplication: async ({}, use) => {
    await use(async page => {
      await page.locator('#jupyterlab-splash').waitFor({ state: 'detached' });
    });
  }
});

const PLUGIN = '@r-jupyter/jupyterlab-progress:plugin';
const SETUP = 'jupyter::setup("progress", quiet = TRUE)';
const OPTION = 'cat(getOption("jupyter.progress.display"))';
const SETTING = `cat(jupyter::settings_get("${PLUGIN}", "display"))`;

/** The settings that the server saved, through its API. */
async function saved(page: Page): Promise<{ raw: string }> {
  return page.evaluate(async plugin => {
    const { settings } = (window as any).jupyterapp.serviceManager;
    return { raw: (await settings.fetch(plugin)).raw };
  }, PLUGIN);
}

/** Forgets what the user chose, whatever a previous test left. */
async function resetSettings(page: Page) {
  await page.evaluate(async plugin => {
    await (window as any).jupyterapp.serviceManager.settings.save(plugin, '{}');
  }, PLUGIN);
}

/** Creates a notebook of the xr kernel, and waits for the kernel. */
async function openNotebook(
  page: IJupyterLabPageFixture,
  tmpPath: string,
  name: string,
  sources: string[] = []
) {
  await page.contents.uploadContent(
    JSON.stringify({
      cells: sources.map(source => ({
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source
      })),
      metadata: { kernelspec: { name: 'xr', display_name: 'R' } },
      nbformat: 4,
      nbformat_minor: 5
    }),
    'text',
    `${tmpPath}/${name}`
  );
  await openByPath(page, `${tmpPath}/${name}`);
}

async function openByPath(page: Page, path: string) {
  await page.evaluate(async path => {
    const app = (window as any).jupyterapp;
    await app.restored;
    const panel = await app.commands.execute('docmanager:open', { path });
    await panel.sessionContext.ready;
    // The frontend announces its settings once the kernel is idle.
    const { kernel } = panel.sessionContext.session;
    while (kernel.status !== 'idle') {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }, path);
}

/** Runs code in the kernel of a notebook, as a cell does, for its text. */
async function run(page: Page, name: string, code: string): Promise<string> {
  return page.evaluate(
    async ([name, code]) => {
      const app = (window as any).jupyterapp;
      const panel = [...app.shell.widgets('main')].find(
        (widget: any) => widget.title.label === name
      ) as any;
      const future = panel.sessionContext.session.kernel.requestExecute({
        code
      });
      let output = '';
      future.onIOPub = (msg: any) => {
        if (msg.header.msg_type === 'stream') {
          output += msg.content.text;
        } else if (msg.header.msg_type === 'error') {
          output += `${msg.content.ename}: ${msg.content.evalue}`;
        }
      };
      await future.done;
      return output.trim();
    },
    [name, code]
  );
}

/** Chooses where progress shows in the Settings Editor, as a user does. */
async function choose(page: Page, label: string) {
  await page.evaluate(() =>
    (window as any).jupyterapp.commands.execute('settingeditor:open', {
      query: 'Progress'
    })
  );
  await page
    .locator('.jp-SettingsForm select, #jp-SettingsEditor select')
    .first()
    .selectOption({ label });
}

test.beforeEach(async ({ page }) => {
  await page.goto();
  await resetSettings(page);
  await page.reload();
});

test('the Settings Editor changes where progress shows', async ({
  page,
  tmpPath
}) => {
  await openNotebook(page, tmpPath, 'editor.ipynb');
  // The default of the extension, from the first cell.
  expect(await run(page, 'editor.ipynb', `${SETUP}; ${OPTION}`)).toBe('cell');

  await choose(page, 'In the status bar');
  await expect
    .poll(() => run(page, 'editor.ipynb', OPTION))
    .toBe('statusbar');

  // And the next progress shows there.
  await page.activity.activateTab('editor.ipynb');
  const progress = run(
    page,
    'editor.ipynb',
    'local({ p <- progressr::progressor(30); for (i in 1:30) { Sys.sleep(0.1); p() } })'
  );
  await expect(
    page.locator('#jp-main-statusbar .jp-r-StatusItem')
  ).toHaveText(/^Running R code: \d+%$/);
  expect(await progress).toBe('');
});

test('the setting outlives the page and the kernel, not options()', async ({
  page,
  tmpPath
}) => {
  await openNotebook(page, tmpPath, 'restart.ipynb');
  await run(page, 'restart.ipynb', SETUP);
  await choose(page, 'In the status bar');
  await expect
    .poll(() => run(page, 'restart.ipynb', OPTION))
    .toBe('statusbar');

  // The session's choice stays in the session, whatever the setting becomes.
  await run(
    page,
    'restart.ipynb',
    'options(jupyter.progress.display = "cell")'
  );
  await choose(page, 'In a notification');
  await expect
    .poll(() => run(page, 'restart.ipynb', SETTING))
    .toBe('notifications');
  expect(await run(page, 'restart.ipynb', OPTION)).toBe('cell');
  expect((await saved(page)).raw).toContain('notifications');

  await page.reload();
  await openByPath(page, `${tmpPath}/restart.ipynb`);
  await page.evaluate(async () => {
    const app = (window as any).jupyterapp;
    const panel = [...app.shell.widgets('main')].find(
      (widget: any) => widget.title.label === 'restart.ipynb'
    ) as any;
    await panel.sessionContext.session.kernel.restart();
  });
  await expect
    .poll(() => run(page, 'restart.ipynb', `${SETUP}; ${OPTION}`))
    .toBe('notifications');
});

test('R changes the setting when asked to, for every kernel', async ({
  page,
  tmpPath
}) => {
  await openNotebook(page, tmpPath, 'one.ipynb');
  await openNotebook(page, tmpPath, 'two.ipynb');
  for (const name of ['one.ipynb', 'two.ipynb']) {
    expect(await run(page, name, `${SETUP}; ${OPTION}`)).toBe('cell');
  }

  // What the extension doesn't accept is refused, and says so.
  await run(
    page,
    'one.ipynb',
    `jupyter::settings_set("${PLUGIN}", "display", "moon")`
  );
  await expect(
    page.locator('.Toastify__toast').filter({ hasText: 'display' })
  ).toBeVisible();
  expect((await saved(page)).raw).not.toContain('moon');

  await run(
    page,
    'one.ipynb',
    `jupyter::settings_set("${PLUGIN}", "display", "statusbar")`
  );
  for (const name of ['one.ipynb', 'two.ipynb']) {
    await expect.poll(() => run(page, name, OPTION)).toBe('statusbar');
  }
  expect((await saved(page)).raw).toContain('statusbar');

  await run(
    page,
    'two.ipynb',
    `jupyter::settings_reset("${PLUGIN}", "display")`
  );
  for (const name of ['one.ipynb', 'two.ipynb']) {
    await expect.poll(() => run(page, name, OPTION)).toBe('cell');
  }
  expect((await saved(page)).raw).not.toContain('statusbar');
  // Nothing is left waiting for an answer.
  expect(
    await run(page, 'one.ipynb', 'cat(length(jupyter:::the$requests))')
  ).toBe('0');
});

test('two pages on a kernel: the latest change wins', async ({
  page,
  tmpPath,
  baseURL
}) => {
  await openNotebook(page, tmpPath, 'pages.ipynb');
  await run(page, 'pages.ipynb', SETUP);

  const other = await page.context().newPage();
  // In a workspace of its own: JupyterLab would move it to one.
  await other.goto(`${baseURL}/lab/workspaces/other`);
  await other.locator('#jupyterlab-splash').waitFor({ state: 'detached' });
  await openByPath(other, `${tmpPath}/pages.ipynb`);
  // Each page shares the settings on one connection.
  const connections =
    'cat(sum(vapply(hera::frontend_capabilities(), function(x) "r-jupyter.settings" %in% names(x), NA)))';
  await expect.poll(() => run(page, 'pages.ipynb', connections)).toBe('2');

  await choose(other, 'In the status bar');
  await expect
    .poll(() => run(page, 'pages.ipynb', OPTION))
    .toBe('statusbar');

  // The first page still has the old setting: what else it announces doesn't
  // bring it back.
  await page.evaluate(() => {
    const panel = (window as any).jupyterapp.shell.currentWidget;
    panel.sessionContext.session.kernel
      .createComm('r-jupyter.frontend-capabilities')
      .open({
        version: 1,
        capabilities: { 'test.target': { protocols: [1] } }
      });
  });
  await expect
    .poll(() =>
      run(page, 'pages.ipynb', 'cat(hera::frontend_has("test.target"))')
    )
    .toBe('TRUE');
  expect(await run(page, 'pages.ipynb', OPTION)).toBe('statusbar');
  await other.close();
});

test('a notebook restarted and run at once has the setting', async ({
  page,
  tmpPath
}) => {
  await openNotebook(page, tmpPath, 'all.ipynb', [
    SETUP,
    `${OPTION}; Sys.sleep(0.2)`,
    OPTION
  ]);
  await choose(page, 'In the status bar');
  await expect.poll(async () => (await saved(page)).raw).toContain('statusbar');
  await page.activity.activateTab('all.ipynb');

  await page.evaluate(() => {
    void (window as any).jupyterapp.commands.execute(
      'runmenu:restart-and-run-all'
    );
  });
  await page.locator('.jp-Dialog .jp-mod-accept').click();
  const outputs = page.locator('.jp-NotebookPanel .jp-OutputArea-output');
  await expect(outputs).toHaveText(['statusbar', 'statusbar'], {
    timeout: 15000
  });
});
