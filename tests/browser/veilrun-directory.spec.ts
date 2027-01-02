import { test, expect, type Page } from '@playwright/test';
const state = (page: Page) =>
  page.evaluate(() => (window as any).neonDistrictDiagnostics());
const teleport = (page: Page, p: any) =>
  page.evaluate((p) => (window as any).veilrunTest.teleport(p), p);
async function open(page: Page, key = 'KeyM') {
  await page.keyboard.press(key);
  await expect(page.locator('#city-navigation')).toBeVisible();
  await expect.poll(async () => (await state(page)).paused).toBe(true);
}
async function resume(page: Page) {
  try {
    await expect
      .poll(async () => (await state(page)).paused, { timeout: 1500 })
      .toBe(false);
  } catch {
    await page
      .locator('#pause-hint')
      .click({ timeout: 5000 })
      .catch(async (error) => {
        // Automatic pointer capture may finish while the fallback click waits
        // for visibility. Only accept that race when the game really resumed.
        if ((await state(page)).paused) throw error;
      });
    await expect.poll(async () => (await state(page)).paused).toBe(false);
  }
}
async function choose(page: Page, id: string) {
  await page.locator(`[data-destination="${id}"]`).click();
  await expect(page.locator('#city-navigation')).toBeHidden();
  // Chromium can briefly refuse capture immediately after releasing it.
  await resume(page);
  await expect.poll(async () => (await state(page)).paused).toBe(false);
  await expect
    .poll(async () => (await state(page)).navigation.status, { timeout: 30000 })
    .toBe('ready');
}
for (const backend of ['default', 'webgl'])
  test(`city directory, selectable jobs and remapped navigation / ${backend}`, async ({
    page,
  }, info) => {
    test.setTimeout(180000);
    page.setDefaultTimeout(15000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() =>
      localStorage.setItem(
        'neon-district-settings-v1',
        JSON.stringify({ quality: 'PERFORMANCE', audio: false })
      )
    );
    const url =
      '/games/neon-district/index.html?diagnostics=1&test=1' +
      (backend === 'webgl' ? '&renderer=webgl' : '');
    await page.goto(url);
    await page.locator('#enter-button').click({ timeout: 90000 });
    await expect.poll(async () => (await state(page)).paused).toBe(false);
    await page.evaluate(() =>
      document.getElementById('dismiss-onboarding')?.click()
    );
    await open(page);
    await page.keyboard.press('KeyM');
    await expect(page.locator('#city-navigation')).toBeHidden();
    await resume(page);
    await page.keyboard.press('Escape');
    await page.locator('#navigation-toggle').click();
    await expect(page.locator('#city-navigation')).toBeVisible();
    const before = await state(page);
    expect(new Set(before.directory.places.map((p: any) => p.id)).size).toBe(
      before.directory.places.length
    );
    await page.keyboard.press('KeyW');
    await page.waitForTimeout(250);
    expect((await state(page)).position).toEqual(before.position);
    await page.locator('#navigation-search').fill('kabuki irezumi');
    await expect(page.locator('.navigation-item')).toHaveCount(1);
    await info.attach(`directory-places-${backend}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    await choose(page, 'door-tattoo');
    expect((await state(page)).navigation.source).toBe('place');
    expect((await state(page)).navigation.route.goal.x).toBe(-225.75);
    await open(page);
    await page.locator('#navigation-clear').click();
    expect((await state(page)).navigation.status).toBe('idle');
    await expect(page.locator('#navigation-title')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    expect(
      await page.evaluate(() =>
        document
          .getElementById('city-navigation')!
          .contains(document.activeElement)
      )
    ).toBe(true);
    await page.locator('#navigation-search').fill('no such destination');
    await expect(page.locator('.navigation-empty')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#city-navigation')).toBeHidden();
    await resume(page);
    await open(page);
    await page.locator('#navigation-search').fill('Thousand Eaves');
    await choose(page, 'temple-thousand-eaves');
    expect((await state(page)).navigation.route.distance).toBeGreaterThan(100);
    await open(page);
    await page.locator('#navigation-tab-jobs').click();
    await expect(page.locator('.navigation-item')).toHaveCount(7);
    await info.attach(`directory-jobs-${backend}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    await choose(page, 'first-light');
    expect((await state(page)).courier.status).toBe('pickup');
    await teleport(page, { x: 62, z: 62, y: 1.8 });
    await page.keyboard.press('KeyE');
    await expect
      .poll(async () => (await state(page)).courier.status)
      .toBe('delivery');
    await expect
      .poll(async () => (await state(page)).navigation.phase)
      .toBe('DROP-OFF');
    await open(page);
    await expect(
      page.locator('[data-destination="cold-chain"]')
    ).toBeDisabled();
    const parcel = (await state(page)).courier;
    await page.waitForTimeout(350);
    expect((await state(page)).courier.elapsed).toBe(parcel.elapsed);
    await choose(page, 'first-light');
    expect((await state(page)).courier.index).toBe(parcel.index);
    expect((await state(page)).courier.elapsed).toBeGreaterThanOrEqual(
      parcel.elapsed
    );
    await open(page);
    await page.locator('#navigation-tab-places').click();
    await page.locator('#navigation-search').fill('Kage');
    await choose(page, 'door-tattoo');
    await open(page);
    await page.locator('#navigation-task').click();
    await expect
      .poll(async () => (await state(page)).navigation.source)
      .toBe('courier');
    await resume(page);
    await teleport(page, { x: 66, z: -42, y: 1.8 });
    await page.keyboard.press('KeyE');
    await expect(page.locator('#modal-title')).toHaveText('PACKAGE RECEIVED');
    await page.locator('#modal-action').click();
    await open(page);
    await page.locator('#navigation-tab-jobs').click();
    await choose(page, 'memory-parcel');
    expect((await state(page)).courier.index).toBe(3);
    // New control binds through the existing UI and survives a reload.
    await page.keyboard.press('Escape');
    await page.locator('#player-tools summary').click();
    await page
      .getByRole('button', {
        name: 'Remap Navigation / courier jobs',
        exact: true,
      })
      .click();
    await page.keyboard.press('KeyN');
    await page.reload();
    await page.locator('#enter-button').click({ timeout: 90000 });
    await expect.poll(async () => (await state(page)).paused).toBe(false);
    expect((await state(page)).courier.index).toBe(3);
    await page.keyboard.press('KeyM');
    await expect(page.locator('#city-navigation')).toBeHidden();
    await open(page, 'KeyN');
    await expect(page.locator('#navigation-toggle kbd')).toHaveText('N');
    await page.locator('#navigation-tab-places').click();
    await page.locator('#navigation-search').fill('Kage');
    await choose(page, 'door-tattoo');
    await page.evaluate(() =>
      (window as any).veilrunTest.enterInterior('tattoo')
    );
    await expect
      .poll(async () => (await state(page)).navigation.status)
      .toBe('ready');
    await expect(page.locator('#minimap-route-phase')).toHaveText('ARRIVED');
    await open(page, 'KeyN');
    await page.locator('#navigation-search').fill('Federal Annex');
    await choose(page, 'federal-roof');
    expect((await state(page)).navigation.local).toBe(true);
    await expect(page.locator('#minimap-route-next')).toContainText(
      'RETURN TO RAIN ALLEY'
    );
    await page.evaluate(() => (window as any).veilrunTest.enterUndercity(1));
    await expect
      .poll(async () => (await state(page)).navigation.status, {
        timeout: 30000,
      })
      .toBe('ready');
    await expect(page.locator('#minimap-route-next')).toContainText('CLIMB TO');
    const end = await state(page);
    expect(end.navigation.route.distance).toBeGreaterThan(0);
    expect(end.navigation.objective).toBe('FEDERAL ANNEX / ROOF REGISTRY');
    expect(errors).toEqual([]);
  });
