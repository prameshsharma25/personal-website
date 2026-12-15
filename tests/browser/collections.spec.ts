import { test, expect } from '@playwright/test';

test('essay search combines with category filters and resets cleanly', async ({
  page,
}) => {
  await page.goto('/posts#essays');
  await page
    .getByRole('button', { name: 'Research Careers', exact: true })
    .click();
  await page.getByLabel('Search Essays').fill('I interned at NASA');
  await expect(
    page.getByRole('heading', { name: /I interned at NASA/ })
  ).toBeVisible();
  await expect(page.locator('main article')).toHaveCount(1);
  await page.getByLabel('Search Essays').fill('unmatched-search-98765');
  await expect(
    page.getByRole('heading', { name: 'No Matching Essays' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Reset Filters' }).click();
  await expect(page.getByLabel('Search Essays')).toHaveValue('');
  await expect(
    page.getByRole('button', { name: 'All Posts', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: /doppelg/ })).toBeVisible();
});

test('Mentorship filters real guides and keeps product links available', async ({
  page,
}) => {
  await page.goto('/mentorship');
  const guides = page.getByRole('region', { name: 'Start With A Guide' });
  await guides.getByRole('button', { name: 'Write An Application' }).click();
  await expect(guides.getByRole('status')).toHaveText('2 Guides');
  await expect(
    guides.getByRole('link', { name: /Prepare For PhD Applications/ })
  ).toHaveAttribute('href', '/mentorship/phd-toolkit');
  await expect(
    guides.getByRole('link', { name: /How I Found My NIH Lab/ })
  ).toHaveCount(0);
  await guides.getByRole('button', { name: 'Find A Lab' }).click();
  await expect(guides.getByRole('status')).toHaveText('3 Guides');
  await guides.getByRole('button', { name: 'All Guides' }).click();
  await expect(guides.getByRole('status')).toHaveText('5 Guides');
  await expect(
    page.getByRole('link', { name: 'Get The Free Tracker' })
  ).toHaveAttribute('href', '/resources/lab-search-tracker');
  await expect(
    page.getByRole('link', { name: 'Preview The Bundle' })
  ).toHaveAttribute('href', '/resources/phd-essay-bundle');
});

test('Resources hosts biology lessons while guides and products return to Mentorship', async ({
  page,
}) => {
  await page.goto('/resources');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Biology, One Idea At A Time.'
  );
  await expect(
    page.getByRole('region', { name: 'Start With A Guide' })
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Tools You Can Use' })
  ).toHaveCount(0);
  await expect(
    page.locator('main a[href="/resources/phd-essay-bundle"]')
  ).toHaveCount(0);
  await expect(
    page.locator('main a[href="/resources/lab-search-tracker"]')
  ).toHaveCount(0);
  await page.getByRole('link', { name: 'Start The Visual Lesson' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'How do tiny building blocks shape a protein?'
  );
  await expect(
    page
      .getByRole('navigation', { name: 'Main Navigation' })
      .getByRole('link', { name: 'Resources', exact: true })
  ).toHaveAttribute('aria-current', 'page');
  await page
    .getByRole('navigation', { name: 'Lesson navigation' })
    .getByRole('link', { name: '← Biology Lessons' })
    .click();
  await expect(page).toHaveURL(/\/resources#biology$/);
  for (const path of [
    '/resources/lab-search-tracker',
    '/resources/phd-essay-bundle',
    '/mentorship/cold-emailing',
  ]) {
    await page.goto(path);
    const navigation = page.getByRole('navigation', {
      name: 'Main Navigation',
    });
    await expect(
      navigation.getByRole('link', { name: 'Mentorship', exact: true })
    ).toHaveAttribute('aria-current', 'page');
    await expect(
      navigation.getByRole('link', { name: 'Resources', exact: true })
    ).not.toHaveAttribute('aria-current', 'page');
    await page
      .getByRole('navigation', { name: 'Breadcrumb' })
      .getByRole('link', { name: 'Mentorship' })
      .click();
    await expect(page).toHaveURL(/\/mentorship#(downloads|guides)$/);
  }
});

test('book shelves, search, and descriptions work with keyboard controls', async ({
  page,
}) => {
  await page.goto('/books');
  const shelf = page.getByRole('group', { name: 'Filter Books By Status' });
  await shelf.getByRole('button', { name: 'Reading', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(
    shelf.getByRole('button', { name: 'Reading', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page
      .locator('main article')
      .getByRole('heading', { name: 'A City on Mars' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Snow Crash', exact: true })
  ).toHaveCount(0);
  await page.getByLabel('Search Books').fill('A City on Mars');
  await expect(page.locator('main article')).toHaveCount(1);
  await page.getByText('About This Book', { exact: false }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#bookshelf details')).toHaveAttribute('open', '');
  await expect(page.locator('#bookshelf details p')).toBeVisible();
  await page.getByLabel('Search Books').fill('unknown-book-98765');
  await expect(
    page.getByRole('heading', { name: 'No Matching Books' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Clear Search' }).click();
  await shelf.getByRole('button', { name: 'Completed', exact: true }).click();
  await page.getByLabel('Search Books').fill('Neal Stephenson');
  await expect(page.locator('main article')).toHaveCount(1);
  await expect(
    page.getByRole('heading', { name: 'Snow Crash', exact: true })
  ).toBeVisible();
});

test('contact form prevents repeat submission and preserves a failed draft', async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const payloads: unknown[] = [];
  await page.route('**/api/sendMessage', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: { available: true } });
      return;
    }
    payloads.push(route.request().postDataJSON());
    if (payloads.length === 1) {
      await gate;
      await route.fulfill({
        status: 503,
        json: { error: 'Preview delivery failed.' },
      });
    } else
      await route.fulfill({ json: { success: 'Message sent successfully!' } });
  });
  await page.goto('/contact');
  await page.getByLabel('Name', { exact: true }).fill('Preview Visitor');
  await page
    .getByLabel('Email', { exact: true })
    .fill('preview@example.invalid');
  await page
    .getByLabel('Message', { exact: true })
    .fill('Checking the local form preview.');
  await page.getByRole('button', { name: 'Send Message' }).click();
  try {
    await expect(page.getByRole('button', { name: 'Sending…' })).toBeDisabled();
    await expect(page.getByLabel('Message', { exact: true })).toBeDisabled();
  } finally {
    release();
  }
  await expect(page.locator('main').getByRole('alert')).toHaveText(
    'Preview delivery failed.'
  );
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue(
    'Checking the local form preview.'
  );
  const fallback = new URL(
    (await page
      .getByRole('link', { name: 'Email Me Directly' })
      .getAttribute('href'))!
  );
  expect(fallback.pathname).toBe('prameshsharma25@gmail.com');
  expect(fallback.searchParams.get('body')).toContain(
    'Checking the local form preview.'
  );
  expect(fallback.searchParams.get('body')).toContain(
    'preview@example.invalid'
  );
  await page.getByRole('button', { name: 'Send Message' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Message sent successfully!'
  );
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue('');
  expect(payloads).toEqual(
    Array(2).fill({
      name: 'Preview Visitor',
      email: 'preview@example.invalid',
      message: 'Checking the local form preview.',
    })
  );
});

test('every navigation tab remains readable on small screens with reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/');
  for (const name of [
    'About',
    'Posts',
    'Resources',
    'Mentorship',
    'Books',
    'Contact',
    'Home',
  ]) {
    const nav = page.getByRole('navigation', { name: 'Main Navigation' });
    await nav.locator('summary').click();
    const link = page
      .getByRole('navigation', { name: 'Main Navigation' })
      .getByRole('link', { name, exact: true });
    await link.click();
    await expect(nav.locator('details').getByRole('link', { name, exact: true, includeHidden: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('main h1')).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(321);
    expect(
      await page.evaluate(
        () =>
          document
            .getAnimations()
            .filter((animation) => animation.playState === 'running').length
      )
    ).toBe(0);
  }
});
