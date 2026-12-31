import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createModernCellStudy } from '../lib/modern-cell.js';
import { Vector3 } from 'three';

test('chromosome copies remain visible and keep their world positions when daughter cells appear', () => {
  const study = createModernCellStudy(true);
  for (const meiosis of [false, true]) {
    study.update((meiosis ? 58 * 0.52 : 36 * 0.9) * 0.95, meiosis);
    study.group.updateMatrixWorld(true);
    const mother = study.group.children[0];
    for (let side = 0; side < 2; side++) {
      const child = study.group.children[side + 1];
      const envelope = child.getObjectByName('Double nuclear envelope');
      for (let chromosome = 1; chromosome <= 4; chromosome++) {
        for (let sister = 1; sister <= 2; sister++) {
          const inherited = meiosis
            ? (chromosome - 1) % 2 === side
            : sister - 1 === side;
          if (!inherited) continue;
          const name = `Chromosome ${chromosome}, chromatid ${sister}`;
          const source = mother.getObjectByName(name);
          const target = child.getObjectByName(name);
          assert(
            source.parent.visible && source.material.opacity > 0.01,
            'Chromosomes must not disappear before the membrane handoff'
          );
          assert(
            target.parent.visible &&
              target.visible &&
              target.material.opacity > 0.1,
            'The daughter must visibly inherit its chromosome copies'
          );
          const world = target.getWorldPosition(new Vector3());
          assert(
            world.distanceTo(source.getWorldPosition(new Vector3())) < 1e-5,
            'A chromosome must not jump as the daughter takes over'
          );
          assert(
            envelope.parent.worldToLocal(world.clone()).length() < 0.29,
            'Chromosome centers should enter the re-forming daughter nucleus'
          );
        }
      }
    }
  }
});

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

test('the second meiotic division carries sisters into the correct upper and lower nuclei', () => {
  const study = createModernCellStudy(true);
  study.update(58 * (0.53 + 0.4 * 0.95), true);
  study.group.updateMatrixWorld(true);
  for (let lineage = 0; lineage < 2; lineage++) {
    const parent = study.group.children[lineage + 1];
    for (let sister = 0; sister < 2; sister++) {
      const child = study.group.children[lineage + (sister ? 3 : 5)];
      const nucleus = child.getObjectByName('Double nuclear envelope').parent;
      for (const chromosome of [lineage + 1, lineage + 3]) {
        const name = `Chromosome ${chromosome}, chromatid ${sister + 1}`;
        const source = parent.getObjectByName(name);
        const target = child.getObjectByName(name);
        assert(
          target.parent.visible &&
            target.visible &&
            target.material.opacity > 0.1
        );
        const world = target.getWorldPosition(new Vector3());
        assert(world.distanceTo(source.getWorldPosition(new Vector3())) < 1e-5);
        assert(nucleus.worldToLocal(world.clone()).length() < 0.29);
      }
    }
  }
});

test('daughter chromosomes stay visible after cleavage and only then relax into chromatin', () => {
  const study = createModernCellStudy(true);
  study.update(36 * 0.9, false);
  assert.equal(study.group.children[0].visible, false);
  for (const [side, cell] of study.group.children.slice(1, 3).entries()) {
    const chromosome = cell.getObjectByName(
      `Chromosome 1, chromatid ${side + 1}`
    );
    assert(chromosome.parent.visible && chromosome.material.opacity > 0.8);
    assert(cell.getObjectByName('Chromatin fibers').material.opacity < 0.2);
  }
  study.update(36 * 0.9 * 1.09, false);
  for (const cell of study.group.children.slice(1, 3)) {
    const cellOpacity = cell.getObjectByName('Cell membrane cutaway').material
      .uniforms.fade.value;
    assert(
      cell.getObjectByName('Chromatin fibers').material.opacity >
        cellOpacity * 0.99
    );
    assert(!cell.getObjectByName('Chromosome 1, chromatid 1').parent.visible);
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
