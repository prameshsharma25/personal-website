import test from 'node:test';
import assert from 'node:assert/strict';
import {
  paperIdentifier,
  pdbIdentifier,
  linkedPdbIds,
  primaryCitationQuery,
  normalizeStructure,
  displayPaperAuthor,
  paperUrl,
  type Paper,
} from '../lib/paper-structures';
import {
  createPaperService,
  boundedPaperText,
  PaperRequestError,
} from '../lib/paper-structures-server';
import handler, { createPaperHandler } from '../pages/api/paper-structures';
import type { NextApiRequest, NextApiResponse } from 'next';

const DOI = '10.1016/j.cell.2012.05.042';
const paper: Paper = {
  title: 'RfaH',
  doi: DOI,
  pmid: '22817892',
  pmcid: 'PMC3430373',
  authors: [],
  journal: 'Cell',
  year: '2012',
  openAccess: true,
};
const entry = (id = '2LCL') => ({
  rcsb_id: id,
  struct: { title: 'RfaH domain' },
  exptl: [{ method: 'SOLUTION NMR' }],
  rcsb_entry_info: { resolution_combined: null },
  rcsb_primary_citation: {
    title: 'RfaH',
    pdbx_database_id_DOI: DOI,
    pdbx_database_id_PubMed: 22817892,
  },
  polymer_entities: [
    {
      rcsb_polymer_entity: { pdbx_description: 'RfaH' },
      rcsb_polymer_entity_container_identifiers: {
        auth_asym_ids: ['A'],
        uniprot_ids: ['P0AFW0'],
      },
      rcsb_entity_source_organism: [
        { ncbi_scientific_name: 'Escherichia coli' },
      ],
    },
  ],
});
const metadata = () => ({
  resultList: {
    result: [
      {
        id: paper.pmid,
        source: 'MED',
        doi: DOI,
        pmcid: paper.pmcid,
        title: paper.title,
        isOpenAccess: 'Y',
        pubYear: '2012',
        authorList: { author: [{ fullName: 'Porter LL' }] },
      },
    ],
  },
});
const response = (data: unknown) =>
  new Response(JSON.stringify(data), {
    headers: { 'content-type': 'application/json' },
  });
function fixture(
  options: {
    primary?: unknown;
    xml?: string;
    entries?: unknown[];
    fail?: string;
  } = {}
) {
  const calls: string[] = [];
  const request = (async (url: string, init?: RequestInit) => {
    calls.push(url);
    if (options.fail && url.includes(options.fail))
      return new Response('', { status: 503 });
    if (url.includes('/search?')) return response(metadata());
    if (url.includes('/fullTextXML'))
      return new Response(
        options.xml ?? '<article><body><p>No archive links.</p></body></article>'
      );
    if (url.includes('search.rcsb'))
      return options.primary === null
        ? new Response(null, { status: 204 })
        : response(
            options.primary ?? {
              total_count: 1,
              result_set: [{ identifier: '2LCL' }],
            }
          );
    if (url.includes('graphql'))
      return response({ data: { entries: options.entries ?? [entry()] } });
    if (url.includes('api.crossref'))
      return response({ message: { DOI, title: ['RfaH'] } });
    throw new Error(`Unexpected provider ${url}`);
  }) as typeof fetch;
  return { service: createPaperService(request), calls };
}

test('DOI and PubMed inputs normalize without accepting arbitrary URLs or query injection', () => {
  for (const value of [
    DOI,
    `doi: ${DOI.toUpperCase()}`,
    `https://doi.org/${DOI}`,
    `https://dx.doi.org/${DOI}?utm_source=test`,
  ])
    assert.deepEqual(paperIdentifier(value), { kind: 'doi', value: DOI });
  for (const value of [
    '22817892',
    'PMID:22817892',
    'https://pubmed.ncbi.nlm.nih.gov/22817892/',
  ])
    assert.deepEqual(paperIdentifier(value), {
      kind: 'pmid',
      value: '22817892',
    });
  for (const value of [
    '',
    '0',
    '9999999999',
    'https://evil.example/10.1234/x',
    'https://doi.org@evil.example/x',
    'https://user:pass@doi.org/10.1234/x',
    '10.1234/x" OR *',
    '10.1234/a\0b',
    '10.1234/a\\b',
    'https://doi.org/%ZZ',
    'x'.repeat(401),
  ])
    assert.throws(() => paperIdentifier(value));
});
test('PMC and Europe PMC links preserve their record type and strip view parameters', () => {
  for (const value of [
    'PMC9134877',
    'pmcid: pmc9134877',
    'https://pmc.ncbi.nlm.nih.gov/articles/PMC9134877/',
    'https://pmc.ncbi.nlm.nih.gov/articles/9134877/?report=reader#sec3',
    'pmc.ncbi.nlm.nih.gov/articles/PMC9134877/',
    'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9134877/',
    'https://pmc.ncbi.nlm.nih.gov/articles/PMC9134877/pdf/pro-31-e4353.pdf',
    'https://europepmc.org/articles/PMC9134877',
    'https://europepmc.org/article/PMC/PMC9134877',
    'https://europepmc.org/abstract/PMC/PMC9134877',
  ])
    assert.deepEqual(
      paperIdentifier(value),
      { kind: 'pmcid', value: 'PMC9134877' },
      value
    );
  for (const value of [
    'https://europepmc.org/article/MED/22817892',
    'https://europepmc.org/abstract/MED/22817892?utm_source=test',
    'https://www.ncbi.nlm.nih.gov/pubmed/22817892',
  ])
    assert.deepEqual(paperIdentifier(value), {
      kind: 'pmid',
      value: '22817892',
    });
});
test('publisher and preprint URLs resolve their registered DOI without fetching the URL', () => {
  for (const [url, doi] of [
    [
      'https://www.nature.com/articles/s41467-023-38519-0?utm_source=x#Sec1',
      '10.1038/s41467-023-38519-0',
    ],
    [
      'https://www.nature.com/articles/s41467-023-38519-0.pdf',
      '10.1038/s41467-023-38519-0',
    ],
    [
      'https://www.science.org/doi/10.1126/science.abb2762',
      '10.1126/science.abb2762',
    ],
    [
      'https://www.science.org/doi/epdf/10.1126/science.abb2762',
      '10.1126/science.abb2762',
    ],
    [
      'https://www.pnas.org/doi/full/10.1073/pnas.2019418118',
      '10.1073/pnas.2019418118',
    ],
    [
      'https://onlinelibrary.wiley.com/doi/10.1002/pro.4353',
      '10.1002/pro.4353',
    ],
    [
      'https://onlinelibrary.wiley.com/doi/pdfdirect/10.1002/pro.4353',
      '10.1002/pro.4353',
    ],
    [
      'https://currentprotocols.onlinelibrary.wiley.com/doi/10.1002/cpz1.694',
      '10.1002/cpz1.694',
    ],
    [
      'https://link.springer.com/article/10.1007/s10930-023-10140-1',
      '10.1007/s10930-023-10140-1',
    ],
    [
      'https://link.springer.com/content/pdf/10.1007%2Fs10930-023-10140-1.pdf',
      '10.1007/s10930-023-10140-1',
    ],
    [
      'https://bmcbiol.biomedcentral.com/articles/10.1186/s12915-020-00884-2',
      '10.1186/s12915-020-00884-2',
    ],
    [
      'https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0123456',
      '10.1371/journal.pone.0123456',
    ],
    [
      'https://journals.plos.org/plosone/article/file?id=10.1371%2Fjournal.pone.0123456&type=printable',
      '10.1371/journal.pone.0123456',
    ],
    ['https://pubs.acs.org/doi/abs/10.1021/bi2010387', '10.1021/bi2010387'],
    [
      'https://journals.asm.org/doi/10.1128/mbio.00123-24',
      '10.1128/mbio.00123-24',
    ],
    [
      'https://www.tandfonline.com/doi/full/10.1080/07391102.2021.1883111',
      '10.1080/07391102.2021.1883111',
    ],
    [
      'https://royalsocietypublishing.org/doi/10.1098/rsif.2020.0575',
      '10.1098/rsif.2020.0575',
    ],
    ['https://elifesciences.org/articles/77742', '10.7554/elife.77742'],
    [
      'https://www.biorxiv.org/content/10.1101/2024.03.26.586828v2.full.pdf',
      '10.1101/2024.03.26.586828',
    ],
    [
      'https://www.biorxiv.org/content/10.1101/123456v1.abstract',
      '10.1101/123456',
    ],
    [
      'https://www.medrxiv.org/content/10.1101/2022.03.02.22271694v1',
      '10.1101/2022.03.02.22271694',
    ],
  ]) {
    assert.deepEqual(paperIdentifier(url), { kind: 'doi', value: doi }, url);
    const trailingSlash = new URL(url);
    trailingSlash.pathname += '/';
    assert.deepEqual(
      paperIdentifier(trailingSlash.href),
      { kind: 'doi', value: doi },
      trailingSlash.href
    );
  }
});
test('lookalike hosts, malformed records, conflicting IDs, and opaque links fail before networking', async () => {
  const f = fixture();
  for (const value of [
    'PMC0',
    'PMC9134877 OR *',
    'PMID:PMC9134877',
    'DOI:22817892',
    'https://pmc.ncbi.nlm.nih.gov.evil.example/articles/PMC9134877/',
    'https://evil.example/?id=PMC9134877',
    'https://user:pass@pmc.ncbi.nlm.nih.gov/articles/PMC9134877/',
    'https://pmc.ncbi.nlm.nih.gov:1234/articles/PMC9134877/',
    'https://pmc.ncbi.nlm.nih.gov/articles/PMC9134877/another-paper',
    'https://europepmc.org/search?query=PMCID:PMC9134877',
    'https://www.nature.com/articles/%ZZ',
    'https://www.science.org/doi/10.1234/a%22%20OR%20*',
    'https://www.science.org/doi/10.1234/a%00',
    'https://journals.plos.org/plosone/article?id=10.1234/a&id=10.1234/b',
    'https://journals.plos.org/plosone/article?id=22817892',
    'https://doi.org/22817892',
    'https://www.sciencedirect.com/science/article/pii/S0092867412006087',
    'https://biorxiv.org.evil.example/content/10.1101/123456',
    'file:///articles/PMC9134877',
    'http://127.0.0.1/10.1234/a',
    'https://doi.org/10.1234/x?tracking=' + 'x'.repeat(2048),
  ])
    await assert.rejects(
      f.service.paper(value),
      (e: unknown) => e instanceof PaperRequestError && e.status === 400,
      value
    );
  assert.deepEqual(f.calls, []);
});
test('PMC resolves DOI and PMID before discovery and shares cached work across URL forms', async () => {
  const f = fixture();
  const results = await Promise.all([
    f.service.paper('PMC3430373'),
    f.service.paper('https://pmc.ncbi.nlm.nih.gov/articles/PMC3430373/'),
    f.service.paper('https://europepmc.org/articles/PMC3430373'),
  ]);
  assert.equal(results[0].paper.doi, DOI);
  assert.equal(results[0].structures[0].id, '2LCL');
  assert.deepEqual(results[0], results[1]);
  assert.equal(
    new URL(f.calls[0]).searchParams.get('query'),
    'PMCID:PMC3430373'
  );
  assert.equal(f.calls.filter((u) => u.includes('/search?')).length, 1);
});
test('PMC lookup verifies exact returned identity and preserves not found versus outage', async () => {
  await assert.rejects(
    fixture().service.paper('PMC9134877'),
    (e: unknown) => e instanceof PaperRequestError && e.status === 404
  );
  await assert.rejects(
    fixture({ fail: '/search?' }).service.paper('PMC9134877'),
    (e: unknown) => e instanceof PaperRequestError && e.status === 502
  );
});
test('PMC articles with no DOI or PMID still check full text without an invalid primary query', async () => {
  const calls: string[] = [];
  const service = createPaperService((async (url: string) => {
    calls.push(url);
    if (url.includes('/search?'))
      return response({
        resultList: {
          result: [
            {
              id: 'PMC9134877',
              source: 'PMC',
              pmcid: 'PMC9134877',
              title: 'PMC only fixture',
              isOpenAccess: 'Y',
            },
          ],
        },
      });
    if (url.endsWith('/fullTextXML'))
      return new Response(
        '<article><body><p><ext-link href="https://www.rcsb.org/structure/2LCL">2LCL</ext-link></p></body></article>'
      );
    if (url.includes('graphql'))
      return response({ data: { entries: [entry()] } });
    throw new Error('Unexpected primary query');
  }) as typeof fetch);
  const result = await service.paper('PMC9134877');
  assert.equal(result.checks.primary, 'not_available');
  assert.equal(result.checks.mentions, 'complete');
  assert.equal(result.structures[0].id, '2LCL');
  assert.equal(result.structures[0].relations[0].kind, 'mentioned');
  assert.equal(
    paperUrl(result.paper),
    'https://pmc.ncbi.nlm.nih.gov/articles/PMC9134877/'
  );
  assert.ok(!calls.some((url) => url.includes('search.rcsb')));
});
test('archive IDs normalize case and extended legacy IDs', () => {
  assert.equal(pdbIdentifier('2lcl'), '2LCL');
  assert.equal(pdbIdentifier('pdb_00002lcl'), '2LCL');
  assert.equal(pdbIdentifier('pdb_10000001'), 'pdb_10000001');
  for (const id of [
    'ABCD',
    '../2LCL',
    '2LCL.cif',
    'https://rcsb.org/2LCL',
    '2LCL?x=1',
  ])
    assert.equal(pdbIdentifier(id), null);
});
test('only explicit archive links outside the bibliography count as evidence', () => {
  const xml = `<article><body><p>2023 5XSO 2OUG is plain text.</p>
    <ext-link xlink:href="https://doi.org/10.2210/pdb5SXO/pdb">5XSO</ext-link>
    <ext-link xlink:href="https://www.rcsb.org/structure/2lcl">2LCL</ext-link>
    <ext-link href="http://www.rcsb.org/pdb/explore/explore.do?structureId=2LCL&amp;x=y" />
    <ext-link href="https://www.ebi.ac.uk/pdbe/entry/pdb/4kfc" />
    <ext-link href="https://rcsb.org.evil.example/structure/1H0M" />
    <ext-link href="https://user@rcsb.org/structure/1H0M" />
    <ext-link href="file:///structure/1H0M" /></body>
    <back><ref-list><ref><ext-link href="https://www.rcsb.org/structure/2OUG" /></ref></ref-list></back></article>`;
  assert.deepEqual(linkedPdbIds(xml), ['5SXO', '2LCL', '4KFC']);
});
test('search uses the supported primary DOI and PubMed attributes', () => {
  assert.equal(
    (primaryCitationQuery(paper).query as any).parameters.attribute,
    'rcsb_primary_citation.pdbx_database_id_DOI'
  );
  const query = primaryCitationQuery({ ...paper, doi: null });
  assert.deepEqual((query.query as any).parameters, {
    attribute: 'rcsb_pubmed_container_identifiers.pubmed_id',
    operator: 'equals',
    value: 22817892,
  });
  assert.equal(query.request_options.paginate.rows, 60);
});

test('printed PDB DOIs resolve publisher text typos without guessing bare accessions', () => {
  const text =
    '<article><body>5XSO [10.2210/pdb5SXO/pdb], 4KFC [10.2210/pdb4KFC/pdb], 1H0M [10.2210/pdb1H0M/pdb], and 4HF1 [10.2210/pdb4HF1/pdb]. 2023 is a year.</body><ref-list>10.2210/pdb2OUG/pdb</ref-list></article>';
  assert.deepEqual(linkedPdbIds(text), ['5SXO', '4KFC', '1H0M', '4HF1']);
});
test('NMR records retain null resolution and source chain mappings', () => {
  const result = normalizeStructure(entry(), []);
  assert.equal(result.resolution, null);
  assert.deepEqual(result.methods, ['SOLUTION NMR']);
  assert.deepEqual(result.proteins[0].accessions, ['P0AFW0']);
  assert.deepEqual(result.proteins[0].chains, ['A']);
  assert.equal(displayPaperAuthor('Porter LL'), 'Dr. Lauren Porter');
  assert.equal(displayPaperAuthor('Chakravarty D'), 'Dr. Devlina Chakravarty');
});
test('deposition and full text relations merge without turning older structures into deposits', async () => {
  const f = fixture({
    xml: '<article><ext-link href="https://www.rcsb.org/structure/2LCL"/><ext-link href="https://www.rcsb.org/structure/2OUG"/></article>',
    entries: [entry('2OUG'), entry(), entry()],
  });
  const result = await f.service.paper(DOI);
  assert.equal(result.totalPrimary, 1);
  assert.equal(result.totalMentioned, 2);
  assert.equal(result.structures.length, 2);
  assert.deepEqual(
    result.structures.map((s) => s.id),
    ['2LCL', '2OUG']
  );
  assert.deepEqual(
    result.structures[0].relations.map((r) => r.kind),
    ['primary', 'mentioned']
  );
  assert.deepEqual(
    result.structures[1].relations.map((r) => r.kind),
    ['mentioned']
  );
});
test('verified results are cached and concurrent identical lookups share requests', async () => {
  const f = fixture();
  const results = await Promise.all([
    f.service.paper(DOI),
    f.service.paper(DOI.toUpperCase()),
    f.service.paper(`https://doi.org/${DOI}`),
  ]);
  assert.deepEqual(results[0], results[1]);
  const count = f.calls.length;
  await f.service.paper(DOI);
  assert.equal(f.calls.length, count);
  assert.equal(f.calls.filter((url) => url.includes('/search?')).length, 1);
});
test('refresh bypasses cached discovery and replaces the normal lookup result', async () => {
  const options = {
    xml: '<article><body><p>Old passage.</p></body></article>',
  };
  const f = fixture(options);
  const original = await f.service.paper(DOI);
  options.xml = '<article><body><p>Updated passage.</p></body></article>';
  assert.deepEqual(await f.service.paper(DOI), original);
  const refreshed = await f.service.paper(DOI, { refresh: true });
  assert.match(JSON.stringify(refreshed.reading), /Updated passage/);
  assert.deepEqual(await f.service.paper(DOI), refreshed);
  assert.equal(f.calls.filter((url) => url.includes('/search?')).length, 2);
});

test('a DOI preprint record without PMC metadata resolves its exact archive record', async () => {
  const service = createPaperService((async (url: string) => {
    if (url.includes('/idconv/'))
      return response({ records: [{ doi: DOI, pmcid: paper.pmcid }] });
    if (url.includes('/search?')) {
      const data = metadata();
      if (new URL(url).searchParams.get('query')!.startsWith('DOI:')) {
        Object.assign(data.resultList.result[0], {
          source: 'PPR',
          id: 'PPR123',
          pmcid: undefined,
          isOpenAccess: 'N',
        });
      }
      return response(data);
    }
    if (url.endsWith('/fullTextXML'))
      return new Response(
        '<article><body><p>Recovered full text.</p></body></article>'
      );
    if (url.includes('search.rcsb')) return new Response(null, { status: 204 });
    throw Error('Unexpected provider');
  }) as typeof fetch);
  const found = await service.paper(DOI);
  assert.equal(found.paper.pmcid, paper.pmcid);
  assert.equal(found.reading?.status, 'full_text');
  assert.match(JSON.stringify(found.reading), /Recovered full text/);
});

test('PubMed resolves the same paper before archive discovery', async () => {
  const f = fixture();
  const result = await f.service.paper('22817892');
  assert.equal(result.paper.doi, DOI);
  assert.equal(result.structures[0].id, '2LCL');
  assert.match(
    new URL(f.calls[0]).searchParams.get('query')!,
    /EXT_ID:22817892 AND SRC:MED/
  );
});
test('a confirmed empty archive result is different from an unavailable provider', async () => {
  const empty = await fixture({ primary: null }).service.paper(DOI);
  assert.equal(empty.structures.length, 0);
  assert.equal(empty.checks.primary, 'complete');
  assert.deepEqual(empty.warnings, []);
  const f = fixture({ fail: 'search.rcsb' });
  const failed = await f.service.paper(DOI);
  assert.equal(failed.checks.primary, 'unavailable');
  assert.ok(failed.warnings.length);
  const count = f.calls.length;
  await f.service.paper(DOI);
  assert.ok(f.calls.length > count);
});
test('Crossref fallback during Europe PMC failure remains a partial result and can retry', async () => {
  const f = fixture({ fail: '/search?' });
  const result = await f.service.paper(DOI);
  assert.equal(result.paper.title, 'RfaH');
  assert.equal(result.checks.mentions, 'unavailable');
  assert.match(result.warnings.join(' '), /Crossref/);
  const count = f.calls.length;
  await f.service.paper(DOI);
  assert.ok(f.calls.length > count);
});
test('unavailable or malformed article XML never masquerades as a complete search', async () => {
  for (const options of [
    { fail: '/fullTextXML' },
    { xml: '<html>Provider error</html>' },
  ]) {
    const result = await fixture(options).service.paper(DOI);
    assert.equal(result.checks.mentions, 'unavailable');
    assert.ok(result.warnings.length);
    assert.equal(result.structures.length, 1);
  }
});
test('archive outages and missing or mismatched records are explicit and retryable', async () => {
  for (const options of [
    { fail: 'graphql' },
    { entries: [null] },
    { entries: [entry('1H0M')] },
    {
      entries: [
        {
          ...entry(),
          rcsb_primary_citation: { pdbx_database_id_DOI: '10.1234/other' },
        },
      ],
    },
  ]) {
    const result = await fixture(options).service.paper(DOI);
    assert.deepEqual(result.unresolved, ['2LCL']);
    assert.equal(result.structures.length, 0);
  }
});
test('large result sets report truncation and bound GraphQL requests to sixty records', async () => {
  const hits = Array.from({ length: 65 }, (_, i) => ({
    identifier: `1${String(i).padStart(3, '0')}`,
  }));
  const f = fixture({
    primary: { total_count: 65, result_set: hits },
    entries: hits.map((h) => entry(h.identifier)),
  });
  const result = await f.service.paper(DOI);
  assert.equal(result.structures.length, 60);
  assert.equal(result.truncated, true);
  assert.equal(result.totalPrimary, 65);
});
test('invalid IDs never reach the network', async () => {
  const f = fixture();
  await assert.rejects(
    f.service.paper('http://localhost/secret'),
    (e: unknown) => e instanceof PaperRequestError && e.status === 400
  );
  await assert.rejects(
    f.service.structure('../secret'),
    (e: unknown) => e instanceof PaperRequestError && e.status === 400
  );
  assert.deepEqual(f.calls, []);
});
test('missing metadata returns 404; transient metadata failures return 502', async () => {
  const service = createPaperService((async (url: string) =>
    url.includes('crossref')
      ? new Response('', { status: 404 })
      : response({ resultList: { result: [] } })) as typeof fetch);
  await assert.rejects(
    service.paper(DOI),
    (e: unknown) => e instanceof PaperRequestError && e.status === 404
  );
  await assert.rejects(
    fixture({ fail: '/search?' }).service.paper('22817892'),
    (e: unknown) => e instanceof PaperRequestError && e.status === 502
  );
});
test('oversized provider streams are cancelled and file URLs stay fixed to the archive', async () => {
  let cancelled = false;
  await assert.rejects(
    boundedPaperText(
      new Response(
        new ReadableStream({
          pull(c) {
            c.enqueue(new Uint8Array(5));
          },
          cancel() {
            cancelled = true;
          },
        })
      ),
      4
    ),
    (e: unknown) => e instanceof PaperRequestError && e.status === 413
  );
  assert.equal(cancelled, true);
  const calls: string[] = [];
  const service = createPaperService((async (
    url: string,
    init: RequestInit
  ) => {
    calls.push(url);
    assert.equal(init.redirect, 'error');
    return new Response('data_2LCL\n_atom_site.id');
  }) as typeof fetch);
  const result = await service.structure('2lcl');
  assert.equal(result.name, '2LCL.cif');
  assert.deepEqual(calls, ['https://files.rcsb.org/download/2LCL.cif']);
});
test('invalid coordinate responses do not enter the viewer', async () => {
  const service = createPaperService(
    (async () => new Response('<html>Sorry</html>')) as typeof fetch
  );
  await assert.rejects(
    service.structure('2LCL'),
    /usable structure coordinates/
  );
});
test('API rejects methods, missing IDs, duplicate query parameters, and unknown kinds', async () => {
  for (const [method, query, code] of [
    ['POST', { kind: 'paper', id: DOI }, 405],
    ['GET', {}, 400],
    ['GET', { kind: ['paper'], id: DOI }, 400],
    ['GET', { kind: 'paper', id: [DOI] }, 400],
    ['GET', { kind: 'url', id: DOI }, 400],
  ] as const) {
    let status = 0;
    let body: any;
    const headers: Record<string, string> = {};
    const res = {
      setHeader(k: string, v: string) {
        headers[k] = v;
      },
      status(c: number) {
        status = c;
        return this;
      },
      json(b: unknown) {
        body = b;
        return this;
      },
    };
    await handler({ method, query } as any, res as any);
    assert.equal(status, code);
    assert.ok(body.error);
    assert.equal(headers['Cache-Control'], 'no-store');
  }
});

test('simultaneous refreshes share fresh work and late older lookups cannot overwrite it', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let lookups = 0;
  const service = createPaperService((async (
    url: string,
    init?: RequestInit
  ) => {
    assert.equal(init?.cache, 'no-store');
    if (url.includes('/search?')) {
      const number = ++lookups;
      if (number === 1) await gate;
      const data = metadata();
      data.resultList.result[0].title =
        number === 1 ? 'Old Lookup' : 'Fresh Lookup';
      return response(data);
    }
    if (url.endsWith('/fullTextXML'))
      return new Response('<article><body><p>Paper text.</p></body></article>');
    if (url.includes('search.rcsb')) return new Response(null, { status: 204 });
    throw Error('Unexpected provider');
  }) as typeof fetch);
  const older = service.paper(DOI);
  const [first, second] = await Promise.all([
    service.paper(DOI, { refresh: true }),
    service.paper(DOI, { refresh: true }),
  ]);
  assert.equal(lookups, 2);
  assert.deepEqual(first, second);
  assert.equal(first.paper.title, 'Fresh Lookup');
  release();
  assert.equal((await older).paper.title, 'Old Lookup');
  assert.equal((await service.paper(DOI)).paper.title, 'Fresh Lookup');
  assert.equal(lookups, 2);
});

test('an incomplete refresh invalidates the old cache so a retry fetches new data', async () => {
  const options = { fail: '' };
  const f = fixture(options);
  await f.service.paper(DOI);
  options.fail = '/fullTextXML';
  const incomplete = await f.service.paper(DOI, { refresh: true });
  assert.equal(incomplete.checks.mentions, 'unavailable');
  options.fail = '';
  assert.equal((await f.service.paper(DOI)).checks.mentions, 'complete');
  assert.equal(f.calls.filter((url) => url.includes('/search?')).length, 3);
});

for (const scenario of [
  'wrong-doi',
  'invalid-id',
  'embargo',
  'wrong-archive',
  'outage',
]) {
  test(`DOI archive recovery handles ${scenario} without loading unrelated text`, async () => {
    const calls: string[] = [];
    const service = createPaperService((async (url: string) => {
      calls.push(url);
      if (url.includes('/idconv/')) {
        if (scenario === 'outage') throw Error('Unavailable');
        return response({
          records: [
            {
              doi: scenario === 'wrong-doi' ? '10.1234/unrelated' : DOI,
              pmcid: scenario === 'invalid-id' ? '../private' : paper.pmcid,
              live: scenario === 'embargo' ? false : true,
            },
          ],
        });
      }
      if (url.includes('/search?')) {
        const data = metadata();
        if (new URL(url).searchParams.get('query')!.startsWith('DOI:')) {
          Object.assign(data.resultList.result[0], {
            source: 'PPR',
            pmcid: undefined,
            isOpenAccess: 'N',
          });
        } else if (scenario === 'wrong-archive')
          data.resultList.result[0].doi = '10.1234/other';
        return response(data);
      }
      if (url.includes('search.rcsb'))
        return new Response(null, { status: 204 });
      throw Error('Unexpected provider');
    }) as typeof fetch);
    const found = await service.paper(DOI);
    assert.equal(found.paper.pmcid, null);
    assert.equal(found.paper.doi, DOI);
    assert.ok(!calls.some((url) => url.endsWith('/fullTextXML')));
    if (['wrong-archive', 'outage'].includes(scenario)) {
      assert.equal(found.checks.mentions, 'unavailable');
      const count = calls.length;
      await service.paper(DOI);
      assert.ok(calls.length > count);
    }
  });
}

test('refresh API bypasses service cache and forbids HTTP caching while normal reads remain cacheable', async () => {
  const options = { xml: '<article><body><p>Old text.</p></body></article>' };
  const local = createPaperHandler(fixture(options).service);
  async function call(query: Record<string, unknown>) {
    let status = 0;
    let body: unknown;
    const headers: Record<string, string> = {};
    const res = {
      setHeader(k: string, v: string) {
        headers[k] = v;
      },
      status(code: number) {
        status = code;
        return this;
      },
      json(value: unknown) {
        body = value;
        return this;
      },
    };
    await local(
      { method: 'GET', query } as NextApiRequest,
      res as unknown as NextApiResponse
    );
    return { status, body, headers };
  }
  const normal = await call({ kind: 'paper', id: DOI });
  assert.equal(normal.status, 200);
  assert.match(normal.headers['Cache-Control'], /max-age=300/);
  options.xml = '<article><body><p>Fresh text.</p></body></article>';
  const fresh = await call({ kind: 'paper', id: DOI, refresh: '1' });
  assert.equal(fresh.headers['Cache-Control'], 'no-store');
  assert.match(JSON.stringify(fresh.body), /Fresh text/);
  for (const query of [
    { kind: 'paper', id: DOI, refresh: ['1', '1'] },
    { kind: 'paper', id: DOI, refresh: 'true' },
    { kind: 'structure', id: '2LCL', refresh: '1' },
  ]) {
    const invalid = await call(query);
    assert.equal(invalid.status, 400);
    assert.equal(invalid.headers['Cache-Control'], 'no-store');
  }
});
