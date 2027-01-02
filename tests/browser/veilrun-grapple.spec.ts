import { test, expect } from '@playwright/test';
test.use({ viewport: { width: 1280, height: 800 } });
test.setTimeout(120000);
test('four authored relays carry the player continuously from the street to the registry roof', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() =>
    localStorage.setItem(
      'neon-district-settings-v1',
      JSON.stringify({ quality: 'PERFORMANCE', audio: false })
    )
  );
  await page.goto('/games/neon-district/index.html?diagnostics=1&test=1');
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await expect
    .poll(async () =>
      page.evaluate(() => (window as any).neonDistrictDiagnostics().paused)
    )
    .toBe(false);
  await page.keyboard.press('Digit1');
  await expect
    .poll(() =>
      page.evaluate(() => (window as any).neonDistrictDiagnostics().equipment)
    )
    .toBe('hands');
  await page.evaluate(() =>
    (window as any).veilrunTest.teleport({ x: 330, y: 1.8, z: -134 })
  );
  const landings = await page.evaluate(
    () => (window as any).veilrunTest.fixtures().firstShift.grappleLandings
  );
  const samples = [];
  for (const landing of landings) {
    await page.evaluate(
      (p) =>
        (window as any).veilrunTest.lookAt({ x: p.x, y: p.y + 4.6, z: p.z }),
      landing
    );
    await page.keyboard.press('KeyF');
    await expect
      .poll(async () =>
        page.evaluate(
          () => (window as any).neonDistrictDiagnostics().grapple.active
        )
      )
      .toBe(true)
      .catch(async (error) => {
        const d = await page.evaluate(() =>
          (window as any).neonDistrictDiagnostics()
        );
        console.log(
          'LOCK FAILURE',
          JSON.stringify({
            landing,
            position: d.position,
            grapple: d.grapple,
            toast: await page.locator('#center-toast').textContent(),
          })
        );
        throw error;
      });
    await expect
      .poll(
        async () =>
          page.evaluate(
            () => (window as any).neonDistrictDiagnostics().grapple.active
          ),
        { timeout: 18000 }
      )
      .toBe(false)
      .catch(async (error) => {
        const d = await page.evaluate(() =>
          (window as any).neonDistrictDiagnostics()
        );
        console.log(
          'GRAPPLE FAILURE',
          JSON.stringify({
            landing,
            position: d.position,
            grapple: d.grapple,
            paused: d.paused,
          })
        );
        throw error;
      });
    await expect
      .poll(
        async () =>
          Math.abs(
            (
              await page.evaluate(() =>
                (window as any).neonDistrictDiagnostics()
              )
            ).position.y -
              landing.y -
              1.8
          ),
        { timeout: 8000 }
      )
      .toBeLessThan(0.2)
      .catch(async (error) => {
        const d = await page.evaluate(() =>
          (window as any).neonDistrictDiagnostics()
        );
        console.log(
          'LANDING FAILURE',
          JSON.stringify({
            landing,
            position: d.position,
            grapple: d.grapple,
            health: d.health,
          })
        );
        throw error;
      });
    const d = await page.evaluate(() =>
      (window as any).neonDistrictDiagnostics()
    );
    samples.push(d);
    console.log(
      'RELAY LANDED',
      JSON.stringify({ landing, position: d.position })
    );
    expect(d.health).toBe(100);
    expect(
      Math.hypot(d.position.x - landing.x, d.position.z - landing.z)
    ).toBeLessThan(3.5);
  }
  await testInfo.attach('physical-grapple-traversal', {
    body: JSON.stringify(samples, null, 2),
    contentType: 'application/json',
  });
  expect(errors).toEqual([]);
  await page.keyboard.press('KeyR');
  await expect
    .poll(async () =>
      page.evaluate(
        () => (window as any).neonDistrictDiagnostics().grapple.active
      )
    )
    .toBe(false);
});

test('community access opens a staircase and return skybridge that are physically walkable', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'neon-district-settings-v1',
      JSON.stringify({ quality: 'PERFORMANCE', audio: false })
    );
    localStorage.setItem(
      'veilrun-save-v2',
      JSON.stringify({
        version: 2,
        story: {
          stage: 4,
          completed: true,
          communityRep: 12,
          unlocks: ['skybridge'],
        },
      })
    );
  });
  await page.goto('/games/neon-district/index.html?diagnostics=1&test=1');
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await expect
    .poll(async () =>
      page.evaluate(() => (window as any).neonDistrictDiagnostics().paused)
    )
    .toBe(false);
  const cpuRate = Number(process.env.VEILRUN_TRAVERSAL_CPU_RATE || 1);
  if (!Number.isFinite(cpuRate) || cpuRate < 1) {
    throw new Error('VEILRUN_TRAVERSAL_CPU_RATE must be a number at least 1');
  }
  if (cpuRate > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
  }
  await page.evaluate(() =>
    (window as any).veilrunTest.teleport({ x: 330, y: 67.8, z: -204 })
  );
  expect(
    (await page.evaluate(() => (window as any).neonDistrictDiagnostics())).story
      .unlocks
  ).toContain('skybridge');
  for (const target of [
    { x: 276, z: -204 },
    { x: 276, z: -209 },
    { x: 336, z: -209 },
    { x: 341, z: -222 },
  ]) {
    const start = Date.now();
    const recent: any[] = [];
    const snapshot = (d: any) => ({
      wallMs: Date.now() - start,
      position: d.position,
      motion: d.motion,
      elapsed: d.elapsed,
      simulation: d.simulation,
      health: d.health,
      paused: d.paused,
    });
    const observe = async (phase: string) => {
      const d = await page.evaluate(() =>
        (window as any).neonDistrictDiagnostics()
      );
      recent.push({ ...snapshot(d), phase });
      if (recent.length > 12) recent.shift();
      return d;
    };
    const distance = (d: any) =>
      Math.hypot(d.position.x - target.x, d.position.z - target.z);
    const settle = async () => {
      let d = await observe('braking');
      while (
        Math.hypot(d.motion.vx, d.motion.vz) > 0.12 &&
        Date.now() - start < 15000
      ) {
        await page.waitForTimeout(50);
        d = await observe('braking');
      }
      return d;
    };
    // Turning after W can walk off a narrow stair while a slow frame renders.
    await page.evaluate((p) => (window as any).veilrunTest.lookAt(p), target);
    try {
      let d = await observe('approach');
      if (distance(d) > 6) {
        await page.keyboard.down('KeyW');
        while (Date.now() - start < 15000) {
          d = await observe('approach');
          if (distance(d) <= 6) break;
          await page.evaluate(
            (p) => (window as any).veilrunTest.lookAt(p),
            target
          );
          await page.waitForTimeout(50);
        }
        await page.keyboard.up('KeyW');
      }
      // Stop before measuring arrival. Native short presses approach the final
      // point without carrying full-speed momentum across a narrow landing.
      while (Date.now() - start < 15000) {
        d = await settle();
        if (distance(d) < 0.65 || Date.now() - start >= 15000) break;
        await page.evaluate(
          (p) => (window as any).veilrunTest.lookAt(p),
          target
        );
        await page.keyboard.press('KeyW', { delay: 65 });
      }
    } finally {
      if (!page.isClosed()) {
        await page.keyboard.up('KeyW').catch((error) => {
          if (!page.isClosed()) throw error;
        });
      }
    }
    const d = await page.evaluate(() =>
      (window as any).neonDistrictDiagnostics()
    );
    await testInfo.attach(`skybridge-leg-${target.x}-${target.z}`, {
      body: JSON.stringify(
        { target, cpuRate, recent, afterKeyRelease: snapshot(d) },
        null,
        2
      ),
      contentType: 'application/json',
    });
    expect(
      Math.hypot(d.position.x - target.x, d.position.z - target.z),
      JSON.stringify(d.position)
    ).toBeLessThan(0.9);
    expect(d.health).toBe(100);
  }
  const d = await page.evaluate(() =>
    (window as any).neonDistrictDiagnostics()
  );
  expect(d.position.y).toBeCloseTo(97.8, 1);
  await testInfo.attach('unlocked-skybridge', {
    body: JSON.stringify(d, null, 2),
    contentType: 'application/json',
  });
});

test('repeated vehicle entry reuses its avatar and exit preserves its actual parking position', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'neon-district-settings-v1',
      JSON.stringify({ quality: 'PERFORMANCE', audio: false })
    )
  );
  await page.goto('/games/neon-district/index.html?diagnostics=1&test=1');
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await expect
    .poll(async () =>
      page.evaluate(() => (window as any).neonDistrictDiagnostics().paused)
    )
    .toBe(false);
  const cars = await page.evaluate(
    () => (window as any).veilrunTest.fixtures().vehicles
  );
  const car = cars.find(
    (c: any) => c.parked && !c.police && c.x > 140 && c.z > 80
  );
  expect(car).toBeTruthy();
  await page.evaluate(
    (p) =>
      (window as any).veilrunTest.teleport({ x: p.x, y: 1.8, z: p.z + 3.2 }),
    car
  );
  let count = 0;
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('KeyE');
    await expect
      .poll(async () =>
        page.evaluate(() => (window as any).neonDistrictDiagnostics().inVehicle)
      )
      .toBe(true);
    await page.keyboard.press('KeyC');
    // The chase camera eases out of the cabin before showing its driver.
    await expect
      .poll(async () =>
        page.evaluate(
          () => (window as any).neonDistrictDiagnostics().vehicle.avatarVisible
        )
      )
      .toBe(true);
    const d = await page.evaluate(() =>
      (window as any).neonDistrictDiagnostics()
    );
    expect(d.vehicle.avatarVisible).toBe(true);
    if (i === 0) count = d.driverAvatars;
    else expect(d.driverAvatars).toBe(count);
    await page.keyboard.press('KeyE');
    await expect
      .poll(async () =>
        page.evaluate(() => (window as any).neonDistrictDiagnostics().inVehicle)
      )
      .toBe(false);
    const after = await page.evaluate(
      () => (window as any).veilrunTest.fixtures().vehicles
    );
    expect(after[car.index].x).toBeCloseTo(car.x, 2);
    expect(after[car.index].z).toBeCloseTo(car.z, 2);
  }
});
