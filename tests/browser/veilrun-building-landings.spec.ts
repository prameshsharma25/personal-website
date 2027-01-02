import { test, expect } from '@playwright/test';
test.setTimeout(180000);
for (const backend of ['default', 'webgl'])
  test(`ordinary tower rooftops have solid landings and release the grapple / ${backend}`, async ({
    page,
  }, testInfo) => {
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
    const state = () =>
      page.evaluate(() => (window as any).neonDistrictDiagnostics());
    await expect.poll(async () => (await state()).paused).toBe(false);
    const fixtures = await page.evaluate(() =>
      (window as any).veilrunTest.fixtures()
    );
    const grouped = new Map<string, any[]>();
    for (const b of fixtures.collisionBoxes)
      if (b.buildingId)
        grouped.set(b.buildingId, [...(grouped.get(b.buildingId) || []), b]);
    const samples: any[] = [];
    // Test ordinary towers across the city, including the tapering
    // districts that formerly had a gap between supported roof and solid hull.
    for (const district of [
      'lower',
      'neon',
      'glass',
      'federal',
      'central',
      'signal',
      'residential',
    ]) {
      const towers = [...grouped.values()].filter(
        (boxes) => boxes[0].districtId === district
      );
      const boxes = towers.find((bs) => {
        const b = bs[bs.length - 1],
          x = (b.minX + b.maxX) / 2,
          z = b.minZ - 12;
        return !fixtures.collisionBoxes.some(
          (o: any) =>
            o !== b &&
            b.maxY - 12 < o.maxY &&
            b.maxY - 10 > o.minY &&
            x + 0.72 > o.minX &&
            x - 0.72 < o.maxX &&
            z + 0.72 > o.minZ &&
            z - 0.72 < o.maxZ
        );
      });
      expect(boxes, `No tower fixture in ${district}`).toBeTruthy();
      const b = boxes![boxes!.length - 1];
      await page.evaluate((b: any) => {
        const t = (window as any).veilrunTest;
        t.teleport({ x: (b.minX + b.maxX) / 2, y: b.maxY - 8, z: b.minZ - 12 });
        t.lookAt({ x: (b.minX + b.maxX) / 2, y: b.maxY - 0.16, z: b.minZ });
      }, b);
      await page.keyboard.press('KeyF');
      await expect.poll(async () => (await state()).grapple.active).toBe(true);
      const fired = await state();
      expect(
        fired.grapple.landing?.kind,
        JSON.stringify({ district, b, grapple: fired.grapple })
      ).toBe('roof');
      const trace = [];
      const start = Date.now();
      while (Date.now() - start < 16000) {
        const d = await state();
        trace.push({
          position: d.position,
          motion: d.motion,
          grapple: d.grapple,
        });
        expect(d.motion.penetrating, JSON.stringify(trace.slice(-3))).toBe(
          false
        );
        if (!d.grapple.active && d.motion.onGround) break;
        await page.waitForTimeout(80);
      }
      const d = await state();
      samples.push({ district, b, trace });
      expect(d.grapple.active, JSON.stringify(trace.slice(-4))).toBe(false);
      expect(d.motion.onGround).toBe(true);
      expect(d.position.y).toBeCloseTo(b.maxY + 1.8, 1);
      expect(d.health).toBe(100);
      if (district === 'glass') {
        await page.evaluate(() => {
          const d = (window as any).neonDistrictDiagnostics();
          (window as any).veilrunTest.lookAt({
            x: d.position.x + 4,
            y: d.position.y - 2,
            z: d.position.z + 5,
          });
        });
        await testInfo.attach('solid-glass-rooftop', {
          body: await page.screenshot(),
          contentType: 'image/png',
        });
      }
      // A real walk after landing must move; no wall/capsule pinning remains.
      const before = d.position;
      await page.evaluate(
        (b: any) =>
          (window as any).veilrunTest.lookAt({
            x: (b.minX + b.maxX) / 2,
            z: (b.minZ + b.maxZ) / 2,
          }),
        b
      );
      await page.keyboard.down('KeyW');
      try {
        await expect
          .poll(
            async () => {
              const d = await state();
              return Math.hypot(
                d.position.x - before.x,
                d.position.z - before.z
              );
            },
            { timeout: 4000, intervals: [50] }
          )
          .toBeGreaterThan(0.5);
      } finally {
        await page.keyboard.up('KeyW');
      }
      const after = await state();
      expect(after.motion.penetrating).toBe(false);
    }
    // Drop onto the outer edge of a tapered hull, the previous trap. Test all
    // four corners, where the old roof cap was significantly smaller than walls.
    const glass = [...grouped.values()].find(
      (bs) => bs[0].districtId === 'glass'
    )!;
    const top = glass[glass.length - 1];
    for (const x of [top.minX + 0.9, top.maxX - 0.9])
      for (const z of [top.minZ + 0.9, top.maxZ - 0.9]) {
        await page.evaluate((p) => (window as any).veilrunTest.teleport(p), {
          x,
          y: top.maxY + 4.8,
          z,
        });
        await expect
          .poll(async () => (await state()).position.y)
          .toBeCloseTo(top.maxY + 1.8, 1);
        expect((await state()).motion.penetrating).toBe(false);
      }
    // Contact with a mid-wall anchor must hold outside it and release on demand.
    const federal = [...grouped.values()].find(
      (bs) => bs[0].districtId === 'federal' && bs[0].maxY > 36
    )!;
    const wall = federal[0];
    await page.evaluate((b: any) => {
      const t = (window as any).veilrunTest;
      t.teleport({ x: (b.minX + b.maxX) / 2, y: 10, z: b.minZ - 4 });
      t.lookAt({ x: (b.minX + b.maxX) / 2, y: 14, z: b.minZ });
    }, wall);
    expect((await state()).motion.penetrating).toBe(false);
    await page.keyboard.press('KeyF');
    await expect
      .poll(async () => (await state()).grapple.wallHold, { timeout: 15000 })
      .toBe(true)
      .catch(async (error) => {
        const d = await state();
        console.log(
          'WALL HOLD',
          JSON.stringify({
            wall,
            position: d.position,
            motion: d.motion,
            grapple: d.grapple,
          })
        );
        throw error;
      });
    expect((await state()).grapple.landing).toBe(null);
    expect((await state()).motion.penetrating).toBe(false);
    await page.keyboard.press('Space');
    await expect.poll(async () => (await state()).grapple.active).toBe(false);
    expect((await state()).motion.penetrating).toBe(false);
    // Kabuki's open pagoda gallery is a real narrow landing below deep eaves.
    const gallery = fixtures.collisionBoxes.find(
      (b: any) =>
        b.label?.includes('tier 2 gallery') && !b.label.includes('rail')
    );
    expect(gallery).toBeTruthy();
    await page.evaluate((b: any) => {
      const t = (window as any).veilrunTest;
      t.teleport({ x: (b.minX + b.maxX) / 2, y: b.maxY + 6, z: b.maxZ + 10 });
      t.lookAt({ x: (b.minX + b.maxX) / 2, y: b.maxY - 0.12, z: b.maxZ });
    }, gallery);
    await page.keyboard.press('KeyF');
    await expect.poll(async () => (await state()).grapple.active).toBe(true);
    expect(
      (await state()).grapple.landing?.kind,
      JSON.stringify((await state()).grapple)
    ).toBe('roof');
    await expect
      .poll(
        async () => {
          const d = await state();
          expect(d.motion.penetrating).toBe(false);
          return !d.grapple.active && d.motion.onGround;
        },
        { timeout: 15000 }
      )
      .toBe(true);
    expect((await state()).position.y).toBeCloseTo(gallery.maxY + 1.8, 1);
    await testInfo.attach('kabuki-gallery-landing', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    expect((await state()).architecture.terraces.geometries).toBe(1);
    expect(errors).toEqual([]);
    await testInfo.attach('roof-traversal', {
      body: JSON.stringify(samples, null, 2),
      contentType: 'application/json',
    });
  });
