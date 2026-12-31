import { expect, test } from '@playwright/test';

test('loading the alignment example recovers from invalid advanced settings', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/tools/protein-sequence-alignment');
  await page.getByText('Advanced settings', { exact: true }).click();
  await page.getByLabel('Sequence A starts at residue').fill('0');
  await page.getByRole('button', { name: 'Load example', exact: true }).click();
  expect(errors).toEqual([]);
  await expect(page.getByLabel('Sequence A starts at residue')).toHaveValue(
    '1'
  );
  await expect(page.getByLabel('Sequence B starts at residue')).toHaveValue(
    '19'
  );
  await expect(
    page.getByRole('heading', { name: 'Here’s how the sequences line up' })
  ).toBeVisible();
});
