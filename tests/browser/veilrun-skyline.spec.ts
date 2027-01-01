import { test, expect, type Page } from '@playwright/test';
const state = (page: Page) =>
  page.evaluate(() => (window as any).neonDistrictDiagnostics());
async function walk(page: Page, target: { x: number; z: number }) {
  const start = Date.now();
  await page.evaluate((p) => (window as any).veilrunTest.lookAt(p), target);
  await page.keyboard.down('KeyW');
  try {
    while (Date.now() - start < 25000) {
      const d = await state(page);
      if (Math.hypot(d.position.x - target.x, d.position.z - target.z) < 1)
        break;
      await page.evaluate((p) => (window as any).veilrunTest.lookAt(p), target);
      await page.waitForTimeout(60);
    }
  } finally {
    await page.keyboard.up('KeyW');
  }
  const d = await state(page);
  expect(
    Math.hypot(d.position.x - target.x, d.position.z - target.z),
    JSON.stringify(d.position)
  ).toBeLessThan(1.5);
  await expect
    .poll(async () =>
      Math.hypot((await state(page)).motion.vx, (await state(page)).motion.vz)
    )
    .toBeLessThan(0.12);
}
for (const backend of ['default', 'webgl'])
  test(`Kabuki shrine terraces, skyline LOD and physical anchors: ${backend}`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(180000);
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
    const initial = await state(page);
    expect(initial.architecture.loadedModels).toBe(114);
    expect(initial.architecture.treeModels).toBe(27);
    expect(initial.kabuki.skyline).toMatchObject({
      towers: 6,
      tiers: 28,
      precincts: 3,
      localLights: 0,
    });
    expect(initial.worldAudit).toEqual({
      inaccessibleDoors: 0,
      roadBuildingOverlaps: 0,
    });
    const precincts = await page.evaluate(
      () => (window as any).veilrunTest.fixtures().kabuki.skyline.precincts
    );
    const blockedWalks = await page.evaluate(() => {
      const f = (window as any).veilrunTest.fixtures(),
        blocked = [];
      for (const route of f.kabuki.skyline.pedestrianRoutes) {
        const points = route.waypoints;
        for (let i = 0; i < points.length; i++) {
          const a = points[i],
            b = points[(i + 1) % points.length],
            length = Math.hypot(a.x - b.x, a.z - b.z);
          for (let s = 0; s <= length; s += 0.4) {
            const x = a.x + ((b.x - a.x) * s) / length,
              z = a.z + ((b.z - a.z) * s) / length;
            const hit = f.collisionBoxes.find(
              (box: any) =>
                box.enabled !== false &&
                box.minY < 1.8 &&
                box.maxY > 0.04 &&
                x > box.minX - 0.45 &&
                x < box.maxX + 0.45 &&
                z > box.minZ - 0.45 &&
                z < box.maxZ + 0.45
            );
            if (hit)
              blocked.push({ route: route.id, x, z, obstacle: hit.label });
          }
        }
      }
      return blocked;
    });
    expect(blockedWalks).toEqual([]);
    const samples = [];
    for (const p of precincts) {
      // Set up only on the public street. Entry, stair ascent and descent use keys.
      await page.evaluate((p) => (window as any).veilrunTest.teleport(p), {
        x: p.stairX,
        z: p.z + 66,
        y: 1.8,
      });
      await walk(page, { x: p.stairX, z: p.approach.endZ - 1 });
      expect((await state(page)).position.y).toBeCloseTo(p.height + 1.8, 1);
      samples.push({ id: p.id, position: (await state(page)).position });
      await walk(page, { x: p.stairX, z: p.z + 66 });
      expect((await state(page)).position.y).toBeCloseTo(1.8, 1);
    }
    // Existing residents adopt the temple walk; no extra city population is spawned.
    await page.evaluate(() =>
      (window as any).veilrunTest.teleport({ x: -396, z: -344, y: 1.8 })
    );
    await expect
      .poll(
        async () =>
          (await state(page)).cityActivity.pedestrians.filter(
            (p: any) => p.route === 'kabuki-thousand-eaves'
          ).length,
        { timeout: 20000 }
      )
      .toBeGreaterThan(0);
    const before = (await state(page)).resourceInventory.geometryHash;
    for (const p of [
      { x: 66, z: 66, y: 1.8 },
      { x: -396, z: -344, y: 1.8 },
      { x: 66, z: 66, y: 1.8 },
    ]) {
      await page.evaluate((p) => (window as any).veilrunTest.teleport(p), p);
      await page.waitForTimeout(1100);
    }
    const far = await state(page);
    expect(far.kabuki.skyline.visibleTowers).toBe(6);
    expect(far.kabuki.skyline.visibleStreetPrecincts).toBe(0);
    expect(far.kabuki.skyline.lods.every((l: any) => l.lod === 2)).toBe(true);
    expect(far.resourceInventory.geometryHash).toBe(before);
    await page.evaluate(() => {
      const h = (window as any).veilrunTest;
      h.teleport({ x: -382, z: -344, y: 1.8 });
      h.lookAt({ x: -396, z: -374, y: 25 });
    });
    await page.keyboard.press('KeyF');
    await expect
      .poll(async () => (await state(page)).grapple.active)
      .toBe(true);
    const hit = (await state(page)).grapple;
    expect(hit.moving).toBe(false);
    expect(Math.abs(hit.anchor.x + 396)).toBeLessThan(2);
    expect(hit.anchor.y).toBeGreaterThan(8);
    await page.keyboard.press('KeyF');
    await page.keyboard.press('KeyR');
    expect((await state(page)).health).toBe(100);
    expect((await state(page)).activeCrowd).toBeLessThanOrEqual(
      (await state(page)).crowdBudget
    );
    if (backend === 'webgl') expect(far.backend).toBe('WEBGL2');
    await testInfo.attach('kabuki-skyline-access', {
      body: JSON.stringify(
        {
          samples,
          far: far.kabuki.skyline,
          anchor: hit,
          resources: far.resourceInventory,
        },
        null,
        2
      ),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  });
