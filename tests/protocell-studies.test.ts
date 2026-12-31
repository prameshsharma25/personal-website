import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createMembraneStudy,
  createRNAStudy,
} from '../lib/protocell-studies.js';

test('RNA extends at the end without moving already attached nucleotides', () => {
  const study = createRNAStudy(true);
  let previous = study.update(1);
  let positions = previous.visiblePositions.map((p) => p.clone());
  for (let time = 1.1; time < 16; time += 0.1) {
    const next = study.update(time);
    assert(next.attached >= previous.attached);
    assert(
      next.attached <= previous.attached + 1,
      'Extension must not skip nucleotides'
    );
    for (let i = 0; i < previous.attached; i++) {
      assert(
        next.visiblePositions[i].distanceTo(positions[i]) < 1e-8,
        'Bound nucleotides should remain on their strand'
      );
    }
    positions = next.visiblePositions.map((p) => p.clone());
    previous = next;
  }
  assert.equal(previous.attached, 14);
  // The approaching building block must reach its binding site before the
  // next one appears, rather than jumping into place at the handoff.
  const approaching = study.update(2.1999).visiblePositions[3].clone();
  const attached = study.update(2.2001).visiblePositions[3];
  assert(approaching.distanceTo(attached) < 1e-5);
});

test('both molecular studies keep a composed, stable view with reduced motion', () => {
  for (const create of [createMembraneStudy, createRNAStudy]) {
    const study = create(true);
    const snapshot = () => {
      study.group.updateMatrixWorld(true);
      const values: number[] = [];
      study.group.traverse((object) => {
        values.push(...object.matrixWorld.elements, Number(object.visible));
        if ('instanceMatrix' in object)
          values.push(...object.instanceMatrix.array);
      });
      return values;
    };
    study.update(0, true);
    const first = snapshot();
    study.update(57, true);
    assert.deepEqual(snapshot(), first);
  }
});
