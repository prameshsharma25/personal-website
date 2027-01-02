import { test, expect, type Page } from '@playwright/test';

const state = (page: Page) =>
  page.evaluate(() => (window as any).neonDistrictDiagnostics());

for (const backend of ['default', 'webgl']) {
  test(`district travel reuses prepared shaders and lights / ${backend}`, async ({
    page,
  }, info) => {
    test.setTimeout(360000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem(
        'neon-district-settings-v1',
        JSON.stringify({ quality: 'BALANCED', audio: false })
      );
      localStorage.setItem(
        'veilrun-save-v2',
        JSON.stringify({ version: 2, worldSeed: 42 })
      );
    });
    await page.goto(
      '/games/neon-district/index.html?diagnostics=1&test=1' +
        (backend === 'webgl' ? '&renderer=webgl' : '')
    );
    await page.locator('#enter-button').click({ timeout: 90000 });
    await expect.poll(async () => (await state(page)).paused).toBe(false);
    // A captured pointer cannot click a HUD button through Playwright coordinates.
    await page.evaluate(() =>
      document.getElementById('dismiss-onboarding')?.click()
    );
    const initial = await state(page);
    expect(initial.graphicsPreparation.ready).toBe(true);
    expect(initial.graphicsPreparation.loaded).toBe(
      initial.graphicsPreparation.total
    );
    expect(initial.graphicsPreparation.total).toBeGreaterThan(0);
    const lightIds = initial.exteriorLighting.slots.map((s: any) => s.id);
    const captures = [];

    for (const pass of ['first', 'repeat']) {
      // Set up once on the public street; crossing both boundaries uses normal
      // keyboard movement. Full diagnostics are kept outside the measured walk.
      await page.evaluate(() =>
        (window as any).veilrunTest.teleport({ x: -264, y: 1.8, z: 90, yaw: 0 })
      );
      await page.waitForTimeout(700);
      const before = await state(page);
      await page.keyboard.down('KeyW');
      let capture;
      try {
        capture = await page.evaluate(
          () =>
            new Promise<{ frames: number[]; districts: string[] }>(
              (resolve, reject) => {
                const frames: number[] = [],
                  districts: string[] = [];
                let start: number, previous: number;
                function tick(t: number) {
                  start ??= t;
                  if (previous !== undefined) frames.push(t - previous);
                  previous = t;
                  const district =
                    document.getElementById('district-name')?.textContent || '';
                  if (district !== districts.at(-1)) districts.push(district);
                  if (district === 'KABUKI WARD')
                    resolve({ frames, districts });
                  else if (t - start > 75000)
                    reject(new Error('Walk did not reach Kabuki Ward'));
                  else requestAnimationFrame(tick);
                }
                requestAnimationFrame(tick);
              }
            )
        );
      } finally {
        await page.keyboard.up('KeyW');
      }
      const after = await state(page);
      expect(capture.districts).toEqual([
        'KITSUNE MARKET',
        'OLD SIGNAL',
        'KABUKI WARD',
      ]);
      expect(after.position.z).toBeLessThan(-170);
      expect(after.exteriorLighting.stable).toBe(true);
      expect(after.exteriorLighting.slots.map((s: any) => s.id)).toEqual(
        lightIds
      );
      expect(after.exteriorLighting.assignments).toBeGreaterThan(
        before.exteriorLighting.assignments
      );
      expect(
        after.graphicsPreparation.builds,
        JSON.stringify(after.graphicsPreparation.recentBuilds)
      ).toBe(before.graphicsPreparation.builds);
      expect(after.resourceInventory.geometryHash).toBe(
        before.resourceInventory.geometryHash
      );
      expect(after.activeCrowd).toBeLessThanOrEqual(after.crowdBudget);
      // Frame times are evidence, not a hardware-dependent CI pass threshold.
      captures.push({
        pass,
        ...capture,
        graphics: after.graphicsPreparation,
        lighting: after.exteriorLighting,
      });
    }

    // Changing the detail budget must not recreate the fixed lighting objects.
    for (const quality of ['PERFORMANCE', 'QUALITY', 'BALANCED']) {
      await page.keyboard.press('Escape');
      await page.locator('#quality-select').selectOption(quality);
      await page.locator('#pause-hint').click();
      // Applying another graphics preset can delay capture while the software
      // adapter prepares its next frame; shader/lighting assertions follow it.
      await expect
        .poll(async () => (await state(page)).paused, { timeout: 30000 })
        .toBe(false);
      await page.waitForTimeout(400);
      expect(
        (await state(page)).exteriorLighting.slots.map((s: any) => s.id)
      ).toEqual(lightIds);
    }
    // Interior lights keep their own lifecycle; the exterior pool must return.
    await page.evaluate(() =>
      (window as any).veilrunTest.enterInterior('bathhouse')
    );
    await expect
      .poll(async () => (await state(page)).interior)
      .toBe('bathhouse');
    // First-use interior shaders can delay the frames that fade the pool.
    await page.waitForFunction(
      () =>
        (window as any)
          .neonDistrictDiagnostics()
          .exteriorLighting.slots.every((s: any) => s.intensity < 0.01),
      undefined,
      { timeout: 45000 }
    );
    await page.evaluate(() =>
      (window as any).veilrunTest.teleport({ x: 0, y: 1.8, z: 16.3 })
    );
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await state(page)).interior).toBe(null);
    await page.waitForFunction(
      () =>
        (window as any)
          .neonDistrictDiagnostics()
          .exteriorLighting.slots.some((s: any) => s.intensity > 1),
      undefined,
      { timeout: 45000 }
    );
    expect(
      (await state(page)).exteriorLighting.slots.map((s: any) => s.id)
    ).toEqual(lightIds);
    await page.evaluate(() =>
      (window as any).veilrunTest.lookAt({ x: -230, y: 8, z: -278 })
    );
    await info.attach('kabuki-after-interior', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    await info.attach('district-travel', {
      body: JSON.stringify(captures),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
}
