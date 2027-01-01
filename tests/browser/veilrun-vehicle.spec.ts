import { test, expect } from '@playwright/test';

for (const backend of ['default', 'webgl']) {
  for (const kind of ['car', 'motorcycle']) {
    test(`${kind} stays rendered after a long chase-camera drive: ${backend}`, async ({
      page,
    }, testInfo) => {
      test.setTimeout(120000);
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(() =>
        localStorage.setItem(
          'neon-district-settings-v1',
          JSON.stringify({ quality: 'PERFORMANCE', audio: false })
        )
      );
      await page.goto(
        `/games/neon-district/index.html?diagnostics=1&test=1${backend === 'webgl' ? '&renderer=webgl' : ''}`
      );
      await expect(page.locator('#enter-button')).toBeVisible({
        timeout: 90000,
      });
      await page.locator('#enter-button').click();
      await expect
        .poll(() => page.evaluate(() => !!document.pointerLockElement))
        .toBe(true);
      const state = () =>
        page.evaluate(() => (window as any).neonDistrictDiagnostics());
      // Browser capture can be observable before pointerlockchange finishes
      // enabling game input and focusing the canvas. Wait for both states.
      await expect.poll(async () => (await state()).paused).toBe(false);
      await expect(page.locator('canvas.webgl')).toBeFocused();
      const index = await page.evaluate(
        (bike) => (window as any).veilrunTest.stageVehicleDrive(bike),
        kind === 'motorcycle'
      );
      const view = () =>
        page.evaluate((i) => (window as any).veilrunTest.vehicleView(i), index);
      await page.keyboard.press('KeyE');
      await expect.poll(async () => (await view()).driven).toBe(true);
      await page.keyboard.press('KeyC');
      await expect
        .poll(async () => (await state()).vehicle?.camera)
        .toBe('CHASE');
      await expect
        .poll(async () => (await view()).renderAgeTicks)
        .toBeLessThan(3);
      const start = (await view()).position;
      await page.keyboard.down('KeyW');
      try {
        await expect
          .poll(async () => (await state()).position.z, { timeout: 60000 })
          .toBeGreaterThan(100);
      } finally {
        await page.keyboard.up('KeyW');
      }
      await page.keyboard.down('Space');
      try {
        await expect
          .poll(
            async () => Math.abs((await state()).vehicle?.speed ?? Infinity),
            { timeout: 10000 }
          )
          .toBeLessThan(0.4);
      } finally {
        await page.keyboard.up('Space');
      }
      const arrival = await view();
      await testInfo.attach('arrival', {
        body: JSON.stringify({ start, arrival, state: await state() }),
        contentType: 'application/json',
      });
      // Cross beyond even High's building streaming radius using real driving.
      expect(arrival.position.z - start.z).toBeGreaterThan(395);
      expect(arrival.originBlockVisible).toBe(false);
      expect(arrival.destroyed).toBe(false);
      expect(arrival.visible).toBe(true);
      await expect
        .poll(async () => (await view()).renderAgeTicks)
        .toBeLessThan(3);
      expect(Math.abs(arrival.screen.x)).toBeLessThan(1);
      expect(Math.abs(arrival.screen.y)).toBeLessThan(1);
      await page.screenshot({ path: testInfo.outputPath(`${kind}-chase.png`) });
      // Changing camera after the old block unloads must also retain the model.
      await page.keyboard.press('KeyC');
      await expect
        .poll(async () => (await state()).vehicle?.camera)
        .toBe('COCKPIT');
      await page.keyboard.press('KeyC');
      await expect
        .poll(async () => (await state()).vehicle?.camera)
        .toBe('CHASE');
      await expect
        .poll(async () => (await view()).renderAgeTicks)
        .toBeLessThan(3);
      await page.keyboard.press('KeyE');
      await expect.poll(async () => (await state()).inVehicle).toBe(false);
      const parked = await view();
      expect(parked.parked).toBe(true);
      expect(parked.visible).toBe(true);
      // Distant parked vehicles should still cull, then return at their new spot.
      await page.evaluate(() =>
        (window as any).veilrunTest.teleport({ x: -330, y: 1.8, z: -330 })
      );
      await expect.poll(async () => (await view()).visible).toBe(false);
      await page.evaluate(
        (p) =>
          (window as any).veilrunTest.teleport({ x: p.x - 4, y: 1.8, z: p.z }),
        parked.position
      );
      await expect.poll(async () => (await view()).visible).toBe(true);
      expect((await view()).position).toEqual(parked.position);
      await page.keyboard.press('KeyE');
      await expect.poll(async () => (await view()).driven).toBe(true);
      await page.keyboard.press('KeyC');
      await expect
        .poll(async () => (await view()).renderAgeTicks)
        .toBeLessThan(3);
      await page.keyboard.press('Escape');
      for (const quality of ['BALANCED', 'QUALITY', 'AUTO', 'PERFORMANCE']) {
        await page.locator('#quality-select').selectOption(quality);
        expect((await view()).originBlockVisible).toBe(false);
        expect((await view()).visible).toBe(true);
      }
      await page.locator('#pause-hint').click();
      await expect
        .poll(() => page.evaluate(() => !!document.pointerLockElement))
        .toBe(true);
      await expect
        .poll(async () => (await view()).renderAgeTicks)
        .toBeLessThan(3);
      expect(errors).toEqual([]);
    });
  }
}
