import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  aminoAcids,
  aminoPoster,
  backboneAtoms,
  lysozymeProtein,
} from '../lib/amino-acids';

test('amino-acid examples correspond to the deposited lysozyme residues', () => {
  const pdb = lysozymeProtein(
    readFileSync('public/tools/protein-annotations/1LYZ.pdb', 'utf8')
  );
  const atoms = pdb.split('\n');
  assert.equal(new Set(atoms.map((line) => line.slice(22, 26))).size, 129);
  assert.ok(atoms.every((line) => line[21] === 'A' && line.startsWith('ATOM')));
  for (const example of aminoAcids) {
    const selection = atoms.filter(
      (line) => Number(line.slice(22, 26)) === example.residue
    );
    assert.ok(selection.length >= 4, `${example.name} has deposited atoms`);
    assert.ok(selection.every((line) => line.slice(17, 20) === example.code));
    const sidechain = selection.filter(
      (line) => !backboneAtoms.includes(line.slice(12, 16).trim())
    );
    assert.equal(sidechain.length === 0, example.key === 'glycine');
    assert.ok(existsSync(`public${aminoPoster('sidechain', example.key)}`));
  }
  for (const [residue, name] of [
    [35, 'GLU'],
    [52, 'ASP'],
  ] as const) {
    assert.ok(
      atoms.some(
        (line) =>
          Number(line.slice(22, 26)) === residue && line.slice(17, 20) === name
      )
    );
  }
});
