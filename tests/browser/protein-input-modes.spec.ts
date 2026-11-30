import { cifEnsemble } from '../fixtures/cif-ensemble';
import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { parseProteinStructure } from '../../lib/protein-input';
const pdb = fs.readFileSync(
  'public/tools/protein-annotations/1LYZ.pdb',
  'utf8'
);
const reference = JSON.parse(
  fs.readFileSync('public/tools/protein-annotations/P00698.json', 'utf8')
);
const model = {
  text: pdb,
  sequence: parseProteinStructure(pdb, 'model.pdb')
    .chains[0].residues.map((r) => r.letter)
    .join(''),
  url: 'https://alphafold.ebi.ac.uk/files/AF-P00698-F1-model_v6.pdb',
};
const source = (page: Page, slot: number, name: string) =>
  page
    .getByRole('group', { name: `Protein ${slot} Source`, exact: true })
    .getByRole('button', { name, exact: true });
const mode = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

test('mode cards and independent sources preserve drafts, loaded proteins, and annotations', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/protein-annotations?kind=model&*', (route) =>
    route.fulfill({ json: model })
  );
  await page.route('**/api/protein-annotations?kind=reference&*', (route) =>
    route.fulfill({ json: reference })
  );
  await page.goto('/tools/protein-annotations');
  await expect(mode(page, 'Annotation View')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(mode(page, 'Compare Structures')).toHaveAttribute(
    'aria-pressed',
    'false'
  );
  await expect(
    page.getByLabel('Upload Protein', { exact: true })
  ).toBeVisible();
  await expect(page.getByLabel('UniProt Accession For Protein 1')).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Load Annotations', exact: true })
  ).toBeHidden();
  await source(page, 1, 'UniProt Accession').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Upload Protein', { exact: true })).toBeHidden();
  await page.getByLabel('UniProt Accession For Protein 1').fill('P00698');
  await source(page, 1, 'Upload File').click();
  await source(page, 1, 'UniProt Accession').click();
  await expect(page.getByLabel('UniProt Accession For Protein 1')).toHaveValue(
    'P00698'
  );
  await mode(page, 'Load Protein 1').click();
  await expect(page.locator('[data-annotation-viewer="ready"]')).toBeVisible();
  const annotations = page.getByRole('complementary', {
    name: 'Region Annotations',
  });
  await expect(annotations).toContainText('P00698');
  await expect(
    annotations.getByRole('button', {
      name: 'Highlight Active Site At Reference 70',
      exact: true,
    })
  ).toBeVisible();
  await mode(page, 'Compare Structures').click();
  await expect(mode(page, 'Compare Structures')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(source(page, 1, 'UniProt Accession')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(source(page, 2, 'Upload File')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await page.getByLabel('Comparison Structure', { exact: true }).setInputFiles({
    name: 'second.pdb',
    mimeType: 'text/plain',
    buffer: Buffer.from(pdb),
  });
  await expect(page.locator('[data-comparison-viewer="ready"]')).toBeVisible();
  await source(page, 2, 'UniProt Accession').click();
  await page.getByLabel('UniProt Accession For Protein 2').fill('P12345');
  await mode(page, 'Annotation View').click();
  await expect(
    page.getByRole('group', { name: 'Protein 2 Source', exact: true })
  ).toHaveCount(0);
  await mode(page, 'Compare Structures').click();
  await expect(page.getByLabel('UniProt Accession For Protein 2')).toHaveValue(
    'P12345'
  );
  await expect(
    page.getByRole('group', { name: 'Protein 2 Input', exact: true })
  ).toContainText('second.pdb');
  await expect(
    page.getByRole('group', { name: 'Protein 1 Input', exact: true })
  ).toContainText('AF-P00698.pdb');
  await expect(page.getByLabel('Comparison Metrics')).toContainText('0.00');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(source(page, 2, 'UniProt Accession')).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1
    )
  ).toBe(true);
});

test('switching the source cancels an in-flight accession load without replacing the current protein', async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/protein-annotations?kind=model&*', async (route) => {
    await gate;
    await route.fulfill({ json: model }).catch(() => {});
  });
  await page.route('**/api/protein-annotations?kind=reference&*', (route) =>
    route.fulfill({ json: reference })
  );
  try {
    await page.goto('/tools/protein-annotations');
    await mode(page, 'Try Lysozyme').click();
    await source(page, 1, 'UniProt Accession').click();
    await page.getByLabel('UniProt Accession For Protein 1').fill('P00698');
    const request = page.waitForRequest((request) =>
      request.url().includes('kind=model')
    );
    await mode(page, 'Load Protein 1').click();
    await request;
    await source(page, 1, 'Upload File').click();
    await expect(
      page.getByLabel('Upload Protein', { exact: true })
    ).toBeEnabled();
    await page.getByLabel('Upload Protein', { exact: true }).setInputFiles({
      name: 'newest.pdb',
      mimeType: 'text/plain',
      buffer: Buffer.from(pdb),
    });
    await expect(
      page.getByRole('heading', { name: 'newest.pdb', exact: true })
    ).toBeVisible();
    release();
    await source(page, 1, 'UniProt Accession').click();
    await expect(
      page.getByLabel('UniProt Accession For Protein 1')
    ).toHaveValue('P00698');
    await expect(mode(page, 'Load Protein 1')).toBeEnabled();
    await expect(
      page.getByRole('heading', { name: 'newest.pdb', exact: true })
    ).toBeVisible();
  } finally {
    release();
  }
});

test('uploaded mmCIF ensembles retain both first-model chains in annotation mode', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/tools/protein-annotations');
  await page.getByLabel('Upload Protein', { exact: true }).setInputFiles({
    name: 'ensemble.cif',
    mimeType: 'text/plain',
    buffer: Buffer.from(cifEnsemble()),
  });
  await expect(page.locator('[data-annotation-viewer="ready"]')).toBeVisible();
  const chain = page.getByRole('combobox', {
    name: 'Primary Chain',
    exact: true,
  });
  await expect(chain.locator('option')).toHaveText([
    'A · 60 Residues',
    'B · 60 Residues',
  ]);
  await expect(
    page.getByLabel('Protein Sequence', { exact: true }).getByRole('button')
  ).toHaveCount(60);
  await chain.selectOption('B');
  await expect(
    page.getByLabel('Protein Sequence', { exact: true }).getByRole('button')
  ).toHaveCount(60);
  await expect(
    page.getByRole('button', { name: 'ALA 1, B', exact: true })
  ).toBeVisible();
  await expect(
    page.getByText('This mmCIF file is too complex for this preview.', {
      exact: true,
    })
  ).toHaveCount(0);
});
