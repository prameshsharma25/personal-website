import { test, expect } from '@playwright/test';

const state = (page: any) => page.evaluate(() => (window as any).neonDistrictDiagnostics());
async function start(page: any, renderer: string) {
  await page.addInitScript(() => {
    localStorage.setItem('neon-district-settings-v1', JSON.stringify({ quality: 'PERFORMANCE', audio: false }));
    localStorage.setItem('veilrun-save-v2', JSON.stringify({ version: 2, worldSeed: 731204 }));
  });
  await page.goto(`/games/neon-district/index.html?diagnostics=1&test=1${renderer === 'webgl' ? '&renderer=webgl' : ''}`);
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await expect.poll(async () => (await state(page)).paused).toBe(false);
}

for (const renderer of ['default', 'webgl']) {
  test(`elevated highways have clear decks, solid landings and continuous traffic: ${renderer}`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await start(page, renderer);
    const audit = await page.evaluate(() => (window as any).veilrunTest.highwayAudit());
    await info.attach('highway-clearance', { body: JSON.stringify(audit), contentType: 'application/json' });
    expect(audit.conflicts).toEqual([]);
    expect(audit.supports.length).toBeGreaterThan(40);
    expect(audit.signs.length).toBe(8);
    await page.evaluate(() => {
      const h = (window as any).veilrunTest;
      h.teleport({ x: -50, y: 77.8, z: -63.6 });
      h.lookAt({ x: 80, y: 71.8, z: -63.6 });
    });
    await expect.poll(async () => (await state(page)).position.y, { timeout: 15000 }).toBeCloseTo(71.8, 1);
    const before = await state(page);
    expect(before.motion.onGround).toBe(true);
    await page.keyboard.down('KeyW');
    try {
      await expect.poll(async () => (await state(page)).position.x, { timeout: 15000 }).toBeGreaterThan(-25);
    } finally { await page.keyboard.up('KeyW'); }
    const after = await state(page);
    expect(after.position.y).toBeCloseTo(71.8, 1);
    expect(after.health).toBe(100);
    expect(after.highways.ramps).toBe(8);
    expect(after.highways.traffic).toBe(64);
    await expect.poll(async () => (await state(page)).highways.transitions, { timeout: 30000 }).toBeGreaterThan(before.highways.transitions + 1);
    const live = await state(page);
    expect(live.highways.maxStep).toBeLessThan(1.3);
    await info.attach('highway-traffic', { body: JSON.stringify(live.highways), contentType: 'application/json' });
    await page.screenshot({ path: `.local/veilrun-highway-${renderer}.png` });
    expect(errors).toEqual([]);
  });
}

test('a courier walks up a sloped interchange and is stopped by its outer barrier', async ({ page }, info) => {
  await start(page, 'default');
  const path = await page.evaluate(() => {
    const h = (window as any).veilrunTest;
    const from = h.highwayPoint('west-in', 145), to = h.highwayPoint('west-in', 165);
    h.teleport({ x: from.x, y: from.y + 1.8, z: from.z });
    h.lookAt({ x: to.x, y: to.y + 1.8, z: to.z });
    return { from, to };
  });
  await page.keyboard.down('KeyW');
  try {
    await expect.poll(async () => {
      const d = await state(page);
      return Math.hypot(d.position.x - path.from.x, d.position.z - path.from.z);
    }, { timeout: 15000 }).toBeGreaterThan(16);
  } finally { await page.keyboard.up('KeyW'); }
  const uphill = await state(page);
  expect(uphill.position.y).toBeGreaterThan(path.from.y + 1.8 + .25);
  expect(uphill.motion.onGround).toBe(true);
  const barrier = await page.evaluate(() => {
    const h = (window as any).veilrunTest, from = h.highwayPoint('west-in', 170), side = h.highwayPoint('west-in', 170, 8);
    h.teleport({ x: from.x, y: from.y + 1.8, z: from.z });
    h.lookAt({ x: side.x, y: side.y + 1.8, z: side.z });
    return { from };
  });
  const before = await state(page);
  await page.keyboard.down('KeyW');
  try {
    await expect.poll(async () => (await state(page)).elapsed, { timeout: 15000 }).toBeGreaterThan(before.elapsed + 1.2);
  } finally { await page.keyboard.up('KeyW'); }
  const stopped = await state(page);
  expect(Math.hypot(stopped.position.x - barrier.from.x, stopped.position.z - barrier.from.z)).toBeLessThan(3.1);
  expect(stopped.motion.onGround).toBe(true);
  expect(stopped.health).toBe(100);
  await info.attach('ramp-movement', { body: JSON.stringify({ path, uphill, barrier, stopped }), contentType: 'application/json' });
});
