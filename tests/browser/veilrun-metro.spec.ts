import { test, expect, type Page } from '@playwright/test';
import { walkWithKeys } from './veilrun-walking';

const state = (page: Page) =>
  page.evaluate(() => (window as any).neonDistrictDiagnostics());
async function holdUntil(
  page: Page,
  key: string,
  condition: () => boolean,
  timeout = 20000
) {
  // Compile the statically authored test predicate just as waitForFunction does,
  // but start and release the key in this same browser task. Native protocol
  // round trips can otherwise leave a key held long after its waypoint passes.
  await page.evaluate(
    ({ key, predicate, timeout }) =>
      new Promise<void>((resolve, reject) => {
        const reached = new Function(
          `return (${predicate})`
        )() as () => boolean;
        const target = document.activeElement || document;
        const event = (type: string) =>
          target.dispatchEvent(
            new KeyboardEvent(type, {
              key: key.slice(3).toLowerCase(),
              code: key,
              bubbles: true,
            })
          );
        let frame = 0;
        const timer = setTimeout(() => {
          cancelAnimationFrame(frame);
          event('keyup');
          reject(new Error(`Movement did not reach its ${key} waypoint`));
        }, timeout);
        function tick() {
          if (reached()) {
            event('keyup');
            clearTimeout(timer);
            resolve();
          } else frame = requestAnimationFrame(tick);
        }
        event('keydown');
        tick();
      }),
    { key, predicate: condition.toString(), timeout }
  );
}

test('metro holds occupied doors, rejects an unaffordable fare, and lets the passenger leave', async ({
  page,
}, info) => {
  test.setTimeout(300000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem(
      'neon-district-settings-v1',
      JSON.stringify({ quality: 'PERFORMANCE', audio: true })
    );
    localStorage.setItem(
      'veilrun-save-v2',
      JSON.stringify({ version: 2, credits: 1 })
    );
  });
  await page.goto('/games/neon-district/index.html?diagnostics=1&test=1');
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await page.evaluate(() => (window as any).veilrunTest.enterMetro(3));
  await holdUntil(
    page,
    'KeyW',
    () => (window as any).neonDistrictDiagnostics().position.z < -25
  );
  await page.waitForFunction(
    () => (window as any).neonDistrictDiagnostics().metro.trainDocked,
    undefined,
    { timeout: 60000 }
  );
  await page.keyboard.down('KeyW');
  try {
    await expect(page.locator('#metro-route-panel')).toBeVisible({
      timeout: 15000,
    });
  } finally {
    await page.keyboard.up('KeyW');
  }
  const ticketPause = await state(page);
  expect(ticketPause.paused).toBe(true);
  await page.waitForTimeout(250);
  expect((await state(page)).elapsed).toBe(ticketPause.elapsed);
  await page.locator('#metro-route-options button').first().click();
  await expect(page.locator('#metro-route-origin')).toContainText(
    'INSUFFICIENT CREDIT'
  );
  expect((await state(page)).credits).toBe(1);
  expect((await state(page)).metroRiding).toBe(false);
  await page.locator('#metro-route-close').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await advance(page, 16);
  const held = await state(page);
  expect(held.metro.service.state).toBe('BOARDING');
  expect(held.metro.service.doors).toBe(1);
  expect(held.metro.service.phase).toBeCloseTo(21.38, 1);
  expect(held.melee.audio.state).toBe('running');
  // Graphics changes vary the crowd budget without recreating station geometry.
  const before = await page.evaluate(() =>
    (window as any).veilrunTest.resourceInventory()
  );
  await page.keyboard.press('Escape');
  await page.locator('#quality-select').selectOption('QUALITY');
  await page.locator('#pause-hint').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await advance(page, 0.5);
  expect((await state(page)).metro.waiting).toBeLessThanOrEqual(64);
  expect((await state(page)).metro.waiting).toBeGreaterThanOrEqual(60);
  expect(
    (await page.evaluate(() => (window as any).veilrunTest.resourceInventory()))
      .geometryHash
  ).toBe(before.geometryHash);
  await page.screenshot({ path: info.outputPath('held-open.png') });
  await holdUntil(
    page,
    'KeyS',
    () => (window as any).neonDistrictDiagnostics().position.z > -26
  );
  await advance(page, 2);
  await expect
    .poll(async () => {
      const metro = (await state(page)).metro;
      return !metro.boarding && !metro.service.boarding;
    })
    .toBe(true);
  await holdUntil(
    page,
    'KeyS',
    () => (window as any).neonDistrictDiagnostics().interior === null
  );
  expect((await state(page)).credits).toBe(1);
  expect((await state(page)).health).toBe(100);
  const after = await page.evaluate(() =>
    (window as any).veilrunTest.resourceInventory()
  );
  await info.attach('held-doors-and-resources', {
    body: JSON.stringify({ held, before, after }),
    contentType: 'application/json',
  });
  expect(errors).toEqual([]);
});
test.afterEach(async ({ page }, info) => {
  if (info.status !== info.expectedStatus && !page.isClosed())
    await info.attach('last-state', {
      body: JSON.stringify(await state(page)),
      contentType: 'application/json',
    });
});
async function centreAisle(page: Page) {
  await advance(page, 0.45);
  const { z } = (await state(page)).position;
  await walkWithKeys(page, { x: 0, z }, { radius: 0.2 });
  expect(Math.abs((await state(page)).position.x)).toBeLessThan(0.25);
  await page.evaluate(() => {
    const game = window as any,
      p = game.neonDistrictDiagnostics().position;
    game.veilrunTest.lookAt({ x: p.x, z: p.z - 10 });
  });
}
async function advance(page: Page, seconds: number) {
  const start = (await state(page)).elapsed;
  await page.waitForFunction(
    (target) => (window as any).neonDistrictDiagnostics().elapsed >= target,
    start + seconds,
    { timeout: 30000 }
  );
}

for (const backend of ['default', 'webgl']) {
  test(`walkable metro: real stairs, live boards, doors, passengers and street exit (${backend})`, async ({
    page,
  }, testInfo) => {
    // Includes a complete service cycle, a ride and multiple graphics readbacks.
    test.setTimeout(360000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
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
    await page.waitForFunction(() => !!document.pointerLockElement);
    // Only the initial street placement uses a fixture. All transit is native input.
    const station = await page.evaluate(
      () => (window as any).veilrunTest.fixtures().stations[0]
    );
    await page.evaluate(
      (s) =>
        (window as any).veilrunTest.teleport({
          x: s.frontX,
          z: s.frontZ,
          y: 1.8,
        }),
      station
    );
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await state(page)).interior).toBe('metro');
    await expect(page.locator('#metro-station-status')).toBeVisible();
    expect((await state(page)).position.y).toBeCloseTo(1.8, 1);
    await holdUntil(
      page,
      'KeyW',
      () => (window as any).neonDistrictDiagnostics().position.z < -4
    );
    const stairs = await state(page);
    expect(stairs.position.y).toBeLessThan(-3.5);
    expect(stairs.position.y).toBeGreaterThan(-6);
    expect(stairs.health).toBe(100);
    await page.screenshot({ path: testInfo.outputPath('stairs.png') });
    await holdUntil(
      page,
      'KeyW',
      () => (window as any).neonDistrictDiagnostics().position.z < -25
    );
    expect((await state(page)).position.y).toBeCloseTo(-10.2, 1);

    // Walking toward the tracks is blocked away from a door.
    await holdUntil(
      page,
      'KeyD',
      () => (window as any).neonDistrictDiagnostics().position.x > 3
    );
    await page.keyboard.down('KeyW');
    try {
      await advance(page, 1.3);
    } finally {
      await page.keyboard.up('KeyW');
    }
    expect((await state(page)).position.z).toBeGreaterThanOrEqual(-27.05);
    await holdUntil(
      page,
      'KeyA',
      () => (window as any).neonDistrictDiagnostics().position.x < 0.75
    );
    await centreAisle(page);
    // A full visible departure / arrival cycle on the primary renderer also
    // catches boards disconnected from the physical service and hot-loop uploads.
    if (backend === 'default') {
      await page.waitForFunction(
        () =>
          (window as any).neonDistrictDiagnostics().metro.service.state ===
          'DEPARTING',
        undefined,
        { timeout: 60000 }
      );
      const departing = await state(page);
      expect(departing.metro.service.doors).toBe(0);
      await page.keyboard.down('KeyW');
      try {
        await advance(page, 1.2);
      } finally {
        await page.keyboard.up('KeyW');
      }
      expect((await state(page)).position.z).toBeGreaterThanOrEqual(-27.05);
      const before = (await state(page)).metro;
      await advance(page, 5);
      const after = (await state(page)).metro;
      expect(after.boardUploads - before.boardUploads).toBeLessThanOrEqual(8);
      expect(after.crowdUpdates - before.crowdUpdates).toBeLessThanOrEqual(52);
    }
    await page.waitForFunction(
      () => (window as any).neonDistrictDiagnostics().metro.trainDocked,
      undefined,
      { timeout: 60000 }
    );
    const platform = await state(page);
    expect(platform.metro.waiting).toBeGreaterThanOrEqual(28);
    expect(platform.metro.trainPassengers).toBeGreaterThanOrEqual(30);
    expect(platform.metro.service.doors).toBe(1);
    await page.screenshot({ path: testInfo.outputPath('platform.png') });
    // Capturing the platform can outlast the current dwell. Board only while
    // there is time to walk to the door, waiting for the next real train if needed.
    await page.waitForFunction(
      () => {
        const metro = (window as any).neonDistrictDiagnostics().metro;
        return (
          metro.trainDocked &&
          (metro.boarding || metro.service.departureSeconds > 5)
        );
      },
      undefined,
      { timeout: 60000 }
    );
    await page.keyboard.down('KeyW');
    try {
      await expect(page.locator('#metro-route-panel')).toBeVisible({
        timeout: 15000,
      });
    } finally {
      await page.keyboard.up('KeyW');
    }
    const beforeFare = (await state(page)).credits;
    // Cancelling doesn't charge or strand the player; E can reopen the ticket.
    await page.locator('#metro-route-close').click();
    await page.waitForFunction(() => !!document.pointerLockElement);
    expect((await state(page)).credits).toBe(beforeFare);
    await advance(page, 1);
    await page.keyboard.press('KeyE');
    await expect(page.locator('#metro-route-panel')).toBeVisible();
    await page
      .locator('#metro-route-options button')
      .filter({ hasText: 'FEDERAL GATE' })
      .click();
    await page.waitForFunction(() => !!document.pointerLockElement);
    await expect.poll(async () => (await state(page)).metroRiding).toBe(true);
    expect((await state(page)).credits).toBe(beforeFare - 25);
    // Boarding preserves the player's actual doorway position. Start this
    // distance check from the near door using real movement; the entry frame
    // may place us less than a metre from the centre aisle on a slow renderer.
    await holdUntil(
      page,
      'KeyS',
      () =>
        (window as any).neonDistrictDiagnostics().metro.cabinPosition.z > 1.25
    );
    const cabinStart = (await state(page)).metro.cabinPosition;
    // Enter the clear centre aisle before walking along the carriage. A fixed
    // hold can overshoot into the opposite seat row on a slow browser driver.
    await holdUntil(
      page,
      'KeyW',
      () => (window as any).neonDistrictDiagnostics().metro.cabinPosition.z < 0
    );
    expect((await state(page)).metro.cabinPosition.z).toBeLessThan(
      cabinStart.z - 1
    );
    expect(Math.abs((await state(page)).metro.cabinPosition.z)).toBeLessThan(1);
    await holdUntil(
      page,
      'KeyD',
      () =>
        (window as any).neonDistrictDiagnostics().metro.cabinPosition.x > 1.8
    );
    const cabinEnd = (await state(page)).metro.cabinPosition;
    expect(cabinEnd.x).toBeGreaterThan(1.5);
    // Return to the door aisle while the train is moving.
    await holdUntil(
      page,
      'KeyA',
      () =>
        (window as any).neonDistrictDiagnostics().metro.cabinPosition.x < 0.1
    );
    await page.screenshot({ path: testInfo.outputPath('carriage.png') });
    await page.keyboard.press('Escape');
    const paused = await state(page);
    await page.waitForTimeout(450);
    expect((await state(page)).elapsed).toBe(paused.elapsed);
    await page.locator('#pause-hint').click();
    await page.waitForFunction(() => !!document.pointerLockElement);
    await expect
      .poll(async () => (await state(page)).metroRiding, { timeout: 50000 })
      .toBe(false);
    await page.waitForFunction(
      () => (window as any).neonDistrictDiagnostics().metro.trainDocked
    );
    const arrival = await state(page);
    expect(arrival.metro.station).toBe('federal');
    await page.screenshot({ path: testInfo.outputPath('arrival.png') });
    // Arrival camera faces the platform. Climb and leave without a stair teleport.
    await holdUntil(
      page,
      'KeyW',
      () => (window as any).neonDistrictDiagnostics().position.z > 12
    );
    expect((await state(page)).position.y).toBeCloseTo(1.8, 1);
    await holdUntil(
      page,
      'KeyW',
      () => (window as any).neonDistrictDiagnostics().interior === null
    );
    await expect(page.locator('#metro-station-status')).toBeHidden();
    expect((await state(page)).health).toBe(100);
    expect((await state(page)).credits).toBe(beforeFare - 25);
    expect(errors).toEqual([]);
    await testInfo.attach('metro-trip', {
      body: JSON.stringify({
        stairs,
        platform,
        cabinStart,
        cabinEnd,
        arrival,
        exit: await state(page),
      }),
      contentType: 'application/json',
    });
  });
}
