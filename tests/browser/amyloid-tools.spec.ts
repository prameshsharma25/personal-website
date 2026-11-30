import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`selected structures scroll the viewer into view with ${reducedMotion} motion`, async ({
    page,
  }) => {
    await page.setViewportSize({
      width: reducedMotion === 'reduce' ? 390 : 1280,
      height: 844,
    });
    await page.emulateMedia({ reducedMotion });
    await page.route('**/vendor/3dmol/**', (route) => route.abort());
    await page.goto('/tools/amyloid-inspector');
    const viewer = page.getByRole('region', {
      name: 'Structure Inspection',
      exact: true,
    });
    async function expectViewerAtTop() {
      await expect
        .poll(async () => {
          const box = await viewer.boundingBox();
          return box != null && box.y >= 0 && box.y <= 80;
        })
        .toBe(true);
    }
    // Preview selection and reselecting the same example both navigate to the viewer.
    await page
      .getByLabel('Choose Structures', { exact: true })
      .setInputFiles('public/tools/amyloid-example/2beg.pdb');
    await expect(
      viewer.getByText('Structure Only', { exact: true })
    ).toBeVisible();
    await expectViewerAtTop();
    for (let i = 0; i < 2; i++) {
      await page
        .getByRole('button', { name: '6QJH / Geometry Warning' })
        .click();
      await expect(
        page.getByRole('heading', { name: 'Geometry Not Directly Assessable' })
      ).toBeVisible();
      await expectViewerAtTop();
    }
    // A failed load must not cause a delayed scroll to a missing or stale viewer.
    await page.route('**/tools/amyloid-example/2beg.gates.json', (route) =>
      route.fulfill({ status: 503 })
    );
    await page.getByRole('button', { name: '2BEG / High Support' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText(
      'The example could not be loaded'
    );
    await expect(viewer).toHaveCount(0);
  });
}

test('report colors distinguish interpretation limits, QC failures, and missing data', async ({
  page,
}, testInfo) => {
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.goto('/tools/amyloid-inspector');
  await page.getByRole('button', { name: '6QJH / Geometry Warning' }).click();
  await expect(
    page.getByRole('heading', { name: 'Geometry Not Directly Assessable' })
  ).toHaveAttribute('data-tone', 'warning');
  const warnings = page.getByRole('region', { name: 'Warnings & Eligibility' });
  await expect(warnings.getByText('Pass', { exact: true })).toHaveAttribute(
    'data-tone',
    'success'
  );
  await expect(
    warnings.getByRole('list', { name: 'Status Color Key' })
  ).toBeVisible();
  await expect(warnings.locator('details[data-tone="warning"]')).toHaveCount(2);
  const geometry = page
    .locator('article')
    .filter({ has: page.getByText('Repeat Geometry', { exact: true }) });
  await expect(
    geometry.getByText('Not Eligible For Interpretation')
  ).toHaveAttribute('data-tone', 'warning');
  await warnings.screenshot({
    path: testInfo.outputPath('warning-colors-desktop.png'),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await warnings.screenshot({
    path: testInfo.outputPath('warning-colors-mobile.png'),
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);

  await page.getByRole('button', { name: '2BEG / High Support' }).click();
  await expect(
    page.getByRole('heading', { name: 'Amyloid Like High Support' })
  ).toHaveAttribute('data-tone', 'success');
  await expect(
    geometry.getByText('Strong Or Typical', { exact: true })
  ).toHaveAttribute('data-tone', 'success');

  const report = JSON.parse(
    await readFile('public/tools/amyloid-example/2beg.gates.json', 'utf8')
  );
  report.quality_gate.passed = false;
  report.quality_gate.qc_status = 'fail';
  report.quality_gate.failures = ['catastrophic_atom_overlaps'];
  report.positive_reference_gates.classification = 'unassessable';
  report.component_features.packing.D_sasa = null;
  await page.route('**/tools/amyloid-example/2beg.gates.json', (route) =>
    route.fulfill({ json: report })
  );
  await page.getByRole('button', { name: '2BEG / High Support' }).click();
  await expect(
    page.getByRole('heading', { name: 'Unassessable' })
  ).toHaveAttribute('data-tone', 'error');
  await expect(warnings.getByText('Fail', { exact: true })).toHaveAttribute(
    'data-tone',
    'error'
  );
  await expect(warnings.locator('details[data-tone="error"]')).toContainText(
    'Quality Failure'
  );
  await expect(
    geometry.getByText('Not Eligible For Interpretation')
  ).toHaveAttribute('data-tone', 'error');
  const packing = page
    .locator('article')
    .filter({ has: page.getByText('Interface Packing', { exact: true }) });
  await expect(packing.locator('span[data-tone="neutral"]')).toHaveText(
    'Unavailable'
  );
});

test('first Dr. Lauren Porter mention links to NIH and Tools has a dedicated route', async ({
  page,
}) => {
  await page.goto('/experience');
  await expect(
    page.locator('main a[href="https://irp.nih.gov/pi/lauren-porter"]').first()
  ).toHaveText('Dr. Lauren Porter');
  await page
    .getByRole('navigation', { name: 'Main Navigation' })
    .getByRole('link', { name: 'Tools', exact: true })
    .click();
  await expect(page).toHaveURL(/\/tools$/);
  await page.getByRole('link', { name: 'Open Analysis', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Amyloid Structure Analysis'
  );
  await expect(
    page
      .getByRole('group', { name: 'Choose An Analysis Mode' })
      .getByRole('button')
  ).toHaveText(['On My Device', 'Server AnalysisFuture Release']);
  await expect(
    page
      .getByRole('navigation', { name: 'Main Navigation' })
      .getByRole('link', { name: 'Tools', exact: true })
  ).toHaveAttribute('aria-current', 'page');
});
test('loads calculated warning, renders actual structure, exports, and clears', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/tools/amyloid-inspector');
  await page.getByRole('button', { name: '6QJH / Geometry Warning' }).click();
  await expect(
    page.getByRole('heading', { name: 'Geometry Not Directly Assessable' })
  ).toBeVisible();
  await expect(page.locator('[data-viewer="ready"]')).toBeVisible({
    timeout: 20000,
  });
  await expect(
    page.getByText('SHA-256 Matched', { exact: true })
  ).toBeVisible();
  await page
    .locator('summary')
    .filter({ hasText: /^Direct Geometry Not Assessable/ })
    .click();
  await expect(
    page.getByText('The package could not directly assess repeat geometry.')
  ).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Representation', exact: true })
    .selectOption('Sticks');
  await page.getByRole('button', { name: 'Rotate Left', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Review' }).click();
  expect((await download).suggestedFilename()).toBe('amyloid-review.json');
  await page.getByRole('button', { name: 'Clear Files' }).click();
  await expect(page.locator('[data-viewer]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
test('works at mobile width with reduced motion and a failed renderer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/vendor/3dmol/**', (route) => route.abort());
  await page.goto('/tools/amyloid-inspector');
  await page.getByRole('button', { name: '6QJH / Geometry Warning' }).click();
  await expect(
    page.getByText('3D rendering is unavailable', { exact: false })
  ).toBeVisible();
  await page
    .locator('summary')
    .filter({ hasText: /^Direct Geometry Not Assessable/ })
    .click();
  await expect(
    page.getByText('The package could not directly assess repeat geometry.')
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await expect(
    page.getByRole('button', { name: 'Export Review' })
  ).toBeEnabled();
});
test('keeps instructions, metadata, and routes available without JavaScript', async ({
  browser,
  request,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(
    `${process.env.TEST_BASE_URL || 'http://127.0.0.1:3817'}/tools/amyloid-inspector`
  );
  await expect(
    page.getByText('Enable JavaScript to analyze and preview structures', {
      exact: false,
    })
  ).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://prameshsharma.com/tools/amyloid-inspector'
  );
  expect(await (await request.get('/sitemap.xml')).text()).toContain(
    'https://prameshsharma.com/tools/amyloid-inspector'
  );
  await context.close();
});

for (const unavailable of ['unconfigured', 'unreachable']) {
  test(`server analysis shows a future release preview when ${unavailable}`, async ({
    page,
  }) => {
    const serviceRequests: string[] = [];
    page.on('request', (request) => {
      if (/\/(health|jobs)(?:[/?]|$)/.test(request.url()))
        serviceRequests.push(request.url());
    });
    await page.route('**/api/amyloid-config', (route) =>
      unavailable === 'unreachable'
        ? route.abort()
        : route.fulfill({ json: { enabled: false } })
    );
    await page.goto('/tools/amyloid-inspector');
    const server = page.getByRole('button', {
      name: 'Server Analysis',
      exact: true,
    });
    await expect(server).toContainText('Future Release');
    await server.click();
    const preview = page.getByRole('region', {
      name: 'Server Analysis Preview',
    });
    await expect(preview).toContainText('planned for a future release');
    await expect(preview.locator('input')).toHaveCount(0);
    await expect(
      page.getByRole('region', { name: 'Analyze Uploaded Structures' })
    ).toHaveCount(0);
    expect(serviceRequests).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
    await page
      .getByRole('button', { name: 'On My Device', exact: true })
      .click();
    await expect(
      page.getByLabel('Choose Structures', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'On-Device Analysis', exact: true })
    ).toContainText(
      'completed structures and comparisons are saved for recovery.'
    );
  });
}
