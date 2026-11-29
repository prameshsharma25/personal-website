import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMentions,
  score,
  resolveExplicitSite,
  summarize,
} from './mapping.mjs';
const mention = { protein: 'RfaH', site: 'E48S', evidence: 'E48S' };
const map = [
  { referencePosition: 48, viewerChain: 'A', viewerPosition: 19, letter: 'E' },
];
test('highlights use mapped viewer indices rather than paper numbering', () =>
  assert.equal(
    resolveExplicitSite(mention, 'RfaH E48S', 'RfaH', map).residues[0]
      .viewerPosition,
    19
  ));
test('rejects unsupported evidence, mismatches, invented domain bounds and ambiguity', () => {
  for (const [m, p, protein, mapping] of [
    [mention, 'Nothing here', 'RfaH', map],
    [mention, 'RfaH E48S', 'KaiB', map],
    [mention, 'RfaH E48S', 'RfaH', [{ ...map[0], letter: 'V' }]],
    [mention, 'RfaH E48S', 'RfaH', [...map, { ...map[0], viewerChain: 'B' }]],
    [
      { protein: 'RfaH', site: '110-162', evidence: 'C-terminal domain' },
      'RfaH C-terminal domain',
      'RfaH',
      map,
    ],
    [
      { protein: 'RfaH', site: 'CTD', evidence: 'C-terminal domain' },
      'RfaH C-terminal domain',
      'RfaH',
      map,
    ],
  ])
    assert.equal(
      resolveExplicitSite(m, p, protein, mapping).status,
      'unresolved'
    );
});
test('reports missing coordinates and accepts observed mutant identity', () => {
  const x = resolveExplicitSite(
    { protein: 'RfaH', site: '47-49', evidence: '47–49' },
    'RfaH 47–49',
    'RfaH',
    map
  );
  assert.deepEqual(x.missing, [47, 49]);
  assert.equal(x.residues.length, 1);
  assert.equal(
    resolveExplicitSite(mention, 'RfaH E48S', 'RfaH', [
      { ...map[0], letter: 'S' },
    ]).status,
    'mapped'
  );
});
test('invalid JSON and unquoted guesses cannot pass benchmark', () => {
  assert.throws(() => parseMentions('{"mentions":[{"protein":"RfaH"}]}', ''));
  assert.equal(score('not JSON', [mention], 'E48S').exact, false);
  assert.equal(
    score(JSON.stringify({ mentions: [mention] }), [mention], 'no quote').exact,
    false
  );
  assert.equal(
    score(JSON.stringify({ mentions: [mention] }), [mention], 'E48S').exact,
    true
  );
  assert.equal(
    score('{"mentions":[]}', [], 'No residue evidence.').exact,
    true
  );
});
test('summaries keep invalid output in the accuracy denominator', () => {
  const s = summarize([
    {
      validJson: false,
      exact: false,
      tp: 0,
      fp: 0,
      fn: 1,
      wallMs: 10,
      firstTextMs: 4,
      outputTokens: 2,
      mainThreadMaxDelayMs: 0,
    },
    {
      validJson: true,
      exact: true,
      tp: 1,
      fp: 0,
      fn: 0,
      wallMs: 20,
      firstTextMs: 6,
      outputTokens: 4,
      mainThreadMaxDelayMs: 2,
    },
  ]);
  assert.equal(s.exactCases, 1);
  assert.equal(s.samples, 2);
  assert.equal(s.recall, 0.5);
  assert.equal(s.medianWallMs, 15);
});
test('a quote must contain its claimed site and remain literal', () => {
  const emptySite = { ...mention, evidence: 'mutation' };
  assert.equal(
    score(
      JSON.stringify({ mentions: [emptySite] }),
      [mention],
      'The RfaH mutation E48S was examined.'
    ).exact,
    false
  );
  assert.equal(
    score('{"mentions":[["RfaH","E48S"]]}', [mention], 'E48S').validJson,
    true
  );
  assert.equal(
    score('{"mentions":[["RfaH","E48S"]]}', [mention], 'E48S').validSchema,
    false
  );
  assert.equal(
    score(
      JSON.stringify({
        mentions: [{ protein: 'Sa1', site: 'V90T', evidence: 'Sa1_V90T' }],
      }),
      [{ protein: 'Sa1', site: 'V90T' }],
      'Sa1_V90T'
    ).exact,
    true
  );
});

test('real 2OUG coordinates resolve E48 and report the missing tail', async () => {
  const { readFile } = await import('node:fs/promises');
  const pdb = await readFile(
    new URL('../../public/structures/rfah/2OUG-chainA.pdb', import.meta.url),
    'utf8'
  );
  const observed = pdb
    .split(/\r?\n/)
    .filter((l) => l.startsWith('ATOM') && l.slice(12, 16).trim() === 'CA')
    .map((l) => ({
      referencePosition: Number(l.slice(22, 26)),
      viewerPosition: Number(l.slice(22, 26)),
      viewerChain: l[21],
      letter: l.slice(17, 20) === 'GLU' ? 'E' : 'X',
    }));
  const point = resolveExplicitSite(mention, 'RfaH E48S', 'RfaH', observed);
  assert.equal(point.status, 'mapped');
  assert.equal(point.residues[0].viewerPosition, 48);
  const range = resolveExplicitSite(
    { protein: 'RfaH', site: '150-162', evidence: '150-162' },
    'RfaH 150-162',
    'RfaH',
    observed
  );
  assert.equal(range.status, 'mapped');
  assert.deepEqual(range.missing, [157, 158, 159, 160, 161, 162]);
});

test('schema validity is distinct from a recognizable site and supported evidence', () => {
  const output = JSON.stringify({
    mentions: [{ protein: 'RfaH', site: 'pocket', evidence: 'pocket' }],
  });
  const result = score(output, [], 'An unnumbered pocket.');
  assert.equal(result.validJson, true);
  assert.equal(result.validSchema, true);
  assert.equal(result.usableOutput, false);
  assert.equal(result.exact, false);
  assert.throws(() =>
    parseMentions(JSON.stringify({ mentions: Array(21).fill(mention) }), 'E48S')
  );
});

test('underscore-delimited mutation evidence maps without changing residue numbering', () => {
  const result = resolveExplicitSite(
    { protein: 'Sa1', site: 'V90T', evidence: 'Sa1_V90T' },
    'Sa1_V90T',
    'Sa1',
    [
      {
        referencePosition: 90,
        viewerPosition: 84,
        viewerChain: 'B',
        letter: 'V',
      },
    ]
  );
  assert.equal(result.status, 'mapped');
  assert.equal(result.residues[0].viewerChain, 'B');
  assert.equal(result.residues[0].viewerPosition, 84);
});
