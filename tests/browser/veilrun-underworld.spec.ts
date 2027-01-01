import { test, expect, type Page } from '@playwright/test';
import { createRoutePlanner } from '../../neon-district-app/src/route-guidance.mjs';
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
  return page.evaluate(() => (window as any).veilrunTest.fixtures());
}
async function enter(page: Page, f: any) {
  const e = f.undercity[0];
  await page.evaluate((p) => (window as any).veilrunTest.teleport(p), {
    x: e.frontX,
    z: e.frontZ,
    y: 1.8,
  });
  await expect(page.locator('#interaction-prompt')).toContainText(
    'DARK ALLEY HATCH'
  );
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).interior).toBe('undercity');
}
function planner(f: any) {
  return createRoutePlanner({
    boxes: f.underworld.colliders.map((b: any) => ({
      ...b,
      minY: b.minY + 18,
      maxY: b.maxY + 18,
    })),
    bounds: 96,
    cell: 1,
    radius: 0.72,
    speed: 9,
  });
}
function routeTo(p: any, from: any, to: any) {
  const field = p.begin(to);
  while (!field.ready) field.advance(20);
  const route = field.route({ x: from.x, z: from.z, y: 0 });
  expect(route, `No physical route to ${JSON.stringify(to)}`).not.toBeNull();
  return route;
}
async function walk(page: Page, target: any) {
  const until = Date.now() + 25000;
  try {
    while (Date.now() < until) {
      const d = await state(page),
        distance = Math.hypot(d.position.x - target.x, d.position.z - target.z);
      if (distance < 0.65) break;
      await page.evaluate((p) => (window as any).veilrunTest.lookAt(p), {
        x: target.x,
        z: target.z,
      });
      if (distance > 3) {
        await page.keyboard.down('KeyW');
        await page.waitForTimeout(65);
      } else {
        await page.keyboard.up('KeyW');
        await page.waitForTimeout(220);
        const p = (await state(page)).position;
        if (Math.hypot(p.x - target.x, p.z - target.z) < 0.8) break;
        await page.evaluate((p) => (window as any).veilrunTest.lookAt(p), {
          x: target.x,
          z: target.z,
        });
        await page.keyboard.down('KeyW');
        await page.waitForTimeout(65);
        await page.keyboard.up('KeyW');
        await page.waitForTimeout(180);
      }
    }
  } finally {
    await page.keyboard.up('KeyW');
  }
  await expect
    .poll(async () =>
      Math.hypot((await state(page)).motion.vx, (await state(page)).motion.vz)
    )
    .toBeLessThan(0.12);
  const p = (await state(page)).position;
  expect(
    Math.hypot(p.x - target.x, p.z - target.z),
    JSON.stringify({ p, target })
  ).toBeLessThan(1.25);
}
async function visit(page: Page, f: any, p: any, id: string) {
  const target = f.underworld.points.find((v: any) => v.id === id);
  const route = routeTo(p, (await state(page)).position, target);
  const points = route.segments.map((s: any) => s.to);
  console.log(
    `Underground walkthrough: ${id}, ${Math.round(route.distance)}m, ${points.length} path segments`
  );
  while (points.length) {
    const from = { ...(await state(page)).position, y: 0 };
    let next = 0;
    for (let i = points.length - 1; i > 0; i--)
      if (p.clear(from, points[i])) {
        next = i;
        break;
      }
    await walk(page, points[next]);
    points.splice(0, next + 1);
  }
  await expect(page.locator('#interaction-prompt')).toContainText(target.label);
}
async function use(page: Page) {
  await page.keyboard.press('KeyE');
  await expect(page.locator('#game-modal')).toBeVisible();
}
async function station(page: Page, f: any, id: string) {
  const p = f.underworld.points.find((p: any) => p.id === id);
  await page.evaluate(
    (p) => (window as any).veilrunTest.teleport({ ...p, y: -16.2 }),
    p
  );
  await expect(page.locator('#interaction-prompt')).toContainText(p.label);
}
async function confirm(page: Page) {
  await page.locator('#modal-action').click();
}
async function resume(page: Page) {
  // Confirmed transactions reclaim pointer lock asynchronously. Wait for that
  // before treating a transient pause hint as a manual resume button.
  try {
    await expect
      .poll(async () => (await state(page)).paused, { timeout: 1500 })
      .toBe(false);
    return;
  } catch {
    try {
      await page.locator('#pause-hint').click({ timeout: 2000 });
    } catch (error) {
      if ((await state(page)).paused) throw error;
    }
  }
  await expect.poll(async () => (await state(page)).paused).toBe(false);
}

test.use({ actionTimeout: 15000 });

test('underground shopping preserves the selected city delivery route', async ({
  page,
}) => {
  const f = await start(page, 'default');
  await page.evaluate(
    (p) => (window as any).veilrunTest.teleport({ ...p, y: 1.8 }),
    f.firstShift.dispatch
  );
  await expect(page.locator('#interaction-prompt')).toContainText(
    'NIGHT DISPATCH'
  );
  await use(page);
  await confirm(page);
  await resume(page);
  await expect
    .poll(async () => (await state(page)).navigation.source)
    .toBe('story');
  await page.evaluate(
    (p) => (window as any).veilrunTest.teleport({ ...p, y: 1.8 }),
    f.dispatch
  );
  await expect(page.locator('#interaction-prompt')).toContainText(
    'COURIER GUILD'
  );
  await use(page);
  await confirm(page);
  await resume(page);
  await expect
    .poll(async () => (await state(page)).navigation.source)
    .toBe('courier');
  expect((await state(page)).story.stage).toBe(1);
  await enter(page, f);
  await station(page, f, 'nix');
  await use(page);
  await page
    .getByRole('button', { name: '420₡ / STREETSTEEL', exact: true })
    .click();
  await confirm(page);
  await resume(page);
  expect((await state(page)).underworld.equipped).toBe('streetsteel');
  await page.keyboard.press('KeyR');
  await expect.poll(async () => (await state(page)).interior).toBe(null);
  await expect
    .poll(async () => (await state(page)).navigation.source)
    .toBe('courier');
});

for (const backend of ['default', 'webgl']) {
  test(`underground houses have reachable contacts, animated residents and bounded resources: ${backend}`, async ({
    page,
  }, info) => {
    test.setTimeout(180000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const f = await start(page, backend);
    await enter(page, f);
    await page.keyboard.press('Digit1');
    const p = planner(f);
    for (const point of f.underworld.points) routeTo(p, { x: 0, z: 68 }, point);
    const resource = (await state(page)).resourceInventory.geometryHash;
    await visit(page, f, p, 'rook');
    await page.evaluate(() =>
      (window as any).veilrunTest.lookAt({ x: 77, y: -16.4, z: 22 })
    );
    await page.screenshot({ path: info.outputPath('low-signal.png') });
    const before = (await state(page)).underworld.world;
    expect(before.residents).toBe(28);
    expect(before.visibleResidents).toBe(22);
    expect(before.lights).toBe(1);
    expect(before.signAtlasBytes).toBeLessThanOrEqual(8 * 1024 * 1024);
    await page.waitForTimeout(1100);
    const after = (await state(page)).underworld.world;
    expect(
      after.people.some(
        (q: any, i: number) =>
          Math.hypot(q.x - before.people[i].x, q.z - before.people[i].z) > 0.5
      )
    ).toBe(true);
    await page.keyboard.press('Escape');
    const paused = (await state(page)).underworld.world.updates;
    await page.waitForTimeout(300);
    expect((await state(page)).underworld.world.updates).toBe(paused);
    await page.locator('#quality-select').selectOption('QUALITY');
    await resume(page);
    await expect
      .poll(async () => (await state(page)).underworld.world.visibleResidents)
      .toBe(28);
    expect((await state(page)).underworld.world.lights).toBe(2);
    for (const [name, pos, look] of [
      ['drainage-six', { x: -58, z: -34 }, { x: -72, z: -23, y: -16 }],
      ['deadbolt', { x: 49, z: -58 }, { x: 58, z: -69, y: -15.8 }],
      ['low-signal-bar', { x: 60, z: 36 }, { x: 48, z: 48, y: -16 }],
      ['drainage-bunks', { x: -54, z: -38 }, { x: -40, z: -48, y: -16 }],
      ['deadbolt-stalls', { x: 50, z: -61 }, { x: 37, z: -43, y: -16.1 }],
    ] as const) {
      await page.evaluate(
        (p) => (window as any).veilrunTest.teleport({ ...p, y: -16.2 }),
        pos
      );
      await page.evaluate((p) => (window as any).veilrunTest.lookAt(p), look);
      await page.waitForTimeout(250);
      await page.screenshot({ path: info.outputPath(`${name}.png`) });
    }
    expect((await state(page)).resourceInventory.geometryHash).toBe(resource);
    await info.attach('underworld-budgets', {
      body: JSON.stringify({
        backend: (await state(page)).backend,
        ...(await state(page)).underworld.world,
      }),
      contentType: 'application/json',
    });
    await page.keyboard.press('KeyR');
    await expect.poll(async () => (await state(page)).interior).toBe(null);
    const stopped = (await state(page)).underworld.world.updates;
    await page.waitForTimeout(400);
    expect((await state(page)).underworld.world.updates).toBe(stopped);
    for (let i = 0; i < 4; i++) {
      await page.evaluate(
        (i) => (window as any).veilrunTest.enterUndercity((i + 1) % 4),
        i
      );
      const exit = f.undercity[i];
      await page.evaluate((p) => (window as any).veilrunTest.teleport(p), {
        x: exit.exitX,
        z: exit.exitZ,
        y: -16.2,
      });
      await expect(page.locator('#interaction-prompt')).toContainText(
        `CLIMB TO ${exit.district}`
      );
      await page.keyboard.press('KeyE');
      await expect.poll(async () => (await state(page)).interior).toBe(null);
      const at = (await state(page)).position;
      expect(at.x).toBeCloseTo(exit.frontX, 1);
      expect(at.z).toBeCloseTo(exit.frontZ, 1);
    }
    // With no active job, leaving clears the local route field. Re-entering
    // through the same hatch must recreate the route rather than reuse null.
    await enter(page, f);
    await expect
      .poll(async () => (await state(page)).navigation.status)
      .toBe('ready');
    await page.keyboard.press('KeyR');
    expect(errors).toEqual([]);
  });
  test(`underworld ledger choice, armory, clinic, shelter and save persistence: ${backend}`, async ({
    page,
  }, info) => {
    test.setTimeout(300000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const f = await start(page, backend);
    await enter(page, f);
    const p = planner(f);
    await visit(page, f, p, 'rook');
    await use(page);
    await expect(page.locator('#modal-title')).toHaveText('A DEBT IN AMBER');
    await confirm(page);
    await resume(page);
    await expect
      .poll(async () => (await state(page)).navigation.status)
      .toBe('ready');
    expect((await state(page)).navigation.route.distance).toBeGreaterThan(80);
    await visit(page, f, p, 'ledger');
    await use(page);
    await confirm(page);
    await expect(page.locator('#modal-title')).toHaveText(
      'WHO GETS THE REGISTER?'
    );
    await page
      .getByRole('button', { name: 'MARK VALE / DRAINAGE SIX' })
      .click();
    await resume(page);
    expect((await state(page)).underworld.job).toMatchObject({
      id: 'ledger',
      stage: 'deliver',
      recipient: 'vale',
    });
    await visit(page, f, p, 'vale');
    await use(page);
    await confirm(page);
    await expect(page.locator('#modal-title')).toHaveText(
      'THE DEBTS STOP HERE'
    );
    await confirm(page);
    await resume(page);
    expect((await state(page)).credits).toBe(1820);
    expect((await state(page)).underworld).toMatchObject({
      ledgerChoice: 'vale',
      shelter: 2,
      completed: 1,
      job: null,
    });
    // The complete ledger delivery above walks the three hub connections. All
    // service points were collision-routed in the layout case; place at them
    // here to exercise purchase/recovery states without repeating those walks.
    await station(page, f, 'nix');
    await use(page);
    await page
      .getByRole('button', { name: '420₡ / STREETSTEEL', exact: true })
      .click();
    await page.locator('#modal-close').click();
    await resume(page);
    expect((await state(page)).credits).toBe(1820);
    await use(page);
    await page
      .getByRole('button', { name: '420₡ / STREETSTEEL', exact: true })
      .click();
    await confirm(page);
    await resume(page);
    expect((await state(page)).credits).toBe(1400);
    await use(page);
    await page
      .getByRole('button', { name: '880₡ / GHOSTWIRE', exact: true })
      .click();
    await confirm(page);
    await resume(page);
    expect((await state(page)).credits).toBe(520);
    await use(page);
    await page
      .getByRole('button', { name: '900₡ / REDLINE', exact: true })
      .click();
    await confirm(page);
    await resume(page);
    expect((await state(page)).credits).toBe(520);
    expect((await state(page)).underworld.owned).toEqual([
      'streetsteel',
      'ghost',
    ]);
    await station(page, f, 'moss');
    await use(page);
    await page
      .getByRole('button', { name: 'INSPECT LINED VEST', exact: true })
      .click();
    await confirm(page);
    await resume(page);
    expect((await state(page)).credits).toBe(325);
    expect((await state(page)).underworld.armour).toBe(60);
    await page.evaluate(() => (window as any).veilrunTest.damagePlayer(40));
    expect((await state(page)).health).toBe(70);
    expect((await state(page)).underworld.armour).toBe(50);
    await use(page);
    await confirm(page);
    await resume(page);
    expect((await state(page)).health).toBe(100);
    expect((await state(page)).credits).toBe(290);
    await use(page);
    await confirm(page);
    await resume(page);
    expect((await state(page)).credits).toBe(290);
    await station(page, f, 'rest-drainage');
    await page.evaluate(() => (window as any).veilrunTest.damagePlayer(40));
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await state(page)).health).toBe(88);
    await page.keyboard.press('KeyE');
    expect((await state(page)).health).toBe(88);
    expect((await state(page)).underworld.hidden).toBe(true);
    await station(page, f, 'cache');
    await expect
      .poll(async () => (await state(page)).underworld.hidden)
      .toBe(false);
    await use(page);
    await confirm(page);
    await resume(page);
    expect((await state(page)).credits).toBe(375);
    await use(page);
    await confirm(page);
    await resume(page);
    expect((await state(page)).credits).toBe(375);
    await page.screenshot({
      path: info.outputPath('underworld-job-complete.png'),
    });
    await page.keyboard.press('KeyR');
    await expect.poll(async () => (await state(page)).interior).toBe(null);
    await page.keyboard.press('Digit3');
    await expect
      .poll(async () => (await state(page)).melee.equipped)
      .toBe(true);
    await expect(page.locator('#weapon-status')).toContainText('GHOSTWIRE');
    await page.reload();
    await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
    await page.locator('#enter-button').click();
    await resume(page);
    expect((await state(page)).underworld).toMatchObject({
      ledgerChoice: 'vale',
      shelter: 2,
      equipped: 'ghost',
      owned: ['streetsteel', 'ghost'],
      cacheTaken: true,
      completed: 1,
    });
    expect((await state(page)).credits).toBe(375);
    expect(errors).toEqual([]);
  });
}
