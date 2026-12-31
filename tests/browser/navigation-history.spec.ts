import { test, expect, type Page } from '@playwright/test';

async function useMenu(page: Page, name: string) {
  const nav = page.getByRole('navigation', { name: 'Main Navigation' });
  const menu = nav.locator('summary');
  if (await menu.isVisible()) await menu.click();
  await nav.getByRole('link', { name, exact: true }).click();
}

for (const width of [1440, 390]) {
  test(`essay Back and Forward restore the list, filters, and position at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/posts');
    await page.getByRole('tab', { name: 'Essays', exact: true }).click();
    await page
      .getByRole('button', { name: 'Research Careers', exact: true })
      .click();
    await page.getByLabel('Search Essays').fill('NASA');
    await expect
      .poll(() => new URL(page.url()).searchParams.get('q'))
      .toBe('NASA');
    await expect
      .poll(() => new URL(page.url()).searchParams.get('format'))
      .toBe('essays');
    const essay = page.locator('#essays article a').first();
    await essay.scrollIntoViewIfNeeded();
    const href = await essay.getAttribute('href');
    await essay.evaluate((link) =>
      link.addEventListener(
        'click',
        () => {
          sessionStorage.setItem('navigation-test-scroll', String(scrollY));
        },
        { once: true }
      )
    );
    await essay.click();
    const position = await page.evaluate(() =>
      Number(sessionStorage.getItem('navigation-test-scroll'))
    );
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await page.goBack();
    await expect(
      page.getByRole('tab', { name: 'Essays', exact: true })
    ).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByLabel('Search Essays')).toHaveValue('NASA');
    await expect(
      page.getByRole('button', { name: 'Research Careers', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(essay).toBeInViewport();
    await expect
      .poll(() => page.evaluate(() => scrollY))
      .toBeGreaterThan(position - 100);
    await expect
      .poll(() => page.evaluate(() => scrollY))
      .toBeLessThan(position + 100);
    await page.goForward();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator('main article h1')).toContainText('NASA');
    await page.goBack();
    await page.reload();
    await expect(page.getByLabel('Search Essays')).toHaveValue('NASA');
    await expect(
      page.getByRole('tab', { name: 'Essays', exact: true })
    ).toHaveAttribute('aria-selected', 'true');
  });

  test(`main navigation and browser history work across every section at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const destinations = [
      ['About', '/experience'],
      ['Posts', '/posts'],
      ['Resources', '/resources'],
      ['Mentorship', '/mentorship'],
      ['Tools', '/tools'],
      ['Books', '/books'],
      ['Contact', '/contact'],
      ['Home', '/'],
    ];
    for (const [label, path] of destinations) {
      const previous = page.url();
      const previousHeading = await page.locator('main h1').innerText();
      await useMenu(page, label);
      await expect.poll(() => new URL(page.url()).pathname).toBe(path);
      await expect(page.locator('main h1')).not.toHaveText(previousHeading);
      const nav = page.getByRole('navigation', { name: 'Main Navigation' });
      await expect(nav.locator('details')).not.toHaveAttribute('open', '');
      const heading = await page.locator('main h1').innerText();
      await page.goBack();
      await expect(page).toHaveURL(previous);
      await expect(page.locator('main h1')).toHaveText(previousHeading);
      await page.goForward();
      await expect.poll(() => new URL(page.url()).pathname).toBe(path);
      await expect(page.locator('main h1')).toHaveText(heading);
    }
  });
}

test('article breadcrumbs and Read More Essays return to Essays', async ({
  page,
}) => {
  for (const link of ['breadcrumb', 'read-more']) {
    await page.goto('/posts/nasa-internship-guide');
    if (link === 'breadcrumb')
      await page
        .getByRole('navigation', { name: 'Breadcrumb' })
        .getByRole('link', { name: 'Posts', exact: true })
        .click();
    else await page.getByRole('link', { name: '← Read More Essays' }).click();
    await expect(page).toHaveURL(/\/posts#essays$/);
    await expect(
      page.getByRole('tab', { name: 'Essays', exact: true })
    ).toHaveAttribute('aria-selected', 'true');
    await expect(
      page.getByRole('heading', { name: 'Substack Essays' })
    ).toBeInViewport();
    await page.goBack();
    await expect(page.locator('main article h1')).toContainText('NASA');
  }
});

test('guide carousel selection and mentorship choices survive leaving and returning', async ({
  page,
}) => {
  await page.goto('/mentorship');
  await page
    .getByRole('group', { name: 'Choose A Mentorship Path' })
    .getByRole('button', { name: /Prepare An Application/ })
    .click();
  await page.getByRole('button', { name: 'Choose a guide' }).click();
  await page
    .getByRole('menuitemradio', { name: /Prepare For PhD Applications/ })
    .click();
  await expect(page).toHaveURL(/guide=phd-toolkit/);
  const guides = page.getByRole('region', { name: 'Start With A Guide' });
  await guides
    .getByRole('link', { name: /Prepare For PhD Applications/ })
    .click();
  await page.goBack();
  await expect(guides.locator('a[data-active="true"]')).toHaveAttribute(
    'href',
    '/mentorship/phd-toolkit'
  );
  await expect(
    page
      .getByRole('group', { name: 'Choose A Mentorship Path' })
      .getByRole('button', { name: /Prepare An Application/ })
  ).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(guides.locator('a[data-active="true"]')).toHaveAttribute(
    'href',
    '/mentorship/phd-toolkit'
  );
  await guides
    .getByRole('link', { name: /Prepare For PhD Applications/ })
    .click();
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Mentorship' })
    .click();
  await expect(page).toHaveURL(/\/mentorship#guides$/);
  await expect(
    guides.getByRole('heading', { name: 'Start With A Guide' })
  ).toBeInViewport();
});

test('book shelf and search survive Back and reload, and the reading shortcut opens the right shelf', async ({
  page,
}) => {
  await page.goto('/books');
  await page.getByRole('link', { name: 'Explore The Reading Shelf' }).click();
  await expect(page).toHaveURL(/shelf=reading#bookshelf$/);
  await page.getByLabel('Search Books').fill('A City on Mars');
  await expect(page).toHaveURL(/q=A\+City\+on\+Mars/);
  await useMenu(page, 'Home');
  await page.goBack();
  await expect(page.getByLabel('Search Books')).toHaveValue('A City on Mars');
  await expect(page.locator('#bookshelf article')).toHaveCount(1);
  await expect(page.locator('#bookshelf article h2')).toHaveText(
    'A City on Mars'
  );
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Reading', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Search Books')).toHaveValue('A City on Mars');
});

test('lesson next, previous, hub, and research links reach their intended sections', async ({
  page,
}) => {
  await page.goto('/resources');
  await page.getByRole('link', { name: 'Start The Visual Lesson' }).click();
  const lessonNav = page.getByRole('navigation', {
    name: 'Continue learning',
    exact: true,
  });
  await lessonNav.getByRole('link', { name: /Next:/ }).click();
  await expect(page).toHaveURL(/\/resources\/biology\/protein-folding$/);
  await lessonNav.getByRole('link', { name: /Next:/ }).click();
  await expect(page).toHaveURL(/\/resources\/biology\/protein-structure$/);
  await lessonNav.getByRole('link', { name: /Lesson 04/ }).click();
  await expect(page).toHaveURL(/\/resources\/biology\/fold-switching$/);
  await page
    .getByRole('navigation', { name: 'Lesson navigation' })
    .getByRole('link', { name: /Lesson 03/ })
    .click();
  await page
    .getByRole('navigation', { name: 'Lesson navigation' })
    .getByRole('link', { name: /Lesson 02/ })
    .click();
  await expect(page).toHaveURL(/protein-folding$/);
  await page
    .getByRole('navigation', { name: 'Lesson navigation' })
    .getByRole('link', { name: /Lesson 01/ })
    .click();
  await page
    .getByRole('navigation', { name: 'Lesson navigation' })
    .getByRole('link', { name: 'My Research' })
    .click();
  await expect(page).toHaveURL(/\/experience#research$/);
  await expect(page.locator('#research')).toBeInViewport();
  await page.goBack();
  await page
    .getByRole('navigation', { name: 'Lesson navigation' })
    .getByRole('link', { name: '← Biology Lessons' })
    .click();
  await expect(page).toHaveURL(/\/resources#biology$/);
  await expect(
    page.getByRole('heading', { name: 'Explore The Visual Lessons' })
  ).toBeInViewport();
});

test('footer internal links and purchase-page history retain their destinations', async ({
  page,
}) => {
  for (const [label, path] of [
    ['Road To $10,000', '/road-to-10000'],
    ['Lab Directory', '/research-opportunities'],
    ['Privacy Policy', '/privacy'],
  ]) {
    await page.goto('/');
    await page
      .locator('footer')
      .getByRole('link', { name: label, exact: true })
      .click();
    await expect.poll(() => new URL(page.url()).pathname).toBe(path);
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Hi, I’m Pramesh.'
    );
  }
  await page.goto(
    '/resources/phd-essay-bundle/thanks#session_id=cs_test_navigation_only'
  );
  await expect(page).toHaveURL(/\/thanks$/);
  await page
    .getByRole('link', { name: 'Need Help With Your Purchase?' })
    .click();
  await expect(page).toHaveURL(/\/contact$/);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Your essay bundle'
  );
  await expect(
    page.getByRole('button', { name: 'Download My Essay Bundle' })
  ).toBeVisible();
});

test('section anchors support Back and Forward without losing their scroll target', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [path, first, second] of [
    ['/experience', 'research', 'projects'],
    ['/mentorship', 'guides', 'book'],
  ]) {
    await page.goto(path);
    await page.locator(`main a[href="#${first}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`#${first}$`));
    await expect(page.locator(`#${first}`)).toBeInViewport();
    await page.locator(`main a[href="#${second}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`#${second}$`));
    await expect(page.locator(`#${second}`)).toBeInViewport();
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`#${first}$`));
    await expect(page.locator(`#${first}`)).toBeInViewport();
    await page.goForward();
    await expect(page).toHaveURL(new RegExp(`#${second}$`));
    await expect(page.locator(`#${second}`)).toBeInViewport();
  }
});

test('shared collection URLs hydrate cleanly with their requested tab and filters', async ({
  page,
}) => {
  const errors: string[] = [];
  const capture = (text: string) => {
    if (
      /hydrat|server rendered HTML|Minified React error #(418|422|423|425)/i.test(
        text
      )
    )
      errors.push(text);
  };
  page.on('pageerror', (error) => capture(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') capture(message.text());
  });
  await page.goto('/posts#essays');
  await expect(
    page.getByRole('tab', { name: 'Essays', exact: true })
  ).toHaveAttribute('aria-selected', 'true');
  await page.goto('/posts?category=Research+careers&q=NASA#essays');
  await expect(page.getByLabel('Search Essays')).toHaveValue('NASA');
  await expect(
    page.getByRole('button', { name: 'Research Careers', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/posts?format=essays&q=NASA');
  await expect(page.getByLabel('Search Essays')).toHaveValue('NASA');
  await expect(
    page.getByRole('tab', { name: 'Essays', exact: true })
  ).toHaveAttribute('aria-selected', 'true');
  await page.goto('/posts?q=no-matching-essay-123#essays');
  await page.getByRole('button', { name: 'Reset Filters' }).click();
  await expect(page.getByLabel('Search Essays')).toHaveValue('');
  await expect(
    page.getByRole('tab', { name: 'Essays', exact: true })
  ).toHaveAttribute('aria-selected', 'true');
  await page.goto('/books?shelf=reading&q=A+City+on+Mars#bookshelf');
  await expect(page.locator('#bookshelf article')).toHaveCount(1);
  await expect(page.getByLabel('Search Books')).toHaveValue('A City on Mars');
  await page.goto('/mentorship?path=application&guide=phd-toolkit#guides');
  await expect(
    page
      .getByRole('region', { name: 'Start With A Guide' })
      .locator('a[data-active="true"]')
  ).toHaveAttribute('href', '/mentorship/phd-toolkit');
  await expect(page.locator('#book strong')).toHaveText(
    'Prepare An Application'
  );
  expect(errors).toEqual([]);
});

test('rapid filter and search changes retain both values through reload', async ({
  page,
}) => {
  await page.goto('/posts#essays');
  await page
    .getByRole('button', { name: 'Research Careers', exact: true })
    .click();
  await page
    .getByLabel('Search Essays')
    .pressSequentially('computational biology', { delay: 5 });
  await expect(page.getByLabel('Search Essays')).toHaveValue(
    'computational biology'
  );
  await expect
    .poll(() => new URL(page.url()).searchParams.get('q'))
    .toBe('computational biology');
  await expect
    .poll(() => new URL(page.url()).searchParams.get('category'))
    .toBe('Research careers');
  await page.reload();
  await expect(page.getByLabel('Search Essays')).toHaveValue(
    'computational biology'
  );
  await expect(
    page.getByRole('button', { name: 'Research Careers', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
});
