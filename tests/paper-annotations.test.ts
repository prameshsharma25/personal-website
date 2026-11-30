import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseProteinStructure } from '../lib/protein-input';
import type { ReferenceProtein } from '../lib/protein-annotations';
import type { PaperStructure } from '../lib/paper-structures';
import {
  mappedPaperAnnotations,
  paperAnnotationChains,
  paperHighlightSelections,
} from '../lib/paper-annotations';

const input = parseProteinStructure(
  fs.readFileSync('public/tools/protein-annotations/1LYZ.pdb', 'utf8'),
  '1LYZ.pdb'
);
const reference: ReferenceProtein = JSON.parse(
  fs.readFileSync('public/tools/protein-annotations/P00698.json', 'utf8')
);
const residues = input.chains[0].residues;

test('paper chain references use exact archive author chains, without transferring another chain or isoform', () => {
  const parsed = {
    ...input,
    chains: [
      { id: 'Z1', residues },
      { id: 'B', residues },
      { id: 'C', residues },
    ],
  };
  const record = {
    proteins: [
      { chains: ['Z1'], accessions: ['P00698', 'P00698', 'P00698-2'] },
      { chains: ['B'], accessions: ['P0AFW0', 'Q96AE4'] },
      { chains: ['not-present'], accessions: ['Q79PF5'] },
    ],
  } as PaperStructure;
  assert.deepEqual(
    paperAnnotationChains(parsed, record).map((c) => c.accessions),
    [['P00698'], ['P0AFW0', 'Q96AE4'], []]
  );
});

test('lysozyme reference annotations map through sequence offsets to original observed residues', () => {
  const mapped = mappedPaperAnnotations(residues, reference);
  assert.equal(mapped.mapping.usable, true);
  const activeSite = mapped.features.find(
    (f) => f.annotation.category === 'Active site'
  )!;
  assert.ok(activeSite);
  assert.deepEqual(activeSite.annotation.spans, [[53, 53]]);
  assert.equal(activeSite.residues[0].number, '35');
  assert.equal(activeSite.residues[0].name, 'GLU');
  assert.ok(
    mapped.features.every((f) => f.residues.every((r) => residues.includes(r)))
  );
});

test('unrelated or ambiguous references never produce structural highlights', () => {
  const unrelated = { ...reference, sequence: 'W'.repeat(150) };
  assert.deepEqual(mappedPaperAnnotations(residues, unrelated).features, []);
  const sequence = residues.map((r) => r.letter).join('');
  const ambiguous = mappedPaperAnnotations(residues, {
    ...reference,
    sequence: sequence + sequence,
  });
  assert.equal(ambiguous.mapping.ambiguous, true);
  assert.deepEqual(ambiguous.features, []);
});

test('bond features highlight endpoints only and absent regions are excluded', () => {
  const mapped = mappedPaperAnnotations(residues, reference);
  const bonds = mapped.features.filter(
    (f) => f.annotation.category === 'Disulfide bond'
  );
  assert.ok(bonds.length);
  assert.ok(bonds.every((f) => f.residues.length === 2));
  assert.ok(!mapped.features.some((f) => f.annotation.category === 'Signal'));
});

test('viewer highlighting uses normalized chain and position IDs, preserves insertion codes, and deduplicates', () => {
  const r = {
    ...residues[34],
    chain: 'Z1',
    number: '53A',
    viewerChain: 'B',
    viewerPosition: 35,
  };
  assert.deepEqual(
    paperHighlightSelections([
      r,
      r,
      { ...r, viewerChain: 'C' },
      { ...r, viewerPosition: undefined },
    ]),
    [
      { chain: 'B', resi: [35] },
      { chain: 'C', resi: [35] },
    ]
  );
});

import {
  paperPolymerSequences,
  type PaperPolymerSequence,
} from '../lib/paper-annotations';
const gapped = {
  name: 'Missing Residues',
  kind: 'structure' as const,
  chains: [
    {
      id: 'Z1',
      residues: ['MET', 'ALA', 'GLY', 'THR', 'VAL', 'GLN'].map((name, i) => ({
        key: String(i),
        chain: 'Z1',
        number: ['10', '11', '14A', '15', '16', '17'][i],
        name,
        letter: 'MAGTVQ'[i],
        position: i + 1,
        viewerChain: 'A',
        viewerPosition: i + 1,
      })),
    },
  ],
};
const scheme = `data_example
loop_
_pdbx_poly_seq_scheme.seq_id
_pdbx_poly_seq_scheme.mon_id
_pdbx_poly_seq_scheme.pdb_strand_id
_pdbx_poly_seq_scheme.pdb_seq_num
_pdbx_poly_seq_scheme.auth_seq_num
_pdbx_poly_seq_scheme.pdb_ins_code
1 MET Z1 10 999 .
2 ALA Z1 11 999 .
3 GLY Z1 12 999 .
4 GLY Z1 14 999 A
5 THR Z1 15 999 .
6 VAL Z1 16 999 .
7 GLN Z1 17 999 .
#
`;
test('complete deposited polymer resolves an observed gap without assigning unobserved or insertion-code residues incorrectly', () => {
  const sequences = paperPolymerSequences(scheme, gapped);
  assert.deepEqual(sequences.Z1, {
    sequence: 'MAGGTVQ',
    positions: [1, 2, 4, 5, 6, 7],
  });
  const ref = {
    ...reference,
    sequence: 'MAGGTVQ',
    annotations: [
      { ...reference.annotations[0], id: 'missing', spans: [[3, 3]] },
      { ...reference.annotations[0], id: 'observed', spans: [[4, 4]] },
    ],
  } as ReferenceProtein;
  assert.equal(
    mappedPaperAnnotations(gapped.chains[0].residues, ref).mapping.ambiguous,
    true
  );
  const mapped = mappedPaperAnnotations(
    gapped.chains[0].residues,
    ref,
    sequences.Z1
  );
  assert.equal(mapped.mapping.usable, true);
  assert.equal(mapped.mapping.coverage, 1);
  assert.equal(mapped.features.length, 1);
  assert.equal(mapped.features[0].annotation.id, 'observed');
  assert.equal(mapped.features[0].residues[0].number, '14A');
  assert.deepEqual(paperHighlightSelections(mapped.features[0].residues), [
    { chain: 'A', resi: [3] },
  ]);
});

test('inconsistent or incomplete polymer metadata never overrides observed sequence mapping', () => {
  for (const bad of [
    scheme.replace('4 GLY Z1 14', '4 ALA Z1 14'),
    scheme.replace('4 GLY Z1 14', '3 GLY Z1 14'),
    scheme.replace('4 GLY Z1 14', '9 GLY Z1 14'),
    scheme.replace('4 GLY Z1 14 999 A', '4 GLY Z1 14'),
    scheme.replace('4 GLY Z1 14 999 A', '4 GLY Z1 14 999 .'),
  ])
    assert.deepEqual(paperPolymerSequences(bad, gapped), {});
  const tampered: PaperPolymerSequence = {
    sequence: 'MAGGTVQ',
    positions: [1, 2, 2, 5, 6, 7],
  };
  assert.equal(
    mappedPaperAnnotations(
      gapped.chains[0].residues,
      { ...reference, sequence: 'MAGGTVQ' },
      tampered
    ).mapping.ambiguous,
    true
  );
});
