import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alignProteinSequences,
  defaultAlignmentOptions,
  maskLowComplexityRegions,
  normalizeProteinSequence,
  proteinSubstitutionScore,
} from '../lib/protein-sequence-alignment';

test('normalizes one FASTA record and rejects multiple records or invalid residues', () => {
  assert.equal(
    normalizeProteinSequence('>protein A\nACD 12\nEF', 'Sequence A'),
    'ACDEF'
  );
  assert.throws(
    () => normalizeProteinSequence('>a\nACDE\n>b\nFGHI', 'Sequence A'),
    /more than one FASTA record/
  );
  assert.throws(
    () => normalizeProteinSequence('ACD*EF', 'Sequence A'),
    /character outside/
  );
});

test('uses the expected substitution scores for all selectable matrices', () => {
  assert.equal(proteinSubstitutionScore('A', 'A', 'BLOSUM45'), 5);
  assert.equal(proteinSubstitutionScore('A', 'A', 'BLOSUM62'), 4);
  assert.equal(proteinSubstitutionScore('A', 'A', 'BLOSUM80'), 7);
  assert.equal(proteinSubstitutionScore('A', 'A', 'PAM250'), 2);
  assert.equal(proteinSubstitutionScore('W', 'W', 'PAM250'), 17);
});

test('global alignment remains the default and retains free-end-to-end coverage', () => {
  const result = alignProteinSequences('ACDE', 'ACDE');
  assert.equal(result.first, 'ACDE');
  assert.equal(result.second, 'ACDE');
  assert.equal(result.identities, 4);
  assert.equal(result.firstCoverage, 100);
  assert.equal(result.secondCoverage, 100);
  assert.deepEqual(result.options, defaultAlignmentOptions);
});

test('local alignment reports only the best matching region and its sequence offsets', () => {
  const result = alignProteinSequences('GGGACDEFGGG', 'ACDEF', {
    ...defaultAlignmentOptions,
    mode: 'local',
  });
  assert.equal(result.first, 'ACDEF');
  assert.equal(result.second, 'ACDEF');
  assert.equal(result.firstStart, 3);
  assert.equal(result.secondStart, 0);
  assert.equal(result.firstCoverage, 45);
  assert.throws(
    () =>
      alignProteinSequences('AAAA', 'RRRR', {
        ...defaultAlignmentOptions,
        mode: 'local',
      }),
    /no positive-scoring local alignment/
  );
});

test('semiglobal alignment leaves terminal overhangs unpenalized and preserves them in output', () => {
  const result = alignProteinSequences('TTACDE', 'ACDEGG', {
    ...defaultAlignmentOptions,
    mode: 'semiglobal',
  });
  assert.equal(result.identities, 4);
  assert.equal(result.firstCoverage, 100);
  assert.equal(result.secondCoverage, 100);
  assert.equal(result.first.replaceAll('-', ''), 'TTACDE');
  assert.equal(result.second.replaceAll('-', ''), 'ACDEGG');
  assert.equal(result.first.length, result.second.length);
});

test('gap penalties affect the alignment score and residue offsets are retained', () => {
  const mild = alignProteinSequences('ACDEFG', 'ACDFG', {
    ...defaultAlignmentOptions,
    gapOpen: 10,
    firstResidueNumber: 101,
    secondResidueNumber: 19,
  });
  const strong = alignProteinSequences('ACDEFG', 'ACDFG', {
    ...defaultAlignmentOptions,
    gapOpen: 80,
  });
  assert.notEqual(mild.score, strong.score);
  assert.equal(mild.options.firstResidueNumber, 101);
  assert.equal(mild.options.secondResidueNumber, 19);
});

test('low-complexity masking only changes scoring input and rejects invalid settings', () => {
  assert.equal(maskLowComplexityRegions('AAAAAAAAAAAA'), 'XXXXXXXXXXXX');
  assert.equal(maskLowComplexityRegions('ACDEFGHIKLMN'), 'ACDEFGHIKLMN');
  assert.throws(
    () =>
      alignProteinSequences('ACDE', 'ACDE', {
        ...defaultAlignmentOptions,
        gapOpen: -1,
      }),
    /Gap penalties must be numbers from 0 to 100/
  );
  assert.throws(
    () =>
      alignProteinSequences('ACDE', 'ACDE', {
        ...defaultAlignmentOptions,
        firstResidueNumber: 0,
      }),
    /Starting residue numbers must be positive whole numbers/
  );
});
