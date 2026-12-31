import assert from 'node:assert/strict';
import test from 'node:test';
import {
  budgetFor,
  createRateGate,
  selectNearbyCrowd,
} from '../neon-district-app/src/performance.mjs';

test('background ticks preserve elapsed time and never replay a burst of missed updates', () => {
  const gate = createRateGate(10);
  let elapsed = 0;
  let calls = 0;
  for (let frame = 0; frame < 120; frame++) {
    const dt = gate.tick(1 / 60);
    if (dt) {
      elapsed += dt;
      calls++;
    }
  }
  assert.equal(calls, 20);
  assert.ok(Math.abs(elapsed - 2) < 1e-8);
  assert.equal(gate.tick(0), 0);
  assert.equal(gate.tick(0.75), 0.75);
  assert.equal(gate.tick(0), 0);
});

test('nearby crowd selection respects the cap and keeps incident participants', () => {
  const people = Array.from({ length: 1760 }, (_, index) => ({
    x: (index % 100) - 50,
    z: Math.floor(index / 100) * 6,
    renderSlot: -1,
    crimeRole: null,
    isHostile: false,
    aggroUntil: 0,
    ragdollUntil: 0,
  }));
  const involved = people[1759];
  involved.crimeRole = 'victim';
  involved.x = 70;
  involved.z = 40;
  const budget = budgetFor('PERFORMANCE');
  const selected = selectNearbyCrowd(people, { x: 0, z: 0 }, budget, 10);
  assert.equal(selected.length, budget.crowd);
  assert.ok(selected.includes(involved));
  assert.equal(new Set(selected).size, selected.length);
  assert.ok(selected.every((person) => people.includes(person)));
});

test('changing neighborhoods selects local people instead of retaining a distant crowd', () => {
  const people = [
    { x: 0, z: 0, renderSlot: 0 },
    { x: 700, z: 700, renderSlot: -1 },
  ];
  const selected = selectNearbyCrowd(
    people,
    { x: 700, z: 700 },
    budgetFor('BALANCED'),
    0
  );
  assert.deepEqual(selected, [people[1]]);
});

test('automatic low quality reduces simulation and scene budgets as well as resolution', () => {
  const normal = budgetFor('AUTO');
  const low = budgetFor('AUTO', 'PERFORMANCE');
  assert.ok(low.crowd < normal.crowd);
  assert.ok(low.crowdHz < normal.crowdHz);
  assert.ok(low.streamRadius < normal.streamRadius);
  assert.ok(low.actorRadius < normal.actorRadius);
  assert.ok(low.adInterval > normal.adInterval);
  assert.ok(low.scale < normal.scale);
});
