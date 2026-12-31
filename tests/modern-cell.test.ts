import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createModernCellStudy } from '../lib/modern-cell.js';

test('mitosis separates sisters while meiosis I keeps sisters together', () => {
  const study = createModernCellStudy(true);
  const chromosome = (i: number, sister: number) =>
    study.group.children[0].getObjectByName(
      `Chromosome ${i}, chromatid ${sister}`
    );

  study.update(20, false);
  for (let i = 1; i <= 4; i++) {
    assert(chromosome(i, 1).position.x < -0.3);
    assert(chromosome(i, 2).position.x > 0.3);
  }
  study.update(19, true);
  for (let i = 1; i <= 4; i++) {
    const a = chromosome(i, 1).position.x;
    const b = chromosome(i, 2).position.x;
    assert(Math.abs(a - b) < 0.035, 'Sisters stay joined during meiosis I');
    assert.equal(
      Math.sign(a),
      i % 2 ? -1 : 1,
      'Homologs travel to opposite poles'
    );
  }
});

test('division ends with two or four complete cells and meiosis II separates sisters', () => {
  const study = createModernCellStudy(true);
  assert.equal(study.update(33, false).visibleCells, 2);
  study.update(45, true);
  const daughters = study.group.children.filter((cell) => cell.visible);
  assert.equal(daughters.length, 2);
  for (const [index, cell] of daughters.entries()) {
    for (const chromosome of [index + 1, index + 3]) {
      assert(
        cell.getObjectByName(`Chromosome ${chromosome}, chromatid 1`).position
          .x < -0.3
      );
      assert(
        cell.getObjectByName(`Chromosome ${chromosome}, chromatid 2`).position
          .x > 0.3
      );
    }
  }
  assert.equal(study.update(55, true).visibleCells, 4);
  const cells = study.group.children.filter((cell) => cell.visible);
  const sharedER = cells[0].getObjectByName(
    'Rough endoplasmic reticulum'
  ).geometry;
  for (const cell of cells) {
    assert(cell.getObjectByName('Mitochondrial cristae'));
    assert(cell.getObjectByName('Nuclear pore complexes'));
    assert.equal(
      cell.getObjectByName('Rough endoplasmic reticulum').geometry,
      sharedER,
      'Small daughter cells reuse the anatomy geometry'
    );
  }
});

test('reduced motion holds the detailed anatomy regardless of elapsed time', () => {
  const study = createModernCellStudy(true);
  const first = study.update(0, false, true);
  const pose = study.group.quaternion.clone();
  assert.deepEqual(study.update(400, false, true), first);
  assert(
    study.group.quaternion.equals(pose),
    'Reduced motion must also freeze the cell orientation'
  );
});
