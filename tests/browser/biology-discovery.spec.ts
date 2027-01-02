import { test, expect } from '@playwright/test';

const lessons = ['amino-acids', 'protein-folding', 'fold-switching'];
const origin = 'https://prameshsharma.com';

test.describe('Biology lesson discovery', () => {
  test.use({ javaScriptEnabled: false });

  for (const slug of lessons) {
    test(`${slug}: old links redirect to an indexable Resources lesson`, async ({
      page,
      request,
    }) => {
      const path = `/resources/biology/${slug}`;
      const redirect = await request.get(`/biology/${slug}?ref=shared`, {
        maxRedirects: 0,
      });
      expect(redirect.status()).toBe(308);
      expect(redirect.headers().location).toBe(`${path}?ref=shared`);

      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      expect(response?.headers()['x-robots-tag'] ?? '').not.toMatch(/noindex/i);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        'content',
        'index, follow, max-image-preview:large'
      );
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        `${origin}${path}`
      );
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
        'content',
        `${origin}${path}`
      );
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(
        page.getByRole('navigation', { name: 'Main Navigation' })
          .getByRole('link', { name: 'Resources', exact: true })
      ).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('a[href^="/biology/"]')).toHaveCount(0);

      const schema = JSON.parse(
        (await page.locator('script[type="application/ld+json"]').textContent())!
      );
      const breadcrumbs = schema['@graph'].find(
        (item: { '@type': string }) => item['@type'] === 'BreadcrumbList'
      );
      expect(breadcrumbs.itemListElement.at(-1).item).toBe(`${origin}${path}`);
    });
  }

  test('Resources exposes all four lessons without the topic navigation row', async ({
    page,
  }) => {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/resources');
      await expect(
        page.getByRole('navigation', {
          name: 'Choose A Biology Lesson',
        })
      ).toHaveCount(0);
      for (const slug of [...lessons, 'protein-structure']) {
        await expect(
          page.locator(`main a[href="/resources/biology/${slug}"]`)
        ).toBeVisible();
      }
    }
  });

  test('the sitemap and Resources hub expose only the canonical lesson URLs', async ({
    request,
    page,
  }) => {
    const response = await request.get('/sitemap.xml');
    expect(response.status()).toBe(200);
    const xml = await response.text();
    await page.goto('/resources');
    for (const slug of lessons) {
      const path = `/resources/biology/${slug}`;
      expect(xml).toContain(`<loc>${origin}${path}</loc>`);
      expect(xml).not.toContain(`<loc>${origin}/biology/${slug}</loc>`);
      await expect(page.locator(`main a[href="${path}"]`)).toBeVisible();
    }
    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toContain(`Sitemap: ${origin}/sitemap.xml`);
  });
});
