import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cifLoops,
  cifTokens,
  parseProteinStructure,
} from '../lib/protein-input';
import { parsePaperStructure } from '../lib/paper-annotations';
import { cifEnsemble } from './fixtures/cif-ensemble';
const full = cifEnsemble();
test('large NMR ensembles bypass the materialized token limit while showing exactly the first model', () => {
  assert.ok(Buffer.byteLength(full) < 5 * 1024 * 1024);
  assert.throws(
    () => cifTokens(full),
    /too complex/,
    'fixture reproduces the old failure'
  );
  const parsed = parsePaperStructure(full, 'ensemble.cif');
  assert.equal(
    parsed.pdb,
    parsePaperStructure(cifEnsemble(1), 'first.cif').pdb
  );
  assert.deepEqual(
    parsed.chains.map((c) => [c.id, c.residues.length]),
    [
      ['A', 60],
      ['B', 60],
    ]
  );
  assert.equal(
    parsed.pdb!.split('\n').filter((l) => l.startsWith('ATOM')).length,
    600
  );
  for (const chain of parsed.chains) {
    assert.equal(chain.residues[0].xyz![0], 1);
    assert.equal(chain.residues[59].xyz![0], 60);
    assert.equal(parsed.paperSequences?.[chain.id].sequence, 'A'.repeat(60));
    assert.equal(parsed.paperSequences?.[chain.id].positions[59], 60);
  }
});
test('annotation scheme metadata is found after a large atom table', () => {
  const parsed = parsePaperStructure(cifEnsemble(20, true), 'ensemble.mmcif');
  assert.deepEqual(Object.keys(parsed.paperSequences || {}), ['A', 'B']);
  assert.equal(parsed.paperSequences!.B.positions.length, 60);
});
test('malformed atom rows and multiple structure tables remain errors, including after later models', () => {
  const small = cifEnsemble(2);
  assert.throws(
    () =>
      parseProteinStructure(
        small.replace(/\n#\n$/, '\nATOM 1 C\n#\n'),
        'bad.cif'
      ),
    /incomplete/
  );
  assert.throws(
    () => parseProteinStructure(small + '\ndata_second\n' + small, 'many.cif'),
    /single structure data block/
  );
  assert.throws(
    () =>
      parseProteinStructure(
        small.replace('1 0 0 1 0', 'bad 0 0 1 0'),
        'bad.cif'
      ),
    /invalid atom coordinates/
  );
});
test('unsupported annotation metadata cannot prevent coordinates from loading', () => {
  const malformed = cifEnsemble(1, true).replace('60 ALA B 60 .', '60 ALA');
  const parsed = parsePaperStructure(malformed, 'metadata.cif');
  assert.equal(parsed.chains.length, 2);
  assert.deepEqual(parsed.paperSequences, {});
});
test('streamed loops preserve quoted reserved words, comments and multiline values', () => {
  const text = `data_a\nloop_\n_unused.x\n_unused.y\n'loop_' '_not_a_header'\n;description\nloop_\n;\nvalue # comment\nloop_\n_atom_site.x\n_atom_site.y\n'1' 2\n#\n`;
  const seen = [];
  for (const table of cifLoops(text))
    seen.push([
      table.headers,
      [...table.rows].map((row) => row.map((t) => [t.value, t.quoted])),
    ]);
  assert.equal(seen.length, 2);
  assert.deepEqual(seen[0][1][0], [
    ['loop_', true],
    ['_not_a_header', true],
  ]);
  assert.deepEqual(seen[1][1], [
    [
      ['1', true],
      ['2', false],
    ],
  ]);
});
test('the first encountered model is used even if its identifier is not 1', () => {
  const text = cifEnsemble(2).replace(/ 1\n/g, ' 7\n').replace(/ 2\n/g, ' 8\n');
  assert.equal(
    parseProteinStructure(text, 'model.cif').pdb,
    parseProteinStructure(cifEnsemble(1), 'one.cif').pdb
  );
});
test('byte, column and protein size limits still protect the preview', () => {
  assert.throws(
    () => parseProteinStructure('#'.repeat(5 * 1024 * 1024 + 1), 'large.cif'),
    /5 MB/
  );
  assert.throws(
    () => [
      ...cifLoops(
        'data_a\nloop_\n' +
          Array.from({ length: 513 }, (_, i) => `_atom_site.c${i}`).join('\n')
      ),
    ],
    /too many columns/
  );
  const columns = [
    'group_PDB',
    'auth_asym_id',
    'auth_seq_id',
    'auth_comp_id',
    'auth_atom_id',
    'type_symbol',
    'Cartn_x',
    'Cartn_y',
    'Cartn_z',
  ];
  const rows = Array.from(
    { length: 30001 },
    (_, i) => `ATOM A 1 ALA C${i} C 0 0 0`
  ).join('\n');
  assert.throws(
    () =>
      parseProteinStructure(
        'data_a\nloop_\n' +
          columns.map((c) => '_atom_site.' + c).join('\n') +
          '\n' +
          rows,
        'atoms.cif'
      ),
    /30,000 protein atoms/
  );
});
