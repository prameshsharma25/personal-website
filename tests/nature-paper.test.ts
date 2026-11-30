import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readNatureArticle,
  natureArticleUrl,
  natureRedirectAllowed,
} from '../lib/nature-paper';
import { createPaperService } from '../lib/paper-structures-server';
import { paperIdentifier } from '../lib/paper-identifiers';
import {
  natureHtml,
  NATURE_DOI as DOI,
  NATURE_URL as URL,
  NATURE_IMAGE,
} from './fixtures/nature-article';

test('Nature article, PDF, figure, table and legacy links normalize to the article DOI', () => {
  for (const link of [
    URL,
    `${URL}.pdf?download=1`,
    `${URL}/figures/1#caption`,
    `${URL}/tables/2`,
    'nature.com/articles/s41467-024-51801-z',
  ])
    assert.deepEqual(paperIdentifier(link), { kind: 'doi', value: DOI });
  for (const link of [
    'https://www.nature.com/nature/journal/v596/n7873/full/s41586-021-03819-2.html',
    'https://www.nature.com/nature/journal/v596/n7873/pdf/s41586-021-03819-2.pdf',
  ])
    assert.equal(paperIdentifier(link).value, '10.1038/s41586-021-03819-2');
  for (const link of [
    `${URL}/figures/bad`,
    `${URL}/anything`,
    URL.replace('nature.com', 'nature.com.evil.test'),
  ])
    assert.throws(() => paperIdentifier(link));
});

test('Nature reading preserves prose order, clickable archive links, figures, tables and source anchors', () => {
  const reading = readNatureArticle(natureHtml(), DOI)!;
  assert.equal(reading.status, 'full_text');
  assert.equal(reading.sourceUrl, URL);
  assert.equal(
    reading.license?.url,
    'https://creativecommons.org/licenses/by/4.0/'
  );
  assert.deepEqual(
    reading.blocks.filter((b) => b.kind === 'heading').map((b) => b.text),
    ['Abstract', 'Results', 'Coordinates', 'Data availability']
  );
  const paragraph = reading.blocks.find((b) => b.sourceUrl.endsWith('#p1'))!;
  assert.match(paragraph.text, /A & B use H_\(2\)O/);
  const mention = paragraph.mentions.find((m) => m.id === '2OUG')!;
  assert.equal(
    paragraph.text.slice(mention.start, mention.end),
    'the helical structure'
  );
  const figure = reading.blocks.find((b) => b.figure)!;
  assert.equal(figure.sourceUrl, `${URL}#figure-1`);
  assert.equal(figure.figure!.images[0].url, NATURE_IMAGE);
  assert.equal(figure.figure!.images[0].width, 685);
  assert.match(figure.text, /Two conformations.*2OUG and 2LCL/);
  assert.equal(reading.blocks.filter((b) => b.kind === 'table').length, 1);
  assert.ok(reading.blocks.every((b) => !b.text.includes('9ZZZ')));
  assert.doesNotMatch(
    JSON.stringify(reading),
    /untrusted\.example|<script|window.secret/
  );
});

test('Nature rejects a different article, conflicting identity, and hostile XML declarations', () => {
  for (const html of [
    natureHtml().replaceAll(DOI, '10.1038/different'),
    natureHtml().replace(`doi:${DOI}`, 'doi:10.1038/different'),
    natureHtml()
      .replaceAll('name="citation_doi"', 'name="other"')
      .replaceAll('name="prism.doi"', 'name="other"'),
    '<!ENTITY x SYSTEM "file:///etc/passwd">' + natureHtml(),
  ])
    assert.throws(() => readNatureArticle(html, DOI));
  assert.equal(natureArticleUrl('10.1038/../anything'), null);
  assert.equal(natureArticleUrl('10.1000/example'), null);
});

test('abstracts and paywalls do not masquerade as full articles even when figures are present', () => {
  const gated = natureHtml().replace(
    '<article>',
    '<article><div class="c-article-paywall">Subscribe</div>'
  );
  assert.equal(readNatureArticle(gated, DOI), null);
  const preview = natureHtml().replace(
    /<section data-title="Results">[\s\S]*?<section data-title="References">/,
    '<section data-title="References">'
  );
  assert.equal(readNatureArticle(preview, DOI), null);
  const noAccess = natureHtml()
    .replace('citation_fulltext_world_readable', 'not-public')
    .replace(
      'https://creativecommons.org/licenses/by/4.0/',
      'https://example.com/'
    );
  assert.equal(readNatureArticle(noAccess, DOI), null);
});

test('figure images must belong to this Nature article on the publisher image host', () => {
  for (const image of [
    NATURE_IMAGE.replace('media.springernature.com', 'evil.test'),
    NATURE_IMAGE.replace('51801-z/', '00000-z/'),
    'javascript:alert(1)',
    'https://media.springernature.com.evil.test/a.png',
    NATURE_IMAGE + '?redirect=http://localhost',
  ]) {
    const r = readNatureArticle(
      natureHtml().replace(NATURE_IMAGE, image),
      DOI
    )!;
    assert.equal(r.blocks.find((b) => b.figure)!.figure!.images.length, 0);
  }
});

test('only the public Nature cookie-check round trip for the exact article can redirect', () => {
  const uri = encodeURIComponent(URL);
  for (const link of [
    `${URL}?error=cookies_not_supported&code=public`,
    `https://idp.nature.com/authorize?response_type=cookie&client_id=grover&redirect_uri=${uri}`,
    `https://idp.nature.com/transit?redirect_uri=${uri}&code=public`,
  ])
    assert.equal(natureRedirectAllowed(new globalThis.URL(link), URL), true);
  for (const link of [
    'http://localhost/',
    'https://evil.test/',
    'https://www.nature.com/articles/another',
    `https://idp.nature.com/authorize?response_type=code&client_id=grover&redirect_uri=${uri}`,
    `https://idp.nature.com/transit?redirect_uri=${encodeURIComponent('http://localhost/')}`,
    `${URL}?next=http://localhost`,
    `${URL}#fragment`,
    `https://user@www.nature.com/articles/s41467-024-51801-z`,
  ])
    assert.equal(natureRedirectAllowed(new globalThis.URL(link), URL), false);
});

function serviceFixture(
  options: {
    html?: string;
    xml?: string;
    redirected?: boolean;
    blocked?: string;
    noPmc?: boolean;
  } = {}
) {
  const calls: string[] = [];
  const fetcher = (async (input: string, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    const json = (value: unknown) => new Response(JSON.stringify(value));
    if (url.includes('europepmc/') && url.includes('/search?'))
      return json({
        resultList: {
          result: [
            {
              doi: DOI,
              source: 'MED',
              id: '39200000',
              pmcid: options.noPmc ? undefined : 'PMC10000000',
              title: 'Nature Reading Fixture',
              isOpenAccess: 'Y',
              abstractText: 'Available abstract.',
            },
          ],
        },
      });
    if (url.includes('/idconv/')) return json({ records: [] });
    if (url.endsWith('/fullTextXML'))
      return options.xml
        ? new Response(options.xml)
        : new Response('', { status: 503 });
    if (url.includes('search.rcsb')) return new Response(null, { status: 204 });
    if (url.includes('data.rcsb.org')) {
      const ids = JSON.parse(String(init?.body)).variables.ids;
      return json({
        data: {
          entries: ids.map((id: string) => ({
            rcsb_id: id,
            struct: { title: 'Structure ' + id },
            exptl: [],
            rcsb_primary_citation: {},
            polymer_entities: [],
          })),
        },
      });
    }
    if (url.startsWith(URL)) {
      assert.equal(init?.redirect, 'manual');
      assert.equal(init?.credentials, 'omit');
      if (options.blocked)
        return new Response(null, {
          status: 302,
          headers: { location: options.blocked },
        });
      if (options.redirected && !url.includes('?'))
        return new Response(null, {
          status: 303,
          headers: {
            location: `https://idp.nature.com/authorize?response_type=cookie&client_id=grover&redirect_uri=${encodeURIComponent(URL)}`,
          },
        });
      return new Response(options.html ?? natureHtml());
    }
    if (url.startsWith('https://idp.nature.com/authorize'))
      return new Response(null, {
        status: 302,
        headers: { location: URL + '?error=cookies_not_supported&code=public' },
      });
    throw new Error('Unexpected request ' + url);
  }) as typeof fetch;
  return { service: createPaperService(fetcher), calls };
}

test('missing archive full text falls back to Nature, verifies references, caches and refreshes', async () => {
  const { service, calls } = serviceFixture({ redirected: true });
  const result = await service.paper(URL);
  assert.equal(result.reading?.status, 'full_text');
  assert.equal(result.checks.mentions, 'complete');
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(
    result.structures.map((s) => s.id),
    ['2LCL', '2OUG']
  );
  assert.ok(
    result.structures.every(
      (s) => s.relations[0].source === 'Nature Article Reference'
    )
  );
  const count = calls.length;
  await service.paper(DOI);
  assert.equal(calls.length, count);
  await service.paper(URL, { refresh: true });
  assert.ok(calls.length > count);
});

test('Nature fallback also works without a PMC record, but existing archive text remains preferred', async () => {
  const first = serviceFixture({ noPmc: true });
  assert.equal((await first.service.paper(URL)).reading?.sourceUrl, URL);
  const second = serviceFixture({
    xml: '<article><body><p>Available archive paper.</p></body></article>',
  });
  assert.equal((await second.service.paper(URL)).reading?.status, 'full_text');
  assert.ok(!second.calls.some((u) => u.startsWith(URL)));
});

test('paywall, wrong article, malformed HTML and disallowed redirects keep the abstract usable', async () => {
  for (const options of [
    {
      html: natureHtml().replace(
        '<article>',
        '<article><div class="c-article-paywall">Subscribe</div>'
      ),
    },
    { html: natureHtml().replaceAll(DOI, '10.1038/other') },
    { html: '<html>Service unavailable</html>' },
    { blocked: 'http://127.0.0.1/private' },
    { blocked: URL },
  ]) {
    const { service, calls } = serviceFixture(options);
    const result = await service.paper(URL);
    assert.equal(result.reading?.status, 'abstract');
    assert.match(JSON.stringify(result.reading), /Available abstract/);
    assert.ok(result.warnings.length || result.reading!.notes.length);
    assert.ok(!calls.some((u) => u.includes('127.0.0.1')));
    assert.ok(calls.filter((u) => u.startsWith(URL)).length <= 5);
  }
});
