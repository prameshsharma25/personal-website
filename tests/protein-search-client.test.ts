import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProteinSearchClient,
  proteinSearchDelay,
  PROTEIN_SEARCH_CACHE_MS,
  PROTEIN_SEARCH_CACHE_LIMIT,
} from '../lib/protein-search-client';

const match = {
  accession: 'Q96AE4',
  entry: 'FUBP1_HUMAN',
  name: 'FUBP1',
  genes: ['FUBP1'],
  organism: 'Homo sapiens',
  length: 644,
  reviewed: true,
};
const response = (name = 'FUBP1') =>
  Response.json({ results: [{ ...match, name }] });
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

test('full accessions skip the typing delay while descriptive queries wait 150 ms', () => {
  for (const accession of ['Q96AE4', ' q96ae4 ', 'A0A1Z4JND0'])
    assert.equal(proteinSearchDelay(accession), 0);
  for (const query of ['FUBP1 human', 'lysozyme', 'Q96A', 'FUBP1_HUMAN'])
    assert.equal(proteinSearchDelay(query), 150);
});

test('equivalent searches reuse fresh results immediately and preserve each input query', async () => {
  let requests = 0,
    now = 1000;
  const client = createProteinSearchClient(
    async () => {
      requests++;
      return response();
    },
    () => now
  );
  const first = client.acquire(' FUBP1   Human ');
  assert.equal((await first.promise).query, 'FUBP1 Human');
  first.release();
  assert.equal(client.peek('fubp1 HUMAN')?.query, 'fubp1 HUMAN');
  const second = client.acquire('fubp1 HUMAN');
  assert.equal((await second.promise).results[0].accession, 'Q96AE4');
  second.release();
  assert.equal(requests, 1);
  now += PROTEIN_SEARCH_CACHE_MS;
  assert.equal(client.peek('FUBP1 Human'), null);
  const refreshed = client.acquire('FUBP1 human');
  await refreshed.promise;
  refreshed.release();
  assert.equal(requests, 2);
});

test('concurrent consumers share one fetch and one consumer leaving does not abort the others', async () => {
  const done = deferred<Response>();
  let requests = 0;
  let signal: AbortSignal | undefined;
  const client = createProteinSearchClient(async (_url, init) => {
    requests++;
    signal = init?.signal as AbortSignal;
    return done.promise;
  });
  const first = client.acquire('FUBP1 human');
  const second = client.acquire('fubp1 HUMAN');
  assert.equal(client.hasPending('fubp1 human'), true);
  first.release();
  first.release();
  assert.equal(signal?.aborted, false);
  const third = client.acquire('FUBP1 Human');
  second.release();
  assert.equal(signal?.aborted, false);
  done.resolve(response());
  const values = await Promise.all([
    first.promise,
    second.promise,
    third.promise,
  ]);
  assert.deepEqual(
    values.map((v) => v.query),
    ['FUBP1 human', 'fubp1 HUMAN', 'FUBP1 Human']
  );
  third.release();
  assert.equal(requests, 1);
  assert.equal(client.hasPending('fubp1 human'), false);
});

test('releasing the last consumer aborts; a late obsolete response cannot cache results or remove its replacement', async () => {
  const old = deferred<Response>(),
    replacement = deferred<Response>();
  let requests = 0;
  const signals: AbortSignal[] = [];
  const client = createProteinSearchClient(async (_url, init) => {
    signals.push(init?.signal as AbortSignal);
    return ++requests === 1 ? old.promise : replacement.promise;
  });
  const first = client.acquire('FUBP1');
  const rejected = assert.rejects(first.promise, { name: 'AbortError' });
  first.release();
  assert.equal(signals[0].aborted, true);
  assert.equal(client.hasPending('FUBP1'), false);
  const next = client.acquire('fubp1');
  old.resolve(response('Obsolete'));
  await rejected;
  assert.equal(client.peek('fubp1'), null);
  assert.equal(client.hasPending('FUBP1'), true);
  replacement.resolve(response('Current'));
  assert.equal((await next.promise).results[0].name, 'Current');
  next.release();
  assert.equal(client.peek('FUBP1')?.results[0].name, 'Current');
  assert.equal(requests, 2);
});

test('errors and malformed responses never poison the cache and can be retried', async () => {
  const replies = [
    Response.json({ error: 'Search unavailable.' }, { status: 503 }),
    Response.json({ invalid: true }),
    new Response('bad json'),
    response(),
  ];
  let requests = 0;
  const client = createProteinSearchClient(async () => replies[requests++]);
  for (let i = 0; i < 3; i++) {
    const lease = client.acquire('FUBP1');
    await assert.rejects(lease.promise);
    lease.release();
    assert.equal(client.peek('FUBP1'), null);
    assert.equal(client.hasPending('FUBP1'), false);
  }
  const retry = client.acquire('FUBP1');
  assert.equal((await retry.promise).results[0].accession, 'Q96AE4');
  retry.release();
  assert.equal(requests, 4);
});

test('empty results are cached while distinct organisms and queries remain separate', async () => {
  const requests: string[] = [];
  const client = createProteinSearchClient(async (url) => {
    requests.push(String(url));
    return Response.json({ results: [] });
  });
  for (const query of [
    'lysozyme human',
    'lysozyme chicken',
    'lysozyme human',
  ]) {
    const lease = client.acquire(query);
    assert.deepEqual((await lease.promise).results, []);
    lease.release();
  }
  assert.equal(requests.length, 2);
  assert.deepEqual(client.peek('lysozyme human')?.results, []);
  assert.equal(client.peek('lysozyme'), null);
});

test('the browser cache is bounded and retains recently used queries', async () => {
  const client = createProteinSearchClient(async () => response());
  for (let i = 0; i < PROTEIN_SEARCH_CACHE_LIMIT; i++)
    await client.acquire(`gene${i}`).promise;
  assert.ok(client.peek('gene0'));
  await client.acquire('another gene').promise;
  assert.ok(client.peek('gene0'));
  assert.equal(client.peek('gene1'), null);
  assert.ok(client.peek('another gene'));
});

test('invalid queries do not start requests or occupy the cache', () => {
  let requests = 0;
  const client = createProteinSearchClient(async () => {
    requests++;
    return response();
  });
  for (const value of ['*:*', 'x', 'x'.repeat(121)])
    assert.throws(() => client.acquire(value));
  assert.equal(requests, 0);
});
