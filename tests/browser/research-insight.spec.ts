import { expect, test } from '@playwright/test';

test('research cards cycle from Contacts and Inspect through every view with working pause controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.clock.install();
  await page.goto('/experience');
  const cards = page.locator('[data-insight]');
  const prediction = cards.filter({
    has: page.getByRole('button', { name: 'Contacts', exact: true }),
  });
  await prediction.scrollIntoViewIfNeeded();
  for (const card of await cards.all()) {
    await expect(card).toHaveAttribute('data-step', '0');
    await expect(card).toHaveAttribute('data-running', 'true');
  }
  await expect(
    prediction.getByRole('button', { name: 'Contacts', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  const workflow = page.locator('[data-insight="workflow"]');
  await expect(
    workflow.getByRole('button', { name: 'Inspect', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    prediction.locator('[data-molecule="annotationLysozyme"]')
  ).toHaveCount(1);
  await expect(
    workflow.locator('[data-molecule="toolsUbiquitin"]')
  ).toHaveCount(1);
  await expect(workflow.locator('dd')).toHaveText(['1UBQ', 'A', '76', '602']);
  await expect(workflow.locator('figcaption')).toContainText('ubiquitin');
  await expect(workflow.getByText('LYS 48', { exact: true })).toBeVisible();

  for (const step of [1, 2, 0]) {
    await page.clock.fastForward(8100);
    for (const card of await cards.all()) {
      await expect(card).toHaveAttribute('data-step', String(step));
      await expect(
        card.locator('[class*="controls"] button').nth(step)
      ).toHaveAttribute('aria-pressed', 'true');
      await expect(card.locator('figcaption')).toHaveAttribute(
        'aria-live',
        'off'
      );
      await expect(card.getByRole('button', { name: /^Pause / })).toBeVisible();
    }
    if (step === 2) {
      await expect(
        workflow.getByRole('link', { name: /Ubiquitin, PDB 1UBQ/ })
      ).toHaveAttribute('href', 'https://www.rcsb.org/structure/1UBQ');
    }
  }

  for (const card of await cards.all()) {
    await card.getByRole('button', { name: /^Pause / }).click();
    await expect(card).toHaveAttribute('data-running', 'false');
  }
  await page.clock.fastForward(24000);
  for (const card of await cards.all()) {
    await expect(card).toHaveAttribute('data-step', '0');
    await expect(card.locator('[data-spinning="true"]')).toHaveCount(0);
    await card.getByRole('button', { name: /^Play / }).click();
    await expect(card).toHaveAttribute('data-running', 'true');
  }
  await page.clock.fastForward(8100);
  for (const card of await cards.all()) {
    await expect(card).toHaveAttribute('data-step', '1');
  }
});

test('research autoplay waits while offscreen, hidden, or reduced motion is enabled', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.clock.install();
  await page.goto('/experience');
  const card = page.locator('[data-insight="prediction"]');
  await expect(card).toHaveAttribute('data-running', 'false');
  await page.clock.fastForward(24000);
  await expect(card).toHaveAttribute('data-step', '0');
  await card.scrollIntoViewIfNeeded();
  await expect(card).toHaveAttribute('data-running', 'true');
  await page.clock.fastForward(8100);
  await expect(card).toHaveAttribute('data-step', '1');

  await page.getByRole('heading', { level: 1 }).scrollIntoViewIfNeeded();
  await expect(card).toHaveAttribute('data-running', 'false');
  await page.clock.fastForward(24000);
  await expect(card).toHaveAttribute('data-step', '1');
  await card.scrollIntoViewIfNeeded();
  await expect(card).toHaveAttribute('data-running', 'true');

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(card).toHaveAttribute('data-running', 'false');
  await page.clock.fastForward(24000);
  await expect(card).toHaveAttribute('data-step', '1');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(card).toHaveAttribute('data-running', 'true');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(card).toHaveAttribute('data-running', 'false');
  await page.clock.fastForward(24000);
  await expect(card).toHaveAttribute('data-step', '1');
  await card.getByRole('button', { name: 'Structure', exact: true }).click();
  await expect(card).toHaveAttribute('data-step', '2');
  await page.clock.fastForward(24000);
  await expect(card).toHaveAttribute('data-step', '2');
});

test('manual selection and model or keyboard interaction pause cycling until Play', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto('/experience');
  const card = page.locator('[data-insight="prediction"]');
  await card.getByRole('button', { name: 'Sequence', exact: true }).click();
  await expect(card).toHaveAttribute('data-step', '1');
  await expect(card).toHaveAttribute('data-running', 'false');
  const residue = card
    .getByRole('group', { name: 'Select a lysozyme residue' })
    .getByRole('button')
    .first();
  await residue.click();
  await expect(residue).toHaveAttribute('aria-pressed', 'true');
  await page.clock.fastForward(24000);
  await expect(card).toHaveAttribute('data-step', '1');
  await card.getByRole('button', { name: /^Play / }).click();
  await expect(card).toHaveAttribute('data-running', 'true');
  await page.clock.fastForward(8100);
  await expect(card).toHaveAttribute('data-step', '2');
  await card
    .getByRole('group', {
      name: 'Exploring a structure: Structure',
      exact: true,
    })
    .dispatchEvent('pointerdown');
  await expect(card).toHaveAttribute('data-running', 'false');
  await page.clock.fastForward(24000);
  await expect(card).toHaveAttribute('data-step', '2');
  await card.getByRole('button', { name: /^Play / }).click();
  await card.getByRole('button', { name: 'Contacts', exact: true }).focus();
  await expect(card).toHaveAttribute('data-running', 'false');
  await page.keyboard.press('Enter');
  await expect(card).toHaveAttribute('data-step', '0');
  await page.clock.fastForward(24000);
  await expect(card).toHaveAttribute('data-step', '0');
});
