import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import contacts from '../data/protein-folding-contacts.json';

test('lesson contact guides match deposited protein atoms', () => {
  const pdb = readFileSync(
    new URL('../public/structures/folding/5PTI-chainA.pdb', import.meta.url),
    'utf8'
  );
  const lines = pdb.split('\n');
  for (const pair of Object.values(contacts)) {
    for (const atom of pair) {
      const line = lines.find(
        (line) =>
          line.startsWith('ATOM') &&
          line[21] === 'A' &&
          Number(line.slice(22, 26)) === atom.resi &&
          line.slice(12, 16).trim() === atom.atom
      );
      assert.ok(line, `Missing deposited atom ${atom.resi}:${atom.atom}`);
      assert.deepEqual(
        [atom.x, atom.y, atom.z],
        [30, 38, 46].map((start) => Number(line.slice(start, start + 8)))
      );
    }
  }
  const distance = (pair: typeof contacts.hydrogen) =>
    Math.hypot(
      pair[1].x - pair[0].x,
      pair[1].y - pair[0].y,
      pair[1].z - pair[0].z
    );
  assert.equal(distance(contacts.hydrogen).toFixed(2), '2.83');
  assert.equal(distance(contacts.charges).toFixed(2), '4.03');
  assert.equal(distance(contacts.packing).toFixed(2), '3.76');
  assert.ok(
    lines.some(
      (line) =>
        line.startsWith('SSBOND') &&
        Number(line.slice(17, 21)) === 5 &&
        Number(line.slice(31, 35)) === 55
    )
  );
  assert.equal(
    new Set(
      lines
        .filter((line) => line.startsWith('ATOM'))
        .map((line) => line.slice(22, 26))
    ).size,
    58
  );
});
