import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
test.setTimeout(150000);

test('Kabuki residents walk to shops and dwell while nearby simulation stays within its budget', async ({ page }) => {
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
  await page.waitForFunction(() => {
    const activity = (window as any).neonDistrictDiagnostics().cityActivity;
    return activity.pedestrians.some((person: any) => person.route === 'kabuki-lantern-court' && ['TEA', 'FOOD', 'REPAIR', 'MEET', 'COURTYARD', 'LISTEN'].includes(person.state) && !person.moving);
  }, undefined, { timeout: 40000 });
  const diagnostics = await page.evaluate(() => (window as any).neonDistrictDiagnostics());
  expect(diagnostics.cityActivity.routes).toContain('kabuki-lantern-court');
  expect(diagnostics.cityActivity.visits).toBeGreaterThan(0);
  expect(diagnostics.activeCrowd).toBeLessThanOrEqual(diagnostics.crowdBudget);
  expect(Object.keys(diagnostics.cityActivity.roles).sort()).toEqual(['courier', 'resident', 'shopkeeper', 'visitor', 'worker']);
  expect(errors).toEqual([]);
});
