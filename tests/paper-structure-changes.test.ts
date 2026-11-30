import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseProteinStructure } from '../lib/protein-input';
import {
  compareProteins,
  type ProteinComparisonResult,
} from '../lib/protein-comparison';
import { compareResidueEnvironments } from '../lib/paper-structure-changes';
function structure(positions: number[], missing = false, shift = 0) {
  let serial = 0;
  const lines: string[] = [];
  positions.forEach((x, i) => {
    for (const atom of ['N', 'CA', 'C', 'O']) {
      if (missing && i === 1 && atom === 'O') continue;
      lines.push(
        `ATOM  ${String(++serial).padStart(5)} ${` ${atom.padEnd(3)}`} GLY A${String(100 + i).padStart(4)}    ${[x + shift, 0, 0].map((n) => n.toFixed(3).padStart(8)).join('')}  1.00  0.00          ${atom[0].padStart(2)}`
      );
    }
  });
  return parseProteinStructure(lines.join('\n') + '\nEND\n', 'synthetic.pdb');
}
function alignment(
  a = structure([0, 4, 7]),
  b = structure([0, 7, 4])
): ProteinComparisonResult {
  return {
    mode: 'sequence',
    method: 'Synthetic known correspondence',
    warnings: [],
    sequenceAmbiguous: false,
    tmScores: null,
    structuralAlignment: null,
    primaryChain: 'A',
    comparisonChain: 'A',
    primaryCount: a.chains[0].residues.length,
    comparisonCount: b.chains[0].residues.length,
    primaryCoverage: 1,
    comparisonCoverage: 1,
    identity: 1,
    substitutions: 0,
    rmsd: 0,
    maxDistance: 0,
    transform: {
      rotation: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      translation: [0, 0, 0],
    },
    pairs: a.chains[0].residues.flatMap((r, i) =>
      b.chains[0].residues[i]
        ? [{ primary: r, comparison: b.chains[0].residues[i], distance: 0 }]
        : []
    ),
  };
}
test('measures both states independently and distinguishes retained and changed proximity', () => {
  const a = structure([0, 4, 7, 3]),
    b = structure([0, 7, 4, 3]);
  const r = compareResidueEnvironments(
    a,
    b,
    alignment(a, b),
    a.chains[0].residues[0].key
  );
  assert.deepEqual(r.counts, {
    Retained: 1,
    'Only In Protein 1': 1,
    'Only In Protein 2': 1,
    'Not Comparable': 0,
  });
  assert.equal(r.contacts[0].before?.distance, 4);
  assert.equal(r.contacts[0].after?.distance, 7);
});
test('includes the threshold boundary and responds to threshold changes', () => {
  const a = structure([0, 4.5, 7]),
    b = structure([0, 4.501, 7]);
  const fit = alignment(a, b),
    key = a.chains[0].residues[0].key;
  assert.equal(
    compareResidueEnvironments(a, b, fit, key).counts['Only In Protein 1'],
    1
  );
  assert.equal(
    compareResidueEnvironments(a, b, fit, key, 5).counts.Retained,
    1
  );
  for (const bad of [NaN, Infinity, 2, 9])
    assert.throws(
      () => compareResidueEnvironments(a, b, fit, key, bad),
      /threshold/
    );
});
test('missing atoms, unmapped residues, changed chemistry and ambiguous mappings never become lost contacts', () => {
  const a = structure([0, 4, 7]),
    b = structure([0, 7, 4], true);
  const key = a.chains[0].residues[0].key,
    fit = alignment(a, b);
  assert.equal(
    compareResidueEnvironments(a, b, fit, key).contacts[0].status,
    'Not Comparable'
  );
  const unmapped = {
    ...fit,
    pairs: fit.pairs.filter((p) => p.primary.number !== '101'),
  };
  assert.equal(
    compareResidueEnvironments(a, b, unmapped, key).contacts[0].status,
    'Not Comparable'
  );
  for (const variant of [
    { ...fit, sequenceAmbiguous: true },
    { ...fit, identity: 0.5 },
  ]) {
    const r = compareResidueEnvironments(a, b, variant, key);
    assert.equal(r.counts['Only In Protein 1'], 0);
    assert.equal(r.counts['Only In Protein 2'], 0);
  }
  const changed = structuredClone(fit);
  changed.pairs[2].comparison.name = 'ALA';
  assert.equal(
    compareResidueEnvironments(a, b, changed, key).contacts[1].status,
    'Not Comparable'
  );
});
test('uses viewer mapping with author numbering and rejects unavailable centers', () => {
  const a = structure([0, 4, 7]),
    b = structure([0, 7, 4]);
  const fit = alignment(a, b);
  fit.pairs[0].primary.number = '100A';
  fit.pairs[0].comparison.number = '500';
  const r = compareResidueEnvironments(a, b, fit, fit.pairs[0].primary.key);
  assert.equal(r.center.primary.number, '100A');
  assert.equal(r.center.comparison.number, '500');
  assert.equal(r.contacts[0].before?.distance, 4);
  assert.throws(
    () => compareResidueEnvironments(a, b, fit, 'nonexistent'),
    /corresponding/
  );
});
test('contact distances are invariant to translation and ignore the fit transform', () => {
  const a = structure([0, 4, 7]),
    b = structure([0, 7, 4], false, 100);
  const fit = alignment(a, b);
  fit.transform.translation = [1000, 1000, 1000];
  const r = compareResidueEnvironments(a, b, fit, fit.pairs[0].primary.key);
  assert.equal(r.contacts[0].after?.distance, 7);
  assert.equal(r.counts['Only In Protein 1'], 1);
});
test('real RfaH states yield reproducible contacts and identical coordinates have none changed', () => {
  const a = parseProteinStructure(
    readFileSync('public/structures/rfah/2OUG-CTD.pdb', 'utf8'),
    '2OUG.pdb'
  );
  const b = parseProteinStructure(
    readFileSync('public/structures/rfah/2LCL-CTD.pdb', 'utf8'),
    '2LCL.pdb'
  );
  const fit = compareProteins(a, 'A', b, 'A');
  const key = fit.pairs[Math.floor(fit.pairs.length / 2)].primary.key;
  const r = compareResidueEnvironments(a, b, fit, key);
  assert.ok(r.contacts.length > 0);
  assert.ok(r.center.displacement > 0);
  assert.ok(
    r.contacts.every(
      (c) =>
        (c.before?.distance ?? Infinity) <= 4.5 ||
        (c.after?.distance ?? Infinity) <= 4.5
    )
  );
  const identity = compareResidueEnvironments(
    a,
    a,
    compareProteins(a, 'A', a, 'A'),
    key
  );
  assert.equal(identity.counts['Only In Protein 1'], 0);
  assert.equal(identity.counts['Only In Protein 2'], 0);
  assert.ok(identity.counts.Retained > 0);
});

test('hydrogens and atoms on other chains cannot create a contact', () => {
  const a = structure([0, 7, 9]);
  const b = structuredClone(a);
  const base = b.pdb!.split('\n')[4];
  const atOrigin =
    base.slice(0, 30) +
    [0, 0, 0].map((n) => n.toFixed(3).padStart(8)).join('') +
    base.slice(54);
  const hydrogen =
    atOrigin.slice(0, 12) + ' H  ' + atOrigin.slice(16, 76) + ' H';
  const otherChain = atOrigin.slice(0, 21) + 'B' + atOrigin.slice(22);
  b.pdb += hydrogen + '\n' + otherChain + '\n';
  const result = compareResidueEnvironments(
    a,
    b,
    alignment(a, b),
    a.chains[0].residues[0].key
  );
  assert.equal(result.contacts.length, 0);
});

test('observed shared proximity is retained even if other heavy atoms are missing', () => {
  const a = structure([0, 4, 8], true),
    b = structure([0, 4, 8], true);
  const result = compareResidueEnvironments(
    a,
    b,
    alignment(a, b),
    a.chains[0].residues[0].key
  );
  assert.equal(result.counts.Retained, 1);
  assert.equal(result.counts['Not Comparable'], 0);
});
