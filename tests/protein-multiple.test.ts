import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseProteinStructure } from '../lib/protein-input';
import {
  compareProteins,
  comparisonPdb,
  transformPoint,
} from '../lib/protein-comparison';
import {
  currentAlignment,
  type AlignmentRecord,
  type ComparisonEntry,
} from '../lib/protein-multiple';
const text = fs.readFileSync(
  'public/tools/protein-annotations/1LYZ.pdb',
  'utf8'
);
const protein = parseProteinStructure(text, 'fixed.pdb');
const fixed: ComparisonEntry = {
  id: 'primary',
  number: 1,
  label: 'Protein 1',
  input: protein,
  chain: 'A',
};
const moving: ComparisonEntry = {
  ...fixed,
  id: 'protein-3',
  number: 3,
  label: 'Protein 3',
};
test('cached alignments are invalidated by either input, either chain, reference identity, target identity, or method', () => {
  const record: AlignmentRecord = {
    fixed,
    moving,
    mode: 'sequence',
    result: compareProteins(protein, 'A', protein, 'A'),
  };
  assert.equal(
    currentAlignment(record, { ...fixed }, { ...moving }, 'sequence'),
    true
  );
  assert.equal(currentAlignment(record, fixed, moving, 'structure'), false);
  for (const replacement of [
    { id: 'new' },
    { input: { ...protein } },
    { chain: 'B' },
  ]) {
    assert.equal(
      currentAlignment(
        record,
        { ...fixed, ...replacement },
        moving,
        'sequence'
      ),
      false
    );
    assert.equal(
      currentAlignment(
        record,
        fixed,
        { ...moving, ...replacement },
        'sequence'
      ),
      false
    );
  }
});
test('independent fits place three translated or rotated structures in the same reference frame without composing transforms', () => {
  const matrices = [
    {
      rotation: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      translation: [17, -24, 9] as [number, number, number],
    },
    {
      rotation: [
        [0, -1, 0],
        [1, 0, 0],
        [0, 0, 1],
      ],
      translation: [-11, 5, 14] as [number, number, number],
    },
    {
      rotation: [
        [1, 0, 0],
        [0, -1, 0],
        [0, 0, -1],
      ],
      translation: [24, 11, -13] as [number, number, number],
    },
  ];
  for (const matrix of matrices) {
    const other = parseProteinStructure(
      comparisonPdb(protein, 'A', matrix),
      'moving.pdb'
    );
    const fit = compareProteins(protein, 'A', other, 'A');
    assert.equal(fit.pairs.length, 129);
    assert.ok(fit.rmsd < 0.001);
    for (const pair of fit.pairs) {
      const xyz = transformPoint(pair.comparison.xyz, fit.transform);
      assert.ok(
        Math.hypot(...xyz.map((n, i) => n - pair.primary.xyz[i])) < 0.001
      );
    }
  }
});
