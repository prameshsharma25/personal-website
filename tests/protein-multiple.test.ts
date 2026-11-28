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
  alignmentPlan,
  alignmentKey,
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

const entries = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    ...fixed,
    id: `slot-${i + 1}`,
    label: `Protein ${i + 1}`,
    number: i + 1,
  }));
test('every unique protein pair is planned once, including 2 and 3, without self comparisons', () => {
  for (const size of [0, 1, 2, 3, 4, 8]) {
    const input = entries(size);
    const plan = alignmentPlan(input, input[0]);
    assert.equal(plan.pairs.length, Math.max(0, size * (size - 1)) / 2);
    assert.equal(plan.jobs.length, plan.pairs.length);
    assert.equal(new Set(plan.pairs.map((p) => p.id)).size, plan.pairs.length);
    for (const pair of plan.pairs)
      assert.ok(pair.fixed.number < pair.moving.number);
  }
  assert.deepEqual(
    alignmentPlan(entries(3)).pairs.map((p) => p.id),
    [
      alignmentKey('slot-1', 'slot-2'),
      alignmentKey('slot-1', 'slot-3'),
      alignmentKey('slot-2', 'slot-3'),
    ]
  );
});
test('changing the overlay reference adds direct directed fits without changing the unique pairs', () => {
  const input = entries(4);
  const plan = alignmentPlan(input, input[2]);
  assert.equal(plan.pairs.length, 6);
  assert.equal(plan.jobs.length, 8);
  assert.deepEqual(
    plan.jobs.slice(0, 3).map((p) => p.id),
    [
      alignmentKey('slot-3', 'slot-1'),
      alignmentKey('slot-3', 'slot-2'),
      alignmentKey('slot-3', 'slot-4'),
    ]
  );
  assert.equal(new Set(plan.jobs.map((p) => p.id)).size, 8);
  assert.deepEqual(
    alignmentPlan([...input].reverse(), input[2]).pairs.map((p) => p.id),
    plan.pairs.map((p) => p.id)
  );
});
test('removal, nonconsecutive labels, duplicate filenames, and delimiter characters do not confuse pair identity', () => {
  const input = entries(4).filter((e) => e.number !== 2);
  input[0].id = 'a:b';
  input[1].id = 'c';
  input[2].id = 'b:c';
  const plan = alignmentPlan(input, input[1]);
  assert.equal(plan.pairs.length, 3);
  assert.deepEqual(
    plan.pairs.map((p) => [p.fixed.number, p.moving.number]),
    [
      [1, 3],
      [1, 4],
      [3, 4],
    ]
  );
  assert.notEqual(alignmentKey('a:b', 'c'), alignmentKey('a', 'b:c'));
  assert.equal(alignmentPlan([input[0], input[0], input[1]]).pairs.length, 1);
  assert.ok(plan.jobs.every((p) => p.fixed.id !== p.moving.id));
});
test('replacing one protein invalidates only pairs involving that protein', () => {
  const input = entries(4),
    result = compareProteins(protein, 'A', protein, 'A');
  const records = alignmentPlan(input).pairs.map((p) => ({
    ...p,
    mode: 'sequence' as const,
    result,
  }));
  const replacement = input.map((entry) =>
    entry.number === 3 ? { ...entry, input: { ...entry.input } } : entry
  );
  const matches = alignmentPlan(replacement).pairs.filter((p) =>
    currentAlignment(
      records.find((r) => r.id === p.id),
      p.fixed,
      p.moving,
      'sequence'
    )
  );
  assert.equal(matches.length, 3);
  assert.ok(
    matches.every((p) => p.fixed.number !== 3 && p.moving.number !== 3)
  );
});
