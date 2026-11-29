import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PaperInsightsCache,
  insightCacheKey,
  insightExcerpt,
  INSIGHTS_CACHE_STORAGE,
  INSIGHTS_CACHE_TTL,
  INSIGHTS_CACHE_LIMIT,
  INSIGHTS_CACHE_MAX_LENGTH,
} from '../lib/paper-insights-cache';
import type { PaperBlock } from '../lib/paper-reader-types';
const passage = 'Lysozyme residue 53 is discussed.';
const text = JSON.stringify({
  mentions: [{ protein: 'Lysozyme', site: '53', evidence: passage }],
});
const key = insightCacheKey('PMC1', '1LYZ', passage);
const record = { key, text, seconds: 2.5, runtime: 'webllm-gpu' as const };
function store() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}
test('cache survives a new instance with exact paper, protein and passage isolation', () => {
  const storage = store();
  assert.equal(new PaperInsightsCache(() => storage).set(record), true);
  const restored = new PaperInsightsCache(() => storage);
  assert.equal(restored.get(key)?.text, text);
  assert.equal(restored.get(key)?.persistent, true);
  for (const other of [
    insightCacheKey('PMC2', '1LYZ', passage),
    insightCacheKey('PMC1', '2LYZ', passage),
    insightCacheKey('PMC1', '1LYZ', passage + ' New text.'),
  ])
    assert.equal(restored.get(other), null);
});
test('empty completed extractions are reusable but truncated, malformed, and unsupported results are not cached', () => {
  const cache = new PaperInsightsCache(() => store());
  for (const bad of [
    '{"mentions":[',
    '{}',
    JSON.stringify({
      mentions: [
        { protein: 'XCL1', site: 'b2b3.12', evidence: 'position b2b3.12' },
      ],
    }),
  ]) {
    cache.set({ ...record, text: bad });
    assert.equal(cache.get(key), null);
  }
  cache.set({ ...record, text: '{"mentions":[]}' });
  assert.equal(cache.get(key)?.text, '{"mentions":[]}');
});
test('expired, corrupt, invalid version and oversized persistent caches are ignored', () => {
  const storage = store();
  let now = 100000;
  const cache = new PaperInsightsCache(
    () => storage,
    () => now
  );
  cache.set(record);
  now += INSIGHTS_CACHE_TTL;
  assert.equal(cache.get(key), null);
  assert.equal(
    new PaperInsightsCache(
      () => storage,
      () => now
    ).get(key),
    null
  );
  for (const bad of [
    'not json',
    '{}',
    'x'.repeat(350001),
    JSON.stringify([
      {
        ...record,
        key: JSON.stringify(['old', 'PMC1', '1LYZ', passage]),
        savedAt: now,
      },
    ]),
    JSON.stringify([{ ...record, savedAt: now + 1 }]),
  ]) {
    storage.setItem(INSIGHTS_CACHE_STORAGE, bad);
    assert.equal(
      new PaperInsightsCache(
        () => storage,
        () => now
      ).get(key),
      null
    );
  }
});
test('storage quota and access failures preserve a bounded memory cache', () => {
  const cache = new PaperInsightsCache(() => {
    throw new Error('Denied');
  });
  assert.equal(cache.set(record), false);
  assert.equal(cache.get(key)?.text, text);
  assert.equal(cache.get(key)?.persistent, false);
  for (let i = 0; i < INSIGHTS_CACHE_LIMIT; i++)
    cache.set({ ...record, key: insightCacheKey('PMC1', String(i), passage) });
  assert.equal(cache.get(key), null);
  const last = insightCacheKey(
    'PMC1',
    String(INSIGHTS_CACHE_LIMIT - 1),
    passage
  );
  assert.ok(cache.get(last));
  cache.remove(last);
  assert.equal(cache.get(last), null);
});
test('eviction preserves recently used entries and clear removes only the selected result', () => {
  const storage = store();
  storage.setItem('unrelated', 'keep');
  const cache = new PaperInsightsCache(() => storage);
  cache.set(record);
  for (let i = 0; i < INSIGHTS_CACHE_LIMIT - 1; i++)
    cache.set({ ...record, key: insightCacheKey('PMC1', String(i), passage) });
  cache.get(key);
  cache.set({ ...record, key: insightCacheKey('PMC1', 'last', passage) });
  assert.ok(cache.get(key));
  assert.equal(cache.get(insightCacheKey('PMC1', '0', passage)), null);
  cache.remove(key);
  assert.equal(new PaperInsightsCache(() => storage).get(key), null);
  assert.equal(storage.getItem('unrelated'), 'keep');
});
test('serialized caches stay within the same size limit used when restoring them', () => {
  const storage = store();
  const cache = new PaperInsightsCache(() => storage);
  const padded = JSON.stringify({ mentions: [] }) + ' '.repeat(19900);
  // Escaped characters in a valid long identity increase its serialized size.
  const paper = '\\'.repeat(4000);
  for (let i = 0; i < INSIGHTS_CACHE_LIMIT; i++)
    cache.set({
      ...record,
      text: padded,
      key: insightCacheKey(paper, String(i), passage),
    });
  assert.ok(
    storage.getItem(INSIGHTS_CACHE_STORAGE)!.length <= INSIGHTS_CACHE_MAX_LENGTH
  );
  assert.ok(
    JSON.parse(storage.getItem(INSIGHTS_CACHE_STORAGE)!).length <
      INSIGHTS_CACHE_LIMIT
  );
  assert.ok(
    new PaperInsightsCache(() => storage).get(
      insightCacheKey(paper, '9', passage)
    )
  );
});
test('a failed persistent clear is reported while the result is removed from memory', () => {
  const storage = store();
  const cache = new PaperInsightsCache(() => storage);
  cache.set(record);
  storage.removeItem = () => {
    throw Error('Denied');
  };
  assert.equal(cache.remove(key), false);
  assert.equal(cache.get(key), null);
  assert.ok(new PaperInsightsCache(() => storage).get(key));
});
test('long passages use an exact bounded excerpt containing the clicked reference', () => {
  const text =
    'Intro words. '.repeat(300) +
    '1LYZ Lysozyme residue 53 is discussed. ' +
    'More context. '.repeat(300);
  const start = text.indexOf('1LYZ');
  const block: PaperBlock = {
    id: 'a',
    kind: 'paragraph',
    text,
    section: 'Results',
    sourceUrl: '',
    mentions: [{ id: '1LYZ', start, end: start + 4, evidence: 'verified_id' }],
  };
  const excerpt = insightExcerpt(block, '1LYZ', start);
  assert.ok(excerpt.length <= 3000);
  assert.ok(text.includes(excerpt));
  assert.ok(excerpt.includes('1LYZ Lysozyme residue 53'));
  assert.equal(insightExcerpt(undefined, '1LYZ'), '');
});

 test('long complete multi-site output remains reusable within the expanded response allowance', () => {
  const excerpt = 'Lysozyme residue 53 is discussed. '.repeat(60);
  const output = JSON.stringify({ mentions: Array.from({ length: 20 }, () => ({
    protein: 'Lysozyme', site: '53', evidence: excerpt,
  })) });
  assert.ok(output.length > 20000);
  const storage = store();
  const identity = insightCacheKey('PMC1', '1LYZ', excerpt);
  assert.equal(new PaperInsightsCache(() => storage).set({ ...record, key: identity, text: output }), true);
  assert.equal(new PaperInsightsCache(() => storage).get(identity)?.text, output);
});
