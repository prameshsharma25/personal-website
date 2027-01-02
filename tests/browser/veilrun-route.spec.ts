import { test, expect, type Page } from '@playwright/test';
import { walkWithKeys } from './veilrun-walking';

const pageErrors = new WeakMap<Page, string[]>();
const recentStates = new WeakMap<Page, unknown[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = [];
  pageErrors.set(page, errors);
  recentStates.set(page, []);
  page.on('pageerror', (error) => errors.push(error.stack || error.message));
});
test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status !== testInfo.expectedStatus) {
    await testInfo.attach('browser-page-errors', {
      body: JSON.stringify(pageErrors.get(page) || [], null, 2),
      contentType: 'application/json',
    });
    await testInfo.attach('last-route-states', {
      body: JSON.stringify(recentStates.get(page) || [], null, 2),
      contentType: 'application/json',
    });
  }
});
function throwPageError(page: Page) {
  const error = pageErrors.get(page)?.[0];
  if (error) throw new Error(`Browser page error: ${error}`);
}
const state = async (page: Page) => {
  throwPageError(page);
  const diagnostics = await page.evaluate(() =>
    (window as any).neonDistrictDiagnostics()
  );
  const samples = recentStates.get(page);
  samples?.push({ wallTimeMs: Date.now(), diagnostics });
  if (samples && samples.length > 12) samples.shift();
  throwPageError(page);
  return diagnostics;
};
const failurePageState = (page: Page) =>
  page.evaluate(() => ({
    visibilityState: document.visibilityState,
    helpClass: document.getElementById('help')?.className ?? null,
  }));
const fixtures = (page: Page) =>
  page.evaluate(() => (window as any).veilrunTest.fixtures());
async function enter(page: Page) {
  await page.addInitScript(() =>
    localStorage.setItem(
      'neon-district-settings-v1',
      JSON.stringify({ quality: 'PERFORMANCE', audio: false })
    )
  );
  await page.goto('/games/neon-district/index.html?diagnostics=1&test=1');
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await expect.poll(async () => (await state(page)).paused).toBe(false);
}
async function resume(page: Page) {
  await page
    .waitForFunction(
      () => !(window as any).neonDistrictDiagnostics().paused,
      undefined,
      { timeout: 1200 }
    )
    .catch(() => {});
  if ((await state(page)).paused) {
    await page
      .locator('#pause-hint')
      .click({ timeout: 3000 })
      .catch(async (error) => {
        if ((await state(page)).paused) throw error;
      });
  }
  await expect.poll(async () => (await state(page)).paused).toBe(false);
}
async function rideMetro(
  page: Page,
  origin: any,
  destination: any,
  waypoints: any
) {
  await walk(page, origin);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).interior).toBe('metro');
  for (const point of waypoints.concourse.slice(1)) await walk(page, point);
  for (const point of waypoints.platform) await walk(page, point, 0.6);
  await expect.poll(async () => (await state(page)).metro.level).toBe(1);
  await expect
    .poll(
      async () => {
        const metro = (await state(page)).metro;
        return (
          metro.trainDocked &&
          (metro.boarding || metro.service.departureSeconds > 5)
        );
      },
      { timeout: 60000 }
    )
    .toBe(true);
  await page.evaluate(() =>
    (window as any).veilrunTest.lookAt({ x: 0, z: -32, y: -10.2 })
  );
  await page.keyboard.down('KeyW');
  try {
    await expect(page.locator('#metro-route-panel')).toBeVisible({
      timeout: 15000,
    });
  } finally {
    await page.keyboard.up('KeyW');
  }
  const before = (await state(page)).credits;
  await page
    .locator('#metro-route-options button')
    .filter({ hasText: destination.name })
    .click();
  await resume(page);
  await expect.poll(async () => (await state(page)).metroRiding).toBe(true);
  expect((await state(page)).credits).toBe(before - 25);
  await expect
    .poll(async () => (await state(page)).metroRiding, { timeout: 50000 })
    .toBe(false);
  for (const point of waypoints.returnStairs) await walk(page, point);
  await expect.poll(async () => (await state(page)).metro.level).toBe(0);
  for (const point of waypoints.exit)
    await walkWithKeys(page, point, { radius: 0.35 });
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).interior).toBe(null);
  const p = (await state(page)).position;
  expect(Math.hypot(p.x - destination.x, p.z - destination.z)).toBeLessThan(7);
}
// Every leg uses real keyboard movement. The sole fixture operation here turns
// the camera; it never changes position, velocity, collision or quest state.
async function walk(
  page: Page,
  target: { x: number; z: number },
  radius = 1.6,
  brakeAtDestination = false
) {
  const start = Date.now();
  const initial = await state(page);
  let last = initial.position;
  let progressAt = initial.elapsed;
  let braking = false;
  // Face the next leg before starting movement, including on slow renderers.
  await page.evaluate((t) => (window as any).veilrunTest.lookAt(t), {
    ...target,
    y: last.y,
  });
  await page.keyboard.down('KeyW');
  try {
    while (Date.now() - start < 60000) {
      const d = await state(page),
        p = d.position;
      const distance = Math.hypot(p.x - target.x, p.z - target.z);
      const horizontalSpeed = Math.hypot(d.motion.vx, d.motion.vz);
      if (brakeAtDestination && !braking && distance <= 6) {
        await page.keyboard.up('KeyW');
        braking = true;
        continue;
      }
      if (
        distance < radius &&
        (!brakeAtDestination || (braking && horizontalSpeed <= 0.12))
      )
        return;
      if (Math.hypot(p.x - last.x, p.z - last.z) > 0.35) {
        progressAt = d.elapsed;
        last = p;
      }
      // A stalled browser cannot demonstrate a collision until physics advances.
      // The separate 60-second wall deadline still catches permanent freezes.
      if (d.elapsed - progressAt > 3.5) {
        const documentState = await failurePageState(page);
        throw new Error(
          `Walk stuck at ${JSON.stringify(p)} toward ${JSON.stringify(target)}; interior=${d.interior}, paused=${d.paused}, motion=${JSON.stringify(d.motion)}, vehicle=${JSON.stringify(d.vehicle)}, lift=${JSON.stringify(d.lift)}, health=${d.health}, elapsed=${d.elapsed}, simulation=${JSON.stringify(d.simulation)}, document=${JSON.stringify(documentState)}`
        );
      }
      // Precise stopping is opt-in: settle actual momentum before short native
      // key presses, rather than treating a full-speed pass as a parked avatar.
      if (braking && horizontalSpeed > 0.12) {
        await page.waitForTimeout(60);
        continue;
      }
      await page.evaluate((t) => (window as any).veilrunTest.lookAt(t), {
        ...target,
        y: p.y,
      });
      if (braking) await page.keyboard.press('KeyW', { delay: 65 });
      await page.waitForTimeout(60);
    }
    const d = await state(page);
    const documentState = await failurePageState(page);
    throw new Error(
      `Walk timed out toward ${JSON.stringify(target)} at ${JSON.stringify(d.position)}; elapsed=${d.elapsed}, simulation=${JSON.stringify(d.simulation)}, document=${JSON.stringify(documentState)}`
    );
  } finally {
    await page.keyboard.up('KeyW').catch((error) => {
      if (!page.isClosed()) throw error;
    });
  }
  await page.waitForTimeout(80);
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
test.setTimeout(240000);

test('walking resumes after a four-second browser stall without a false collision failure', async ({
  page,
}, testInfo) => {
  await enter(page);
  const cpuRate = Number(process.env.VEILRUN_TRAVERSAL_CPU_RATE || 1);
  if (!Number.isFinite(cpuRate) || cpuRate < 1) {
    throw new Error('VEILRUN_TRAVERSAL_CPU_RATE must be a number at least 1');
  }
  if (cpuRate > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
  }
  await page.evaluate(() => {
    (window as any).veilrunTest.teleport({ x: 66, y: 1.8, z: 20 });
    const probe = {
      triggered: false,
      completed: false,
      heldForward: false,
      durationMs: 0,
      maxFrameGapMs: 0,
    };
    (window as any).__veilrunLongFrame = probe;
    let lastFrame = performance.now();
    const observe = () => {
      const now = performance.now();
      probe.maxFrameGapMs = Math.max(probe.maxFrameGapMs, now - lastFrame);
      lastFrame = now;
      if (!probe.completed) requestAnimationFrame(observe);
    };
    requestAnimationFrame(observe);
    // Arm only after genuine movement starts, including on a slow CI driver.
    const watch = setInterval(() => {
      const d = (window as any).neonDistrictDiagnostics();
      if (!d.motion.keys.includes('KeyW') || d.position.z >= 19.8) return;
      clearInterval(watch);
      setTimeout(() => {
        probe.triggered = true;
        probe.heldForward = (window as any)
          .neonDistrictDiagnostics()
          .motion.keys.includes('KeyW');
        const started = performance.now();
        // Deliberate test-only browser stall; game time and physics stay intact.
        while (performance.now() - started < 4000) {}
        probe.durationMs = performance.now() - started;
        probe.completed = true;
      }, 200);
    }, 20);
  });
  await walk(page, { x: 66, z: -20 }, 1.6, true);
  const d = await state(page);
  const probe = await page.evaluate(() => (window as any).__veilrunLongFrame);
  expect(probe.triggered).toBe(true);
  expect(probe.completed).toBe(true);
  expect(probe.heldForward).toBe(true);
  expect(probe.durationMs).toBeGreaterThanOrEqual(4000);
  expect(probe.maxFrameGapMs).toBeGreaterThanOrEqual(3900);
  expect(Math.hypot(d.position.x - 66, d.position.z + 20)).toBeLessThan(1.6);
  expect(d.health).toBe(100);
  expect(d.paused).toBe(false);
  await testInfo.attach('long-frame-recovery', {
    body: JSON.stringify(
      {
        probe,
        cpuRate,
        position: d.position,
        motion: d.motion,
        simulation: d.simulation,
      },
      null,
      2
    ),
    contentType: 'application/json',
  });
});

test('authored street corridors have continuous capsule clearance', async ({
  page,
}) => {
  await enter(page);
  const blocked = await page.evaluate(() => {
    const harness = (window as any).veilrunTest,
      paths = harness.fixtures().firstShift.streetPaths;
    const failures = [];
    for (const name of ['pickup', 'handover', 'roof']) {
      const path = paths[name];
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i],
          length = Math.hypot(b.x - a.x, b.z - a.z),
          steps = Math.ceil(length * 2);
        for (let j = 0; j <= steps; j++) {
          const x = a.x + ((b.x - a.x) * j) / steps,
            z = a.z + ((b.z - a.z) * j) / steps;
          if (harness.collisionAt(x, z, 0))
            failures.push({ route: name, x, z });
        }
      }
    }
    return failures.slice(0, 15);
  });
  expect(blocked).toEqual([]);
});

test('the complete first shift is walkable from dispatch through Lower Grid and Neon Mile to the Federal roof lift', async ({
  page,
}, testInfo) => {
  // The full street journey can take nearly four minutes on software graphics.
  // Leave time for its final reload without changing any individual deadline.
  test.setTimeout(360000);
  const errors = pageErrors.get(page)!;
  await enter(page);
  const route = (await fixtures(page)).firstShift;
  await walk(page, route.dispatch);
  await page.keyboard.press('KeyE');
  await expect(page.locator('#modal-title')).toContainText('LAST CLEAN LITRE');
  await page.locator('#modal-action').click();
  await resume(page);
  expect((await state(page)).story.stage).toBe(1);
  for (const point of route.streetPaths.pickup.slice(1))
    await walk(page, point);
  await page.keyboard.press('KeyE');
  await expect(page.locator('#modal-title')).toContainText('METER');
  const before = (await state(page)).credits;
  await page
    .getByRole('button', { name: 'BUY PROTECTIVE PACKING / 35₡', exact: true })
    .click();
  await resume(page);
  expect((await state(page)).credits).toBe(before - 35);
  expect((await state(page)).story.padding).toBe(24);
  for (const point of route.streetPaths.handover.slice(1))
    await walk(page, point);
  await page.keyboard.press('KeyE');
  await expect(page.locator('#modal-title')).toContainText('WATER');
  await page.locator('#modal-action').click();
  await resume(page);
  expect((await state(page)).story.stage).toBe(3);
  for (const point of route.streetPaths.roof.slice(1)) await walk(page, point);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).lift.active).toBe(true);
  await expect
    .poll(async () => (await state(page)).lift.active, { timeout: 25000 })
    .toBe(false);
  expect((await state(page)).position.y).toBeCloseTo(route.lift.top + 1.8, 1);
  for (const point of route.streetPaths.landing.slice(1))
    await walkWithKeys(page, point);
  await page.keyboard.press('KeyE');
  await expect(page.locator('#modal-title')).toContainText('VALVES OPEN');
  const completed = await state(page);
  expect(completed.story.completed).toBe(true);
  expect(completed.story.unlocks).toContain('skybridge');
  expect(completed.story.communityRep).toBeGreaterThan(0);
  expect(completed.story.route).toBe('street');
  expect(completed.credits).toBeGreaterThan(before);
  await testInfo.attach('continuous-street-route', {
    body: JSON.stringify({ route, completed }, null, 2),
    contentType: 'application/json',
  });
  await page.reload();
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  expect((await state(page)).story.unlocks).toContain('skybridge');
  expect(errors).toEqual([]);
});

test('Kabuki alley, pavilion steps and both service lanes can be traversed on foot', async ({
  page,
}, testInfo) => {
  await enter(page);
  const court = (await fixtures(page)).kabuki;
  // Initial setup on the public street outside the gate; all access is walked.
  await page.evaluate((p) => (window as any).veilrunTest.teleport(p), {
    ...court.spawn,
    z: -198,
  });
  await walk(page, court.spawn);
  await walk(page, court.approach);
  await walkWithKeys(page, court.porch, { radius: 0.35 });
  expect((await state(page)).position.y).toBeCloseTo(court.porchFloor + 1.8, 1);
  await testInfo.attach('kabuki-porch', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
  await walk(page, court.approach);
  await walk(page, court.serviceJunction);
  for (const lane of court.serviceLanes) {
    await walk(page, { x: lane.x, z: lane.toZ });
    await walk(page, { x: lane.x, z: lane.fromZ });
    await walk(page, { x: court.spawn.x, z: lane.fromZ });
    await walk(page, { x: court.spawn.x, z: lane.toZ });
  }
  await page.keyboard.press('KeyR');
  await expect.poll(async () => (await state(page)).interior).toBe(null);
  expect((await state(page)).position.y).toBeCloseTo(1.8, 1);
});

test('the alternate first shift uses paid metro platforms and every grapple relay to reach the Federal roof', async ({
  page,
}, testInfo) => {
  // Two journeys may each wait a full real train headway before boarding.
  test.setTimeout(420000);
  const errors = pageErrors.get(page)!;
  await enter(page);
  const world = await fixtures(page),
    route = world.firstShift;
  await walk(page, route.dispatch);
  await page.keyboard.press('KeyE');
  await page.locator('#modal-action').click();
  await resume(page);
  for (const point of route.streetPaths.pickup.slice(1))
    await walk(page, point);
  await page.keyboard.press('KeyE');
  await page.locator('#modal-action').click();
  await resume(page);
  const [lower, neon, federal] = route.metroAccess;
  await walk(page, { x: lower.x, z: 198 });
  await rideMetro(page, lower, neon, world.metroWaypoints);
  for (const point of [{ x: 66, z: neon.z }, { x: 66, z: 58 }, route.handover])
    await walk(page, point);
  await page.keyboard.press('KeyE');
  await page
    .getByRole('button', {
      name: 'ACCEPT THE PRIVATE AUDIT / HIGHER PAY',
      exact: true,
    })
    .click();
  await resume(page);
  for (const point of [
    { x: 66, z: 58 },
    { x: 66, z: neon.z },
  ])
    await walk(page, point);
  await rideMetro(page, neon, federal, world.metroWaypoints);
  await walk(page, route.grappleStart);
  const landings = [];
  for (const landing of route.grappleLandings) {
    await page.evaluate((p) => (window as any).veilrunTest.lookAt(p), {
      x: landing.x,
      y: landing.y + 4.6,
      z: landing.z,
    });
    await expect
      .poll(async () => (await state(page)).grapple.preview?.name, {
        timeout: 5000,
      })
      .toBe(landing.name);
    await page.keyboard.press('KeyF');
    await expect
      .poll(async () => (await state(page)).grapple.active)
      .toBe(true);
    await expect
      .poll(async () => (await state(page)).grapple.active, { timeout: 18000 })
      .toBe(false);
    await expect
      .poll(
        async () => Math.abs((await state(page)).position.y - landing.y - 1.8),
        { timeout: 8000 }
      )
      .toBeLessThan(0.2);
    const d = await state(page);
    expect(
      Math.hypot(d.position.x - landing.x, d.position.z - landing.z)
    ).toBeLessThan(3.8);
    expect(d.position.y).toBeCloseTo(landing.y + 1.8, 0);
    landings.push(d.position);
  }
  for (const point of route.streetPaths.grappleExit.slice(1))
    await walkWithKeys(page, point);
  await page.keyboard.press('KeyE');
  await expect(page.locator('#modal-title')).toContainText('AUDIT IS FILED');
  const finished = await state(page);
  expect(finished.story.completed).toBe(true);
  expect(finished.story.unlocks).toContain('priority-transit');
  expect(finished.story.route).toBe('roof');
  expect(errors).toEqual([]);
  await testInfo.attach('continuous-metro-grapple-route', {
    body: JSON.stringify({ landings, finished }, null, 2),
    contentType: 'application/json',
  });
});
