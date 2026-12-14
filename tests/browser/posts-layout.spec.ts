import { test, expect, type Locator } from '@playwright/test';

async function expectSeparate(first: Locator, second: Locator) {
  const a = await first.boundingBox();
  const b = await second.boundingBox();
  expect(a).not.toBeNull();
  expect(b).not.toBeNull();
  const overlaps =
    a &&
    b &&
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y;
  expect(overlaps, 'Goals and Substack cards must not overlap').toBe(false);
}

for (const width of [320, 390, 1199, 1200, 1440, 1920]) {
  test(`Posts keeps goals and Substack separate at ${width}px`, async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const origin = new URL(baseURL!).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort()
    );
    await page.goto('/posts', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.fonts.ready);

    const goals = page.getByRole('complementary', {
      name: '2026 Goals',
      exact: true,
    });
    const invitation = page.getByRole('complementary', {
      name: 'Substack Newsletter',
    });
    await expect(page.getByRole('complementary', { name: 'Follow On Substack' })).toHaveCount(0);
    const note = goals.locator('#yearly-goals-note');
    const restore = goals.getByRole('button', { name: 'My 2026 Goals' });
    const dismiss = goals.getByRole('button', { name: 'Hide Goals Note' });
    const expectInvitationBelowResearch = async () => {
      const research = await page.getByRole('heading', { name: 'Finding Your Way Into Research?' }).locator('..').boundingBox();
      const card = await invitation.boundingBox();
      expect(card!.y).toBeGreaterThanOrEqual(research!.y + research!.height);
    };

    await expectSeparate(note, invitation);
    await expectInvitationBelowResearch();
    await dismiss.click();
    await expect(restore).toBeFocused();
    await expectSeparate(restore, invitation);
    await expectInvitationBelowResearch();
    await restore.click();
    await expect(dismiss).toBeFocused();
    await expectSeparate(note, invitation);
    await expectInvitationBelowResearch();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width + 1);
  });
}
