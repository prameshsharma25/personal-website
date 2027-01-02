import { test, expect } from '@playwright/test';
test.setTimeout(120000);
test('recovery cancels an ascending lift, an active grapple and a damaging fall', async ({
  page,
}) => {
  const state = () =>
    page.evaluate(() => (window as any).neonDistrictDiagnostics());
  const place = (p: any) =>
    page.evaluate((p) => (window as any).veilrunTest.teleport(p), p);
  await page.addInitScript(() =>
    localStorage.setItem(
      'neon-district-settings-v1',
      JSON.stringify({ quality: 'PERFORMANCE', audio: false })
    )
  );
  await page.goto('/games/neon-district/index.html?diagnostics=1&test=1');
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await expect.poll(async () => (await state()).paused).toBe(false);
  const route = await page.evaluate(
    () => (window as any).veilrunTest.fixtures().firstShift
  );
  await place({ ...route.lift, y: 1.8 });
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state()).lift.active).toBe(true);
  await expect.poll(async () => (await state()).position.y).toBeGreaterThan(5);
  await page.keyboard.press('KeyR');
  expect((await state()).lift.active).toBe(false);
  expect((await state()).position.y).toBeCloseTo(1.8);
  const recovered = (await state()).position;
  await page.waitForTimeout(500);
  expect((await state()).position).toEqual(recovered);
  await place({ ...route.grappleStart, y: 1.8 });
  const first = route.grappleLandings[0];
  await page.evaluate((p) => (window as any).veilrunTest.lookAt(p), {
    ...first,
    y: first.y + 4.6,
  });
  await page.keyboard.press('KeyF');
  await expect.poll(async () => (await state()).grapple.active).toBe(true);
  await page.keyboard.press('KeyR');
  expect((await state()).grapple.active).toBe(false);
  await place({ x: 66, z: 66, y: 30 });
  await expect
    .poll(async () => (await state()).health, { timeout: 15000 })
    .toBeLessThan(100);
  await page.keyboard.press('KeyR');
  const final = await state();
  expect(final.health).toBe(100);
  expect(final.interior).toBe(null);
  expect(final.metroRiding).toBe(false);
  expect(final.grapple.active).toBe(false);
  expect(final.lift.active).toBe(false);
  expect(final.position.y).toBeCloseTo(1.8);
});
