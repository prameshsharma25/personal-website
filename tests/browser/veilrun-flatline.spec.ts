import { test, expect, type Page } from '@playwright/test';
const state = (page: Page) =>
  page.evaluate(() => (window as any).neonDistrictDiagnostics());
const hurt = (page: Page, amount = 100) =>
  page.evaluate((n) => (window as any).veilrunTest.damagePlayer(n), amount);
async function start(page: Page, backend = 'default', reduced = false) {
  await page.emulateMedia({
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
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
// Observe and pause the presentation on its actual animation frame. A native
// browser round trip can otherwise arrive after the cinematic has finished.
async function pausePresentation(
  page: Page,
  trigger: 'fall' | 'damage',
  pause: 'escape' | 'blur',
  at: number,
  probeControls = false
) {
  return page.evaluate(
    ({ trigger, pause, at, probeControls }) =>
      new Promise<{ impact: any; mid: any }>((resolve, reject) => {
        const game = window as any;
        const target = document.activeElement || document;
        const key = (code: string, type: string) =>
          target.dispatchEvent(
            new KeyboardEvent(type, {
              code,
              key:
                code === 'Escape'
                  ? 'Escape'
                  : code.replace(/^(Key|Digit)/, '').toLowerCase(),
              bubbles: true,
            })
          );
        const snapshot = (d: any) =>
          JSON.parse(
            JSON.stringify({
              health: d.health,
              position: d.position,
              equipment: d.equipment,
              elapsed: d.elapsed,
              flatline: d.flatline,
            })
          );
        let impact: any;
        let frame = 0;
        const timer = setTimeout(() => {
          cancelAnimationFrame(frame);
          key('KeyW', 'keyup');
          reject(new Error('Flatline never reached its pause frame'));
        }, 40000);
        if (trigger === 'fall')
          game.veilrunTest.teleport({ x: 66, y: 100, z: 66 });
        else game.veilrunTest.damagePlayer(100);
        function tick() {
          const d = game.neonDistrictDiagnostics();
          if (d.flatline.active && !impact) {
            impact = snapshot(d);
            if (probeControls) {
              key('KeyW', 'keydown');
              for (const code of ['KeyE', 'Digit3']) {
                key(code, 'keydown');
                key(code, 'keyup');
              }
            }
          }
          if (impact && d.flatline.elapsed > at) {
            key('KeyW', 'keyup');
            if (pause === 'blur') window.dispatchEvent(new Event('blur'));
            else {
              key('Escape', 'keydown');
              key('Escape', 'keyup');
            }
            clearTimeout(timer);
            resolve({ impact, mid: snapshot(game.neonDistrictDiagnostics()) });
          } else frame = requestAnimationFrame(tick);
        }
        tick();
      }),
    { trigger, pause, at, probeControls }
  );
}
async function recovered(page: Page) {
  await expect
    .poll(async () => (await state(page)).flatline.active)
    .toBe(false);
  await expect.poll(async () => (await state(page)).paused).toBe(false);
  const s = await state(page);
  expect(s.health).toBe(100);
  expect(s.flatline.visible).toBe(false);
  expect(s.interior).toBe(null);
  expect(s.metroRiding).toBe(false);
  expect(s.inVehicle).toBe(false);
  expect(s.grapple.active).toBe(false);
  expect(s.lift.active).toBe(false);
  await expect(page.locator('#death-overlay')).toBeHidden();
  expect(
    await page.locator('.webgl').evaluate((el) => getComputedStyle(el).filter)
  ).toBe('none');
}
for (const backend of ['default', 'webgl'])
  test(`fatal fall shows a moving courier, slows the city and cleanly respawns: ${backend}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page, backend);
    const inventory = await page.evaluate(() =>
      (window as any).veilrunTest.resourceInventory()
    );
    const resources = (await state(page)).flatline.resources;
    const { impact, mid } = await pausePresentation(
      page,
      'fall',
      'escape',
      1.6,
      true
    );
    expect(impact.health).toBe(0);
    expect(impact.flatline.cause).toBe('FATAL IMPACT');
    expect(impact.flatline.visible).toBe(true);
    expect(impact.flatline.articulatedJoints).toBe(10);
    await expect(page.locator('#pause-hint')).toBeHidden();
    expect(
      await page.evaluate(() => document.pointerLockElement === null)
    ).toBe(true);
    expect(mid.flatline.paused).toBe(true);
    expect(mid.flatline.done).toBe(false);
    expect(mid.flatline.body.roll).not.toBe(impact.flatline.body.roll);
    expect(mid.flatline.camera).not.toEqual(impact.flatline.camera);
    expect(mid.position).toEqual(impact.position);
    expect(mid.equipment).toBe('grapple');
    expect(mid.elapsed - impact.elapsed).toBeCloseTo(
      mid.flatline.worldTime - impact.flatline.worldTime,
      3
    );
    expect(mid.elapsed - impact.elapsed).toBeLessThan(
      (mid.flatline.elapsed - impact.flatline.elapsed) * 0.24
    );
    await page.screenshot({ path: info.outputPath('flatline-collapse.png') });
    await page.waitForTimeout(250);
    expect((await state(page)).flatline.elapsed).toBe(mid.flatline.elapsed);
    await page.locator('#flatline-resume').click();
    await expect
      .poll(async () => (await state(page)).flatline.done, { timeout: 30000 })
      .toBe(true);
    const settled = await state(page);
    expect(Math.abs(settled.flatline.body.roll)).toBeGreaterThan(1.4);
    expect(settled.flatline.reveal).toBe(1);
    expect(settled.flatline.camera.y).toBeGreaterThan(settled.flatline.body.y);
    await page.waitForTimeout(200);
    expect((await state(page)).flatline.frames).toBe(settled.flatline.frames);
    await page.screenshot({ path: info.outputPath('flatline-hold.png') });
    await page.keyboard.press('KeyR');
    await recovered(page);
    // A repeated combat death can be skipped before the title, with no new geometry.
    await hurt(page);
    await page.locator('#flatline-respawn').click();
    await recovered(page);
    const after = await page.evaluate(() =>
      (window as any).veilrunTest.resourceInventory()
    );
    expect(after.geometryHash).toBe(inventory.geometryHash);
    expect((await state(page)).flatline.resources).toEqual(resources);
    expect(errors).toEqual([]);
  });
test('interior and underground deaths retain floor height; blur pauses and reduced motion skips the animation', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  await page.evaluate(() =>
    (window as any).veilrunTest.enterInterior('bathhouse')
  );
  const { mid: before } = await pausePresentation(page, 'damage', 'blur', 0.4);
  expect(before.flatline.paused).toBe(true);
  await page.waitForTimeout(200);
  expect((await state(page)).flatline.elapsed).toBe(before.flatline.elapsed);
  await page.locator('#flatline-resume').click();
  await expect
    .poll(async () => (await state(page)).flatline.done, { timeout: 30000 })
    .toBe(true);
  await page.screenshot({ path: info.outputPath('flatline-bathhouse.png') });
  await page.keyboard.press('KeyR');
  await recovered(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => {
    const h = (window as any).veilrunTest;
    h.enterMetro();
    h.teleport({ x: 0, y: -10.2, z: -23 });
  });
  await hurt(page);
  const metro = await state(page);
  expect(metro.flatline.reducedMotion).toBe(true);
  expect(metro.flatline.done).toBe(true);
  expect(metro.flatline.body.y).toBeLessThan(-10);
  expect(metro.flatline.body.y).toBeGreaterThan(-12);
  await page.waitForTimeout(200);
  expect((await state(page)).flatline.camera).toEqual(metro.flatline.camera);
  await page.screenshot({
    path: info.outputPath('flatline-metro-reduced.png'),
  });
  await page.locator('#flatline-respawn').click();
  await recovered(page);
  await page.keyboard.press('Escape');
  await page.locator('#player-tools summary').click();
  await page
    .getByRole('button', { name: 'Remap Recover', exact: true })
    .click();
  await page.keyboard.press('KeyV');
  await page.locator('#pause-hint').click();
  await expect.poll(async () => (await state(page)).paused).toBe(false);
  await hurt(page);
  await expect(page.locator('#flatline-respawn kbd')).toHaveText('V');
  await page.keyboard.press('KeyR');
  expect((await state(page)).flatline.active).toBe(true);
  await page.keyboard.press('KeyV');
  await recovered(page);
  expect(errors).toEqual([]);
});
test('car and motorcycle wrecks use the death sequence only when their trauma is fatal', async ({
  page,
}) => {
  await start(page);
  for (const motorcycle of [false, true]) {
    await hurt(page, 90);
    await page.evaluate(
      (bike) => (window as any).veilrunTest.stageVehicleDrive(bike),
      motorcycle
    );
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await state(page)).inVehicle).toBe(true);
    await page.evaluate(() => (window as any).veilrunTest.wreckDrivenVehicle());
    const dead = await state(page);
    expect(dead.health).toBe(0);
    expect(dead.flatline.cause).toBe('VEHICLE TRAUMA');
    expect(dead.inVehicle).toBe(false);
    expect(dead.flatline.visible).toBe(true);
    await page.keyboard.press('KeyR');
    await recovered(page);
  }
  await page.evaluate(() =>
    (window as any).veilrunTest.stageVehicleDrive(false)
  );
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).inVehicle).toBe(true);
  await page.evaluate(() => (window as any).veilrunTest.wreckDrivenVehicle());
  expect((await state(page)).flatline.active).toBe(false);
  expect((await state(page)).health).toBe(78);
  await page.keyboard.press('KeyR');
  await recovered(page);
});
