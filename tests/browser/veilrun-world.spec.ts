import { test, expect, type Page } from '@playwright/test';
import { walkWithKeys } from './veilrun-walking';

const runtime = '/games/neon-district/index.html?diagnostics=1&test=1';
const state = (page: Page) =>
  page.evaluate(() => (window as any).neonDistrictDiagnostics());
const fixtures = (page: Page) =>
  page.evaluate(() => (window as any).veilrunTest.fixtures());
async function resume(page: Page) {
  // Wait for automatic capture before using the browser's manual recovery path.
  // Rapid fixture-based deliveries can trigger Chrome's recapture cooldown.
  await page
    .waitForFunction(
      () => !(window as any).neonDistrictDiagnostics().paused,
      undefined,
      { timeout: 1200 }
    )
    .catch(() => {});
  if ((await state(page)).paused) {
    await page
      .locator('#pause-hint')
      .click({ timeout: 3000 })
      .catch(async (error) => {
        if ((await state(page)).paused) throw error;
      });
  }
  await expect.poll(async () => (await state(page)).paused).toBe(false);
}
async function enter(page: Page) {
  await page.goto(runtime);
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await expect.poll(async () => (await state(page)).paused).toBe(false);
}
test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
test.setTimeout(120000);

test('first courier contract can be accepted, walked, delivered and saved with normal controls', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  const before = await state(page);
  await page.keyboard.press('KeyE');
  await expect(page.locator('#game-modal')).toBeVisible();
  await page.locator('#modal-action').click();
  await resume(page);
  await page.keyboard.press('KeyE');
  await expect
    .poll(async () => (await state(page)).courier.status)
    .toBe('delivery');
  // Stop at the actual handover instead of releasing W after passing a line;
  // a delayed protocol response can otherwise carry the courier out of range.
  const handover = (await fixtures(page)).handover;
  await walkWithKeys(page, handover, { timeout: 45000 });
  expect((await state(page)).position.z).toBeLessThan(-36);
  await page.keyboard.press('KeyE');
  await expect(page.locator('#modal-title')).toContainText('PACKAGE RECEIVED');
  const delivered = await state(page);
  expect(delivered.credits).toBeGreaterThan(before.credits);
  expect(delivered.courier.completed).toBe(before.courier.completed + 1);
  await page.reload();
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  expect((await state(page)).credits).toBe(delivered.credits);
  expect((await state(page)).courier.completed).toBe(
    delivered.courier.completed
  );
  expect(errors).toEqual([]);
});

test('Blender architecture loads on WebGPU and a fresh session retains the same city', async ({
  page,
}) => {
  // This scenario includes repeated loads or a full set of native interactions.
  test.setTimeout(240000);
  await enter(page);
  const first = await state(page);
  expect(first.architecture.buildings).toBeGreaterThan(150);
  expect(new Set(first.architecture.districts).size).toBe(8);
  expect(first.architecture.loadedModels).toBeGreaterThanOrEqual(72);
  expect(first.architecture.fallback).toBe(false);
  const world = await fixtures(page);
  await page.reload();
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  const restored = await fixtures(page);
  expect(restored.doors).toEqual(world.doors);
  expect(restored.collisionBoxes).toEqual(world.collisionBoxes);
});

test('interiors contain solid walls and respawn exits an active metro ride cleanly', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await page.evaluate(() =>
    (window as any).veilrunTest.enterInterior('apartment')
  );
  expect((await state(page)).interior).toBe('apartment');
  expect(
    await page.evaluate(() =>
      (window as any).veilrunTest.collisionAt(500, 500, 0)
    )
  ).toBe(true);
  await page.keyboard.press('KeyR');
  expect((await state(page)).interior).toBe(null);
  await page.evaluate(() => {
    (window as any).veilrunTest.enterMetro(0);
    (window as any).veilrunTest.boardMetro(1);
  });
  await expect.poll(async () => (await state(page)).metroRiding).toBe(true);
  await page.keyboard.press('KeyR');
  await expect.poll(async () => (await state(page)).metroRiding).toBe(false);
  const recovered = await state(page);
  expect(recovered.interior).toBe(null);
  await page.waitForTimeout(700);
  expect((await state(page)).position.x).toBeCloseTo(recovered.position.x);
  expect((await state(page)).position.z).toBeCloseTo(recovered.position.z);
  expect(errors).toEqual([]);
});

test('normal runtime never exposes world manipulation hooks', async ({
  page,
}) => {
  await page.goto('/games/neon-district/index.html');
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  expect(await page.evaluate(() => typeof (window as any).veilrunTest)).toBe(
    'undefined'
  );
});

test('missing architecture models produce a recoverable loader error', async ({
  page,
}) => {
  await page.route('**/assets/models/*.glb', (route) => route.abort());
  await page.goto(runtime);
  await expect(page.getByRole('alert')).toContainText(
    'THE CITY COULD NOT START'
  );
  await expect(page.getByRole('button', { name: 'TRY AGAIN' })).toBeVisible();
});

test('all six contracts accept, collect and pay through real interaction handlers', async ({
  page,
}) => {
  // This scenario includes repeated loads or a full set of native interactions.
  test.setTimeout(240000);
  await enter(page);
  const world = await fixtures(page);
  const start = await state(page);
  for (const contract of world.contracts) {
    await page.evaluate(
      (position) => (window as any).veilrunTest.teleport(position),
      { x: 66, y: 1.8, z: 66 }
    );
    await resume(page);
    await page.keyboard.press('KeyE');
    await expect(page.locator('#modal-title')).toHaveText(contract.title);
    await page.locator('#modal-action').click();
    await resume(page);
    await page.keyboard.press('KeyE');
    await expect
      .poll(async () => (await state(page)).courier.status)
      .toBe('delivery');
    await page.evaluate(
      (position) => (window as any).veilrunTest.teleport(position),
      { x: contract.destination.frontX, y: 1.8, z: contract.destination.frontZ }
    );
    await page.keyboard.press('KeyE');
    await expect(page.locator('#modal-title')).toHaveText('PACKAGE RECEIVED');
    await page.locator('#modal-action').click();
  }
  const end = await state(page);
  expect(end.courier.completed).toBe(start.courier.completed + 6);
  expect(end.credits).toBeGreaterThan(start.credits + 3000);
});

test('vehicle services, underground recovery, and incident broadcasts stay consistent', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  const pos = await page.evaluate(() =>
    (window as any).veilrunTest.placeServiceVehicle(0)
  );
  await page.evaluate(
    (p) => (window as any).veilrunTest.teleport({ ...p, y: 1.8 }),
    pos
  );
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).inVehicle).toBe(true);
  await page.keyboard.press('KeyC');
  expect((await state(page)).vehicle.camera).toBe('CHASE');
  await expect
    .poll(async () => (await state(page)).vehicle.avatarVisible)
    .toBe(true);
  const credits = (await state(page)).credits;
  await page.keyboard.press('KeyE');
  expect((await state(page)).vehicle.health).toBe(100);
  expect((await state(page)).vehicle.fuel).toBe(100);
  expect((await state(page)).credits).toBeLessThan(credits);
  const before = (await state(page)).position;
  await page.keyboard.down('KeyW');
  try {
    await expect
      .poll(
        async () => {
          const after = (await state(page)).position;
          return Math.hypot(after.x - before.x, after.z - before.z);
        },
        { timeout: 15000 }
      )
      .toBeGreaterThan(0.1);
  } finally {
    await page.keyboard.up('KeyW');
  }
  await page.keyboard.press('KeyE');
  expect((await state(page)).inVehicle).toBe(false);
  await page.evaluate(() => (window as any).veilrunTest.enterUndercity(0));
  expect((await state(page)).interior).toBe('undercity');
  await page.keyboard.press('KeyR');
  expect((await state(page)).interior).toBe(null);
  await page.evaluate(() =>
    (window as any).veilrunTest.teleport({ x: 66, y: 1.8, z: 10 })
  );
  await expect
    .poll(() =>
      page.evaluate(() => (window as any).veilrunTest.stageIncident())
    )
    .toBe(true);
  const report = (await state(page)).broadcasts[0];
  expect(
    (await state(page)).events.some(
      (event: any) =>
        event.id === report.eventId && event.state === report.state
    )
  ).toBe(true);
  await expect
    .poll(
      async () =>
        (await state(page)).events.find(
          (event: any) => event.id === report.eventId
        )?.state,
      { timeout: 25000 }
    )
    .toBe('CLOSED');
  const final = await state(page);
  expect(
    final.broadcasts.find((item: any) => item.eventId === report.eventId).state
  ).toBe('CLOSED');
  expect(final.worldAudit).toEqual({
    inaccessibleDoors: 0,
    roadBuildingOverlaps: 0,
  });
  expect(errors).toEqual([]);
});
