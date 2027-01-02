import { test, expect, type Page } from '@playwright/test';
import { reactToAttack } from './veilrun-combat-input';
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
    '/games/neon-district/index.html?diagnostics=1&test=1' +
      (backend === 'webgl' ? '&renderer=webgl' : '')
  );
  await page.locator('#enter-button').click({ timeout: 90000 });
  await expect.poll(async () => (await state(page)).paused).toBe(false);
  await page.evaluate(() =>
    document.getElementById('dismiss-onboarding')?.click()
  );
}
async function stageDuel(page: Page) {
  const enemy = await page.evaluate(() =>
    (window as any).veilrunTest.stageKatanaDuel({
      weapon: 'baton',
      distance: 1.58,
    })
  );
  await page.keyboard.press('Digit3');
  await expect.poll(async () => (await state(page)).melee.equipped).toBe(true);
  await expect(page.locator('#melee-panel')).toBeVisible();
  return enemy.id;
}
const attack = (page: Page, id: string, cut = 0) =>
  page.evaluate(
    ({ id, cut }) => (window as any).veilrunTest.enemyKatanaAttack(id, cut),
    { id, cut }
  );
const fighter = async (page: Page, id = 'player') =>
  (await state(page)).melee.fighters.find((f: any) => f.id === id);

for (const backend of ['default', 'webgl']) {
  test(`cruiser officer exits, duels with a baton, pauses and boards the same car / ${backend}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page, backend);
    await page.evaluate(() => {
      (window as any).veilrunTest.teleport({ x: 462, y: 1.8, z: -260 });
      (window as any).veilrunTest.grantKatana();
    });
    await page.keyboard.press('Digit3');
    const [id] = await page.evaluate(() =>
      (window as any).veilrunTest.stagePoliceChase({ distance: 8, lateral: 4 })
    );
    const crew = async () =>
      (await state(page)).groundPolice.crews.find((c: any) => c.car === id);
    const car = async () =>
      (await state(page)).groundPolice.units.find((c: any) => c.id === id);
    await page.evaluate(
      (p) => (window as any).veilrunTest.lookAt({ ...p, y: 1.8 }),
      await car()
    );
    await page.keyboard.down('KeyQ');
    await expect
      .poll(
        async () => {
          const c = await crew();
          return c.phase === 'EXITING' && c.visible && c.y < 0.12;
        },
        { intervals: [20] }
      )
      .toBe(true);
    expect(Math.abs((await car()).speed)).toBeLessThan(0.4);
    const parked = await car();
    await page.screenshot({ path: info.outputPath('officer-exiting.png') });
    await expect.poll(async () => (await crew()).phase).toBe('ON_FOOT');
    await page.evaluate(
      (p) => (window as any).veilrunTest.lookAt({ ...p, y: 1.4 }),
      await crew()
    );
    const blocks = (await state(page)).melee.blocks;
    await expect
      .poll(async () => (await state(page)).melee.blocks, { timeout: 12000 })
      .toBeGreaterThan(blocks);
    const combat = await state(page),
      officer = await crew();
    expect(combat.health).toBe(100);
    expect(officer.baton).toBe(true);
    expect(officer.visible).toBe(true);
    expect((await fighter(page, officer.fighter)).weapon).toBe('baton');
    expect(combat.melee.presentation.batonRigs).toBeGreaterThan(0);
    expect(
      Math.hypot((await car()).x - parked.x, (await car()).z - parked.z)
    ).toBeLessThan(0.5);
    const resources = await page.evaluate(() =>
      (window as any).veilrunTest.resourceInventory()
    );
    await page.screenshot({ path: info.outputPath('baton-guard.png') });
    await page.keyboard.press('Escape');
    await page.keyboard.up('KeyQ');
    const paused = await crew();
    await page.waitForTimeout(200);
    expect((await crew()).x).toBe(paused.x);
    await page.locator('#quality-select').selectOption('BALANCED');
    expect((await crew()).visible).toBe(true);
    await page.locator('#quality-select').selectOption('PERFORMANCE');
    await page.locator('#pause-hint').click();
    await page.evaluate(() => (window as any).veilrunTest.clearPoliceSearch());
    await expect
      .poll(async () => (await crew()).phase, { timeout: 15000 })
      .toBe('SEATED');
    expect((await crew()).visible).toBe(false);
    expect((await crew()).door).toBe(0);
    expect((await crew()).deployments).toBe(1);
    await expect
      .poll(async () => Math.abs((await car()).speed))
      .toBeGreaterThan(1);
    expect(
      (
        await page.evaluate(() =>
          (window as any).veilrunTest.resourceInventory()
        )
      ).geometryHash
    ).toBe(resources.geometryHash);
    await info.attach('response-state', {
      body: JSON.stringify((await state(page)).groundPolice),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
  test(`officer stays seated at speed, exits after a stop and reboards when the driver flees / ${backend}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page, backend);
    await page.evaluate(() =>
      (window as any).veilrunTest.stageVehicleDrive(false)
    );
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await state(page)).inVehicle).toBe(true);
    const [id] = await page.evaluate(() =>
      (window as any).veilrunTest.stagePoliceChase({
        distance: 10,
        lateral: 4,
        speed: 24,
      })
    );
    const crew = async () =>
      (await state(page)).groundPolice.crews.find((c: any) => c.car === id);
    await page.keyboard.down('KeyW');
    try {
      await expect
        .poll(async () => (await state(page)).vehicle.speed)
        .toBeGreaterThan(31);
      expect((await crew()).phase).toBe('SEATED');
      expect((await crew()).door).toBe(0);
    } finally {
      await page.keyboard.up('KeyW');
    }
    await page.keyboard.down('Space');
    try {
      await expect
        .poll(async () => Math.abs((await state(page)).vehicle.speed))
        .toBeLessThan(0.5);
      await expect
        .poll(async () => (await crew()).phase, { timeout: 15000 })
        .toBe('ON_FOOT');
    } finally {
      await page.keyboard.up('Space');
    }
    expect((await state(page)).health).toBe(100);
    expect((await crew()).visible).toBe(true);
    // Back out along the approach rather than driving into the stopped cruiser.
    // An officer already beside the door can move from RETURNING to ENTERING
    // in one update. Observe actual boarding before a protocol round trip can
    // miss the animation, then still require the final SEATED state.
    const escape = await page.evaluate(
      (id) =>
        new Promise<any>((resolve, reject) => {
          const game = window as any;
          const target = document.activeElement || document;
          let boarding: any = null;
          let frame = 0;
          const key = (type: string) =>
            target.dispatchEvent(
              new KeyboardEvent(type, {
                key: 's',
                code: 'KeyS',
                bubbles: true,
                cancelable: true,
              })
            );
          const timer = setTimeout(() => {
            cancelAnimationFrame(frame);
            key('keyup');
            reject(
              new Error(
                'Driver did not reverse away and trigger officer return'
              )
            );
          }, 15000);
          const observe = () => {
            const d = game.neonDistrictDiagnostics();
            const officer = d.groundPolice.crews.find((c: any) => c.car === id);
            if (officer.phase === 'ENTERING')
              boarding = { phase: officer.phase, speed: d.vehicle.speed };
            if (d.vehicle.speed < -8 && boarding) {
              key('keyup');
              clearTimeout(timer);
              resolve({ speed: d.vehicle.speed, boarding });
              return;
            }
            frame = requestAnimationFrame(observe);
          };
          key('keydown');
          observe();
        }),
      id
    );
    expect(escape.speed).toBeLessThan(-8);
    expect(escape.boarding.phase).toBe('ENTERING');
    expect(escape.boarding.speed).toBeLessThan(-6);
    await page.keyboard.press('KeyR');
    await expect.poll(async () => (await state(page)).warrant.heat).toBe(0);
    try {
      await expect
        .poll(async () => (await crew()).phase, { timeout: 15000 })
        .toBe('SEATED');
    } finally {
      await info.attach('vehicle-to-foot', {
        body: JSON.stringify(await state(page)),
        contentType: 'application/json',
      });
    }
    expect(errors).toEqual([]);
  });
  test(`baton parry, counter, clash and officer guard use actual weapon contact / ${backend}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page, backend);
    let id = await stageDuel(page);
    const parries = (await state(page)).melee.parries;
    await reactToAttack(page, id, 'parry-and-counter', 0.26);
    await expect
      .poll(async () => (await state(page)).melee.parries, { intervals: [10] })
      .toBe(parries + 1);
    expect((await state(page)).health).toBe(100);
    await expect.poll(async () => (await fighter(page, id)).health).toBe(62);
    await expect.poll(async () => (await fighter(page)).phase).toBe('ready');
    id = await stageDuel(page);
    await page.evaluate(
      (id) => (window as any).veilrunTest.enemyKatanaGuard(id, true),
      id
    );
    await page.waitForTimeout(400);
    const blocks = (await state(page)).melee.blocks;
    await page.mouse.click(640, 400);
    await expect
      .poll(async () => (await state(page)).melee.blocks)
      .toBe(blocks + 1);
    expect((await fighter(page, id)).health).toBe(100);
    id = await stageDuel(page);
    const clashes = (await state(page)).melee.clashes;
    await reactToAttack(page, id, 'strike', 0.04, 1);
    await expect
      .poll(async () => (await state(page)).melee.clashes)
      .toBe(clashes + 1);
    id = await stageDuel(page);
    await page.evaluate(() =>
      (window as any).veilrunTest.duelPosture('player', 10)
    );
    await page.keyboard.down('KeyQ');
    await page.waitForTimeout(400);
    const broken = (await state(page)).melee.guardBreaks;
    await attack(page, id);
    await expect
      .poll(async () => (await state(page)).melee.guardBreaks)
      .toBe(broken + 1);
    expect((await state(page)).health).toBeLessThan(100);
    await page.keyboard.up('KeyQ');
    await page.keyboard.press('KeyR');
    expect((await fighter(page)).phase).toBe('ready');
    await info.attach('baton-contacts', {
      body: JSON.stringify((await state(page)).melee),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
}
