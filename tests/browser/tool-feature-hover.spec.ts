import { expect, test, type Locator } from '@playwright/test';

const previews = [
  {
    name: 'Cell Atlas',
    selector: '[data-tool="cell-atlas"]',
    group: 'Cell Atlas guide',
    headings: [
      'Explore Cell Structures',
      'Navigate The 3D Model',
      'Common Cell Functions',
    ],
    stateSelector: '[data-testid="cell-atlas-3d-stage"]',
    stateAttribute: 'data-preview-step',
    states: ['anatomy', 'navigation', 'function'],
  },
  {
    name: 'Alignment',
    selector: 'figure[aria-label="Example protein sequence alignment"]',
    group: 'Explore alignment features',
    headings: [
      'Sequence Identity',
      'Insertions And Deletions',
      'How The Score Is Calculated',
    ],
    stateAttribute: 'data-focus',
    states: ['matches', 'gaps', 'score'],
  },
  {
    name: 'Paper',
    selector: 'figure[aria-label="Paper To Structure Preview"]',
    group: 'Explore paper viewer capabilities',
    headings: [
      'Find Structure References',
      'Open Structures In 3D',
      'Keep Paper And Structure Together',
    ],
    stateAttribute: 'data-feature',
    states: ['references', 'structures', 'context'],
  },
];

async function expectFeature(
  frame: Locator,
  config: (typeof previews)[number],
  index: number
) {
  await expect(frame.locator('[aria-live="polite"] h3')).toHaveText(
    config.headings[index]
  );
  const scene = config.stateSelector
    ? frame.locator(config.stateSelector)
    : frame;
  await expect(scene).toHaveAttribute(
    config.stateAttribute,
    config.states[index]
  );
  await expect(
    frame
      .getByRole('group', { name: config.group })
      .getByRole('button')
      .nth(index)
  ).toHaveAttribute('data-active', 'true');
  if (config.name === 'Cell Atlas') {
    await expect(frame.getByTestId('cell-atlas-callout-text')).toHaveText(
      ['Nucleus', 'Membrane', 'Golgi'][index]
    );
  }
  if (config.name === 'Paper' && index > 0) {
    await expect(frame).toHaveAttribute('data-phase', '2');
    await expect(frame).toHaveAttribute('data-scanning', 'false');
  }
  if (config.name === 'Paper' && index === 0) {
    if ((await frame.getAttribute('data-reduced-motion')) === 'true') {
      await expect(frame).toHaveAttribute('data-phase', '1');
    } else {
      await expect(frame).toHaveAttribute('data-scanning', 'true');
    }
  }
}

for (const config of previews) {
  test(`${config.name} features preview on hover and keyboard focus and retain the clicked choice`, async ({
    page,
  }) => {
    await page.goto('/tools');
    const frame = page.locator(config.selector);
    const cards = frame
      .getByRole('group', { name: config.group })
      .getByRole('button');
    await cards.first().scrollIntoViewIfNeeded();
    await expectFeature(frame, config, 0);

    for (const index of [1, 2, 0]) {
      await cards.nth(index).hover();
      await expectFeature(frame, config, index);
      await expect(cards.first()).toHaveAttribute('aria-pressed', 'true');
    }
    await page.mouse.move(1, 1);
    await expectFeature(frame, config, 0);

    await cards.nth(2).click();
    await expect(cards.nth(2)).toHaveAttribute('aria-pressed', 'true');
    await cards.nth(1).hover();
    await expectFeature(frame, config, 1);
    await page.mouse.move(1, 1);
    await expectFeature(frame, config, 2);

    await cards.first().focus();
    await expectFeature(frame, config, 0);
    await page.keyboard.press('Escape');
    await expectFeature(frame, config, 2);
    await page.keyboard.press('Tab');
    await expectFeature(frame, config, 1);
    await page.keyboard.press('Enter');
    await expect(cards.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await expectFeature(frame, config, 2);
    await page.keyboard.press('Tab');
    await expectFeature(frame, config, 1);
  });
}

test.describe('Touch feature cards', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  });

  test('touch contact does not preview and tapping selects each feature', async ({
    page,
  }) => {
    await page.goto('/tools');
    for (const config of previews) {
      const frame = page.locator(config.selector);
      const cards = frame
        .getByRole('group', { name: config.group })
        .getByRole('button');
      await cards.first().scrollIntoViewIfNeeded();
      await cards
        .nth(1)
        .dispatchEvent('pointerover', { pointerType: 'touch', bubbles: true });
      await expectFeature(frame, config, 0);
      for (const index of [1, 2, 0]) {
        await cards.nth(index).tap();
        await expectFeature(frame, config, index);
        await expect(cards.nth(index)).toHaveAttribute('aria-pressed', 'true');
      }
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
  });
});
