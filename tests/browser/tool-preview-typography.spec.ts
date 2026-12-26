import { expect, test } from '@playwright/test';

test('all tool previews share the site body and display typefaces', async ({
  page,
}) => {
  await page.goto('/tools');

  const typography = await page.evaluate(() => {
    const family = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error(`Missing typography target: ${selector}`);
      return getComputedStyle(element).fontFamily;
    };
    const previewFigures = [
      'figure[aria-label="Amyloid Structure Preview"]',
      'figure[aria-label="Annotated Protein Preview"]',
      'figure[aria-label="Example protein sequence alignment"]',
      'figure[aria-label="Paper To Structure Preview"]',
      'figure[aria-label="Interactive 3D model of an animal cell"]',
    ];
    const featureTitles = [
      `${previewFigures[0]} [aria-label="Explore Amyloid Features"] button > span`,
      `${previewFigures[1]} [aria-label="Explore Protein Annotations"] button strong`,
      `${previewFigures[2]} [aria-label="Explore alignment features"] button strong`,
      `${previewFigures[3]} [aria-label="Explore paper viewer capabilities"] button strong`,
      `${previewFigures[4]} [aria-label="Cell Atlas guide"] button > span:nth-child(2) > span:first-child`,
    ];

    return {
      bodyFonts: previewFigures.map((figure) => family(figure)),
      detailFonts: previewFigures.map((figure) =>
        family(`${figure} [aria-live="polite"] p`)
      ),
      bodyCopyFonts: [
        ...Array.from(
          document.querySelectorAll(
            '[data-tool] header p, [data-tool] svg text'
          )
        ).map((element) => getComputedStyle(element).fontFamily),
      ],
      displayFonts: [
        ...featureTitles.map(family),
        ...Array.from(
          document.querySelectorAll('[data-tool] h2, [data-tool] h3')
        ).map((element) => getComputedStyle(element).fontFamily),
      ],
      sequenceFont: family(`${previewFigures[2]} code`),
    };
  });

  expect(new Set(typography.bodyFonts).size).toBe(1);
  expect(new Set(typography.detailFonts).size).toBe(1);
  expect(new Set(typography.bodyCopyFonts).size).toBe(1);
  expect(new Set(typography.displayFonts).size).toBe(1);
  expect(typography.displayFonts[0]).toBe(typography.displayFonts.at(-1));
  expect(typography.sequenceFont).not.toBe(typography.bodyFonts[0]);
});
