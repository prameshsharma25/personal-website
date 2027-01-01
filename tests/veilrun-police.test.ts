import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createCruiser,
  createPursuitNavigator,
  stepCruiser,
  vehicleContact,
  pursuitImpact,
  pursuitContactSpeeds,
  PURSUIT,
} from '../neon-district-app/src/police-pursuit.mjs';
const open = createPursuitNavigator([-132, 0, 132]);
const suspect = (overrides = {}) => ({
  x: 0,
  z: 0,
  heading: 0,
  speed: 25,
  vehicle: true,
  motorcycle: false,
  halfLength: 3.6,
  halfWidth: 1.6,
  ...overrides,
});
test('continuous contact caps inward speed but preserves lateral PIT motion', () => {
  assert.deepEqual(
    pursuitContactSpeeds(
      { heading: 0, speed: 0 },
      { heading: 0, speed: -14 },
      { x: 1, z: 0 }
    ),
    { unitSpeed: 0, targetSpeed: 0 }
  );
  assert.deepEqual(
    pursuitContactSpeeds(
      { heading: 0, speed: -5 },
      { heading: 0, speed: 0 },
      { x: -1, z: 0 }
    ),
    { unitSpeed: 0, targetSpeed: 0 }
  );
  assert.deepEqual(
    pursuitContactSpeeds(
      { heading: 0, speed: 5 },
      { heading: 0, speed: 30 },
      { x: -1, z: 0 }
    ),
    { unitSpeed: 5, targetSpeed: 5 }
  );
  assert.deepEqual(
    pursuitContactSpeeds(
      { heading: 0, speed: 30 },
      { heading: 0, speed: 5 },
      { x: 1, z: 0 }
    ),
    { unitSpeed: 5, targetSpeed: 5 }
  );
  assert.deepEqual(
    pursuitContactSpeeds(
      { heading: 0, speed: 30 },
      { heading: Math.PI, speed: 25 },
      { x: 1, z: 0 }
    ),
    { unitSpeed: 0, targetSpeed: 0 }
  );
  assert.deepEqual(
    pursuitContactSpeeds(
      { heading: 0, speed: 30 },
      { heading: 0, speed: 25 },
      { x: 0, z: 1 }
    ),
    { unitSpeed: 30, targetSpeed: 25 }
  );
});
test('a cruiser can leave the navigation margin without routing through a wall', () => {
  const navigator = createPursuitNavigator([-66, 66], {
    blocked: (x, z) => Math.abs(x) < 47 && Math.abs(z) < 47,
  });
  assert.equal(navigator.clear({ x: -46, z: 0 }, { x: -66, z: 0 }), true);
  assert.equal(navigator.clear({ x: -46, z: 0 }, { x: 66, z: 0 }), false);
  assert.equal(navigator.clear({ x: -46, z: 0 }, { x: -45, z: 0 }), false);
});
test('cruiser closes at highway speed, sets up a side contact and recovers without a position reset', () => {
  const unit = createCruiser({ x: -35, speed: 32 }),
    target = suspect({ speed: 38 });
  const modes = new Set();
  let pit = null;
  for (let time = 0; time < 18; time += 1 / 60) {
    target.x += target.speed / 60;
    const old = { x: unit.x, z: unit.z };
    stepCruiser(unit, 1 / 60, {
      time,
      wanted: true,
      assigned: true,
      target,
      navigator: open,
    });
    modes.add(unit.mode);
    const hit = pursuitImpact(unit, target, time);
    if (hit?.kind === 'PIT') pit = hit;
    assert.ok(
      Math.hypot(unit.x - old.x, unit.z - old.z) <= PURSUIT.maxSpeed / 60 + 1e-6
    );
    assert.ok(unit.speed <= PURSUIT.maxSpeed);
  }
  assert.ok(modes.has('SETUP_PIT'));
  assert.ok(modes.has('PIT'));
  assert.ok(modes.has('RECOVER'));
  assert.ok(pit);
  assert.ok(pit.slow < 1);
  assert.ok(Math.abs(pit.yaw) > 0.5);
});
test('a cruiser within seven metres keeps its position, contains on foot and searches the last observation', () => {
  const unit = createCruiser({ x: -6, z: 1, speed: 0 });
  const target = suspect({ vehicle: false, speed: 0 });
  for (let i = 0; i < 120; i++)
    stepCruiser(unit, 1 / 60, {
      time: i / 60,
      wanted: true,
      assigned: true,
      target,
      navigator: open,
    });
  assert.equal(unit.mode, 'CONTAIN');
  assert.ok(Math.hypot(unit.x, unit.z) >= 5.8);
  assert.ok(Math.hypot(unit.x, unit.z) < 8);
  const known = { ...unit.lastSeen };
  for (let i = 120; i < 240; i++)
    stepCruiser(unit, 1 / 60, {
      time: i / 60,
      wanted: true,
      assigned: true,
      target: null,
      lastKnown: { x: 100, z: 100 },
      navigator: open,
    });
  assert.equal(unit.mode, 'SEARCH');
  assert.deepEqual(unit.lastSeen, known);
  const old = { x: unit.x, z: unit.z };
  stepCruiser(unit, 1 / 60, {
    time: 4,
    wanted: false,
    assigned: false,
    navigator: open,
  });
  assert.equal(unit.mode, 'PATROL');
  assert.ok(Math.hypot(unit.x - old.x, unit.z - old.z) < 1);
});
test('routing goes around solid blocks and swept steering never enters the wall', () => {
  const blocked = (x: number, z: number) =>
    Math.abs(x) < 47 && Math.abs(z) < 47;
  const navigator = createPursuitNavigator([-66, 66], { blocked });
  const unit = createCruiser({ x: -66, z: -100, heading: -Math.PI / 2 }),
    target = suspect({ x: 66, z: 100, vehicle: false, speed: 0 });
  const route = navigator.route(unit, target);
  assert.ok(route.length >= 2);
  let last = { x: unit.x, z: unit.z };
  for (const p of route) {
    assert.ok(navigator.clear(last, p));
    last = p;
  }
  for (let time = 0; time < 25; time += 1 / 60) {
    stepCruiser(unit, 1 / 60, {
      time,
      wanted: true,
      assigned: true,
      target,
      navigator,
      blocked,
    });
    assert.equal(blocked(unit.x, unit.z), false);
  }
  assert.ok(
    Math.hypot(unit.x - target.x, unit.z - target.z) < 35,
    JSON.stringify(unit)
  );
});
test('contact uses hull overlap, relative impact, a rear-quarter window and a cooldown', () => {
  const target = suspect();
  assert.equal(vehicleContact({ x: -5, z: 4, heading: 0 }, target), null);
  const unit = createCruiser({ x: -5, z: 3, heading: 0, speed: 25 });
  unit.mode = 'PIT';
  const impact = pursuitImpact(unit, target, 1);
  assert.equal(impact.kind, 'PIT');
  assert.equal(unit.pits, 1);
  const resting = pursuitImpact(unit, target, 1.2);
  assert.equal(resting.damage, 0);
  assert.equal(resting.yaw, 0);
  assert.equal(resting.slow, 1);
  for (const change of [
    { motorcycle: true },
    { speed: 0 },
    { speed: 50 },
    { heading: Math.PI },
  ]) {
    const u = createCruiser({ x: -5, z: 3, speed: 25 });
    u.mode = 'PIT';
    assert.notEqual(pursuitImpact(u, { ...target, ...change }, 2)?.kind, 'PIT');
  }
  const front = createCruiser({ x: 5, z: 3, speed: 25 });
  front.mode = 'PIT';
  assert.notEqual(pursuitImpact(front, target, 2)?.kind, 'PIT');
});
test('bike pursuit chooses interception and rolling blocks instead of PIT', () => {
  const unit = createCruiser({ x: 16, z: 0, speed: 30 }),
    target = suspect({ motorcycle: true, halfWidth: 0.65, speed: 25 });
  const modes = new Set();
  for (let time = 0; time < 3; time += 1 / 60) {
    target.x += target.speed / 60;
    stepCruiser(unit, 1 / 60, {
      time,
      wanted: true,
      assigned: true,
      target,
      navigator: open,
    });
    modes.add(unit.mode);
  }
  assert.ok(modes.has('ROLLING_BLOCK'));
  assert.equal(modes.has('PIT'), false);
  assert.equal(modes.has('SETUP_PIT'), false);
});
test('traffic headway and stalls cannot make the cruiser jump, and speed is independent of frame rate', () => {
  const results = [];
  for (const hz of [30, 60, 120]) {
    const u = createCruiser({ x: -80, speed: 25 }),
      target = suspect({ speed: 25 });
    for (let i = 0; i < hz * 3; i++) {
      target.x = (25 * (i + 1)) / hz;
      stepCruiser(u, 1 / hz, {
        time: i / hz,
        wanted: true,
        assigned: true,
        target,
        navigator: open,
      });
    }
    results.push(u.x);
  }
  assert.ok(Math.max(...results) - Math.min(...results) < 1.2);
  const u = createCruiser({ speed: 30 }),
    target = suspect({ x: 100 });
  stepCruiser(u, 9, {
    time: 0,
    wanted: true,
    assigned: true,
    target,
    navigator: open,
    obstacles: [{ id: 99, x: 9, z: 0, heading: 0, speed: 0 }],
  });
  assert.ok(u.x < 5);
  assert.ok(u.speed < 30);
});
