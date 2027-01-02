import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createRoutePlanner,
  formatRouteDistance,
} from '../neon-district-app/src/route-guidance.mjs';
import {
  createPatrolFlight,
  stepPatrolFlight,
  FLIGHT_LIMITS,
} from '../neon-district-app/src/patrol-flight.mjs';
const solve = (planner: any, goal: any, start: any) => {
  const field = planner.begin(goal);
  while (!field.advance(3)) {}
  return field.route(start);
};
test('routes detour around solid walls and distance follows the clear path', () => {
  const planner = createRoutePlanner({
    bounds: 40,
    cell: 2,
    boxes: [{ minX: -3, maxX: 3, minZ: -14, maxZ: 14, minY: 0, maxY: 30 }],
  });
  const route = solve(planner, { x: 20, z: 0 }, { x: -20, z: 0 });
  assert.ok(route.distance > 48);
  assert.ok(route.segments.length > 2);
  for (const segment of route.segments)
    assert.equal(planner.clear(segment.from, segment.to), true);
  assert.ok(Math.abs(route.seconds - route.distance / 16) < 1e-8);
});
test('time weighting selects a faster transfer and reports its travelled length', () => {
  const options = {
    bounds: 120,
    cell: 4,
    nodes: [
      { x: -90, z: 0 },
      { x: 90, z: 0 },
    ],
    links: [
      {
        from: 0,
        to: 1,
        mode: 'metro',
        seconds: 3,
        distance: 350,
        instruction: 'Metro',
      },
    ],
  };
  const route = solve(
    createRoutePlanner(options),
    { x: 100, z: 0 },
    { x: -100, z: 0 }
  );
  assert.ok(route.modes.includes('metro'));
  assert.ok(route.distance > 350);
  assert.ok(route.seconds < 6);
  const walking = solve(
    createRoutePlanner({ ...options, links: [] }),
    { x: 100, z: 0 },
    { x: -100, z: 0 }
  );
  assert.deepEqual(walking.modes, ['walk']);
  assert.ok(walking.seconds > 12);
});
test('multiple pickup sources choose minimum travel time and change after moving', () => {
  const planner = createRoutePlanner({ bounds: 60, cell: 2 });
  const field = planner.begin([
    { x: -40, z: 0, name: 'west' },
    { x: 40, z: 0, name: 'east' },
  ]);
  while (!field.advance(3)) {}
  assert.equal(field.route({ x: -30, z: 0 }).goal.name, 'west');
  assert.equal(field.route({ x: 30, z: 0 }).goal.name, 'east');
  assert.ok(
    field.route({ x: 37, z: 0 }).distance <
      field.route({ x: 20, z: 0 }).distance
  );
});
test('elevated destinations require a real vertical link and cannot be reached through empty air', () => {
  const boxes = [
    { minX: 12, maxX: 28, minZ: -8, maxZ: 8, minY: 0, maxY: 20, roofY: 20 },
  ];
  const options = {
    bounds: 40,
    cell: 2,
    boxes,
    nodes: [
      { x: 10, z: 0, y: 0 },
      { x: 20, z: 0, y: 20 },
    ],
    links: [{ from: 0, to: 1, mode: 'lift', seconds: 9, distance: 22 }],
  };
  const route = solve(
    createRoutePlanner(options),
    { x: 24, z: 0, y: 20 },
    { x: -20, z: 0 }
  );
  assert.ok(route.modes.includes('lift'));
  assert.ok(route.distance > 50);
  assert.equal(
    solve(
      createRoutePlanner({ ...options, links: [] }),
      { x: 24, z: 0, y: 20 },
      { x: -20, z: 0 }
    ),
    null
  );
  assert.equal(
    createRoutePlanner(options).clear(
      { x: 20, z: 0, y: 20 },
      { x: -20, z: 0, y: 20 }
    ),
    false
  );
});
test('blocked goals fail explicitly and distance units remain readable', () => {
  const planner = createRoutePlanner({
    bounds: 30,
    cell: 2,
    boxes: [{ minX: -4, maxX: 4, minZ: -4, maxZ: 4, minY: 0, maxY: 20 }],
  });
  assert.equal(solve(planner, { x: 0, z: 0 }, { x: 20, z: 0 }), null);
  assert.equal(formatRouteDistance(126), '126 m');
  assert.equal(formatRouteDistance(1524), '1.5 km');
});
test('air patrols accelerate and turn within physical limits instead of snapping to a courier', () => {
  const f = createPatrolFlight(0);
  let last = { ...f };
  for (let i = 0; i < 600; i++) {
    stepPatrolFlight(f, 1 / 60, {
      target: { x: 66 + i * 0.1, y: 1.8, z: 66, vx: 6, vz: 0 },
      wanted: true,
    });
    assert.ok(
      Math.hypot(f.x - last.x, f.z - last.z) <=
        FLIGHT_LIMITS.maxSpeed / 60 + 1e-6
    );
    assert.ok(
      Math.abs(f.speed - last.speed) <= FLIGHT_LIMITS.braking / 60 + 1e-6
    );
    const turn = Math.atan2(
      Math.sin(f.heading - last.heading),
      Math.cos(f.heading - last.heading)
    );
    assert.ok(Math.abs(turn) <= FLIGHT_LIMITS.turnRate / 60 + 1e-6);
    assert.ok(Math.abs(f.bank) <= FLIGHT_LIMITS.bank);
    last = { ...f };
  }
  assert.ok(Math.hypot(f.x - 126, f.z - 66) > 20);
});
test('nearby patrols orbit with separation and retain momentum when visual contact is lost', () => {
  const f = createPatrolFlight(0);
  Object.assign(f, { x: 48, z: 0, y: 80, heading: Math.PI / 2, speed: 20 });
  const radii = [];
  for (let i = 0; i < 1200; i++) {
    stepPatrolFlight(f, 1 / 60, {
      target: { x: 0, z: 0, y: 1.8 },
      wanted: true,
    });
    radii.push(Math.hypot(f.x, f.z));
  }
  assert.ok(Math.min(...radii) > 15);
  assert.ok(Math.max(...radii) < 100);
  assert.equal(f.mode, 'ORBIT');
  const before = { ...f };
  stepPatrolFlight(f, 0.1, { wanted: true });
  assert.equal(f.mode, 'SEARCH');
  assert.ok(Math.hypot(f.x - before.x, f.z - before.z) < 5);
  for (let i = 0; i < 600; i++) stepPatrolFlight(f, 1 / 60, { wanted: true });
  assert.equal(f.mode, 'PATROL');
  assert.deepEqual(f.lastSeen, { x: 0, z: 0, y: 1.8 });
});
test('aircraft brake and climb ahead of a roof and a stalled frame cannot teleport them', () => {
  const f = createPatrolFlight(0);
  Object.assign(f, { x: -120, z: 0, y: 70, heading: 0, speed: 40 });
  const clearance = (x: number, z: number, ax: number) =>
    Math.max(x, ax) >= -30 && Math.min(x, ax) <= 30 ? 145 : 0;
  let slow = false,
    cleared = false;
  for (let i = 0; i < 1200; i++) {
    stepPatrolFlight(f, 1 / 60, {
      target: { x: 150, z: 0, y: 1.8 },
      wanted: true,
      clearance,
    });
    if (f.speed < 5) slow = true;
    if (f.x >= -30 && f.x <= 30) {
      cleared = true;
      assert.ok(f.y > 150);
    }
  }
  assert.ok(slow);
  assert.ok(cleared);
  const before = { ...f };
  stepPatrolFlight(f, 20, {});
  assert.ok(
    Math.hypot(f.x - before.x, f.z - before.z) <=
      FLIGHT_LIMITS.maxSpeed * 0.5 + 0.01
  );
});

test('off-map structures do not mark unrelated routing cells as blocked', () => {
  const planner = createRoutePlanner({
    bounds: 40,
    cell: 2,
    boxes: [{ minX: -80, maxX: -60, minZ: -45, maxZ: 45, minY: 0, maxY: 50 }],
  });
  const route = solve(planner, { x: 30, z: 0 }, { x: -30, z: 0 });
  assert.equal(route.distance, 60);
});

test('guidance refuses a gap narrower than the player capsule', () => {
  const boxes = [
    { minX: -1, maxX: 1, minZ: -30, maxZ: -0.65, minY: 0, maxY: 10 },
    { minX: -1, maxX: 1, minZ: 0.65, maxZ: 30, minY: 0, maxY: 10 },
  ];
  const planner = createRoutePlanner({ bounds: 20, cell: 1, boxes });
  assert.equal(planner.clear({ x: -10, z: 0 }, { x: 10, z: 0 }), false);
  assert.equal(solve(planner, { x: 10, z: 0 }, { x: -10, z: 0 }), null);
});

test('a moving lift can plan onward from its authored arrival without inventing walkable air', () => {
  const planner = createRoutePlanner({
    bounds: 40,
    cell: 2,
    boxes: [
      { minX: 15, maxX: 30, minZ: -8, maxZ: 8, minY: 0, maxY: 20, roofY: 20 },
    ],
    nodes: [
      { x: 10, y: 0, z: 0 },
      { x: 10, y: 20, z: 0 },
      { x: 20, y: 20, z: 0 },
    ],
    links: [
      { from: 0, to: 1, mode: 'lift', seconds: 9 },
      { from: 1, to: 2, mode: 'walk', seconds: 10 / 16 },
    ],
  });
  const field = planner.begin({ x: 24, y: 20, z: 0 });
  while (!field.advance(3)) {}
  assert.equal(field.route({ x: 10, y: 20, z: 0 }), null);
  const onward = field.route({ x: 10, y: 20, z: 0 }, true);
  assert.equal(onward.distance, 14);
  assert.equal(field.route({ x: 7, y: 20, z: 0 }, true), null);
});
