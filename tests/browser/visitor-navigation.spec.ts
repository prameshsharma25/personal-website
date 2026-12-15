import { test, expect } from '@playwright/test';

test('mobile menu is compact, keyboard accessible, and closes after navigation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main Navigation' });
  const menu = nav.locator('summary');
  expect((await nav.boundingBox()).height).toBeLessThan(100);
  await expect(
    nav.getByRole('link', { name: 'Resources', exact: true })
  ).toBeHidden();
  await menu.focus();
  await menu.press('Enter');
  await expect(
    nav.getByRole('link', { name: 'Resources', exact: true })
  ).toBeVisible();
  await menu.press('Escape');
  await expect(menu).toBeFocused();
  await expect(nav.locator('details')).not.toHaveAttribute('open', '');
  await menu.click();
  await nav.getByRole('link', { name: 'Resources', exact: true }).click();
  await expect(page).toHaveURL(/\/resources$/);
  await expect(nav.locator('details')).not.toHaveAttribute('open', '');
  await menu.click();
  await expect(
    nav.getByRole('link', { name: 'Resources', exact: true })
  ).toHaveAttribute('aria-current', 'page');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);
});

test('mobile navigation remains available without JavaScript', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 844 },
  });
  const page = await context.newPage();
  await page.goto(`${baseURL}/`);
  const nav = page.getByRole('navigation', { name: 'Main Navigation' });
  await nav.locator('summary').click();
  await nav.getByRole('link', { name: 'Resources', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Biology, One Idea At A Time.'
  );
  await context.close();
});

test('Posts starts with videos and keeps filters, keyboard tabs, and browser history usable', async ({
  page,
}) => {
  let analyticsRequests = 0;
  await page.route('**/api/youtube*', (route) => {
    if (new URL(route.request().url()).searchParams.has('video'))
      analyticsRequests++;
    return route.fulfill({
      json: { status: 'unavailable', checkedAt: null, videos: [] },
    });
  });
  await page.goto('/posts');
  const essays = page.getByRole('tab', { name: 'Essays', exact: true });
  const videos = page.getByRole('tab', { name: 'Videos', exact: true });
  await expect(page.getByRole('tab').first()).toHaveText('Videos');
  await expect(videos).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Life Around The Lab.' })).toBeVisible();
  await videos.focus();
  await videos.press('End');
  await expect(essays).toBeFocused();
  await expect(
    page.getByRole('heading', { name: 'Substack Essays' })
  ).toBeVisible();
  await page.getByLabel('Search Essays').fill('NASA');
  await essays.focus();
  await essays.press('Home');
  await expect(videos).toBeFocused();
  await expect.poll(() => new URL(page.url()).searchParams.get('format')).toBe('videos');
  await expect(page.getByLabel('Search Essays')).toBeHidden();
  await videos.press('ArrowRight');
  await expect(essays).toBeFocused();
  await expect(essays).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Search Essays')).toHaveValue('NASA');
  await page.goBack();
  await expect(videos).toHaveAttribute('aria-selected', 'true');
  await page.reload();
  await expect(videos).toHaveAttribute('aria-selected', 'true');
  await page.goto('/posts#essays');
  await expect(essays).toHaveAttribute('aria-selected', 'true');
  expect(analyticsRequests).toBe(0);
});

test('Posts exposes videos and essay links without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${baseURL}/posts`);
  const mainBox = await page.locator('main').boundingBox();
  const introBox = await page.locator('main > header').boundingBox();
  expect(Math.abs(introBox!.y - mainBox!.y)).toBeLessThanOrEqual(1);
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'Life Around The Lab.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Substack Essays' })).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Explore Posts' })).toBeHidden();
  const essay = page.locator('#essays article a').first();
  await expect(essay).toBeVisible();
  await essay.click();
  await expect(page).toHaveURL(/\/posts\/[^/]+$/);
  await context.close();
});

for (const [slug, topic, name] of [
  ['amino-acids', 1, 'Different side chains'],
  ['protein-folding', 2, 'Hydrogen bonds'],
  ['fold-switching', 3, 'Compare both'],
] as const) {
  test(`${slug} resumes its selected topic from the lessons hub`, async ({
    page,
  }) => {
    await page.goto(`/resources/biology/${slug}`);
    const button = page.locator('#lesson > ol button').nth(topic);
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/resources');
    const resume = page.getByRole('complementary', {
      name: 'Continue learning',
    });
    await expect(resume).toContainText(name);
    await resume.getByRole('link', { name: 'Resume Lesson' }).click();
    await expect(page).toHaveURL(
      new RegExp(`/resources/biology/${slug}#lesson$`)
    );
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  });
}

test('blocked or corrupt storage does not prevent using a lesson', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage blocked');
      },
    });
  });
  await page.goto('/resources');
  await expect(
    page.getByRole('complementary', { name: 'Continue learning' })
  ).toHaveCount(0);
  await page.goto('/resources/biology/protein-folding');
  const button = page.locator('#lesson > ol button').nth(2);
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('homepage points to biology and mentorship shows the agreed offer', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('link', { name: 'Explore Biology Lessons' })
  ).toHaveAttribute('href', '/resources');
  await expect(
    page.getByRole('link', { name: 'Explore How One Protein Has Two Shapes' })
  ).toHaveAttribute('href', '/resources/biology/fold-switching');
  await page.goto('/mentorship');
  await expect(page.locator('#book')).toContainText(
    '30 Minutes · Free For Now'
  );
  await expect(page.locator('#book')).toContainText('a concrete next step');
});
