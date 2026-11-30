import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeProteinSearch,
  proteinSearchQuery,
} from '../lib/protein-search';
import {
  AnnotationRequestError,
  createAnnotationService,
} from '../lib/protein-annotations-server';
import handler from '../pages/api/protein-annotations';

const entry = {
  primaryAccession: 'Q96AE4',
  uniProtkbId: 'FUBP1_HUMAN',
  entryType: 'UniProtKB reviewed (Swiss-Prot)',
  proteinDescription: {
    recommendedName: {
      fullName: { value: 'Far upstream element-binding protein 1' },
    },
  },
  genes: [{ geneName: { value: 'FUBP1' } }],
  organism: { scientificName: 'Homo sapiens', commonName: 'Human' },
  sequence: { length: 644 },
};
const response = (results = [entry]) =>
  new Response(JSON.stringify({ results }));

test('search targets exact accessions and entry names, and treats descriptors as literal terms', () => {
  assert.equal(
    proteinSearchQuery(' q96ae4 ').providerQuery,
    'accession:Q96AE4'
  );
  assert.equal(
    proteinSearchQuery('fubp1_human').providerQuery,
    'id:FUBP1_HUMAN'
  );
  assert.deepEqual(proteinSearchQuery(' FUBP1   human '), {
    query: 'FUBP1 human',
    providerQuery: '"FUBP1" AND "human"*',
  });
  assert.equal(
    proteinSearchQuery('lysozyme OR *:*').providerQuery,
    '"lysozyme" AND "OR"'
  );
  assert.equal(
    proteinSearchQuery('element-binding').providerQuery,
    '"element\\-binding"*'
  );
  for (const value of [
    '',
    'a',
    '  ',
    '*:*',
    '---',
    'x'.repeat(121),
    'FUBP1\nHuman',
  ])
    assert.throws(() => proteinSearchQuery(value));
});
test('search retains identity, species, curation and sequence length while removing unrelated fields', () => {
  const result = normalizeProteinSearch(
    {
      results: [
        entry,
        entry,
        null,
        {},
        {
          ...entry,
          primaryAccession: 'P12345',
          entryType: 'UniProtKB unreviewed (TrEMBL)',
          genes: null,
          sequence: {},
          proteinDescription: {
            submissionNames: [{ fullName: { value: 'Predicted protein' } }],
          },
        },
      ],
    },
    'fubp1'
  );
  assert.equal(result.results.length, 2);
  assert.deepEqual(result.results[0], {
    accession: 'Q96AE4',
    entry: 'FUBP1_HUMAN',
    name: entry.proteinDescription.recommendedName.fullName.value,
    genes: ['FUBP1'],
    organism: 'Homo sapiens (Human)',
    length: 644,
    reviewed: true,
  });
  assert.equal(result.results[1].reviewed, false);
  assert.equal(result.results[1].length, null);
  assert.deepEqual(result.results[1].genes, []);
  assert.throws(() => normalizeProteinSearch({ error: 'Unavailable' }, 'x'));
  assert.equal(
    normalizeProteinSearch(
      {
        results: Array.from({ length: 30 }, (_, i) => ({
          ...entry,
          primaryAccession: `P${String(10000 + i)}`,
        })),
      },
      'x'
    ).results.length,
    10
  );
});
test('search uses a fixed public endpoint, bounded fields, and a small cache without changing query identity', async () => {
  const requests: string[] = [];
  const service = createAnnotationService((async (url, options) => {
    requests.push(String(url));
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal);
    return response();
  }) as typeof fetch);
  await service.search('FUBP1 human');
  const next = await service.search('fubp1 HUMAN');
  assert.equal(requests.length, 1);
  assert.equal(next.query, 'fubp1 HUMAN');
  const url = new URL(requests[0]);
  assert.equal(url.origin, 'https://rest.uniprot.org');
  assert.equal(url.pathname, '/uniprotkb/search');
  assert.equal(url.searchParams.get('size'), '10');
  assert.equal(url.searchParams.get('query'), '"FUBP1" AND "human"*');
  assert.ok(url.searchParams.get('fields').includes('reviewed'));
});
test('invalid queries never contact a provider', async () => {
  let requests = 0;
  const service = createAnnotationService((async () => {
    requests++;
    return response();
  }) as typeof fetch);
  for (const q of ['a', 'x'.repeat(121), '\0FUBP1'])
    await assert.rejects(
      service.search(q),
      (error) => error instanceof AnnotationRequestError && error.status === 400
    );
  assert.equal(requests, 0);
});
test('unavailable and malformed search responses are not cached and retry can recover', async () => {
  let requests = 0;
  const service = createAnnotationService((async () => {
    requests++;
    if (requests === 1) return new Response('', { status: 503 });
    if (requests === 2) return new Response('{"unexpected":true}');
    return response();
  }) as typeof fetch);
  for (let i = 0; i < 2; i++)
    await assert.rejects(
      service.search('FUBP1'),
      (error) =>
        error instanceof AnnotationRequestError &&
        error.status === 502 &&
        /search is temporarily unavailable/.test(error.message)
    );
  assert.equal((await service.search('FUBP1')).results[0].accession, 'Q96AE4');
  assert.equal(requests, 3);
});
test('oversized provider streams stop instead of buffering unbounded data', async () => {
  let cancelled = false;
  const service = createAnnotationService(
    (async () =>
      new Response(
        new ReadableStream({
          pull(c) {
            c.enqueue(new Uint8Array(300000));
          },
          cancel() {
            cancelled = true;
          },
        })
      )) as typeof fetch
  );
  await assert.rejects(
    service.search('FUBP1'),
    (error) => error instanceof AnnotationRequestError && error.status === 502
  );
  assert.equal(cancelled, true);
});
test('search API rejects missing, repeated, short and unsupported requests', async () => {
  for (const [method, query, expected] of [
    ['POST', { kind: 'search', q: 'FUBP1' }, 405],
    ['GET', { kind: 'search' }, 400],
    ['GET', { kind: 'search', q: ['FUBP1', 'RfaH'] }, 400],
    ['GET', { kind: ['search'], q: 'FUBP1' }, 400],
    ['GET', { kind: 'search', q: 'a' }, 400],
  ] as const) {
    let status = 0,
      body: any;
    const res = {
      setHeader() {},
      status(value: number) {
        status = value;
        return this;
      },
      json(value: any) {
        body = value;
        return this;
      },
    };
    await handler({ method, query } as any, res as any);
    assert.equal(status, expected);
    assert.equal(typeof body.error, 'string');
  }
});
