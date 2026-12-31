import { test, expect } from '@playwright/test';

const slugs = ['how-i-found-an-nih-postbac-lab', 'cold-emailing', 'early-career-programs', 'phd-toolkit', 'college-essay'];

test('standalone guides redirect to Mentorship and appear once in discovery metadata', async ({ page, request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const feed = await (await request.get('/feed.xml')).text();
  for (const slug of slugs) {
    const old = `/resources/${slug}`;
    const path = `/mentorship/${slug}`;
    const url = `https://prameshsharma.com${path}`;
    const redirect = await request.get(`${old}?ref=shared`, { maxRedirects: 0 });
    expect(redirect.status()).toBe(308);
    expect(redirect.headers().location).toBe(`${path}?ref=shared`);
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', url);
    await expect(page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('link', { name: 'Mentorship', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Mentorship' })).toHaveAttribute('href', '/mentorship#guides');
    expect(sitemap.split(`<loc>${url}</loc>`)).toHaveLength(2);
    expect(sitemap).not.toContain(`https://prameshsharma.com${old}`);
    expect(feed).toContain(`<link>${url}</link>`);
    expect(feed).not.toContain(`https://prameshsharma.com${old}`);
  }
  expect(sitemap).toContain('/posts/nasa-internship-guide');
  const oldPost = await request.get('/posts/how-i-found-an-nih-postbac-lab', { maxRedirects: 0 });
  expect(oldPost.status()).toBe(308);
  expect(oldPost.headers().location).toBe('/mentorship/how-i-found-an-nih-postbac-lab');
  expect(sitemap).not.toContain('/posts/how-i-found-an-nih-postbac-lab');
});

test('Posts lists essays and Mentorship lists guides without duplicate cards', async ({ page }) => {
  await page.goto('/posts#essays');
  await expect(page.locator('a[href="/posts/nasa-internship-guide"]').first()).toBeVisible();
  await expect(page.locator('a[href*="how-i-found-an-nih-postbac-lab"]')).toHaveCount(0);
  await page.goto('/mentorship');
  const guides = page.getByRole('region', { name: 'Start With A Guide' });
  const carousel = guides.getByRole('group', { name: 'Research guides' });
  await expect(carousel.getByRole('link')).toHaveCount(5);
  await expect(guides.getByRole('button', { name: 'Choose a guide' })).toContainText('01');
  await expect(guides.locator('a[href^="/posts/"]')).toHaveCount(0);
  for (const slug of slugs) await expect(guides.locator(`a[href="/mentorship/${slug}"]`)).toHaveCount(1);
  await page.getByRole('link', { name: 'Browse Free Guides' }).click();
  await expect(page).toHaveURL(/\/mentorship#guides$/);
  await page.goto('/resources');
  await expect(page.getByRole('region', { name: 'Start With A Guide' })).toHaveCount(0);
});

test('cold-email guide highlights one-liners and omits fictional email samples', async ({
  page,
}) => {
  await page.goto('/mentorship/cold-emailing');
  await expect(page.locator('h1')).toHaveText(
    'Cold Email Templates for Research, Mentorship & Internships'
  );
  await expect(page).toHaveTitle(
    /Cold Email Templates for Research, Mentorship & Internships/
  );

  const oneLiners = page.getByRole('heading', {
    level: 2,
    name: 'Effective Cold Email One-Liners',
  });
  const jumpLink = page.getByRole('link', { name: 'One-liners', exact: true });
  await expect(oneLiners).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'Illustrative research internship email',
    })
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', {
      name: 'Illustrative professor outreach email',
    })
  ).toHaveCount(0);
  await expect(jumpLink).toHaveAttribute(
    'href',
    '#effective-cold-email-one-liners'
  );
  const headings = await page.locator('article h2').allTextContents();
  expect(headings.indexOf('Effective Cold Email One-Liners')).toBeGreaterThan(
    -1
  );
  expect(
    headings.indexOf('Effective Cold Email One-Liners')
  ).toBeLessThan(
    headings.indexOf('Cold email to a professor for a research opportunity')
  );

  await jumpLink.click();
  await expect(page).toHaveURL(/#effective-cold-email-one-liners$/);
});

test('Mentorship guide cards and the moved NIH article fit desktop and mobile', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/mentorship#guides');
    const guides = page.getByRole('region', { name: 'Start With A Guide' });
    await expect(guides).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await guides.screenshot({ path: `.local/mentorship-guides-${width}.png` });
    await guides.locator('a[href="/mentorship/how-i-found-an-nih-postbac-lab"]').click();
    await expect(page.locator('h1')).toContainText('How I Found an NIH');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.getByRole('link', { name: 'Get The Lab-Search Tracker' })).toBeVisible();
  }
});
