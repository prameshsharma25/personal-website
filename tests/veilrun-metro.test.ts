import test from 'node:test';
import assert from 'node:assert/strict';
import {
  METRO,
  metroServiceAt,
  advanceMetroService,
  metroFloorAt,
  metroCanWalk,
  metroCanWalkCar,
  metroLocalRoute,
  metroTime,
} from '../neon-district-app/src/metro-service.mjs';

test('metro boards predict the actual next open door and close before departure', () => {
  for (let time = 0; time < 192; time += 0.17) {
    const state = metroServiceAt(time);
    assert.ok(state.doors >= 0 && state.doors <= 1);
    if (state.boarding) {
      assert.equal(state.x, 0);
      assert.equal(state.doors, 1);
      assert.equal(state.arrivalSeconds, 0);
    } else {
      const next = metroServiceAt(time + state.arrivalSeconds + 0.00001);
      assert.equal(next.boarding, true);
    }
    if (Math.abs(state.x) > 0) assert.equal(state.doors, 0);
  }
  assert.equal(metroTime(7.01), '0:08');
  assert.equal(metroTime(61), '1:01');
});

test('an occupied threshold holds the doors until everyone is clear', () => {
  let time = METRO.closeAt - 0.1;
  for (let i = 0; i < 300; i++) time = advanceMetroService(time, 0.1, true);
  assert.equal(metroServiceAt(time).boarding, true);
  time = advanceMetroService(time, 0.2, false);
  assert.equal(metroServiceAt(time).state, 'DOORS CLOSING');
  assert.equal(
    metroServiceAt(advanceMetroService(time, 2, false)).state,
    'DEPARTING'
  );
});

test('all sixty shallow stair treads connect the street vestibule and platform', () => {
  let height = 0;
  for (let i = 0; i < METRO.steps; i++) {
    const z = METRO.stairTop - (i + 0.5) * METRO.stepRun;
    const next = metroFloorAt(0, z);
    assert.ok(Math.abs(next - height + METRO.stepRise) < 1e-8);
    assert.equal(metroCanWalk(0, z), true);
    assert.equal(metroCanWalk(3.1, z), false);
    height = next;
  }
  assert.equal(height, -12);
  assert.equal(metroFloorAt(0, 24), 0);
  assert.equal(metroFloorAt(18, -24), -12);
});

test('the platform edge and moving or closed doors block boarding at every carriage', () => {
  for (const x of METRO.doors) {
    for (const time of [0, 5, 6.7, 22, 26, 40])
      assert.equal(metroCanWalk(x, -28.2, 0.45, metroServiceAt(time)), false);
    assert.equal(metroCanWalk(x, -28.2, 0.45, metroServiceAt(10)), true);
    assert.equal(metroCanWalk(x, -30, 0.45, metroServiceAt(10)), true);
    for (let z = -26; z >= -32; z -= 0.025)
      assert.equal(
        metroCanWalk(x, z, 0.72, metroServiceAt(10)),
        true,
        `Disconnected doorway at ${x}, ${z}`
      );
    assert.equal(metroCanWalk(x + 2, -28.2, 0.45, metroServiceAt(10)), false);
  }
});

test('seats, end walls, ticket gates and columns remain solid while aisles stay clear', () => {
  assert.equal(metroCanWalk(7, 11), false);
  assert.equal(metroCanWalk(0, 11), true);
  assert.equal(metroCanWalk(-11, -17.2), false);
  assert.equal(metroCanWalk(0, -22), true);
  assert.equal(metroCanWalkCar(4, 2), false);
  assert.equal(metroCanWalkCar(4, 0), true);
  assert.equal(metroCanWalkCar(0, 1.8), true);
  assert.equal(metroCanWalkCar(9, 0), false);
  // Riding and arrival use the same player radius, including near seat edges.
  for (let x = -7.5; x <= 7.5; x += 0.25)
    for (let z = -1.85; z <= 1.85; z += 0.15)
      if (metroCanWalkCar(x, z, 0.72))
        assert.equal(
          metroCanWalk(x, METRO.trainZ + z, 0.72, metroServiceAt(10)),
          true
        );
});

test('station guidance uses the stair opening and returns through the actual train door', () => {
  const board = metroLocalRoute({ x: 12, z: 24 }, true);
  assert.ok(board.segments.some((s) => s.to.x === 0 && s.to.z === -16.5));
  const exit = metroLocalRoute({ x: 20, z: -31 }, false);
  assert.deepEqual(exit.segments[0].to, { x: 18, z: -30, y: -12 });
  assert.equal(exit.goal.z, 26);
  assert.ok(exit.distance > 50);
});

test('station routes from side aisles clear gates, ticket machines and platform columns', () => {
  const service = metroServiceAt(10);
  for (let x = -27; x <= 27; x += 1.5)
    for (let z = -32; z <= 26.7; z += 0.9) {
      if (!metroCanWalk(x, z, 0.72, service)) continue;
      for (const boarding of [true, false]) {
        const route = metroLocalRoute({ x, z }, boarding);
        for (const segment of route.segments) {
          const steps = Math.ceil(segment.distance / 0.1);
          for (let i = 0; i <= steps; i++) {
            const px =
              segment.from.x + ((segment.to.x - segment.from.x) * i) / steps;
            const pz =
              segment.from.z + ((segment.to.z - segment.from.z) * i) / steps;
            assert.ok(
              metroCanWalk(px, pz, 0.72, service),
              `Route from ${x},${z} crosses an obstacle at ${px},${pz}`
            );
          }
        }
      }
    }
});
