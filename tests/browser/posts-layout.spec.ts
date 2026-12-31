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

    const main = page.locator('main');
    const intro = main.locator(':scope > header');
    const mainBox = await main.boundingBox();
    const introBox = await intro.boundingBox();
    expect(Math.abs(introBox!.y - mainBox!.y)).toBeLessThanOrEqual(1);
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();

    const goals = page.getByRole('complementary', {
      name: 'Yearly Goals',
      exact: true,
    });
    const invitation = page.getByRole('complementary', {
      name: 'Substack Newsletter',
    });
    await expect(
      page.getByRole('complementary', { name: 'Follow On Substack' })
    ).toHaveCount(0);
    const note = goals.locator('#yearly-goals-note');
    if (width >= 1200) {
      const goalsBox = await goals.boundingBox();
      expect(introBox!.x + introBox!.width).toBeLessThanOrEqual(goalsBox!.x);
    }
    const showNextYear = goals.getByRole('button', {
      name: 'Show 2027 goals note',
    });
    const dismiss = goals.getByRole('button', {
      name: 'Peel the 2027 note up and right to hide it',
    });
    const nextYear = goals.locator('#yearly-goals-2027');
    await expect(note).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Visit My YouTube Channel' })
    ).toHaveAttribute('href', 'https://www.youtube.com/@prameshsharma2343');
    const tabs = page.getByRole('tablist', { name: 'Explore Posts' });
    const tabBox = await tabs.boundingBox();
    for (const card of [
      goals,
      invitation,
      page.getByRole('heading', { name: 'Check Out My YouTube' }).locator('..'),
    ]) {
      const box = await card.boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(tabBox!.y);
    }
    const youtube = await page
      .getByRole('heading', { name: 'Check Out My YouTube' })
      .locator('..')
      .boundingBox();
    const substack = await invitation.boundingBox();
    expect(substack!.y).toBeGreaterThanOrEqual(youtube!.y + youtube!.height);

    await expectSeparate(note, invitation);
    await expect(nextYear).toHaveAttribute('aria-hidden', 'false');
    await dismiss.click();
    await expect(nextYear).toHaveAttribute('aria-hidden', 'true');
    await showNextYear.click();
    await expect(dismiss).toBeFocused();
    await expect(nextYear).toHaveAttribute('aria-hidden', 'false');
    await expectSeparate(nextYear, invitation);
    await dismiss.click();
    await expect(showNextYear).toBeFocused();
    await expect(nextYear).toHaveAttribute('aria-hidden', 'true');
    await expectSeparate(note, invitation);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width + 1);
  });
}
