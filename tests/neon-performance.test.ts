import assert from 'node:assert/strict';
import test from 'node:test';
import {
  budgetFor,
  createRateGate,
  createResolutionController,
  MIN_RENDER_SCALE,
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

test('Low resolution ignores isolated slow windows but responds to sustained slow rendering', () => {
  const resolution = createResolutionController('PERFORMANCE');
  const base = budgetFor('PERFORMANCE').scale;
  assert.equal(resolution.sample(12), base);
  assert.equal(resolution.sample(35), base);
  assert.equal(resolution.sample(12), base);
  const reduced = resolution.sample(12);
  assert.ok(reduced < base && reduced >= MIN_RENDER_SCALE);
  assert.equal(resolution.sample(35), reduced);
  assert.equal(resolution.sample(12), reduced);
  assert.equal(resolution.sample(35), reduced);
});

test('sustained overload reaches a finite resolution floor without changing city budgets', () => {
  const originalBudget = { ...budgetFor('PERFORMANCE') };
  const resolution = createResolutionController('PERFORMANCE');
  let scale = originalBudget.scale;
  for (let window = 0; window < 30; window++)
    scale = resolution.sample(window % 2);
  assert.equal(scale, MIN_RENDER_SCALE);
  assert.ok(scale > 0);
  assert.deepEqual(budgetFor('PERFORMANCE'), originalBudget);
});

test('resolution recovery requires four consecutive healthy windows and proceeds gradually', () => {
  const resolution = createResolutionController('PERFORMANCE');
  resolution.sample(5);
  const reduced = resolution.sample(5);
  for (let window = 0; window < 3; window++)
    assert.equal(resolution.sample(60), reduced);
  assert.equal(resolution.sample(45), reduced);
  for (let window = 0; window < 3; window++)
    assert.equal(resolution.sample(60), reduced);
  const recovered = resolution.sample(60);
  assert.ok(recovered > reduced);
  assert.ok(recovered <= reduced + 0.040001);
  assert.ok(recovered < budgetFor('PERFORMANCE').scale);
  let scale = recovered;
  for (let window = 0; window < 120; window++) scale = resolution.sample(60);
  assert.equal(scale, budgetFor('PERFORMANCE').scale);
});

test('resetting graphics clears old performance evidence and restores the selected preset', () => {
  const resolution = createResolutionController('PERFORMANCE');
  const base = budgetFor('PERFORMANCE').scale;
  resolution.sample(5);
  assert.equal(resolution.reset('PERFORMANCE'), base);
  assert.equal(resolution.sample(5), base);
  assert.ok(resolution.sample(5) < base);
  assert.equal(resolution.reset('BALANCED'), budgetFor('BALANCED').scale);
  assert.equal(resolution.reset('AUTO', 'PERFORMANCE'), base);
  assert.equal(resolution.sample(5), base);
});

test('manual Balanced and High and automatic Balanced keep their preset resolution', () => {
  for (const [mode, tier] of [
    ['BALANCED', 'PERFORMANCE'],
    ['QUALITY', 'PERFORMANCE'],
    ['AUTO', 'BALANCED'],
  ]) {
    const resolution = createResolutionController(mode, tier);
    const base = budgetFor(mode, tier).scale;
    for (const fps of [3, 3, 3, 3, 60, 60, 60, 60])
      assert.equal(resolution.sample(fps), base);
  }
});

test('automatic Low follows the same bounded recovery as manual Low before restoring its base', () => {
  const manual = createResolutionController('PERFORMANCE');
  const automatic = createResolutionController('AUTO', 'PERFORMANCE');
  for (const fps of [8, 8, 60, 60, 60, 60, 45, 8, 8]) {
    assert.equal(automatic.sample(fps), manual.sample(fps));
  }
  let scale = automatic.sample(60);
  assert.ok(scale < budgetFor('AUTO', 'PERFORMANCE').scale);
  for (let window = 0; window < 120; window++) scale = automatic.sample(60);
  assert.equal(scale, budgetFor('AUTO', 'PERFORMANCE').scale);
});

test('invalid frame-rate measurements cannot poison scale or count as consecutive slow windows', () => {
  const resolution = createResolutionController('PERFORMANCE');
  const base = budgetFor('PERFORMANCE').scale;
  for (const invalid of [NaN, Infinity, -Infinity, -1]) {
    assert.equal(resolution.sample(5), base);
    assert.equal(resolution.sample(invalid), base);
  }
  assert.equal(resolution.sample(5), base);
  const reduced = resolution.sample(5);
  assert.ok(Number.isFinite(reduced) && reduced < base);
  assert.equal(resolution.sample(NaN), reduced);
});
