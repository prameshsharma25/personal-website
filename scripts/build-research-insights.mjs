// Rebuild the About card measurements from the checked-in experimental structures.
// Run with: node scripts/build-research-insights.mjs
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const structures = JSON.parse(
  await readFile(new URL('data/project-structures.json', root), 'utf8')
);
const letters = {
  ALA: 'A',
  ARG: 'R',
  ASN: 'N',
  ASP: 'D',
  CYS: 'C',
  GLN: 'Q',
  GLU: 'E',
  GLY: 'G',
  HIS: 'H',
  ILE: 'I',
  LEU: 'L',
  LYS: 'K',
  MET: 'M',
  PHE: 'F',
  PRO: 'P',
  SER: 'S',
  THR: 'T',
  TRP: 'W',
  TYR: 'Y',
  VAL: 'V',
};
const result = {};
for (const key of [
  'annotationLysozyme',
  'toolsUbiquitin',
  'rfahAlpha',
  'rfahBeta',
]) {
  const source = structures[key];
  const pdb = await readFile(new URL(`public${source.file}`, root), 'utf8');
  const atoms = pdb
    .split('ENDMDL')[0]
    .split('\n')
    .filter(
      (line) =>
        line.startsWith('ATOM  ') &&
        line[21] === 'A' &&
        [' ', 'A'].includes(line[16]) &&
        line.slice(76, 78).trim() !== 'H'
    );
  const residues = atoms
    .filter((line) => line.slice(12, 16).trim() === 'CA')
    .map((line) => ({
      number: Number(line.slice(22, 26)),
      name: line.slice(17, 20).trim(),
      x: Number(line.slice(30, 38)),
      y: Number(line.slice(38, 46)),
      z: Number(line.slice(46, 54)),
    }));
  if (
    !residues.length ||
    new Set(residues.map((r) => r.number)).size !== residues.length
  )
    throw new Error(`Missing Or Ambiguous Residues: ${key}`);
  const contacts = [];
  residues.forEach((a, i) =>
    residues.forEach((b, j) => {
      // Unique, nonlocal pairs: at least three positions apart in the observed chain.
      if (j > i + 2 && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 8)
        contacts.push([i, j]);
    })
  );
  result[key] = {
    pdb: source.pdb,
    chain: 'A',
    atomCount: atoms.length,
    residues: residues.map((r) => ({
      number: r.number,
      name: r.name,
      letter: letters[r.name] || 'X',
    })),
    contacts,
  };
}
await writeFile(
  new URL('data/research-insights.json', root),
  `${JSON.stringify(result)}\n`
);
console.log(
  `Generated Reference Sequences And Cα Contacts From ${Object.keys(result).length} Local PDB Files.`
);
