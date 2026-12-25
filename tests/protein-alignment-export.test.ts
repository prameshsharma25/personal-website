import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alignProteinSequences,
  defaultAlignmentOptions,
} from '../lib/protein-sequence-alignment';
import { formatProteinAlignmentExport } from '../lib/protein-alignment-export';

const alignment = alignProteinSequences('ACDE', 'ACXDE', {
  ...defaultAlignmentOptions,
  gapOpen: 1,
  gapExtend: 0,
});

test('aligned FASTA exports selected sequence rows and keeps gap columns', () => {
  const both = formatProteinAlignmentExport(alignment, 'fasta', 'both');
  assert.match(both, />Sequence A aligned\nAC-DE/);
  assert.match(both, />Sequence B aligned\nACXDE/);
  assert.equal(
    formatProteinAlignmentExport(alignment, 'fasta', 'first'),
    '>Sequence A aligned\nAC-DE'
  );
});

test('A3M writes the query ungapped and lowercases target insertions', () => {
  const a3m = formatProteinAlignmentExport(alignment, 'a3m', 'both');
  assert.match(a3m, />Sequence A query\nACDE/);
  assert.match(a3m, />Sequence B target, insertions lowercase\nACxDE/);
});

test('Clustal and text exports include readable alignment metadata', () => {
  const clustal = formatProteinAlignmentExport(alignment, 'clustal', 'both');
  const text = formatProteinAlignmentExport(alignment, 'txt', 'second');
  assert.match(clustal, /^CLUSTAL O\(pairwise\) alignment/);
  assert.match(clustal, /Sequence A\s+AC-DE/);
  assert.match(clustal, /Sequence B\s+ACXDE/);
  assert.match(text, /Mode: global \| Matrix: BLOSUM62/);
  assert.match(text, /Sequence B\s+ACXDE/);
  assert.doesNotMatch(text, /Sequence A/);
});
