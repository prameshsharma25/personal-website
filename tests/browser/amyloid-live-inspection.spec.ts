import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const results = (page: Page) =>
  page.getByRole('table', { name: 'On-Device Structure Results' });
const viewer = (page: Page) =>
  page.getByRole('region', { name: 'Structure Inspection', exact: true });
const inspect = (page: Page, name: string) =>
  results(page)
    .getByRole('row')
    .filter({ hasText: name })
    .getByRole('button', { name: 'Inspect', exact: true });

// Control the calculation schedule, retaining real report verification and WebGL.
async function controlledRun(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const Original = window.Worker;
    window.Worker = class {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      constructor(url: string | URL, options?: WorkerOptions) {
        if (options?.name !== 'amyloid-on-device')
          return new Original(url, options);
        (window as any).__live = {
          emit: (data: unknown) => this.onmessage?.({ data }),
          stopped: false,
        };
      }
      postMessage(
        _message: unknown,
        _options?: Transferable[] | StructuredSerializeOptions
      ) {}
      terminate() {
        (window as any).__live.stopped = true;
      }
    } as unknown as typeof Worker;
  });
  await page.goto('/tools/amyloid-inspector');
  await page
    .getByLabel('Save Progress On This Device', { exact: true })
    .uncheck();
  await page
    .getByLabel('Choose Structures', { exact: true })
    .setInputFiles([
      'public/tools/amyloid-example/2beg.pdb',
      'public/tools/amyloid-example/6qjh.pdb',
    ]);
  await page
    .getByRole('button', { name: 'Analyze On My Device', exact: true })
    .click();
  await page.waitForFunction(() => !!(window as any).__live);
  await page.evaluate(async () => {
    const state = (window as any).__live;
    state.entries = await Promise.all(
      ['2beg', '6qjh'].map(async (name, index) => {
        const artifacts = await Promise.all(
          ['gates.json', 'manifest.json', 'pdb'].map(async (ext) => ({
            name: `${name}.${ext}`,
            bytes: await (
              await fetch(`/tools/amyloid-example/${name}.${ext}`)
            ).arrayBuffer(),
          }))
        );
        const report = JSON.parse(new TextDecoder().decode(artifacts[0].bytes));
        return {
          artifacts,
          model: {
            id: `model-00${index + 1}`,
            filename: `${name}.pdb`,
            state: 'complete',
            classification: report.positive_reference_gates.classification,
            qc_status: report.quality_gate.qc_status,
            files: {
              report: artifacts[0].name,
              manifest: artifacts[1].name,
              structure: artifacts[2].name,
            },
          },
        };
      })
    );
    state.finish = () =>
      state.emit({
        type: 'complete',
        result: {
          structures: state.entries.map((entry) => entry.model),
          groups: [],
          warnings: [],
          elapsed_seconds: 12,
          clustering_status: 'not_requested',
        },
        artifacts: Object.fromEntries(
          state.entries.map((entry) => [entry.model.id, entry.artifacts])
        ),
        archive: new ArrayBuffer(1),
      });
  });
}
async function emitModel(page: Page, index: number, corrupt = false) {
  await page.evaluate(
    ({ index, corrupt }) => {
      const state = (window as any).__live,
        entry = state.entries[index];
      const artifacts = entry.artifacts
        .slice(0, 2)
        .map((file) => ({ ...file }));
      if (corrupt) artifacts[1].bytes = new TextEncoder().encode('{}').buffer;
      state.emit({ type: 'model', model: entry.model, artifacts });
    },
    { index, corrupt }
  );
}
async function finish(page: Page) {
  await page.evaluate(() => (window as any).__live.finish());
  await expect(
    page.getByRole('button', { name: 'Download Local Reports', exact: true })
  ).toBeVisible();
}

test('completed structures are interactive during a batch and completion preserves the inspected structure', async ({
  page,
}) => {
  await controlledRun(page);
  await emitModel(page, 0);
  await inspect(page, '2beg.pdb').click();
  await expect(viewer(page).locator('[data-viewer="ready"]')).toBeVisible();
  await expect(viewer(page)).toContainText('SHA-256 Matched');
  await viewer(page)
    .getByRole('combobox', { name: 'Chain', exact: true })
    .selectOption('A');
  await viewer(page)
    .getByRole('button', { name: 'Rotate Left', exact: true })
    .click();
  await viewer(page)
    .locator('[data-viewer]')
    .evaluate((el) => el.setAttribute('data-original-view', 'true'));
  await emitModel(page, 1);
  await page.evaluate(() =>
    (window as any).__live.emit({
      type: 'progress',
      stage: 'Comparing Structures',
      phase: 'alignment',
      completed: 1,
      total: 4,
      filename: '',
    })
  );
  await expect(
    page.locator('#amyloid-upload-panel').getByRole('status')
  ).toContainText('Comparing Structures');
  await expect(
    viewer(page).locator('[data-original-view="true"]')
  ).toBeVisible();
  await expect(
    viewer(page).getByRole('combobox', { name: 'Chain', exact: true })
  ).toHaveValue('A');
  await expect(
    page.getByRole('button', { name: 'Cancel Analysis', exact: true })
  ).toBeEnabled();
  expect(await page.evaluate(() => (window as any).__live.stopped)).toBe(false);
  await inspect(page, '6qjh.pdb').click();
  await expect(viewer(page).getByRole('img')).toHaveAttribute(
    'aria-label',
    /6qjh.pdb/
  );
  await expect(viewer(page).locator('[data-viewer="ready"]')).toBeVisible();
  await viewer(page)
    .getByRole('combobox', { name: 'Chain', exact: true })
    .selectOption('A');
  await finish(page);
  await expect(viewer(page).getByRole('img')).toHaveAttribute(
    'aria-label',
    /6qjh.pdb/
  );
  await expect(
    viewer(page).getByRole('combobox', { name: 'Chain', exact: true })
  ).toHaveValue('A');
});

for (const choice of ['none', 'example', 'clear']) {
  test(`automatic completion inspection respects the reader's ${choice} selection`, async ({
    page,
  }) => {
    await controlledRun(page);
    await emitModel(page, 0);
    await emitModel(page, 1);
    if (choice !== 'none') {
      await page
        .getByRole('button', { name: '6QJH / Geometry Warning ↗', exact: true })
        .click();
      await expect(viewer(page).getByRole('img')).toHaveAttribute(
        'aria-label',
        /6qjh.pdb/
      );
    }
    if (choice === 'clear')
      await page
        .getByRole('button', { name: 'Clear Files', exact: true })
        .click();
    await finish(page);
    if (choice === 'clear') await expect(viewer(page)).toHaveCount(0);
    else
      await expect(viewer(page).getByRole('img')).toHaveAttribute(
        'aria-label',
        choice === 'none' ? /2beg.pdb/ : /6qjh.pdb/
      );
  });
}

test('a slower inspection cannot replace a newer selection or the completed results', async ({
  page,
}) => {
  await controlledRun(page);
  await emitModel(page, 0);
  await emitModel(page, 1);
  await page.evaluate(() => {
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    let held = false;
    crypto.subtle.digest = async (...args) => {
      const result = await digest(...args);
      if (!held) {
        held = true;
        await new Promise<void>((resolve) => {
          (window as any).__releaseInspection = resolve;
        });
        (window as any).__inspectionReleased = true;
      }
      return result;
    };
  });
  await inspect(page, '2beg.pdb').click();
  await page.waitForFunction(() => !!(window as any).__releaseInspection);
  await inspect(page, '6qjh.pdb').click();
  await expect(viewer(page).getByRole('img')).toHaveAttribute(
    'aria-label',
    /6qjh.pdb/
  );
  await finish(page);
  await page.evaluate(() => (window as any).__releaseInspection());
  await page.waitForFunction(() => (window as any).__inspectionReleased);
  await expect(viewer(page).getByRole('img')).toHaveAttribute(
    'aria-label',
    /6qjh.pdb/
  );
  await expect(inspect(page, '2beg.pdb')).toBeEnabled();
});

test('an invalid live report does not stop calculations and another structure can still open', async ({
  page,
}) => {
  await controlledRun(page);
  await emitModel(page, 0, true);
  await inspect(page, '2beg.pdb').click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Could Not Open Structure' })
  ).toContainText('Could Not Open Structure');
  await expect(
    page.getByRole('button', { name: 'Cancel Analysis', exact: true })
  ).toBeEnabled();
  await emitModel(page, 1);
  await inspect(page, '6qjh.pdb').click();
  await expect(viewer(page)).toContainText('SHA-256 Matched');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Could Not Open Structure' })
  ).toHaveCount(0);
  await finish(page);
});

// Actual Python and MM-align workers. Hold an alignment reply to keep the batch
// running deterministically while exercising inspection, pause, and recovery.
for (const count of [1, 2]) {
  test(`real ${count} descriptor workers stream verifiable reports, including after checkpoint recovery`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(240000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 });
      const Original = window.Worker;
      (window as any).__actual = {
        held: [],
        messages: [],
        hold: true,
        result: null,
      };
      window.Worker = class extends Original {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options);
          if (options?.name === 'amyloid-on-device')
            this.addEventListener('message', ({ data }) => {
              if (data.type === 'model')
                (window as any).__actual.messages.push(data);
              if (data.type === 'complete')
                (window as any).__actual.result = data.result;
            });
        }
        postMessage(message: any, transfer: any = []) {
          const state = (window as any).__actual;
          if (
            state.hold &&
            message.type === 'alignment-reply' &&
            typeof message.value?.stdout === 'string'
          ) {
            state.held.push(() => super.postMessage(message, transfer));
          } else super.postMessage(message, transfer);
        }
      };
    });
    await page.goto('/tools/amyloid-inspector');
    await page.getByLabel('Choose Structures', { exact: true }).setInputFiles([
      {
        name: 'a.pdb',
        mimeType: 'text/plain',
        buffer: await readFile('public/tools/amyloid-example/2beg.pdb'),
      },
      {
        name: 'b.cif',
        mimeType: 'text/plain',
        buffer: await readFile('tests/fixtures/amyloid-2beg.cif'),
      },
      {
        name: 'broken.pdb',
        mimeType: 'text/plain',
        buffer: Buffer.from('invalid'),
      },
    ]);
    await page
      .getByRole('combobox', { name: 'Descriptor Workers', exact: true })
      .selectOption(String(count));
    await page
      .getByRole('button', { name: 'Analyze On My Device', exact: true })
      .click();
    await expect(inspect(page, 'a.pdb')).toBeEnabled({ timeout: 150000 });
    await inspect(page, 'a.pdb').click();
    await expect(viewer(page).locator('[data-viewer="ready"]')).toBeVisible();
    await expect(viewer(page)).toContainText('SHA-256 Matched');
    await page.waitForFunction(
      () => (window as any).__actual.held.length > 0,
      null,
      { timeout: 90000 }
    );
    await expect(inspect(page, 'broken.pdb')).toBeDisabled();
    const initial = await page.evaluate(() =>
      (window as any).__actual.messages.map((message) => ({
        state: message.model.state,
        names: message.artifacts.map((file) => file.name),
      }))
    );
    expect(
      initial.filter((message) => message.state === 'complete')
    ).toHaveLength(2);
    expect(
      initial
        .filter((message) => message.state === 'complete')
        .every(
          (message) =>
            message.names.length === 2 &&
            message.names.every((name) => name.endsWith('.json'))
        )
    ).toBe(true);
    await page
      .getByRole('button', { name: 'Pause Analysis', exact: true })
      .click();
    await page.evaluate(() => {
      (window as any).__actual.held = [];
      (window as any).__actual.messages = [];
    });
    await page
      .getByRole('button', { name: 'Resume Saved Run', exact: true })
      .click();
    await expect(inspect(page, 'b.cif')).toBeEnabled({ timeout: 90000 });
    await inspect(page, 'b.cif').click();
    await expect(viewer(page).locator('[data-viewer="ready"]')).toBeVisible();
    await expect(viewer(page)).toContainText('SHA-256 Matched');
    await page.waitForFunction(
      () => (window as any).__actual.held.length > 0,
      null,
      { timeout: 90000 }
    );
    await expect(
      page.getByRole('button', { name: 'Pause Analysis', exact: true })
    ).toBeEnabled();
    await page.screenshot({
      path: testInfo.outputPath(`live-inspection-${count}.png`),
      fullPage: true,
    });
    await page.evaluate(() => {
      const state = (window as any).__actual;
      state.hold = false;
      for (const release of state.held) release();
      state.held = [];
    });
    await expect(
      page.getByRole('button', { name: 'Download Local Reports', exact: true })
    ).toBeVisible({ timeout: 60000 });
    // Opening the suggested first result would switch this to model-001.pdb.
    await expect(viewer(page).getByRole('img')).toHaveAttribute(
      'aria-label',
      /b.cif/
    );
    const final = await page.evaluate(() => (window as any).__actual.result);
    expect(final.recovery.reused_descriptors).toBe(3);
    expect(final.structures.map((model) => model.state)).toEqual([
      'complete',
      'complete',
      'failed',
    ]);
    expect(errors).toEqual([]);
  });
}
