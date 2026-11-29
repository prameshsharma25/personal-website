import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseProteinStructure } from '../lib/protein-input';
import { parseMentions, UnsupportedPaperSiteError } from '../lib/paper-ai-output';
import { mapPaperSite } from '../lib/paper-ai';
import type { ReferenceProtein } from '../lib/protein-annotations';
import type { PaperStructure } from '../lib/paper-structures';

const input = parseProteinStructure(
  fs.readFileSync('public/tools/protein-annotations/1LYZ.pdb', 'utf8'),
  '1LYZ.pdb'
);
const reference: ReferenceProtein = JSON.parse(
  fs.readFileSync('public/tools/protein-annotations/P00698.json', 'utf8')
);
const structure = {
  proteins: [{ name: 'Lysozyme C', chains: ['A'], accessions: ['P00698'] }],
} as PaperStructure;
const evidence = 'Lysozyme residue 53 is discussed.';
const base = {
  input,
  structure,
  reference,
  chainId: 'A',
  numbering: 'reference' as const,
  passage: evidence,
  proposal: { protein: 'Lysozyme', site: '53', evidence },
};
test('AI proposals map reference positions through sequence offsets, never directly into viewer indices', () => {
  const result = mapPaperSite(base);
  assert.equal(result.residues.length, 1);
  assert.equal(result.residues[0].number, '35');
  assert.equal(result.residues[0].name, 'GLU');
  assert.equal(
    mapPaperSite({ ...base, numbering: 'author' }).residues[0].number,
    '53'
  );
});
test('unquoted claims and a different protein never receive a highlight', () => {
  assert.equal(
    mapPaperSite({ ...base, passage: 'Something else.' }).residues.length,
    0
  );
  assert.equal(
    mapPaperSite({ ...base, proposal: { ...base.proposal, protein: 'KaiB' } })
      .residues.length,
    0
  );
  assert.equal(
    mapPaperSite({
      ...base,
      structure: {
        proteins: [{ name: 'KaiB', chains: ['A'], accessions: [] }],
      } as unknown as PaperStructure,
    }).residues.length,
    0
  );
});

test('a shorter quote may use the protein name in its source sentence, but not another sentence', () => {
  const proposal = { ...base.proposal, evidence: 'residue 53 is discussed.' };
  assert.equal(mapPaperSite({ ...base, proposal }).residues.length, 1);
  assert.equal(
    mapPaperSite({
      ...base,
      proposal,
      passage: 'Lysozyme is discussed. KaiB residue 53 is discussed.',
    }).residues.length,
    0
  );
});
test('a chain cannot borrow another chain reference or an ambiguous alignment', () => {
  assert.equal(mapPaperSite({ ...base, chainId: 'B' }).residues.length, 0);
  assert.equal(
    mapPaperSite({ ...base, reference: { ...reference, accession: 'P0AFW0' } })
      .residues.length,
    0
  );
  const sequence = input.chains[0].residues.map((r) => r.letter).join('');
  assert.equal(
    mapPaperSite({
      ...base,
      reference: { ...reference, sequence: sequence + sequence },
    }).residues.length,
    0
  );
});
test('unobserved positions, invalid ranges, and generic domain names do not invent coordinates', () => {
  for (const site of ['1', '200 to 190', '1 to 3000', 'CTD']) {
    const quote = `Lysozyme residues ${site} are discussed.`;
    assert.equal(
      mapPaperSite({
        ...base,
        passage: quote,
        proposal: { protein: 'Lysozyme', site, evidence: quote },
      }).residues.length,
      0
    );
  }
});
test('mutation letter checks and insertion code ambiguity are enforced', () => {
  for (const [site, count] of [
    ['E53A', 1],
    ['W53F', 0],
  ] as const) {
    const quote = `Lysozyme ${site} was studied.`;
    assert.equal(
      mapPaperSite({
        ...base,
        passage: quote,
        proposal: { protein: 'Lysozyme', site, evidence: quote },
      }).residues.length,
      count
    );
  }
  const inserted = {
    ...input,
    chains: [
      {
        id: 'A',
        residues: [
          ...input.chains[0].residues,
          { ...input.chains[0].residues[0], number: '53A' },
        ],
      },
    ],
  };
  assert.equal(
    mapPaperSite({ ...base, input: inserted, numbering: 'author' }).residues
      .length,
    0
  );
});
test('counts and PDB identifiers are not residue evidence', () => {
  for (const quote of [
    'Lysozyme has 53 structures.',
    'Lysozyme PDB 53AB is discussed.',
    'Lysozyme has 53 structures and residue 17 is discussed.',
  ])
    assert.equal(
      mapPaperSite({
        ...base,
        passage: quote,
        proposal: { protein: 'Lysozyme', site: '53', evidence: quote },
      }).residues.length,
      0
    );
});
test('partially observed ranges report missing positions without inventing them', () => {
  const quote = 'Lysozyme residues 17 to 20 are discussed.';
  const result = mapPaperSite({
    ...base,
    passage: quote,
    proposal: { protein: 'Lysozyme', site: '17 to 20', evidence: quote },
  });
  assert.equal(result.residues.length, 2);
  assert.equal(result.missing, 2);
});
test('structured output rejects malformed or oversized responses and marks unsupported quotes', () => {
  for (const text of ['{}', '{"mentions":[{}]}', 'x'.repeat(20001)])
    assert.throws(() => parseMentions(text, evidence));
  assert.equal(
    parseMentions(JSON.stringify({ mentions: [base.proposal] }), evidence)[0]
      .evidenceSupported,
    true
  );
  assert.equal(
    parseMentions(
      JSON.stringify({ mentions: [base.proposal] }),
      'Unrelated text'
    )[0].evidenceSupported,
    false
  );
});
test('generic site labels cannot be mistaken for residue numbers, even among valid suggestions', () => {
  const generic = { protein: 'XCL1', site: 'b2b3.12', evidence: 'XCL1 position b2b3.12 is discussed.' };
  assert.throws(
    () => parseMentions(JSON.stringify({ mentions: [base.proposal, generic] }), evidence + generic.evidence),
    UnsupportedPaperSiteError
  );
});
