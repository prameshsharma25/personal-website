import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePaperInsights,
  parseReportedChanges,
  suggestedChangeReference,
  SYSTEM_PROMPT,
} from '../lib/paper-ai-output';
import {
  PaperInsightsCache,
  insightCacheKey,
} from '../lib/paper-insights-cache';
const referenceEvidence = 'Wild type RfaH (2OUG) was the reference.';
const evidence =
  'RfaH residue 130 in 2LCL changed its contacts relative to the reference.';
const passage = `${referenceEvidence} ${evidence}`;
const change = {
  protein: 'RfaH',
  site: '130',
  description: 'changed its contacts relative to the reference',
  evidence,
  referenceId: '2OUG',
  referenceKind: 'wild_type',
  referenceEvidence,
};
const output = (overrides = {}, mentions: unknown[] = []) =>
  JSON.stringify({ mentions, changes: [{ ...change, ...overrides }] });

test('reported changes preserve their quote and an explicitly named wild type reference', () => {
  const [value] = parseReportedChanges(output(), passage);
  assert.equal(value.evidenceSupported, true);
  assert.equal(value.referenceSupported, true);
  assert.equal(value.evidence, evidence);
  assert.equal(suggestedChangeReference(value, '2LCL'), '2OUG');
  assert.equal(suggestedChangeReference(value, '2oug'), '');
});
test('native status is not inferred from an experimental structure or a bare accession', () => {
  for (const quote of [
    'RfaH (2OUG) was experimentally determined.',
    'RfaH (2OUG) is not native.',
    'Non-native RfaH (2OUG) was the reference.',
  ]) {
    const [value] = parseReportedChanges(
      output({ referenceKind: 'native', referenceEvidence: quote }),
      `${evidence} ${quote}`
    );
    assert.equal(value.referenceSupported, false);
    assert.equal(suggestedChangeReference(value, '2LCL'), '');
  }
  const quote = 'Native RfaH (2OUG) was the reference.';
  assert.equal(
    parseReportedChanges(
      output({ referenceKind: 'native', referenceEvidence: quote }),
      `${evidence} ${quote}`
    )[0].referenceSupported,
    true
  );
});
test('unsupported quotes, unrelated proteins and ambiguous baseline clauses cannot choose a reference', () => {
  for (const overrides of [
    { evidence: 'RfaH residue 130 increased its binding affinity.' },
    { protein: 'KaiB' },
    { referenceId: '9XYZ' },
    { referenceEvidence: 'Native RfaH (2OUG) was used.' },
  ])
    assert.equal(
      parseReportedChanges(output(overrides), passage)[0].referenceSupported,
      false
    );
  const ambiguous = 'Wild type RfaH 2OUG and 2LCL were compared.';
  assert.equal(
    parseReportedChanges(
      output({ referenceEvidence: ambiguous }),
      `${evidence} ${ambiguous}`
    )[0].referenceSupported,
    false
  );
});
test('changes without sites or identifiable native structures are still useful text results', () => {
  const [value] = parseReportedChanges(
    output({
      site: '',
      referenceId: '',
      referenceKind: 'unspecified',
      referenceEvidence: '',
    }),
    passage
  );
  assert.equal(value.evidenceSupported, true);
  assert.equal(value.site, '');
  assert.equal(value.referenceSupported, false);
});
test('the schema rejects malformed, excessive or injected fields', () => {
  for (const text of [
    '{"mentions":[],"changes":{}}',
    JSON.stringify({ mentions: [], changes: Array(11).fill(change) }),
    output({ confidence: 1 }),
    output({ description: '' }),
    output({ referenceKind: 'proven_native' }),
    output({ referenceEvidence: 'x'.repeat(1001) }),
  ])
    assert.throws(() => parseReportedChanges(text, passage));
});
test('unmappable site labels do not discard reported changes or silently map invented positions', () => {
  const text = output({ site: 'b2b3.12' }, [
    { protein: 'RfaH', site: 'b2b3.12', evidence },
  ]);
  const parsed = parsePaperInsights(text, passage);
  assert.deepEqual(parsed.mentions, []);
  assert.equal(parsed.changes[0].site, '');
  assert.match(parsed.siteWarning, /could not be mapped/);
});
test('changes are cached under a new prompt identity and validated on restoration', () => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
  const key = insightCacheKey('paper', '2LCL', passage);
  const entry = {
    key,
    text: output(),
    runtime: 'wasm-cpu' as const,
    seconds: 1,
  };
  assert.equal(new PaperInsightsCache(() => storage).set(entry), true);
  const cached = new PaperInsightsCache(() => storage).get(key)!;
  assert.equal(
    parsePaperInsights(cached.text, passage).changes[0].referenceId,
    '2OUG'
  );
  assert.equal(
    new PaperInsightsCache(() => storage).get(
      JSON.stringify(['qwen25-05b-sites-v1', 'paper', '2LCL', passage])
    ),
    null
  );
  assert.equal(
    new PaperInsightsCache(() => storage).set({
      ...entry,
      text: output({ evidence: 3 }),
    }),
    false
  );
});
test('the generation contract includes changes without sites and preserves negated findings', () => {
  assert.match(SYSTEM_PROMPT, /Preserve uncertainty, negation/);
  assert.match(SYSTEM_PROMPT, /Include changes even when no residue numbers/);
  assert.match(SYSTEM_PROMPT, /Never assume the first structure is native/);
  assert.deepEqual(parsePaperInsights('{"mentions":[]}', passage).changes, []);
});

test('a genuine quote cannot legitimize an explanation that it does not contain', () => {
  const [value] = parseReportedChanges(
    output({ description: 'RfaH binding affinity increased.' }),
    passage
  );
  assert.equal(value.evidenceSupported, false);
  assert.equal(value.referenceSupported, false);
});
