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
    const detailMetrics = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error(`Missing detail target: ${selector}`);
      const style = getComputedStyle(element);
      return {
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        lineHeight: style.lineHeight,
      };
    };
    const fontMetrics = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error(`Missing font target: ${selector}`);
      const style = getComputedStyle(element);
      return {
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
      };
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
      amyloidDetailHeading: detailMetrics(
        `${previewFigures[0]} [aria-live="polite"] h3`
      ),
      cellAtlasDetailHeading: detailMetrics(
        `${previewFigures[4]} [aria-live="polite"] h3`
      ),
      amyloidDetailCopy: detailMetrics(
        `${previewFigures[0]} [aria-live="polite"] p`
      ),
      cellAtlasDetailCopy: detailMetrics(
        `${previewFigures[4]} [aria-live="polite"] p`
      ),
      amyloidFeatureFont: fontMetrics(featureTitles[0]),
      cellAtlasFeatureFont: fontMetrics(featureTitles[4]),
      pairedDetailHeadings: [
        detailMetrics('[data-tool="annotations"] [aria-live="polite"] h3'),
        detailMetrics('[data-tool="papers"] [aria-live="polite"] h3'),
      ],
      pairedDetailCopy: [
        detailMetrics(
          '[data-tool="annotations"] [aria-live="polite"] p:first-of-type'
        ),
        detailMetrics(
          '[data-tool="papers"] [aria-live="polite"] p:first-of-type'
        ),
      ],
      annotationAndPublicationBackgrounds: ['annotations', 'papers'].map((tool) => {
        const element = document.querySelector(
          `[data-tool="${tool}"] [class*="toolVisual__"]`
        );
        if (!element) throw new Error(`Missing tool preview: ${tool}`);
        return getComputedStyle(element).backgroundColor;
      }),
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
  expect(typography.cellAtlasDetailHeading).toEqual(
    typography.amyloidDetailHeading
  );
  expect(typography.cellAtlasDetailCopy).toEqual(typography.amyloidDetailCopy);
  expect(typography.cellAtlasFeatureFont).toEqual(typography.amyloidFeatureFont);
  expect(typography.pairedDetailHeadings[0]).toEqual(
    typography.pairedDetailHeadings[1]
  );
  expect(typography.pairedDetailCopy[0]).toEqual(
    typography.pairedDetailCopy[1]
  );
  expect(typography.annotationAndPublicationBackgrounds).toEqual([
    'rgb(143, 223, 208)',
    'rgb(199, 182, 255)',
  ]);
  expect(new Set(typography.bodyCopyFonts).size).toBe(1);
  expect(new Set(typography.displayFonts).size).toBe(1);
  expect(typography.displayFonts[0]).toBe(typography.displayFonts.at(-1));
  expect(typography.sequenceFont).not.toBe(typography.bodyFonts[0]);
});

test('all tool detail cards match the Amyloid card dimensions', async ({
  page,
}) => {
  // Measure the settled layout, without the page entrance transform.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/tools');
  await page.evaluate(() => document.fonts.ready);
  const detailSelectors = [
    'figure[aria-label="Amyloid Structure Preview"] [aria-live="polite"]',
    'figure[aria-label="Annotated Protein Preview"] [aria-live="polite"]',
    'figure[aria-label="Example protein sequence alignment"] [aria-live="polite"]',
    'figure[aria-label="Paper To Structure Preview"] [aria-live="polite"]',
    '[data-tool="cell-atlas"] #cell-atlas-guide-detail',
  ];

  for (const width of [390, 768, 920, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const boxes = [];
    for (const selector of detailSelectors) {
      const box = await page.locator(selector).boundingBox();
      expect(box).not.toBeNull();
      boxes.push(box!);
    }

    const amyloid = boxes[0];
    for (const [index, box] of boxes.slice(1).entries()) {
      expect(
        Math.abs(box.width - amyloid.width),
        `At ${width}px, ${detailSelectors[index + 1]} is ${box.width}px wide; Amyloid is ${amyloid.width}px`
      ).toBeLessThanOrEqual(1);
      expect(Math.abs(box.height - amyloid.height)).toBeLessThanOrEqual(1);
    }
  }
});
