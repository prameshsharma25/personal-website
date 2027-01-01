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
  test(`holding throttle cannot drive through a blocking cruiser: ${backend}`, async ({
    page,
  }) => {
    await start(page, backend);
    await page.evaluate(() =>
      (window as any).veilrunTest.stageVehicleDrive(false)
    );
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await state(page)).inVehicle).toBe(true);
    const [id] = await page.evaluate(() =>
      (window as any).veilrunTest.stagePoliceChase({
        distance: -7.5,
        lateral: 0,
        speed: 0,
      })
    );
    await page.keyboard.down('KeyW');
    try {
      await expect
        .poll(
          async () =>
            (await state(page)).groundPolice.units.find((u: any) => u.id === id)
              .contacts
        )
        .toBeGreaterThan(0);
      // Keep accelerating beyond the first impact and its damage cooldown.
      for (let i = 0; i < 12; i++) {
        await page.waitForTimeout(150);
        const d = await state(page),
          u = d.groundPolice.units.find((u: any) => u.id === id);
        const ahead =
          (u.x - d.position.x) * Math.cos(d.vehicle.heading) -
          (u.z - d.position.z) * Math.sin(d.vehicle.heading);
        expect(ahead).toBeGreaterThan(6);
        expect(d.vehicle.speed).toBeLessThan(3);
        expect(u.visible).toBe(true);
      }
    } finally {
      await page.keyboard.up('KeyW');
    }
    const [rearId] = await page.evaluate(() =>
      (window as any).veilrunTest.stagePoliceChase({
        distance: 7.5,
        lateral: 0,
        speed: 0,
      })
    );
    await page.keyboard.down('KeyS');
    try {
      await expect
        .poll(
          async () =>
            (await state(page)).groundPolice.units.find(
              (u: any) => u.id === rearId
            ).contacts
        )
        .toBeGreaterThan(0);
      for (let i = 0; i < 12; i++) {
        await page.waitForTimeout(150);
        const d = await state(page),
          u = d.groundPolice.units.find((u: any) => u.id === rearId);
        const ahead =
          (u.x - d.position.x) * Math.cos(d.vehicle.heading) -
          (u.z - d.position.z) * Math.sin(d.vehicle.heading);
        expect(ahead).toBeLessThan(-6);
        expect(d.vehicle.speed).toBeGreaterThan(-3);
      }
    } finally {
      await page.keyboard.up('KeyS');
    }
  });
  test(`nearby police persist, search last sighting and leave a visible wreck: ${backend}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page, backend);
    await page.evaluate(() =>
      (window as any).veilrunTest.teleport({ x: 462, y: 1.8, z: -260 })
    );
    const [id] = await page.evaluate(() =>
      (window as any).veilrunTest.stagePoliceChase({ distance: 6, lateral: 0 })
    );
    const unit = async () =>
      (await state(page)).groundPolice.units.find((u: any) => u.id === id);
    const initial = await unit();
    await page.evaluate(
      (p) => (window as any).veilrunTest.lookAt({ ...p, y: 1.8 }),
      initial
    );
    await expect
      .poll(async () => (await unit()).renderAgeTicks)
      .toBeLessThan(4);
    await page.waitForTimeout(1800);
    const near = await unit();
    expect(near.visible).toBe(true);
    expect(near.mode).toBe('CONTAIN');
    expect(Math.hypot(near.x - initial.x, near.z - initial.z)).toBeLessThan(3);
    await page.screenshot({ path: info.outputPath('close-police.png') });
    await page.keyboard.press('Escape');
    for (const quality of ['BALANCED', 'QUALITY', 'PERFORMANCE']) {
      await page.locator('#quality-select').selectOption(quality);
      expect((await unit()).visible).toBe(true);
    }
    const paused = await unit();
    await page.waitForTimeout(160);
    expect((await unit()).x).toBe(paused.x);
    await page.locator('#pause-hint').click();
    await expect.poll(async () => (await state(page)).paused).toBe(false);
    // Entering a distant room changes local coordinates; dispatch must retain
    // the observed exterior position instead of tracking interior coordinates.
    await page.evaluate(() =>
      (window as any).veilrunTest.enterInterior('bathhouse')
    );
    await expect
      .poll(async () => (await state(page)).warrant.detected)
      .toBe(false);
    expect((await unit()).lastSeen.x).toBeCloseTo(462, 0);
    await page.keyboard.press('KeyR');
    await expect.poll(async () => (await state(page)).paused).toBe(false);
    await page.evaluate(
      (p) =>
        (window as any).veilrunTest.teleport({ x: p.x + 10, y: 1.8, z: p.z }),
      near
    );
    await page.evaluate(
      (p) => (window as any).veilrunTest.lookAt({ ...p, y: 1.2 }),
      near
    );
    await page.evaluate(
      (id) => (window as any).veilrunTest.damagePolice(id),
      id
    );
    await page.evaluate(
      (id) => (window as any).veilrunTest.expireWreckRecovery(id),
      id
    );
    await page.waitForTimeout(800);
    expect((await unit()).destroyed).toBe(true);
    expect((await unit()).visible).toBe(true);
    await expect
      .poll(async () => (await unit()).renderAgeTicks)
      .toBeLessThan(4);
    await page.screenshot({ path: info.outputPath('police-wreck.png') });
    expect(errors).toEqual([]);
  });
  for (const motorcycle of [false, true])
    test(`${motorcycle ? 'motorcycle interception' : 'car PIT pursuit'} uses physical driving and contact: ${backend}`, async ({
      page,
    }, info) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await start(page, backend);
      await page.evaluate(
        (bike) => (window as any).veilrunTest.stageVehicleDrive(bike),
        motorcycle
      );
      await page.keyboard.press('KeyE');
      await expect.poll(async () => (await state(page)).inVehicle).toBe(true);
      await page.keyboard.press('KeyC');
      const ids = await page.evaluate(
        (bike) =>
          (window as any).veilrunTest.stagePoliceChase({
            distance: bike ? 8 : 18,
            lateral: -4.2,
            count: bike ? 2 : 1,
            speed: bike ? 45 : 32,
          }),
        motorcycle
      );
      const resources = await page.evaluate(() =>
        (window as any).veilrunTest.resourceInventory()
      );
      await page.evaluate(() => {
        const w = window as any;
        w.policeSamples = [];
        w.samplePolice = true;
        const sample = () => {
          if (!w.samplePolice) return;
          const d = w.neonDistrictDiagnostics();
          w.policeSamples.push({
            time: d.elapsed,
            units: d.groundPolice.units,
            vehicle: d.vehicle,
            position: d.position,
          });
          if (w.policeSamples.length > 1800) w.policeSamples.shift();
          requestAnimationFrame(sample);
        };
        sample();
      });
      await page.keyboard.down('KeyW');
      try {
        await expect
          .poll(
            async () => {
              const d = await state(page);
              return d.groundPolice.units.some(
                (u: any) =>
                  ids.includes(u.id) &&
                  (motorcycle ? u.mode === 'ROLLING_BLOCK' : u.pits > 0)
              );
            },
            { timeout: 30000, intervals: [80] }
          )
          .toBe(true);
        await page.screenshot({
          path: info.outputPath(
            motorcycle ? 'rolling-block.png' : 'pit-contact.png'
          ),
        });
      } finally {
        await page.keyboard.up('KeyW');
        await page.evaluate(() => ((window as any).samplePolice = false));
        await info.attach('pursuit-trace', {
          body: JSON.stringify(
            await page.evaluate(() => (window as any).policeSamples)
          ),
          contentType: 'application/json',
        });
      }
      const samples = await page.evaluate(() => (window as any).policeSamples);
      const seen = new Set<string>();
      let maxJump = 0,
        maxSpeed = 0,
        visibleFrames = 0;
      for (let i = 1; i < samples.length; i++)
        for (const id of ids) {
          const a = samples[i - 1].units.find((u: any) => u.id === id),
            b = samples[i].units.find((u: any) => u.id === id);
          seen.add(b.mode);
          maxJump = Math.max(
            maxJump,
            Math.hypot(b.x - a.x, b.z - a.z) -
              49 * (samples[i].time - samples[i - 1].time)
          );
          maxSpeed = Math.max(maxSpeed, b.speed);
          expect(b.visible).toBe(true);
          if (b.renderAgeTicks < 4) visibleFrames++;
          expect(
            samples[i].units.filter((u: any) => u.active).length
          ).toBeLessThanOrEqual(3);
        }
      expect(maxJump).toBeLessThan(3);
      expect(maxSpeed).toBeGreaterThan(31);
      if (!motorcycle) {
        expect(seen.has('SETUP_PIT')).toBe(true);
        expect(seen.has('PIT')).toBe(true);
        expect(
          samples.some((s: any) => Math.abs(s.vehicle?.impactYaw ?? 0) > 0.2)
        ).toBe(true);
        expect(visibleFrames).toBeGreaterThan(3);
      } else {
        expect(seen.has('INTERCEPT')).toBe(true);
        expect(seen.has('PIT')).toBe(false);
      }
      const after = await page.evaluate(() =>
        (window as any).veilrunTest.resourceInventory()
      );
      expect(after.geometryHash).toBe(resources.geometryHash);
      await page.keyboard.press('KeyR');
      await expect.poll(async () => (await state(page)).warrant.heat).toBe(0);
      expect((await state(page)).inVehicle).toBe(false);
      expect(errors).toEqual([]);
    });
}
