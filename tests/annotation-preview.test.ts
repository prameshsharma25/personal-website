import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import preview from '../data/annotation-preview.json';
import models from '../data/project-structures.json';
import { parseProteinStructure } from '../lib/protein-input';
import {
  annotationPositions,
  mapSequence,
  type ReferenceProtein,
} from '../lib/protein-annotations';

test('preview highlights map to the credited UniProt features in actual lysozyme coordinates', () => {
  const reference: ReferenceProtein = JSON.parse(
    fs.readFileSync(`public${preview.referenceFile}`, 'utf8')
  );
  const model = models.annotationLysozyme;
  assert.equal(model.pdb, preview.pdb);
  const input = parseProteinStructure(
    fs.readFileSync(`public${model.file}`, 'utf8'),
    '1LYZ.pdb'
  );
  const chain = input.chains.find((chain) => chain.id === preview.chain)!;
  const mapping = mapSequence(
    chain.residues.map((residue) => residue.letter).join(''),
    reference.sequence
  );
  assert.equal(mapping.usable, true);
  assert.equal(mapping.identity, 1);
  assert.equal(reference.accession, preview.accession);
  assert.equal(reference.version, preview.referenceVersion);
  for (const feature of preview.features) {
    const annotations = feature.referenceIds.map(
      (id) => reference.annotations.find((annotation) => annotation.id === id)!
    );
    assert.ok(
      annotations.every(
        (annotation) => annotation?.category === feature.category
      )
    );
    assert.ok(
      annotations.every(
        (annotation) =>
          annotation.source === 'UniProt' &&
          annotation.url === preview.annotationSource
      )
    );
    assert.deepEqual(
      annotations.flatMap((annotation) => annotation.spans.flat()),
      feature.referencePositions.flatMap((position) => [position, position])
    );
    const mapped = annotations.flatMap((annotation) =>
      annotationPositions(annotation, chain.residues, mapping)
    );
    assert.deepEqual(
      mapped.map((residue) => Number(residue.number)),
      feature.residues
    );
    assert.deepEqual(
      mapped.map((residue) => `${residue.name}${residue.number}`),
      feature.names.map((name) => name.toUpperCase())
    );
  }
});

test('the disulfide preview corresponds to a deposited bond, with both sulfur atoms present', () => {
  const pdb = fs.readFileSync(
    `public${models.annotationLysozyme.file}`,
    'utf8'
  );
  const feature = preview.features.find(
    (feature) => feature.id === 'disulfide'
  )!;
  const lines = pdb.split('\n');
  const bond = lines
    .filter((line) => line.startsWith('SSBOND'))
    .find(
      (line) =>
        Number(line.slice(17, 21)) === feature.residues[0] &&
        Number(line.slice(31, 35)) === feature.residues[1]
    );
  assert.ok(bond, 'the displayed pair must be a real SSBOND in 1LYZ');
  for (const resi of feature.residues)
    assert.ok(
      lines.some(
        (line) =>
          line.startsWith('ATOM') &&
          line[21] === preview.chain &&
          Number(line.slice(22, 26)) === resi &&
          line.slice(12, 16).trim() === 'SG'
      )
    );
});
