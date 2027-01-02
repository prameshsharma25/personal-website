import { test, expect } from '@playwright/test';
import { reactToAttack } from './veilrun-combat-input';
const state = (page: any) =>
  page.evaluate(() => (window as any).neonDistrictDiagnostics());
const fighter = async (page: any, id = 'player') =>
  (await state(page)).melee.fighters.find((f: any) => f.id === id);
async function start(page: any, renderer: string, audio = false) {
  await page.addInitScript(
    (audio: boolean) =>
      localStorage.setItem(
        'neon-district-settings-v1',
        JSON.stringify({ quality: 'PERFORMANCE', audio })
      ),
    audio
  );
  await page.goto(
    `/games/neon-district/index.html?diagnostics=1&test=1${renderer === 'webgl' ? '&renderer=webgl' : ''}`
  );
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await expect.poll(async () => (await state(page)).paused).toBe(false);
}
async function stage(page: any, options: any = {}) {
  const fixture = await page.evaluate(
    (options: any) => (window as any).veilrunTest.stageKatanaDuel(options),
    options
  );
  await page.keyboard.press('Digit3');
  await expect.poll(async () => (await state(page)).melee.equipped).toBe(true);
  await expect(page.locator('#melee-panel')).toBeVisible();
  return fixture.id;
}
const attack = (page: any, id: string, cut = 0) =>
  page.evaluate(
    ({ id, cut }: any) =>
      (window as any).veilrunTest.enemyKatanaAttack(id, cut),
    { id, cut }
  );

for (const renderer of ['default', 'webgl']) {
  test(`katana strikes, held blocks and crossing blades use actual contact: ${renderer}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page, renderer);
    let id = await stage(page);
    // Inspect the wind-up in the same browser turn as the real input handler;
    // a protocol round trip can outlast the whole strike on a slow renderer.
    const windup = await page.evaluate((id) => {
      const target = document.activeElement || document;
      for (const type of ['mousedown', 'mouseup'])
        target.dispatchEvent(
          new MouseEvent(type, { button: 0, bubbles: true })
        );
      const fighters = (window as any).neonDistrictDiagnostics().melee.fighters;
      return {
        health: fighters.find((f: any) => f.id === id).health,
        phase: fighters.find((f: any) => f.id === 'player').phase,
      };
    }, id);
    expect(windup).toEqual({ health: 100, phase: 'windup' });
    await expect
      .poll(async () => (await fighter(page, id)).health)
      .toBeLessThan(100);
    await expect.poll(async () => (await fighter(page)).phase).toBe('ready');
    id = await stage(page);
    await page.mouse.down({ button: 'right' });
    await expect.poll(async () => (await fighter(page)).guard).toBe(true);
    await page.waitForTimeout(400);
    const before = await state(page);
    await attack(page, id, 2);
    await expect
      .poll(async () => (await state(page)).melee.blocks)
      .toBe(before.melee.blocks + 1);
    expect((await state(page)).health).toBe(before.health);
    await page.screenshot({
      path: `.local/veilrun-melee-guard-${renderer}.png`,
    });
    await page.mouse.up({ button: 'right' });
    id = await stage(page);
    const clashBefore = (await state(page)).melee.clashes;
    await reactToAttack(page, id, 'strike', 0, 1);
    await expect
      .poll(async () => (await state(page)).melee.clashes)
      .toBe(clashBefore + 1);
    expect((await fighter(page, id)).health).toBe(100);
    const d = await state(page);
    expect(d.melee.presentation.rigs).toBe(13);
    expect(d.melee.presentation.sparkCapacity).toBe(36);
    await info.attach('duel-contacts', {
      body: JSON.stringify(d.melee),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
  test(`timed guard opens a counter and depleted guard breaks: ${renderer}`, async ({
    page,
  }, info) => {
    await start(page, renderer);
    let id = await stage(page);
    const parries = (await state(page)).melee.parries;
    await reactToAttack(page, id, 'parry-and-counter', 0.18);
    await expect
      .poll(async () => (await state(page)).melee.parries, { intervals: [10] })
      .toBe(parries + 1);
    await expect.poll(async () => (await fighter(page, id)).health).toBe(62);
    await expect.poll(async () => (await fighter(page)).phase).toBe('ready');
    id = await stage(page);
    await page.evaluate(() =>
      (window as any).veilrunTest.duelPosture('player', 12)
    );
    await page.keyboard.down('KeyQ');
    await page.waitForTimeout(400);
    const before = await state(page);
    await attack(page, id);
    await expect
      .poll(async () => (await state(page)).melee.guardBreaks)
      .toBe(before.melee.guardBreaks + 1);
    expect((await state(page)).health).toBeLessThan(before.health);
    await page.keyboard.up('KeyQ');
    await info.attach('parry-and-guard-break', {
      body: JSON.stringify((await state(page)).melee),
      contentType: 'application/json',
    });
  });
  test(`city opponent AI duels, audio and combat cleanup stay bounded: ${renderer}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page, renderer, true);
    const id = await stage(page, { ai: true, crowd: true });
    const geometryBefore = (await state(page)).resourceInventory.geometryHash;
    await page.mouse.down({ button: 'right' });
    const initial = await state(page);
    await expect
      .poll(async () => (await state(page)).melee.blocks, { timeout: 10000 })
      .toBeGreaterThan(initial.melee.blocks);
    expect((await state(page)).health).toBe(initial.health);
    await expect
      .poll(async () => (await state(page)).melee.audio.played)
      .toBeGreaterThan(0);
    await page.mouse.up({ button: 'right' });
    // An NPC reaction must follow the player's actual wind-up; no contact helper
    // awards a block, parry, hit or clash.
    await page.mouse.down();
    await page.mouse.up();
    await expect
      .poll(async () => (await fighter(page, id)).phase)
      .not.toBe('ready');
    await page.keyboard.down('KeyQ');
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).paused).toBe(true);
    expect((await fighter(page)).guard).toBe(false);
    expect((await state(page)).melee.audio.activeVoices).toBe(0);
    await page.keyboard.up('KeyQ');
    await page.locator('#audio-toggle').click();
    await page.locator('#pause-hint').click();
    await expect.poll(async () => (await state(page)).paused).toBe(false);
    await stage(page);
    const muted = (await state(page)).melee.audio.played;
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(async () => (await fighter(page)).phase).toBe('ready');
    expect((await state(page)).melee.audio.played).toBe(muted);
    await page.keyboard.press('Digit1');
    await expect(page.locator('#melee-panel')).toBeHidden();
    expect((await fighter(page)).guard).toBe(false);
    await page.keyboard.press('Digit3');
    await expect(page.locator('#melee-panel')).toBeVisible();
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('KeyR');
    await expect.poll(async () => (await fighter(page)).phase).toBe('ready');
    expect((await fighter(page)).posture).toBe(100);
    const after = await state(page);
    expect(after.melee.fighters.length).toBeLessThanOrEqual(13);
    expect(after.melee.audio.peakVoices).toBeLessThanOrEqual(10);
    expect(after.melee.audio.cachedCues).toBeLessThanOrEqual(21);
    expect(after.resourceInventory.geometryHash).toBe(geometryBefore);
    await info.attach('duel-lifecycle', {
      body: JSON.stringify(after.melee),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
}
