import { test, expect, type Page } from '@playwright/test';
const state = (page: Page) =>
  page.evaluate(() => (window as any).neonDistrictDiagnostics());
const place = (page: Page, p: any) =>
  page.evaluate((p) => (window as any).veilrunTest.teleport(p), p);
async function walk(page: Page, goal: { x: number; z: number }) {
  const start = Date.now();
  try {
    while (Date.now() - start < 20000) {
      const d = await state(page),
        distance = Math.hypot(d.position.x - goal.x, d.position.z - goal.z);
      if (distance < 1) break;
      await page.evaluate((p) => (window as any).veilrunTest.lookAt(p), goal);
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(distance < 3 ? 65 : 120);
      if (distance < 3) {
        await page.keyboard.up('KeyW');
        await page.waitForTimeout(200);
      }
    }
  } finally {
    await page.keyboard.up('KeyW');
  }
  await page.waitForTimeout(300);
  const d = await state(page);
  expect(Math.hypot(d.position.x - goal.x, d.position.z - goal.z)).toBeLessThan(
    1.5
  );
}
async function enter(page: Page) {
  await page.locator('#enter-button').click({ timeout: 90000 });
  await expect.poll(async () => (await state(page)).paused).toBe(false);
  await page.evaluate(() =>
    document.getElementById('dismiss-onboarding')?.click()
  );
}
async function expectCarryingGeorge(page: Page) {
  await expect
    .poll(async () => {
      const d = await state(page);
      return {
        status: d.george.status,
        carriedVisible: d.george.carriedVisible,
        equipment: d.equipment,
        grappleActive: d.grapple.active,
        grapplePreview: d.grapple.preview,
      };
    })
    .toEqual({
      status: 'carrying',
      carriedVisible: true,
      equipment: 'hands',
      grappleActive: false,
      grapplePreview: null,
    });
  await expect(page.locator('#weapon-status')).toContainText('CARRYING GEORGE');
  await expect(page.locator('[data-equipment="hands"]')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
}
for (const backend of ['default', 'webgl'])
  test(`George rescue, Ren studio and persistent reward / ${backend}`, async ({
    page,
  }, info) => {
    test.setTimeout(240000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem(
        'neon-district-settings-v1',
        JSON.stringify({ quality: 'BALANCED', audio: false })
      );
    });
    await page.goto(
      '/games/neon-district/index.html?diagnostics=1&test=1' +
        (backend === 'webgl' ? '&renderer=webgl' : '')
    );
    await enter(page);
    const f = await page.evaluate(() => (window as any).veilrunTest.fixtures());
    // Test the entire roaming circuit against actual city geometry, not just the new kit.
    const hits = await page.evaluate(() => {
      const f = (window as any).veilrunTest.fixtures(),
        hits: any[] = [];
      for (let i = 0; i < f.george.route.length; i++) {
        const a = f.george.route[i],
          b = f.george.route[(i + 1) % f.george.route.length],
          n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25);
        for (let j = 0; j <= n; j++) {
          const x = a.x + ((b.x - a.x) * j) / n,
            z = a.z + ((b.z - a.z) * j) / n;
          const hit = f.collisionBoxes.find(
            (v: any) =>
              v.enabled !== false &&
              v.minY < 0.7 &&
              v.maxY > 0.05 &&
              x > v.minX - 0.23 &&
              x < v.maxX + 0.23 &&
              z > v.minZ - 0.23 &&
              z < v.maxZ + 0.23
          );
          if (hit) hits.push({ x, z, label: hit.label });
        }
      }
      return hits;
    });
    expect(hits).toEqual([]);
    const before = await state(page);
    expect(before.george.status).toBe('wandering');
    if (backend === 'webgl') {
      await place(page, {
        x: f.george.shop.frontX,
        z: f.george.shop.frontZ,
        y: 1.8,
      });
      await page.keyboard.press('KeyE');
      await expect
        .poll(async () => (await state(page)).interior)
        .toBe('tattoo');
      await walk(page, { x: 0, z: 6 });
      await page.keyboard.press('KeyE');
      await expect(page.locator('#modal-title')).toHaveText(
        'HAVE YOU SEEN GEORGE?'
      );
      await page.locator('#modal-action').click();
      await expect
        .poll(async () => (await state(page)).george.metRen)
        .toBe(true);
      await walk(page, { x: 0, z: 16 });
      await page.keyboard.press('KeyE');
      await expect.poll(async () => (await state(page)).interior).toBe(null);
    }
    await place(page, { x: -229, z: -245, y: 1.8 });
    await page.evaluate(() =>
      (window as any).veilrunTest.lookAt({ x: -229, z: -248.5, y: 0.4 })
    );
    await page.waitForTimeout(400);
    await info.attach('george-in-rain-alley', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    const cat = (await state(page)).george;
    await place(page, { x: cat.x, z: cat.z + 1.6, y: 1.8 });
    await expect(page.locator('#interaction-label')).toContainText(
      'PICK UP GEORGE'
    );
    await page.keyboard.press('KeyE');
    await expect
      .poll(async () => (await state(page)).george.status)
      .toBe('carrying');
    await expect
      .poll(async () => (await state(page)).george.carriedVisible)
      .toBe(true);
    await expectCarryingGeorge(page);
    for (const key of ['Digit2', 'KeyF', 'KeyF']) {
      await page.keyboard.press(key);
      await expectCarryingGeorge(page);
    }
    await expect(page.locator('#mission-objective')).toContainText(
      'Kage Irezumi'
    );
    await expect(page.locator('#minimap-route-phase')).toHaveText(
      'BRING GEORGE HOME'
    );
    await expect(page.locator('#minimap-route-distance')).toContainText('m');
    await page.reload();
    await enter(page);
    await expect
      .poll(async () => (await state(page)).george.carriedVisible)
      .toBe(true);
    await page.keyboard.press('KeyF');
    await expectCarryingGeorge(page);
    // Safe recovery makes the cat findable again, including after a flatline.
    await page.evaluate(() => (window as any).veilrunTest.damagePlayer(200));
    await expect
      .poll(async () => (await state(page)).george.carriedVisible)
      .toBe(false);
    await page.keyboard.press('KeyR');
    await expect
      .poll(async () => (await state(page)).george.status)
      .toBe('wandering');
    await expect.poll(async () => (await state(page)).paused).toBe(false);
    await place(page, { x: -229, z: -247, y: 1.8 });
    await expect(page.locator('#interaction-label')).toContainText(
      'PICK UP GEORGE'
    );
    await page.keyboard.press('KeyE');
    await expect
      .poll(async () => (await state(page)).george.status)
      .toBe('carrying');
    await walk(page, { x: -229, z: -218 });
    await walk(page, { x: f.george.shop.frontX, z: f.george.shop.frontZ });
    await expect(page.locator('#interaction-label')).toContainText(
      'ENTER KAGE IREZUMI'
    );
    await info.attach('kage-entrance-and-carried-george', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await state(page)).interior).toBe('tattoo');
    await walk(page, { x: 0, z: 6 });
    await page.evaluate(() =>
      (window as any).veilrunTest.lookAt({ x: 0, z: 4, y: 1.5 })
    );
    await expect(page.locator('#interaction-label')).toContainText(
      'TALK TO REN'
    );
    await expect(page.locator('#minimap-route-next')).toContainText('REN');
    await info.attach('ren-at-kage-irezumi', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    const savedBefore = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('veilrun-save-v2')!)
    );
    await page.keyboard.press('KeyE');
    await expect(page.locator('#modal-action')).toContainText('$1,000');
    await page.locator('#modal-action').click();
    await expect
      .poll(async () => (await state(page)).george.status)
      .toBe('home');
    await expect
      .poll(async () => (await state(page)).george.homeVisible)
      .toBe(true);
    const savedAfter = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('veilrun-save-v2')!)
    );
    expect(savedAfter.credits - savedBefore.credits).toBe(1000);
    await page.keyboard.press('KeyE');
    await expect(page.locator('#modal-action')).toHaveText('SEE YOU AROUND');
    await page.locator('#modal-action').click();
    expect(
      (
        await page.evaluate(() =>
          JSON.parse(localStorage.getItem('veilrun-save-v2')!)
        )
      ).credits
    ).toBe(savedAfter.credits);
    await page.reload();
    await enter(page);
    expect((await state(page)).george.status).toBe('home');
    await place(page, {
      x: f.george.shop.frontX,
      z: f.george.shop.frontZ,
      y: 1.8,
    });
    await page.keyboard.press('KeyE');
    await expect
      .poll(async () => (await state(page)).george.homeVisible)
      .toBe(true);
    await walk(page, { x: 0, z: 6 });
    await page.evaluate(() =>
      (window as any).veilrunTest.lookAt({ x: 4.8, z: 3, y: 0.6 })
    );
    await info.attach('george-home', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    expect(errors).toEqual([]);
    expect((await state(page)).worldAudit.inaccessibleDoors).toBe(0);
  });
