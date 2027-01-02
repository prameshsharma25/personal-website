import { test, expect, type Page } from '@playwright/test';
const state = (page: Page) =>
  page.evaluate(() => (window as any).neonDistrictDiagnostics());
const place = (page: Page, p: any) =>
  page.evaluate((p) => (window as any).veilrunTest.teleport(p), p);
async function walk(page: Page, target: { x: number; z: number }) {
  const start = Date.now();
  try {
    while (Date.now() - start < 30000) {
      const d = await state(page),
        distance = Math.hypot(d.position.x - target.x, d.position.z - target.z);
      if (distance < 0.65) {
        await page.keyboard.up('KeyW');
        break;
      }
      await page.evaluate((p) => (window as any).veilrunTest.lookAt(p), target);
      if (distance > 3) {
        await page.keyboard.down('KeyW');
        await page.waitForTimeout(60);
      } else {
        await page.keyboard.up('KeyW');
        await expect
          .poll(async () =>
            Math.hypot(
              (await state(page)).motion.vx,
              (await state(page)).motion.vz
            )
          )
          .toBeLessThan(0.12);
        const stopped = await state(page);
        if (
          Math.hypot(
            stopped.position.x - target.x,
            stopped.position.z - target.z
          ) < 0.8
        )
          break;
        await page.evaluate(
          (p) => (window as any).veilrunTest.lookAt(p),
          target
        );
        await page.keyboard.down('KeyW');
        await page.waitForTimeout(70);
        await page.keyboard.up('KeyW');
        await page.waitForTimeout(220);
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
  const d = await state(page);
  expect(
    Math.hypot(d.position.x - target.x, d.position.z - target.z),
    JSON.stringify(d.position)
  ).toBeLessThan(1.2);
}
for (const backend of ['default', 'webgl'])
  test(`Kabuki markets, enterable bathhouse and bars: ${backend}`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(240000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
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
    await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
    await page.locator('#enter-button').click();
    await expect.poll(async () => (await state(page)).paused).toBe(false);
    const f = await page.evaluate(() => (window as any).veilrunTest.fixtures());
    expect((await state(page)).worldAudit).toEqual({
      inaccessibleDoors: 0,
      roadBuildingOverlaps: 0,
    });
    // Walkability is checked against the entire generated world, not only the new buildings.
    const blocked = await page.evaluate(() => {
      const f = (window as any).veilrunTest.fixtures(),
        hits: any[] = [];
      function check(points: any[], boxes: any[], id: string) {
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1],
            b = points[i],
            n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.3);
          for (let j = 0; j <= n; j++) {
            const x = a.x + ((b.x - a.x) * j) / n,
              z = a.z + ((b.z - a.z) * j) / n;
            const hit = boxes.find(
              (b: any) =>
                b.enabled !== false &&
                b.minY < 1.72 &&
                b.maxY > 0.04 &&
                x > b.minX - 0.72 &&
                x < b.maxX + 0.72 &&
                z > b.minZ - 0.72 &&
                z < b.maxZ + 0.72
            );
            if (hit) hits.push({ id, x, z, obstacle: hit.label });
          }
        }
      }
      for (const r of f.kabuki.nightlife.walks)
        check(r.points, f.collisionBoxes, r.id);
      for (const r of Object.values(f.kabuki.interiors) as any[])
        check(r.walk, f.interiors[r.type], r.type);
      return hits;
    });
    expect(blocked).toEqual([]);
    await place(page, { x: -298, z: -210, y: 1.8 });
    await walk(page, { x: -298, z: -234.5 });
    await walk(page, { x: -229, z: -234.5 });
    await page.evaluate(() =>
      (window as any).veilrunTest.lookAt({ x: -229, z: -264, y: 5 })
    );
    await testInfo.attach('rain-alley', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    // Low detail retains everyone within 18m and samples distant lanes.
    // Arrival timing can leave six visitors active here; verify a populated
    // lane and then actual movement, rather than requiring a seventh NPC.
    await expect
      .poll(
        async () =>
          (await state(page)).cityActivity.pedestrians.filter((p: any) =>
            ['kabuki-rain-alley', 'kabuki-cinder-lane'].includes(p.route)
          ).length
      )
      .toBeGreaterThanOrEqual(4);
    const visitors = (await state(page)).cityActivity.pedestrians.filter(
      (p: any) => ['kabuki-rain-alley', 'kabuki-cinder-lane'].includes(p.route)
    );
    await expect
      .poll(
        async () => {
          const now = (await state(page)).cityActivity.pedestrians;
          return visitors.filter((p: any) => {
            const next = now.find((n: any) => n.id === p.id);
            return next && Math.hypot(next.x - p.x, next.z - p.z) > 0.6;
          }).length;
        },
        { timeout: 20000 }
      )
      .toBeGreaterThan(2);
    const near = await state(page);
    expect(near.crowd).toBe(1760);
    expect(near.kabuki.nightlife).toMatchObject({
      markets: 18,
      venues: 3,
      visibleVendors: 8,
      signAtlases: 1,
      localLights: 0,
    });
    await walk(page, { x: -229, z: -263 });
    await expect(page.locator('#interaction-prompt')).toContainText('AMEYU');
    await page.keyboard.press('KeyE');
    await expect
      .poll(async () => (await state(page)).interior)
      .toBe('bathhouse');
    // A real, nonlethal fall exercises restoration through the same health state as gameplay.
    await place(page, { x: 0, z: 14, y: 16 });
    await expect
      .poll(async () => (await state(page)).health, { timeout: 10000 })
      .toBeLessThan(100);
    for (const p of f.kabuki.interiors.bathhouse.walk.slice(1))
      await walk(page, p);
    await page.evaluate(() =>
      (window as any).veilrunTest.lookAt({ x: -6, z: -4, y: 2 })
    );
    await testInfo.attach('ameyu-baths', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    const before = await state(page);
    await page.keyboard.press('KeyE');
    await expect(page.locator('#modal-action')).toContainText('TAKE A BATH');
    const paused = await state(page);
    expect(paused.paused).toBe(true);
    const pausedUpdates = paused.kabuki.interiors.bathhouse.updates;
    await page.waitForTimeout(350);
    const stillPaused = await state(page);
    expect(stillPaused.elapsed).toBe(paused.elapsed);
    expect(stillPaused.kabuki.interiors.bathhouse.updates).toBe(pausedUpdates);
    await page.locator('#modal-close').click();
    expect((await state(page)).credits).toBe(before.credits);
    // Cancellation returns to the existing pause sheet; resume before purchasing.
    await page.locator('#pause-hint').click();
    await expect.poll(async () => (await state(page)).paused).toBe(false);
    await page.keyboard.press('KeyE');
    await page.locator('#modal-action').click();
    await expect.poll(async () => (await state(page)).health).toBe(100);
    expect((await state(page)).credits).toBe(before.credits - 30);
    await page.keyboard.press('KeyE');
    await page.locator('#modal-action').click();
    expect((await state(page)).credits).toBe(before.credits - 30);
    expect((await state(page)).kabuki.interiors.bathhouse.steamParticles).toBe(
      20
    );
    await walk(page, { x: 0, z: 8 });
    await walk(page, { x: 0, z: 16.3 });
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await state(page)).interior).toBe(null);
    expect((await state(page)).position.x).toBeCloseTo(-229, 1);
    const updates = (await state(page)).kabuki.interiors.bathhouse.updates;
    await walk(page, { x: -229, z: -248.5 });
    await walk(page, { x: -298, z: -248.5 });
    for (const venue of f.kabuki.nightlife.entries.filter(
      (v: any) => v.type !== 'bathhouse'
    )) {
      await walk(page, { x: -298, z: -280 });
      await walk(page, { x: venue.frontX, z: venue.frontZ });
      await page.keyboard.press('KeyE');
      await expect
        .poll(async () => (await state(page)).interior)
        .toBe(venue.type);
      await walk(page, { x: 0, z: -2 });
      await page.keyboard.press('KeyE');
      await expect(page.locator('#modal-action')).toContainText('ORDER');
      await page.locator('#modal-close').click();
      await page.locator('#pause-hint').click();
      await page.evaluate(() =>
        (window as any).veilrunTest.lookAt({ x: -4, z: -4, y: 2 })
      );
      await testInfo.attach(venue.type, {
        body: await page.screenshot(),
        contentType: 'image/png',
      });
      await walk(page, { x: 0, z: 16.3 });
      await page.keyboard.press('KeyE');
      await expect.poll(async () => (await state(page)).interior).toBe(null);
    }
    expect((await state(page)).kabuki.interiors.bathhouse.updates).toBe(
      updates
    );
    const inventory = (await state(page)).resourceInventory.geometryHash;
    for (const [quality, vendors, lights] of [
      ['BALANCED', 12, 2],
      ['QUALITY', 18, 2],
      ['PERFORMANCE', 8, 0],
    ] as const) {
      await page.keyboard.press('Escape');
      await page.locator('#quality-select').selectOption(quality);
      await page.locator('#pause-hint').click();
      await expect
        .poll(async () => (await state(page)).kabuki.nightlife.visibleVendors)
        .toBe(vendors);
      expect((await state(page)).kabuki.nightlife.localLights).toBe(lights);
    }
    expect(
      (await state(page)).kabuki.nightlife.signAtlasBytes
    ).toBeLessThanOrEqual(8 * 1024 * 1024);
    await testInfo.attach('nightlife-budgets', {
      body: JSON.stringify((await state(page)).kabuki, null, 2),
      contentType: 'application/json',
    });
    await place(page, { x: 66, z: 66, y: 1.8 });
    await page.waitForTimeout(1200);
    const far = await state(page);
    expect(far.kabuki.nightlife.detailVisible).toBe(false);
    expect(far.kabuki.nightlife.visibleVendors).toBe(0);
    expect(far.resourceInventory.geometryHash).toBe(inventory);
    expect(far.activeCrowd).toBeLessThanOrEqual(far.crowdBudget);
    if (backend === 'webgl') expect(far.backend).toBe('WEBGL2');
    await page.evaluate(() =>
      (window as any).veilrunTest.enterInterior('bathhouse')
    );
    await page.keyboard.press('KeyR');
    expect((await state(page)).interior).toBe(null);
    expect((await state(page)).kabuki.interiors.bathhouse.visible).toBe(false);
    expect(errors).toEqual([]);
  });
