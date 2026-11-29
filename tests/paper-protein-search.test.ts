import test from 'node:test';
import assert from 'node:assert/strict';
import {
  proteinNameSpans,
  proteinStructureQuery,
} from '../lib/paper-protein-search';
import {
  createProteinStructureSearch,
  normalizeProteinStructures,
} from '../lib/paper-protein-search-server';
import handler from '../pages/api/paper-proteins';
import type { PaperBlock } from '../lib/paper-reader-types';
const block = (text: string): PaperBlock => ({
  id: 'p1',
  kind: 'paragraph',
  section: 'Results',
  sourceUrl: 'https://example.org',
  text,
  mentions: [],
});
const entity = (id = '5JYT_1', mutation: string | null = 'G89A, D91R') => ({
  rcsb_id: id,
  rcsb_polymer_entity: {
    pdbx_description: 'Circadian clock protein KaiB',
    pdbx_mutation: mutation,
  },
  entity_poly: { rcsb_entity_polymer_type: 'Protein' },
  rcsb_polymer_entity_container_identifiers: {
    entry_id: id.slice(0, 4),
    auth_asym_ids: ['A'],
    uniprot_ids: ['Q79V61'],
  },
  rcsb_entity_source_organism: [
    { ncbi_scientific_name: 'Thermosynechococcus vestitus BP-1' },
  ],
  entry: {
    rcsb_id: id.slice(0, 4),
    struct: { title: 'KaiB variant' },
    exptl: [{ method: 'SOLUTION NMR' }],
  },
});
const records = (...rows: unknown[]) => ({ data: { polymer_entities: rows } });
const response = (data: unknown) => new Response(JSON.stringify(data));

test('protein shortcuts detect names in the reported passage without altering text or PDB references', () => {
  const input = block(
    'AlphaFold2 tested T. elongatus KaiB, XCL1 and RfaH. KaiB V83S differs from R. sphaeroides. PDB 2OUG, UniProt, GitHub.'
  );
  const spans = proteinNameSpans(input);
  assert.deepEqual(
    spans.map((s) => s.name),
    ['KaiB', 'XCL1', 'RfaH', 'KaiB']
  );
  for (const span of spans)
    assert.equal(input.text.slice(span.start, span.end), span.name);
  const overlap = block('KaiB');
  overlap.mentions = [
    { id: '5JYT', start: 0, end: 4, evidence: 'archive_link' },
  ];
  assert.deepEqual(proteinNameSpans(overlap), []);
});
test('search shortcuts respect token boundaries, URLs, and heading text', () => {
  assert.deepEqual(
    proteinNameSpans(
      block('notKaiB https://example.org/KaiB?ref=XCL1 KaiB')
    ).map((s) => s.name),
    ['KaiB']
  );
  const title = block('KaiB');
  title.kind = 'heading';
  assert.deepEqual(proteinNameSpans(title), []);
});
test('name search targets protein names and genes at the polymer entity level', () => {
  const q = proteinStructureQuery(' KaiB ', 'Thermosynechococcus', '20');
  assert.equal(q.query, 'KaiB');
  assert.equal(q.start, 20);
  assert.equal(q.body.return_type, 'polymer_entity');
  assert.deepEqual(q.body.request_options.results_content_type, [
    'experimental',
  ]);
  assert.match(JSON.stringify(q.body), /rcsb_gene_name/);
  assert.match(JSON.stringify(q.body), /ncbi_scientific_name/);
  assert.match(JSON.stringify(proteinStructureQuery('q79pf5').body), /UniProt/);
});
test('invalid and unbounded search inputs are rejected', () => {
  for (const value of [undefined, [], {}, '', 'x', 'x'.repeat(121), 'KaiB\n'])
    assert.throws(() => proteinStructureQuery(value));
  for (const start of [-1, 1, 20.5, 10020, 'x'])
    assert.throws(() => proteinStructureQuery('KaiB', '', start));
  assert.throws(() => proteinStructureQuery('KaiB', []));
});
test('search input is a literal field value, not an executable query expression', () => {
  const q = proteinStructureQuery('KaiB OR *');
  const name = q.body.query.nodes[0];
  assert.ok('nodes' in name);
  assert.equal(name.nodes[0].parameters.value, 'KaiB OR *');
});
test('normalization keeps gene-specific chain and mutation metadata, never infers wild type', () => {
  const out = normalizeProteinStructures(
    records(entity(), entity('1R5P_1', null)),
    ['1R5P_1', '5JYT_1']
  );
  assert.deepEqual(
    out.map((x) => x.entityId),
    ['1R5P_1', '5JYT_1']
  );
  assert.equal(out[0].mutation, null);
  assert.equal(out[1].mutation, 'G89A, D91R');
  assert.equal(out[1].structure.relations.length, 0);
  assert.deepEqual(out[1].structure.proteins[0].accessions, ['Q79V61']);
});
test('normalization excludes unexpected, mismatched, missing and nonprotein entities', () => {
  const bad = entity();
  bad.entry.rcsb_id = '2OUG';
  const dna = entity();
  dna.entity_poly.rcsb_entity_polymer_type = 'DNA';
  assert.deepEqual(
    normalizeProteinStructures(records(null, bad, dna, entity('1R5P_1')), [
      '5JYT_1',
    ]),
    []
  );
  assert.throws(() => normalizeProteinStructures({ errors: [] }, ['5JYT_1']));
});
test('identical simultaneous lookups are deduplicated and successful responses cached', async () => {
  let count = 0;
  const search = createProteinStructureSearch((async (url) => {
    count++;
    await new Promise((r) => setTimeout(r, 5));
    return String(url).includes('search.rcsb')
      ? response({ total_count: 1, result_set: [{ identifier: '5JYT_1' }] })
      : response(records(entity()));
  }) as typeof fetch);
  const [a, b] = await Promise.all([search('KaiB'), search('kaib')]);
  assert.deepEqual(a, b);
  assert.equal(count, 2);
  assert.equal((await search('KaiB')).matches.length, 1);
  assert.equal(count, 2);
});
test('species and pagination have separate cache keys and pass through to the provider', async () => {
  const bodies: object[] = [];
  const search = createProteinStructureSearch((async (_url, init) => {
    bodies.push(JSON.parse(init!.body as string));
    return new Response(null, { status: 204 });
  }) as typeof fetch);
  await search('KaiB');
  await search('KaiB', 'Thermosynechococcus');
  await search('KaiB', '', 20);
  assert.equal(bodies.length, 3);
  assert.match(JSON.stringify(bodies[2]), /"start":20/);
});
test('partial metadata remains explicit and can be retried, not cached as complete', async () => {
  let metadata = 0;
  const search = createProteinStructureSearch((async (url) =>
    String(url).includes('search.rcsb')
      ? response({ total_count: 1, result_set: [{ identifier: '5JYT_1' }] })
      : response(
          ++metadata === 1 ? records(null) : records(entity())
        )) as typeof fetch);
  assert.equal((await search('KaiB')).partial, true);
  const retry = await search('KaiB');
  assert.equal(retry.partial, false);
  assert.equal(retry.matches.length, 1);
});
test('provider failures never become cached empty results', async () => {
  let attempt = 0;
  const search = createProteinStructureSearch((async () =>
    ++attempt === 1
      ? new Response('', { status: 503 })
      : new Response(null, { status: 204 })) as typeof fetch);
  await assert.rejects(search('KaiB'));
  assert.equal((await search('KaiB')).total, 0);
});
test('invalid and oversized provider responses are rejected', async () => {
  for (const result of [
    {},
    { total_count: '7' },
    { total_count: 3, result_set: null },
  ]) {
    const search = createProteinStructureSearch((async () =>
      response(result)) as typeof fetch);
    await assert.rejects(search('KaiB'));
  }
  const search = createProteinStructureSearch(
    (async () =>
      new Response('{}', {
        headers: { 'content-length': String(3 * 1024 * 1024) },
      })) as typeof fetch
  );
  await assert.rejects(search('KaiB'));
});
test('API rejects unsupported methods, duplicate parameters and invalid offsets without a provider call', async () => {
  for (const [method, query, status] of [
    ['POST', { q: 'KaiB' }, 405],
    ['GET', { q: ['KaiB', 'RfaH'] }, 400],
    ['GET', { q: 'KaiB', start: ['0'] }, 400],
    ['GET', { q: 'KaiB', organism: ['a'] }, 400],
    ['GET', { q: 'KaiB', start: '-1' }, 400],
  ] as const) {
    let code = 0;
    const headers: Record<string, string> = {};
    const res = {
      setHeader: (k: string, v: string) => {
        headers[k] = v;
      },
      status: (s: number) => {
        code = s;
        return res;
      },
      json: () => res,
    };
    await handler({ method, query } as never, res as never);
    assert.equal(code, status);
    assert.equal(headers['Cache-Control'], 'no-store');
  }
});
