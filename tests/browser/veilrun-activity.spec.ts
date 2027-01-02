import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
test.setTimeout(150000);

test('Kabuki residents walk to shops and dwell while nearby simulation stays within its budget', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('neon-district-settings-v1', JSON.stringify({ quality: 'PERFORMANCE', audio: false })));
  await page.goto('/games/neon-district/index.html?diagnostics=1&test=1');
  await expect(page.locator('#enter-button')).toBeVisible({ timeout: 90000 });
  await page.locator('#enter-button').click();
  await page.waitForFunction(() => !(window as any).neonDistrictDiagnostics().paused);
  await page.evaluate(() => (window as any).veilrunTest.teleport({ x: -264, z: -238, y: 1.8 }));
  await expect.poll(async () => page.evaluate(() => (window as any).neonDistrictDiagnostics().cityActivity?.routeVisitors || 0)).toBeGreaterThan(10);
  const initial = await page.evaluate(() => (window as any).neonDistrictDiagnostics().cityActivity.pedestrians);
  const observed = new Map(initial.map((person: any) => [person.id, person]));
  await expect.poll(async () => {
    const now = await page.evaluate(() => (window as any).neonDistrictDiagnostics().cityActivity.pedestrians);
    return now.filter((person: any) => {
      const before: any = observed.get(person.id);
      return before && person.route === 'kabuki-lantern-court' && Math.hypot(person.x - before.x, person.z - before.z) > .65;
    }).length;
  }, { timeout: 30000 }).toBeGreaterThan(3);
  const arrival = await page.waitForFunction(() => {
    const activity = (window as any).neonDistrictDiagnostics().cityActivity;
    if (activity.visits <= 0) return false;
    // Seeded shop pauses also have a purpose and moving=false before arrival.
    // Require the real destination radius and a completed arrival in this snapshot.
    const person = activity.pedestrians.find((person: any) => person.route === 'kabuki-lantern-court'
      && ['TEA', 'FOOD', 'REPAIR', 'LISTEN'].includes(person.state) && !person.moving
      && person.destinationPosition && Math.hypot(person.x - person.destinationPosition.x, person.z - person.destinationPosition.z) < .45);
    return person ? { visits: activity.visits, person, distance: Math.hypot(person.x - person.destinationPosition.x, person.z - person.destinationPosition.z) } : false;
  }, undefined, { timeout: 40000 });
  await testInfo.attach('kabuki-shop-arrival', { body: JSON.stringify(await arrival.jsonValue(), null, 2), contentType: 'application/json' });
  const diagnostics = await page.evaluate(() => (window as any).neonDistrictDiagnostics());
  expect(diagnostics.cityActivity.routes).toContain('kabuki-lantern-court');
  expect(diagnostics.cityActivity.visits).toBeGreaterThan(0);
  expect(diagnostics.activeCrowd).toBeLessThanOrEqual(diagnostics.crowdBudget);
  expect(Object.keys(diagnostics.cityActivity.roles).sort()).toEqual(['courier', 'resident', 'shopkeeper', 'visitor', 'worker']);
  expect(errors).toEqual([]);
});
