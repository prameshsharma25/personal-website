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

  await expect(matches).toHaveAttribute('aria-pressed', 'true');
  await expect(detail).toContainText(
    'matching positions to make sequence identity easier to inspect'
  );
  await expect(detail).not.toContainText('signal peptide');
  await expect(detail.locator('ul li')).toHaveText([
    'Matching positions',
    'Sequence identity',
    'Alignment view',
  ]);

  await gaps.click();
  await expect(gaps).toHaveAttribute('aria-pressed', 'true');
  await expect(detail).toContainText(
    'where gaps occur in an alignment'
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
  await expect(detail).toContainText('alignment score');
  await expect(detail.locator('ul li')).toHaveText([
    'Matches',
    'Substitutions',
    'Gaps',
  ]);
  await expect(detail.locator('[class*="scoreBreakdown__"]')).toBeVisible();
});
