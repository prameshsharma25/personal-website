import { test, expect } from '@playwright/test';
const state = (page: any) =>
  page.evaluate(() => (window as any).neonDistrictDiagnostics());
async function start(page: any, save: any = {}, renderer = 'default') {
  await page.addInitScript((save: any) => {
    localStorage.setItem(
      'neon-district-settings-v1',
      JSON.stringify({ quality: 'PERFORMANCE', audio: false })
    );
    localStorage.setItem(
      'veilrun-save-v2',
      JSON.stringify({ version: 2, ...save })
    );
  }, save);
  await page.goto(
    `/games/neon-district/index.html?diagnostics=1&test=1${renderer === 'webgl' ? '&renderer=webgl' : ''}`
  );
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await expect.poll(async () => (await state(page)).paused).toBe(false);
}
for (const renderer of ['default', 'webgl']) {
  test(`minimap switches from pickup to drop-off and distance decreases along a clear route: ${renderer}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(
      page,
      { job: { status: 'pickup' }, story: { stage: 1 } },
      renderer
    );
    await expect
      .poll(async () => (await state(page)).navigation.status, {
        timeout: 20000,
      })
      .toBe('ready');
    await expect(page.locator('#minimap-route-phase')).toHaveText('PICKUP');
    await page.keyboard.press('KeyE');
    await expect
      .poll(async () => (await state(page)).courier.status)
      .toBe('delivery');
    await expect(page.locator('#minimap-route-phase')).toHaveText('DROP-OFF');
    await expect
      .poll(async () => (await state(page)).navigation.status, {
        timeout: 20000,
      })
      .toBe('ready');
    const before = await state(page);
    expect(before.navigation.route.distance).toBeGreaterThan(100);
    await page.evaluate(() =>
      (window as any).veilrunTest.lookAt({ x: 66, y: 1.8, z: -42 })
    );
    await page.keyboard.down('KeyW');
    try {
      await expect
        .poll(async () => (await state(page)).navigation.route?.distance, {
          timeout: 10000,
        })
        .toBeLessThan(before.navigation.route.distance - 10);
    } finally {
      await page.keyboard.up('KeyW');
    }
    const after = await state(page);
    expect(after.health).toBe(100);
    expect(after.navigation.route.segments.length).toBeGreaterThan(0);
    await info.attach('live-navigation', {
      body: JSON.stringify({
        before: before.navigation,
        after: after.navigation,
      }),
      contentType: 'application/json',
    });
    await page.screenshot({ path: `.local/veilrun-guidance-${renderer}.png` });
    expect(errors).toEqual([]);
  });
  test(`a searchlight cannot capture the grapple and the interceptor flies independently: ${renderer}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page, {}, renderer);
    // Keep setup, grapple attachment and the first flight sample on browser
    // frames so a late protocol response cannot replace flight with a hover.
    const { setup, before, attached, after } = await page.evaluate(
      () =>
        new Promise<any>((resolve, reject) => {
          const game = window as any;
          game.veilrunTest.teleport({ x: 330, y: 1.8, z: -134 });
          game.veilrunTest.lookAt({ x: 330, y: 22.6, z: -162 });
          const setup = game.veilrunTest.stagePatrolSearchlight();
          const sample = () => {
            const d = game.neonDistrictDiagnostics();
            return JSON.parse(
              JSON.stringify({ airPatrols: d.airPatrols, grapple: d.grapple })
            );
          };
          const before = sample();
          const target = document.activeElement || document;
          for (const type of ['keydown', 'keyup'])
            target.dispatchEvent(
              new KeyboardEvent(type, {
                key: 'f',
                code: 'KeyF',
                bubbles: true,
              })
            );
          let attached: any;
          const started = performance.now();
          function tick() {
            const after = sample();
            if (after.grapple.active && !attached) attached = after;
            if (
              attached &&
              Math.hypot(
                after.airPatrols[0].x - before.airPatrols[0].x,
                after.airPatrols[0].z - before.airPatrols[0].z
              ) > 8
            ) {
              resolve({ setup, before, attached, after });
            } else if (performance.now() - started > 20000) {
              reject(
                new Error(
                  'No independent interceptor flight after grapple attachment'
                )
              );
            } else requestAnimationFrame(tick);
          }
          tick();
        })
    );
    expect(setup.oldBeamIntersections).toBeGreaterThan(0);
    expect(setup.selected).toBe('RELAY 01');
    expect(setup.vehicle).toBe(false);
    expect(attached.grapple.target).toBe('RELAY 01');
    expect(attached.grapple.moving).toBe(false);
    expect(
      Math.hypot(
        after.airPatrols[0].x - before.airPatrols[0].x,
        after.airPatrols[0].z - before.airPatrols[0].z
      )
    ).toBeGreaterThan(8);
    expect(after.airPatrols[0].speed).toBeGreaterThan(0);
    expect(Math.abs(after.airPatrols[0].bank)).toBeGreaterThan(0.01);
    expect(after.grapple.moving).toBe(false);
    await info.attach('searchlight-and-flight', {
      body: JSON.stringify({
        setup,
        before: before.airPatrols,
        attached: attached.grapple,
        after: after.airPatrols,
      }),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
}
test('Federal rooftop guidance uses a physical vertical link and renders height in its route', async ({
  page,
}, info) => {
  await start(page, { story: { stage: 3, integrity: 100 } });
  await expect
    .poll(async () => (await state(page)).navigation.status, { timeout: 20000 })
    .toBe('ready');
  const d = await state(page);
  expect(d.navigation.route.goal.y).toBe(96);
  expect(
    d.navigation.route.modes.some((m: string) =>
      ['lift', 'grapple'].includes(m)
    )
  ).toBe(true);
  expect(d.navigation.route.distance).toBeGreaterThan(400);
  await info.attach('roof-navigation', {
    body: JSON.stringify(d.navigation),
    contentType: 'application/json',
  });
});
test('an accepted research task guides to the interior terminal', async ({
  page,
}) => {
  await start(page, { missionStage: 1 });
  await page.evaluate(() => (window as any).veilrunTest.enterInterior('lab'));
  await expect
    .poll(async () => (await state(page)).navigation.status, { timeout: 20000 })
    .toBe('ready');
  const d = await state(page);
  expect(d.navigation.local).toBe(true);
  expect(d.navigation.instruction).toContain('RESEARCH SERVER');
  expect(d.navigation.route.distance).toBeGreaterThan(5);
});

test('research drop-off reaches Kira on the pavement and clears guidance when completed', async ({
  page,
}) => {
  await start(page, { missionStage: 2 });
  await expect
    .poll(async () => (await state(page)).navigation.status, { timeout: 20000 })
    .toBe('ready');
  const goal = (await state(page)).navigation.route.goal;
  expect(
    await page.evaluate(
      (g: any) => (window as any).veilrunTest.collisionAt(g.x, g.z, 0),
      goal
    )
  ).toBe(false);
  await page.evaluate(
    (g: any) =>
      (window as any).veilrunTest.teleport({ x: g.x, y: 1.8, z: g.z - 1 }),
    goal
  );
  await page.keyboard.press('KeyE');
  await expect(page.locator('#modal-action')).toHaveText('COLLECT 750 CREDITS');
  await page.locator('#modal-action').click();
  await expect.poll(async () => (await state(page)).missionStage).toBe(3);
  await expect(page.locator('#minimap-route')).toBeHidden();
});

for (const mode of ['lift', 'metro'])
  test(`remaining distance includes the active ${mode} journey`, async ({
    page,
  }, info) => {
    await start(page, { story: { stage: 3, integrity: 100 } });
    await expect
      .poll(async () => (await state(page)).navigation.status, {
        timeout: 20000,
      })
      .toBe('ready');
    // Capture the first active-transfer frame before browser protocol latency
    // can consume most of the lift ride. Inputs, navigation and time stay real.
    const before = await page.evaluate(
      (mode) =>
        new Promise<any>((resolve, reject) => {
          const game = window as any;
          const started = performance.now();
          if (mode === 'lift') {
            game.veilrunTest.teleport({ x: 341, y: 1.8, z: -207 });
            for (const type of ['keydown', 'keyup'])
              (document.activeElement || document).dispatchEvent(
                new KeyboardEvent(type, {
                  key: 'e',
                  code: 'KeyE',
                  bubbles: true,
                })
              );
          } else {
            game.veilrunTest.enterMetro(0);
            game.veilrunTest.boardMetro(1);
          }
          function capture() {
            const d = game.neonDistrictDiagnostics();
            if (
              (mode === 'lift' ? d.lift.active : d.metroRiding) &&
              d.navigation.route?.segments[0]?.mode === mode
            ) {
              resolve({ navigation: d.navigation, health: d.health });
            } else if (performance.now() - started > 15000) {
              reject(new Error(`No initial ${mode} navigation frame`));
            } else requestAnimationFrame(capture);
          }
          capture();
        }),
      mode
    );
    expect(before.navigation.route.segments[0].mode).toBe(mode);
    expect(before.navigation.route.distance).toBeGreaterThan(
      mode === 'lift' ? 70 : 300
    );
    await expect
      .poll(async () => (await state(page)).navigation.route?.distance, {
        timeout: 8000,
      })
      .toBeLessThan(before.navigation.route.distance - 20);
    const after = await state(page);
    expect(after.health).toBe(100);
    await info.attach('active-transfer-distance', {
      body: JSON.stringify({
        mode,
        before: before.navigation,
        after: after.navigation,
      }),
      contentType: 'application/json',
    });
  });
