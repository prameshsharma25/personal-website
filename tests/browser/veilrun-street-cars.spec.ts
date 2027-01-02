import { test, expect, type Page } from '@playwright/test';
const state = (page: Page) =>
  page.evaluate(() => (window as any).neonDistrictDiagnostics());
async function start(page: Page, backend: string) {
  await page.addInitScript(() =>
    localStorage.setItem(
      'neon-district-settings-v1',
      JSON.stringify({ quality: 'PERFORMANCE', audio: false })
    )
  );
  await page.goto(
    `/games/neon-district/index.html?diagnostics=1&test=1${backend === 'webgl' ? '&renderer=webgl' : ''}`
  );
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await expect.poll(async () => (await state(page)).paused).toBe(false);
}
for (const backend of ['default', 'webgl']) {
  test(`street models fit their drivers and leave the road clear of instruments: ${backend}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page, backend);
    for (const id of ['sable', 'mica', 'regent', 'morrow', 'tender', 'forge']) {
      const index = await page.evaluate(
        (id) => (window as any).veilrunTest.stageVehicleDrive(false, id),
        id
      );
      await page.keyboard.press('KeyE');
      await expect.poll(async () => (await state(page)).inVehicle).toBe(true);
      expect((await state(page)).vehicle.design).toBe(id);
      await expect(page.locator('#vehicle-hud')).toBeVisible();
      await page.keyboard.press('KeyC');
      await expect
        .poll(async () => (await state(page)).vehicle.avatarVisible)
        .toBe(true);
      await page.waitForTimeout(500);
      const view = await page.evaluate(
        (i) => (window as any).veilrunTest.vehicleView(i),
        index
      );
      expect(view.model.id).toBe(id);
      expect(view.model.lod).toBe('near');
      expect(view.driverTop).toBeLessThan(view.model.roof - 0.1);
      expect(view.renderAgeTicks).toBeLessThan(4);
      expect(Math.abs(view.screen.x)).toBeLessThan(1);
      expect(Math.abs(view.screen.y)).toBeLessThan(1);
      const box = (await page.locator('#vehicle-hud').boundingBox())!;
      expect(box.x + box.width).toBeLessThan(400);
      expect(box.y).toBeGreaterThan(450);
      await expect(page.locator('#crosshair')).not.toBeVisible();
      await expect(page.locator('#equipment-hotbar')).not.toBeVisible();
      await page.screenshot({ path: info.outputPath(`${id}-chase.png`) });
      await page.keyboard.press('KeyC');
      await expect
        .poll(async () => (await state(page)).vehicle.avatarVisible)
        .toBe(false);
      if (id === 'regent' || id === 'tender') {
        await page.waitForTimeout(500);
        await page.screenshot({ path: info.outputPath(`${id}-cockpit.png`) });
      }
      await page.keyboard.press('KeyR');
      await expect.poll(async () => (await state(page)).inVehicle).toBe(false);
      await expect(page.locator('#vehicle-hud')).not.toBeVisible();
      await expect(page.locator('#health-panel')).toBeVisible();
      await page.keyboard.press('Digit1');
      await page.evaluate(
        (p) =>
          (window as any).veilrunTest.teleport({
            x: p.x - 7,
            z: p.z + 6,
            y: 1.8,
          }),
        view.position
      );
      await page.evaluate(
        (p) => (window as any).veilrunTest.lookAt({ x: p.x, z: p.z, y: 1.7 }),
        view.position
      );
      await page.waitForTimeout(200);
      await page.screenshot({ path: info.outputPath(`${id}-street.png`) });
    }
    const inventory = (await state(page)).streetCarModels;
    expect(inventory.designs).toHaveLength(6);
    expect(inventory.kits).toBe(12);
    await info.attach('street-model-budgets', {
      body: JSON.stringify({
        backend: (await state(page)).backend,
        ...inventory,
      }),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
  test(`MPH, reverse, brakes and responsive instrument placement follow actual driving: ${backend}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page, backend);
    await page.evaluate(() =>
      (window as any).veilrunTest.stageVehicleDrive(false, 'sable')
    );
    await page.keyboard.press('KeyE');
    await page.keyboard.press('KeyC');
    await page.keyboard.down('KeyW');
    try {
      await expect
        .poll(async () => (await state(page)).vehicle?.speed)
        .toBeGreaterThan(43.5);
    } finally {
      await page.keyboard.up('KeyW');
    }
    // Braking continues between protocol calls; compare the displayed value
    // and physical speed from one browser snapshot.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const speed = (window as any).neonDistrictDiagnostics().vehicle.speed;
          const mph = Number(
            document.getElementById('vehicle-speed')!.textContent
          );
          return Math.abs(mph - Math.abs(speed) * 2.236936292);
        })
      )
      .toBeLessThan(4);
    expect((await state(page)).vehicleInstruments.gear).toBe('D');
    expect((await state(page)).vehicleInstruments.miles).toBeGreaterThan(0);
    await page.keyboard.down('Space');
    try {
      await expect
        .poll(async () => Math.abs((await state(page)).vehicle.speed))
        .toBeLessThan(0.1);
    } finally {
      await page.keyboard.up('Space');
    }
    await expect
      .poll(async () =>
        Number(await page.locator('#vehicle-speed').textContent())
      )
      .toBe(0);
    await page.keyboard.down('KeyS');
    try {
      await expect
        .poll(async () => (await state(page)).vehicle.speed)
        .toBeLessThan(-11.9);
      await expect(page.locator('#vehicle-gear')).toHaveText('R');
      await expect(page.locator('#vehicle-speed')).toHaveText('27');
    } finally {
      await page.keyboard.up('KeyS');
    }
    await page.keyboard.down('Space');
    try {
      await expect
        .poll(async () => Math.abs((await state(page)).vehicle.speed))
        .toBeLessThan(0.1);
    } finally {
      await page.keyboard.up('Space');
    }
    await page.keyboard.press('Escape');
    for (const viewport of [
      { width: 1024, height: 768 },
      { width: 800, height: 600 },
      { width: 640, height: 480 },
    ]) {
      await page.setViewportSize(viewport);
      const box = (await page.locator('#vehicle-hud').boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThan(viewport.width / 2 - 30);
      expect(box.y).toBeGreaterThan(50);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.locator('#pause-hint').click();
    await expect.poll(async () => (await state(page)).paused).toBe(false);
    await page.screenshot({ path: info.outputPath('street-instruments.png') });
    await page.keyboard.press('KeyE');
    await expect(page.locator('#vehicle-hud')).not.toBeVisible();
    expect(errors).toEqual([]);
  });
}
