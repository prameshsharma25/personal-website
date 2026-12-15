// Rebuild the Tools introduction's contact map from the checked-in coordinates.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = '/structures/showcase/1UBQ.pdb';
const pdb = readFileSync(new URL(`../public${file}`, import.meta.url), 'utf8');
const residues = pdb
  .split('\n')
  .filter(
    (line) =>
      line.startsWith('ATOM') &&
      line.slice(12, 16).trim() === 'CA' &&
      line[21] === 'A'
  )
  .map((line) => ({
    number: Number(line.slice(22, 26)),
    position: [
      Number(line.slice(30, 38)),
      Number(line.slice(38, 46)),
      Number(line.slice(46, 54)),
    ],
  }));
if (
  residues.length !== 76 ||
  new Set(residues.map((residue) => residue.number)).size !== 76
) {
  throw new Error(
    'Expected 76 unique alpha-carbon positions in ubiquitin chain A.'
  );
}
const cutoffAngstrom = 8;
const minimumSequenceSeparation = 3;
const contacts = residues.flatMap((a, i) =>
  residues.flatMap((b, j) =>
    Math.abs(i - j) >= minimumSequenceSeparation &&
    Math.hypot(
      ...a.position.map((coordinate, axis) => coordinate - b.position[axis])
    ) <= cutoffAngstrom
      ? [[i, j]]
      : []
  )
);
const output = new URL('../data/ubiquitin-contacts.json', import.meta.url);
writeFileSync(
  output,
  JSON.stringify({
    pdb: '1UBQ',
    file,
    source: 'https://www.rcsb.org/structure/1UBQ',
    atom: 'CA',
    cutoffAngstrom,
    minimumSequenceSeparation,
    residueNumbers: residues.map((residue) => residue.number),
    contacts,
  }) + '\n'
);
console.log(
  `Saved ${contacts.length / 2} contact pairs to ${fileURLToPath(output)}`
);
