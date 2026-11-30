import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { msaTar, msaArchive } from './helpers/msa-archive';
import {
  combineMsaFiles,
  decodeMsaArchive,
  msaFilesFromTar,
  msaSequence,
  prepareGeneratedMsa,
  searchColabfoldMsa,
  msaDelay,
  type MsaCache,
  type MsaResult,
} from '../lib/colabfold-msa';
import { validateConfig } from '../public/tools/amyloid-prediction/v1/protocol.mjs';
const sequence = 'LVFFAEDVGSNKGAIIGLMVGGVVIA';
const signal = () => new AbortController().signal;
const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json' },
  });
function cache() {
  const values = new Map<string, MsaResult>();
  const store: MsaCache = {
    read: async (q) => values.get(q),
    write: async (v) => {
      values.set(v.sequence, v);
    },
    clear: async () => {
      values.clear();
    },
  };
  return { store, values };
}
const immediate = async (_: number, s: AbortSignal) => s.throwIfAborted();
const options = () => ({
  consent: true,
  signal: signal(),
  cache: cache().store,
  onStatus: () => {},
  delay: immediate,
});

test('MSA input accepts one FASTA and rejects malformed, ambiguous or oversized queries', () => {
  assert.equal(msaSequence(`>amyloid\n${sequence.toLowerCase()}`), sequence);
  for (const value of [
    'AA',
    'AXA',
    '>one\nAAA\n>two\nAAA',
    'A'.repeat(129),
    'AAA:AAA',
  ])
    assert.throws(() => msaSequence(value));
});
test('safe gzip and tar extraction checks checksums, sizes, regular files and required databases', async () => {
  const bytes = msaArchive(sequence);
  const files = await decodeMsaArchive(bytes, signal());
  assert.equal(combineMsaFiles(files, sequence).retainedRows, 2);
  await assert.rejects(decodeMsaArchive(new Uint8Array([1, 2, 3]), signal()));
  const valid = msaTar([
    ['uniref.a3m', 'x'],
    ['bfd.mgnify30.metaeuk30.smag30.a3m', 'x'],
  ]);
  const bad = Buffer.from(valid);
  bad[12] ^= 1;
  assert.throws(() => msaFilesFromTar(bad), /checksum/);
  assert.throws(() => msaFilesFromTar(valid.subarray(0, 512)), /incomplete/);
  assert.throws(
    () => msaFilesFromTar(msaTar([['../uniref.a3m', 'x']])),
    /expected/
  );
  assert.throws(
    () =>
      msaFilesFromTar(
        msaTar([
          ['uniref.a3m', 'x'],
          ['uniref.a3m', 'x'],
        ])
      ),
    /Unexpected/
  );
  const symlink = Buffer.from(valid);
  symlink[156] = 50;
  symlink.fill(32, 148, 156);
  symlink.write(
    symlink
      .subarray(0, 512)
      .reduce((a, b) => a + b, 0)
      .toString(8)
      .padStart(6, '0') + '\0 ',
    148
  );
  assert.throws(() => msaFilesFromTar(symlink), /Unexpected/);
  await assert.rejects(
    decodeMsaArchive(gzipSync(Buffer.alloc(64 * 1024 * 1024 + 1)), signal()),
    /download limit/
  );
});
test('merged homologs are deduplicated without discarding lowercase insertion differences', () => {
  const result = combineMsaFiles(
    [
      `>101\n${sequence}\n>x\n${'A' + sequence.slice(1)}\n\0`,
      `>101\n${sequence}\n>x\n${'A' + sequence.slice(1)}\n>insert\nLaaa${sequence.slice(1)}\n\0`,
    ],
    sequence
  );
  assert.equal(result.uniqueRows, 3);
  assert.match(result.a3m, /Laaa/);
  for (const input of [
    `>101\nAAA\n`,
    `>102\n${sequence}\n`,
    `>101\n${sequence}\n>x\n***\n`,
    `>101\n${sequence}\n\0>102\n${sequence}`,
    `>101\n${sequence}\n>x\n\0`,
  ])
    assert.throws(() => combineMsaFiles([input], sequence));
  assert.throws(() => combineMsaFiles([''], sequence));
});
test('a no-hit MSA stays an explicit query-only result', () => {
  const result = combineMsaFiles([`>101\n${sequence}\n`], sequence);
  const prepared = prepareGeneratedMsa(result, 5);
  assert.equal(result.uniqueRows, 1);
  assert.equal(prepared.assemblyRows, 1);
  assert.match(prepared.alignment, new RegExp(sequence.repeat(5)));
});
test('large generated MSAs cap expanded rows, retain query and record exact truncation', () => {
  const q = 'AAA';
  const result = combineMsaFiles(
    [
      `>101\n${q}\n` +
        Array.from(
          { length: 4200 },
          (_, i) =>
            `>h${i}\nA${'a'.repeat(i % 100)}A${'a'.repeat(Math.floor(i / 100))}A\n`
        ).join(''),
    ],
    q
  );
  assert.equal(result.uniqueRows, 4200);
  assert.equal(result.retainedRows, 4096);
  const prepared = prepareGeneratedMsa(result, 8);
  assert.equal(prepared.source.retainedRows, 512);
  assert.equal(prepared.assemblyRows, 4089);
  const valid = validateConfig({
    sequence: q,
    copies: 8,
    samples: 25,
    seed: 0,
    engines: ['colabfold'],
    alignment: prepared.alignment,
    alignmentSource: prepared.source,
  });
  assert.deepEqual(valid.alignmentSource, prepared.source);
  assert.throws(
    () =>
      validateConfig({
        ...valid,
        alignmentSource: { ...prepared.source, retainedRows: 513 },
      }),
    /provenance/
  );
  assert.throws(() => prepareGeneratedMsa(result, NaN));
});
test('direct search requires consent, polls once per job, and reuses a validated cached alignment', async () => {
  let submitted = 0,
    polled = 0,
    downloaded = 0;
  const store = cache().store;
  const fetcher: typeof fetch = async (url, init) => {
    assert.equal(init?.credentials, 'omit');
    assert.equal(init?.referrerPolicy, 'no-referrer');
    const path = String(url);
    assert.ok(path.startsWith('https://api.colabfold.com/'));
    if (path.endsWith('/ticket/msa')) {
      submitted++;
      const body = init?.body as URLSearchParams;
      assert.equal(body.get('q'), `>101\n${sequence}\n`);
      assert.equal(body.get('mode'), 'env');
      return json({ id: 'test-ticket', status: 'PENDING' });
    }
    if (path.includes('/result/')) {
      downloaded++;
      return new Response(msaArchive(sequence));
    }
    polled++;
    return json({ status: polled === 1 ? 'RUNNING' : 'COMPLETE' });
  };
  await assert.rejects(
    searchColabfoldMsa(sequence, { ...options(), consent: false, fetcher }),
    /Allow sending/
  );
  assert.equal(submitted, 0);
  const found = await searchColabfoldMsa(sequence, {
    ...options(),
    cache: store,
    fetcher,
  });
  assert.equal(found.cached, false);
  assert.equal(found.uniqueRows, 2);
  const again = await searchColabfoldMsa(sequence, {
    ...options(),
    cache: store,
    fetcher,
  });
  assert.equal(again.cached, true);
  assert.equal(submitted, 1);
  assert.equal(polled, 2);
  assert.equal(downloaded, 1);
});
test('rate limits honor Retry-After and bounded retries; maintenance never becomes single-sequence success', async () => {
  const q = 'LLL';
  let calls = 0;
  const waits: number[] = [];
  const result = await searchColabfoldMsa(q, {
    ...options(),
    delay: async (ms) => {
      waits.push(ms);
    },
    fetcher: async (url) => {
      if (++calls === 1)
        return new Response('', {
          status: 429,
          headers: { 'Retry-After': '12' },
        });
      if (String(url).includes('/result/')) return new Response(msaArchive(q));
      return json({ status: 'COMPLETE', id: 'rate-test' });
    },
  });
  assert.ok(waits[0] >= 12000);
  assert.equal(result.sequence, q);
  let retries = 0;
  await assert.rejects(
    searchColabfoldMsa('VVV', {
      ...options(),
      fetcher: async () => {
        retries++;
        return json({ status: 'RATELIMIT' });
      },
    }),
    /could not accept/
  );
  assert.equal(retries, 6);
  await assert.rejects(
    searchColabfoldMsa('FFF', {
      ...options(),
      fetcher: async () => json({ status: 'MAINTENANCE' }),
    }),
    /maintenance/
  );
  await assert.rejects(
    searchColabfoldMsa('GGG', {
      ...options(),
      fetcher: async () => new Response('<html>bad</html>'),
    }),
    /unreadable/
  );
  await assert.rejects(
    searchColabfoldMsa('III', {
      ...options(),
      fetcher: async () => {
        throw new TypeError('Failed to fetch');
      },
    }),
    /Could not reach/
  );
});
test('cancellation stops waiting and retry reuses the accepted ticket without resubmission', async () => {
  const q = 'MMM';
  const control = new AbortController();
  let submitted = 0;
  const fetcher: typeof fetch = async (url) => {
    if (String(url).endsWith('/ticket/msa')) {
      submitted++;
      return json({ status: 'PENDING', id: 'cancelled-ticket' });
    }
    if (String(url).includes('/result/')) return new Response(msaArchive(q));
    return json({ status: 'COMPLETE' });
  };
  await assert.rejects(
    searchColabfoldMsa(q, {
      ...options(),
      signal: control.signal,
      fetcher,
      delay: async () => {
        control.abort();
        control.signal.throwIfAborted();
      },
    }),
    { name: 'AbortError' }
  );
  const found = await searchColabfoldMsa(q, { ...options(), fetcher });
  assert.equal(submitted, 1);
  assert.equal(found.sequence, q);
  const delayControl = new AbortController();
  const delayed = msaDelay(100000, delayControl.signal);
  delayControl.abort();
  await assert.rejects(delayed, { name: 'AbortError' });
});
test('storage failures preserve the generated MSA and expose a warning', async () => {
  const q = 'QQQ';
  const found = await searchColabfoldMsa(q, {
    ...options(),
    cache: {
      read: async () => {
        throw Error();
      },
      write: async () => {
        throw Error();
      },
      clear: async () => {},
    },
    fetcher: async (url) =>
      String(url).includes('/result/')
        ? new Response(msaArchive(q))
        : json({ status: 'COMPLETE', id: 'storage-ticket' }),
  });
  assert.equal(found.retainedRows, 2);
  assert.match(found.cacheWarning!, /could not be saved/);
});
test('stale and corrupt cached alignments are not used for predictions', async () => {
  const q = 'TTT';
  const { store, values } = cache();
  let searched = 0;
  const good = combineMsaFiles([`>101\n${q}\n`], q);
  const run = () =>
    searchColabfoldMsa(q, {
      ...options(),
      cache: store,
      fetcher: async (url) => {
        if (String(url).includes('/result/'))
          return new Response(msaArchive(q));
        searched++;
        return json({ status: 'COMPLETE', id: 'cache-ticket' });
      },
    });
  values.set(q, { ...good, searchedAt: '2000-01-01T00:00:00Z' });
  assert.equal((await run()).cached, false);
  values.set(q, { ...good, a3m: '>query\nXXX\n' });
  assert.equal((await run()).cached, false);
  assert.equal(searched, 2);
});
