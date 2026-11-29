import test from 'node:test';
import assert from 'node:assert/strict';
import { readArticle, verifyReading } from '../lib/paper-reader';
import { resolveFigureImages } from '../lib/paper-figures';
import { createPaperService } from '../lib/paper-structures-server';
const SOURCE = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC123/';
const URL =
  'https://cdn.ncbi.nlm.nih.gov/pmc/blobs/abcd/123/abc123/figure1.jpg';
const article = (body: string, rest = '') =>
  `<article xmlns:xlink="http://www.w3.org/1999/xlink"><body>${body}</body>${rest}</article>`;
const fig = (graphics = '<graphic xlink:href="figure1.jpg"/>') =>
  `<fig id="F1"><label>Figure 1</label><caption><title>Alternative Folds</title><p>PDB 2OUG is shown.</p></caption>${graphics}</fig>`;
const html = (url = URL) =>
  `<html><body><img src="${url}" width="700" height="450" alt="Figure 1"></body></html>`;

test('JATS figures retain captions, references, alternatives, panels and source anchors', () => {
  const reading = readArticle(
    article(
      `<p>Reading.${fig('<alternatives><graphic content-type="thumb" xlink:href="thumb.gif"/><graphic content-type="image" xlink:href="figure1.jpg"/></alternatives><graphic xlink:href="panel2.png"><alt-text>Second panel</alt-text></graphic>')}</p>`
    ),
    SOURCE
  );
  const block = reading.blocks.find((b) => b.figure)!;
  assert.equal(reading.blocks.filter((b) => b.figure).length, 1);
  assert.equal(block.sourceUrl, `${SOURCE}#F1`);
  assert.equal(block.text, 'Figure 1: Alternative Folds PDB 2OUG is shown.');
  assert.deepEqual(
    block.figure?.images.map((i) => [i.file, i.alt, i.url]),
    [
      ['figure1.jpg', 'Alternative Folds', null],
      ['panel2.png', 'Second panel', null],
    ]
  );
  assert.equal(
    verifyReading(reading, ['2OUG']).blocks.find((b) => b.figure)?.mentions[0]
      .id,
    '2OUG'
  );
});
test('captionless and article end figures appear once with a source link', () => {
  const reading = readArticle(
    article(
      '<p>Paper text.</p>',
      '<floats-group><fig id="F2"><label>Figure 2</label><graphic xlink:href="figure2"/></fig></floats-group>'
    ),
    SOURCE
  );
  assert.equal(reading.blocks.length, 2);
  assert.equal(reading.blocks[1].text, 'Figure 2');
  assert.equal(reading.blocks[1].sourceUrl, `${SOURCE}#F2`);
  assert.equal(reading.blocks[1].figure?.images[0].file, 'figure2');
});
test('resolver uses exact article image metadata and accepts extensionless JATS names without guessing URLs', () => {
  const reading = readArticle(
    article(fig('<graphic xlink:href="figure1"/>')),
    SOURCE
  );
  const resolved = resolveFigureImages(reading, html());
  assert.deepEqual(resolved.blocks[0].figure?.images[0], {
    file: 'figure1',
    alt: 'Alternative Folds',
    url: URL,
    width: 700,
    height: 450,
  });
  assert.equal(
    reading.blocks[0].figure?.images[0].url,
    null,
    'input remains unchanged'
  );
});
test('unsafe graphics, foreign article assets, tracking URLs and executable image formats are excluded', () => {
  const graphics = [
    'https://evil.example/figure1.jpg',
    '//evil.example/figure1.jpg',
    '../figure1.jpg',
    'figure.svg',
    'data:image/png;base64,test',
    'javascript:alert(1)',
  ];
  for (const graphic of graphics) {
    const reading = readArticle(
      article(fig(`<graphic xlink:href="${graphic}"/>`)),
      SOURCE
    );
    assert.equal(reading.blocks[0].figure?.images.length, 0, graphic);
  }
  for (const url of [
    URL.replace('/123/', '/456/'),
    URL.replace('cdn.ncbi.nlm.nih.gov', 'evil.example'),
    URL + '?tracking=1',
    URL.replace('https:', 'http:'),
    URL.replace('https://', 'https://user:password@'),
    URL.replace('.jpg', '.svg'),
  ]) {
    const result = resolveFigureImages(
      readArticle(article(fig()), SOURCE),
      html(url)
    );
    assert.equal(result.blocks[0].figure?.images[0].url, null, url);
  }
});
test('missing or ambiguous image assets keep captions and do not attach an unrelated image', () => {
  const reading = readArticle(article(fig()), SOURCE);
  assert.equal(
    resolveFigureImages(reading, '<html><body>Not Available</body></html>')
      .blocks[0].figure?.images[0].url,
    null
  );
  const ambiguous = html().replace(
    '</body>',
    `<img src="${URL.replace('/abc123/', '/def456/')}"/></body>`
  );
  assert.equal(
    resolveFigureImages(reading, ambiguous).blocks[0].figure?.images[0].url,
    null
  );
  assert.equal(
    resolveFigureImages(reading, '<!DOCTYPE x [<!ENTITY a "x">]><html/>'),
    reading
  );
  assert.equal(
    resolveFigureImages(reading, 'x'.repeat(2 * 1024 * 1024 + 1)),
    reading
  );
});
test('image limits and panel metadata remain explicit', () => {
  const reading = readArticle(
    article(
      fig(
        Array.from(
          { length: 18 },
          (_, i) => `<graphic xlink:href="panel${i}.png"/>`
        ).join('')
      )
    ),
    SOURCE
  );
  assert.equal(reading.blocks[0].figure?.images.length, 16);
  assert.equal(reading.blocks[0].figure?.truncated, true);
});
test('service enriches open access article figures and still returns readable text if PMC images cannot be resolved', async () => {
  for (const unavailable of [false, true]) {
    const urls: string[] = [];
    const service = createPaperService((async (
      url: string,
      init?: RequestInit
    ) => {
      urls.push(url);
      if (url.includes('/search?'))
        return Response.json({
          resultList: {
            result: [
              {
                pmcid: 'PMC123',
                source: 'PMC',
                title: 'Figures',
                isOpenAccess: 'Y',
              },
            ],
          },
        });
      if (url.endsWith('/fullTextXML'))
        return new Response(article(fig().replace('PDB 2OUG', 'A protein')));
      if (url === SOURCE) {
        assert.equal(init?.redirect, 'error');
        assert.equal(
          (init?.headers as Record<string, string>).Accept,
          'text/html'
        );
        return new Response(unavailable ? 'Unavailable' : html(), {
          status: unavailable ? 503 : 200,
        });
      }
      throw new Error('Unexpected URL ' + url);
    }) as typeof fetch);
    const data = await service.paper('PMC123');
    assert.equal(data.reading?.status, 'full_text');
    assert.equal(
      data.reading?.blocks[0].figure?.images[0].url,
      unavailable ? null : URL
    );
    assert.equal(urls.filter((url) => url === SOURCE).length, 1);
  }
});
