import { expect, test } from '@playwright/test';

test('alignment feature cards explain matches, gaps, and scoring', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tools');

  const frame = page.getByRole('figure', {
    name: 'Example protein sequence alignment',
  });
  const cards = frame.getByRole('group', {
    name: 'Explore alignment features',
  });
  const detail = frame.locator('[aria-live="polite"]');
  const matches = cards.getByRole('button', { name: 'Matches', exact: true });
  const gaps = cards.getByRole('button', { name: 'Gap Region', exact: true });
  const score = cards.getByRole('button', { name: 'Score', exact: true });
  const expectFocusColor = async (button: typeof matches, color: string) => {
    await expect(button).toHaveCSS('border-top-color', color);
    await expect(detail.locator('h3')).toHaveCSS('color', color);
  };

  await expect(frame.locator('figcaption')).toHaveText('Pairwise Alignment');
  await expect(
    frame.getByText('Select a feature to explore the alignment', {
      exact: true,
    })
  ).toHaveCount(0);
  await expect(
    frame.getByText('Two Sequences · One Alignment', { exact: true })
  ).toBeVisible();
  await expect(matches.locator('span').first()).toHaveCSS(
    'color',
    'rgb(255, 198, 124)'
  );
  await expect(gaps.locator('span').first()).toHaveCSS(
    'color',
    'rgb(131, 239, 198)'
  );
  await expect(score.locator('span').first()).toHaveCSS(
    'color',
    'rgb(198, 175, 255)'
  );
  await expect(matches.locator('strong')).toHaveCSS(
    'color',
    'rgb(255, 198, 124)'
  );
  await expect(gaps.locator('strong')).toHaveCSS(
    'color',
    'rgb(131, 239, 198)'
  );
  await expect(score.locator('strong')).toHaveCSS(
    'color',
    'rgb(198, 175, 255)'
  );
  await expect(matches).toHaveAttribute('aria-pressed', 'true');
  await expectFocusColor(matches, 'rgb(255, 198, 124)');
  await expect(detail.locator('h3')).toHaveText('Sequence Identity');
  await expect(detail).toContainText(
    'identical amino acids at matching aligned positions'
  );
  await expect(detail).not.toContainText('signal peptide');
  await expect(detail.locator('ul li')).toHaveText([
    'Matching positions',
    'Sequence identity',
    'Alignment view',
  ]);

  await gaps.click();
  await expect(gaps).toHaveAttribute('aria-pressed', 'true');
  await expectFocusColor(gaps, 'rgb(131, 239, 198)');
  await expect(detail.locator('h3')).toHaveText('Insertions And Deletions');
  await expect(detail).toContainText(
    'Gaps represent insertions or deletions between the compared sequences'
  );
  await expect(detail).not.toContainText('18 leading dashes');
  await expect(detail).not.toContainText('Mature form');
  await expect(detail.locator('ul li')).toHaveText([
    'Gap placement',
    'Insertions and deletions',
    'Aligned regions',
  ]);

  await score.click();
  await expect(score).toHaveAttribute('aria-pressed', 'true');
  await expectFocusColor(score, 'rgb(198, 175, 255)');
  await expect(detail.locator('h3')).toHaveText(
    'How The Score Is Calculated'
  );
  await expect(detail).toContainText(
    'The alignment score weighs matches, substitutions, and gaps'
  );
  await expect(detail.locator('ul li')).toHaveText([
    'Matches',
    'Substitutions',
    'Gaps',
  ]);
  await expect(detail.locator('[class*="scoreBreakdown__"]')).toBeVisible();
});
