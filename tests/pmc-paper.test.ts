import test from 'node:test';
import assert from 'node:assert/strict';
import { readPmcArticle } from '../lib/pmc-paper';
import { createPaperService } from '../lib/paper-structures-server';
import {
  pmcXml,
  PMC_ID,
  PMC_DOI,
  PMC_URL,
  PMC_STRUCTURES,
} from './fixtures/pmc-article';

test('NCBI article sets preserve full text, captions, attribution and reference candidates', () => {
  const reading = readPmcArticle(pmcXml(), PMC_ID, PMC_DOI)!;
  assert.equal(reading.status, 'full_text');
  assert.equal(reading.sourceUrl, PMC_URL);
  assert.equal(
    reading.license?.url,
    'https://creativecommons.org/publicdomain/zero/1.0/'
  );
  assert.deepEqual(
    [
      ...new Set(reading.blocks.flatMap((b) => b.mentions.map((m) => m.id))),
    ].sort(),
    PMC_STRUCTURES
  );
  assert.equal(
    reading.blocks.find((b) => b.figure)?.sourceUrl,
    PMC_URL + '#fig1'
  );
  assert.equal(
    reading.blocks.find((b) => b.figure)?.figure?.images[0].file,
    'figure1.webp'
  );
  assert.ok(!reading.blocks.some((b) => b.text.includes('bibliography')));
  const legacy = pmcXml()
    .replace('<pmc-articleset>', '')
    .replace('</pmc-articleset>', '')
    .replace('pub-id-type="pmcid">PMC12776252', 'pub-id-type="pmc">12776252');
  assert.equal(readPmcArticle(legacy, PMC_ID, PMC_DOI)?.status, 'full_text');
});

test('wrong identities, multiple articles, error payloads and unsafe XML never supply paper text', () => {
  for (const xml of [
    pmcXml().replace(PMC_ID, 'PMC999'),
    pmcXml().replace(PMC_DOI, '10.1234/other'),
    pmcXml().replace(
      '<article-id pub-id-type="pmcid">',
      '<article-id pub-id-type="other">'
    ),
    pmcXml().replace(
      '</article-meta>',
      '<article-id pub-id-type="pmcid">PMC999</article-id></article-meta>'
    ),
    pmcXml().replace('</pmc-articleset>', '<article/></pmc-articleset>'),
    '<eFetchResult><ERROR>Record unavailable</ERROR></eFetchResult>',
    '<pmc-articleset><article>',
    '<!DOCTYPE article [<!ENTITY x "secret">]>' + pmcXml(),
    'x'.repeat(4 * 1024 * 1024 + 1),
    pmcXml()
      .replace('<p id="states">', '<p id="states">' + '<italic>'.repeat(70))
      .replace(
        'are discussed here.</p>',
        'are discussed here.' + '</italic>'.repeat(70) + '</p>'
      ),
  ])
    assert.throws(() => readPmcArticle(xml, PMC_ID, PMC_DOI));
  assert.equal(
    readPmcArticle(
      pmcXml().replace(/<body>[\s\S]*?<\/body>/, ''),
      PMC_ID,
      PMC_DOI
    ),
    null
  );
  assert.equal(
    readPmcArticle(
      pmcXml().replace(/<body>[\s\S]*?<\/body>/, '<body/>'),
      PMC_ID,
      PMC_DOI
    ),
    null
  );
});

function fixture(
  options: {
    ebi?: 'timeout' | 'invalid' | '404' | 'success';
    ncbi?: string | number;
    openAccess?: boolean;
    primary?: boolean;
    unresolved?: string;
  } = {}
) {
  const calls: string[] = [];
  const service = createPaperService((async (
    input: string,
    init?: RequestInit
  ) => {
    const url = String(input);
    calls.push(url);
    const json = (data: unknown) => new Response(JSON.stringify(data));
    if (url.includes('/search?'))
      return json({
        resultList: {
          result: [
            {
              title: 'Archive Recovery Fixture',
              id: '41509248',
              source: 'MED',
              doi: PMC_DOI,
              pmcid: PMC_ID,
              isOpenAccess: options.openAccess === false ? 'N' : 'Y',
              abstractText: 'Available abstract.',
            },
          ],
        },
      });
    if (url.endsWith('/fullTextXML')) {
      if (options.ebi === 'success')
        return new Response(
          '<article><body><p>PDB ID: 1J9O.</p></body></article>'
        );
      if (options.ebi === 'invalid')
        return new Response('<html>Temporary error</html>');
      if (options.ebi === '404') return new Response('', { status: 404 });
      throw new DOMException('Timeout', 'TimeoutError');
    }
    if (url.startsWith('https://eutils.ncbi.nlm.nih.gov/')) {
      const target = new URL(url);
      assert.equal(target.pathname, '/entrez/eutils/efetch.fcgi');
      assert.equal(target.searchParams.get('id'), '12776252');
      assert.equal(target.searchParams.get('db'), 'pmc');
      assert.equal(init?.redirect, 'error');
      assert.equal(init?.cache, 'no-store');
      assert.equal(
        (init?.headers as Record<string, string>).Accept,
        'application/xml'
      );
      assert.ok(init?.signal);
      return typeof options.ncbi === 'number'
        ? new Response('', { status: options.ncbi })
        : new Response(options.ncbi ?? pmcXml());
    }
    if (url.includes('search.rcsb.org'))
      return options.primary
        ? json({ total_count: 1, result_set: [{ identifier: '1J9O' }] })
        : new Response(null, { status: 204 });
    if (url.includes('data.rcsb.org')) {
      const ids: string[] = JSON.parse(String(init?.body)).variables.ids;
      return json({
        data: {
          entries: ids
            .filter((id) => id !== options.unresolved)
            .map((id) => ({
              rcsb_id: id,
              struct: { title: 'Structure ' + id },
              exptl: [],
              polymer_entities: [],
              rcsb_primary_citation: {
                pdbx_database_id_DOI: options.primary ? PMC_DOI : null,
              },
            })),
        },
      });
    }
    if (url === PMC_URL) return new Response('');
    throw Error('Unexpected provider ' + url);
  }) as typeof fetch);
  return { service, calls };
}

test('a timed out, missing or malformed Europe PMC article recovers from NCBI and verifies all six structures', async () => {
  for (const ebi of ['timeout', '404', 'invalid'] as const) {
    const { service } = fixture({ ebi });
    const found = await service.paper(PMC_URL);
    assert.equal(found.reading?.status, 'full_text');
    assert.equal(found.checks.mentions, 'complete');
    assert.deepEqual(
      found.structures.map((s) => s.id),
      PMC_STRUCTURES
    );
    assert.equal(found.totalMentioned, 6);
    assert.deepEqual(found.warnings, []);
    assert.ok(
      found.structures.every((s) =>
        s.relations.some((r) => r.source === 'NCBI PMC Article Reference')
      )
    );
  }
});

test('recovered papers cache and refresh, and a lagging OA flag does not suppress available NCBI text', async () => {
  const { service, calls } = fixture({ openAccess: false });
  const found = await service.paper(PMC_ID);
  assert.equal(found.reading?.status, 'full_text');
  assert.ok(!calls.some((url) => url.endsWith('/fullTextXML')));
  const count = calls.length;
  await service.paper(PMC_ID);
  assert.equal(calls.length, count);
  await service.paper(PMC_ID, { refresh: true });
  assert.ok(calls.length > count);
  const existing = fixture({ ebi: 'success' });
  await existing.service.paper(PMC_ID);
  assert.ok(!existing.calls.some((url) => url.includes('efetch')));
});

test('failed recovery preserves the abstract and verified deposits and does not cache a false empty result', async () => {
  for (const ncbi of [
    503,
    404,
    '<ERROR>Not available</ERROR>',
    pmcXml().replace(PMC_ID, 'PMC999'),
  ]) {
    const { service, calls } = fixture({ ncbi, primary: true });
    const found = await service.paper(PMC_ID);
    assert.equal(found.reading?.status, 'abstract');
    assert.equal(found.checks.mentions, 'unavailable');
    assert.deepEqual(
      found.structures.map((s) => s.id),
      ['1J9O']
    );
    assert.ok(found.warnings.length);
    const count = calls.length;
    await service.paper(PMC_ID);
    assert.ok(calls.length > count);
  }
});

test('recovered article identifiers still require RCSB verification before becoming clickable', async () => {
  const { service } = fixture({ unresolved: '3WO2', primary: true });
  const found = await service.paper(PMC_ID);
  assert.deepEqual(found.unresolved, ['3WO2']);
  assert.ok(
    found.reading?.blocks.every((b) => b.mentions.every((m) => m.id !== '3WO2'))
  );
  assert.equal(
    found.structures.find((s) => s.id === '1J9O')?.relations.length,
    2
  );
});
