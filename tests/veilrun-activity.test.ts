import assert from 'node:assert/strict';
import test from 'node:test';
import { createCityActivity, createSpatialGrid, createPedestrianBlocker } from '../neon-district-app/src/city-activity.mjs';

const observer = { x: 30, z: 30 };
function person(overrides: Record<string, unknown> = {}): any {
  return { x: -18, z: 20, axis: 'x', fixed: 20, min: -22, max: 22,
    along: -18, direction: 1, alive: true, phase: 0, ...overrides };
}
function car(axis = 'x', coordinate = -35, overrides: Record<string, unknown> = {}): any {
  const lane = axis === 'x' ? -7 : 7;
  return { axis, lane, laneOffset: 0, motionCoord: coordinate, aiDirection: 1,
    aiSpeed: 16, speed: 16, cruiseSpeed: 16, phase: 0,
    group: { position: axis === 'x' ? { x: coordinate, z: lane } : { x: lane, z: coordinate } }, ...overrides };
}

test('pedestrians wait for their crossing signal and finish after it changes', () => {
  let light = 'RED';
  const activity = createCityActivity({ signals: [{ x: 0, z: 0 }], signalState: () => light });
  const pedestrian = person();
  activity.beginCrowd([pedestrian], 0, observer);
  activity.stepPedestrian(pedestrian, .1, 0, observer);
  assert.equal(pedestrian.x, -18);
  assert.equal(pedestrian.activityState, 'WAIT_CROSSING');
  light = 'GREEN';
  activity.stepPedestrian(pedestrian, .1, .1, observer);
  assert.ok(pedestrian.x > -18);
  light = 'RED';
  for (let time = .2; time < 36; time += .1) {
    activity.beginCrowd([pedestrian], time, observer);
    activity.stepPedestrian(pedestrian, .1, time, observer);
  }
  assert.ok(pedestrian.x > 19, 'a pedestrian already crossing must clear the road');
  assert.equal(activity.diagnostics().crossings, 1);
});

test('Kabuki visitors stop at shops, then continue along the authored courtyard loop', () => {
  const activity = createCityActivity();
  activity.registerRoutes([{ id: 'kabuki-market', points: [
    { x: -267, z: -226, name: 'Lantern tea shop', purpose: 'SHOPPING', dwell: 2 },
    { x: -267, z: -240, name: 'Courtyard', purpose: 'SOCIALIZE', dwell: 3 },
  ] }]);
  const farResident = person({ x: 300, z: 300, fixed: 300, min: 280, max: 320 });
  const visitor = person({ x: -267, z: -226, axis: 'z', fixed: -267, min: -264, max: -214 });
  activity.beginCrowd([farResident, visitor], 0, { x: -264, z: -220 });
  activity.stepPedestrian(visitor, .1, 0);
  assert.equal(visitor.activityState, 'SHOPPING');
  assert.equal(visitor.activityDestination.name, 'Lantern tea shop');
  activity.stepPedestrian(visitor, .1, 1);
  assert.equal(visitor.z, -226, 'shop visit has a visible dwell time');
  activity.stepPedestrian(visitor, .1, 2.1);
  activity.stepPedestrian(visitor, .1, 2.2);
  assert.equal(visitor.activityDestination.name, 'Courtyard');
  assert.ok(visitor.z < -226);
  assert.equal(activity.diagnostics().visits, 1);
});

test('authored market visits have repeatable mixed directions, personal spacing and staggered dwell times', () => {
  const initialize = () => {
    const activity = createCityActivity();
    activity.registerRoutes([{ id: 'market', varied: true, points: [
      { x: -267, z: -226, purpose: 'TEA', dwell: 6 },
      { x: -267, z: -240, purpose: 'FOOD', dwell: 8 },
      { x: -261, z: -240, purpose: 'MEET', dwell: 7 },
      { x: -261, z: -226, purpose: 'REPAIR', dwell: 8 },
    ] }]);
    const people = Array.from({ length: 24 }, (_, i) => person({
      x: i % 2 ? -261 : -267, z: -225 - Math.floor(i / 2) * 1.3,
      axis: 'z', fixed: i % 2 ? -261 : -267, min: -260, max: -214, phase: i * .51,
    }));
    activity.beginCrowd(people, 0, { x: -264, z: -236 });
    return people.filter(person => person.activity.route).map(person => ({
      direction: person.activity.routeDirection, x: person.activityDestination.x,
      z: person.activityDestination.z, dwell: person.activityDestination.dwell,
      initialPause: person.activity.initialPauseUntil,
    }));
  };
  const visits = initialize();
  assert.deepEqual(initialize(), visits, 'reloading the same city preserves its initial activity');
  assert.equal(new Set(visits.map(visit => visit.direction)).size, 2);
  assert.ok(new Set(visits.map(visit => visit.x)).size > 8);
  assert.ok(new Set(visits.map(visit => visit.dwell)).size > 8);
  assert.ok(visits.some(visit => visit.initialPause > 0) && visits.some(visit => visit.initialPause === 0));
});

test('close pedestrians separate while the collision callback keeps them out of walls', () => {
  const activity = createCityActivity({ blocked: (x: number, z: number) => z > 20.7 });
  const first = person(), second = person();
  for (let time = 0; time < 2; time += .1) {
    activity.beginCrowd([first, second], time, observer);
    activity.stepPedestrian(first, .1, time);
    activity.stepPedestrian(second, .1, time);
    assert.ok(first.z <= 20.7 && second.z <= 20.7);
  }
  assert.ok(Math.hypot(first.x - second.x, first.z - second.z) > .7);
  assert.ok(activity.diagnostics().avoidance > 0);
});

test('red lights stop traffic before the crosswalk without overshoot and preserve queue headway', () => {
  const activity = createCityActivity({ signals: [{ x: 0, z: 0 }], signalState: () => 'RED' });
  const front = car('x', -23), behind = car('x', -38);
  for (let time = 0; time < 8; time += .1) {
    activity.prepareTraffic([behind, front], time);
    activity.stepVehicle(behind, .1, time);
    activity.stepVehicle(front, .1, time);
    assert.ok(front.motionCoord <= -18 + 1e-8);
    assert.ok(front.motionCoord - behind.motionCoord >= 9.6 - 1e-8);
  }
  assert.ok(Math.abs(front.motionCoord + 18) < .01);
  assert.equal(front.aiSpeed, 0);
  assert.ok(behind.aiSpeed < .01);
});

test('junction reservations serialize conflicting green approaches and release after clearance', () => {
  const activity = createCityActivity({ signals: [{ x: 0, z: 0 }] });
  const east = car('x', -20), south = car('z', -20);
  let secondWaited = false;
  for (let time = 0; time < 10; time += .1) {
    activity.prepareTraffic([east, south], time);
    activity.stepVehicle(east, .1, time);
    activity.stepVehicle(south, .1, time);
    secondWaited ||= south.aiState === 'YIELD_JUNCTION';
    assert.ok(!(Math.abs(east.motionCoord) < 16 && Math.abs(south.motionCoord) < 16));
  }
  assert.ok(secondWaited);
  assert.ok(east.motionCoord > 20 && south.motionCoord > 20);
});

test('opposing traffic uses separate lanes and respects both sides of a red junction', () => {
  const activity = createCityActivity({ signals: [{ x: 0, z: 0 }], signalState: () => 'RED' });
  const east = car('x', -30, { lane: 7 });
  const west = car('x', 30, { lane: 7, aiDirection: -1, speed: -16 });
  for (let time = 0; time < 4; time += .1) {
    activity.prepareTraffic([east, west], time);
    activity.stepVehicle(east, .1, time);
    activity.stepVehicle(west, .1, time);
    assert.ok(east.motionCoord <= -18 && west.motionCoord >= 18);
  }
  assert.equal(east.lane, -7);
  assert.equal(west.lane, 7);
});

test('cars yield to a pedestrian already crossing even if traffic signals both read green', () => {
  const activity = createCityActivity({ signals: [{ x: 0, z: 0 }] });
  const pedestrian = person({ x: 20, z: -18, axis: 'z', fixed: 20 });
  const east = car('x', -19);
  activity.beginCrowd([pedestrian], 0, observer);
  activity.stepPedestrian(pedestrian, .1, 0);
  activity.prepareTraffic([east], 0);
  activity.stepVehicle(east, .25, 0);
  assert.equal(east.aiState, 'YIELD_CROSSING');
  assert.ok(east.motionCoord <= -18);
});

test('traffic leaves room beyond the junction and stops behind a player vehicle', () => {
  const activity = createCityActivity({ signals: [{ x: 0, z: 0 }] });
  const waiting = car('x', -20), front = car('x', 22);
  activity.prepareTraffic([waiting, front], 0);
  activity.stepVehicle(waiting, .1, 0);
  assert.equal(waiting.aiState, 'WAIT_EXIT_SPACE');
  const parked = car('x', 22, { parked: true });
  const beforeJunction = car('x', -20);
  activity.prepareTraffic([beforeJunction, parked], .2);
  activity.stepVehicle(beforeJunction, .1, .2);
  assert.equal(beforeJunction.aiState, 'WAIT_EXIT_SPACE');
  const driven = car('x', -50, { isDriven: true });
  const approaching = car('x', -70);
  for (let time = 1; time < 5; time += .1) {
    activity.prepareTraffic([approaching, driven], time, driven);
    activity.stepVehicle(approaching, .1, time);
  }
  assert.ok(approaching.motionCoord <= -59.6 + 1e-8);
  assert.equal(approaching.aiState, 'YIELD_VEHICLE');
});

test('police pursuit releases its old queue and junction while its actual position remains an obstacle', () => {
  const activity = createCityActivity();
  const follower = car('x', -20), patrol = car('x', 0);
  patrol.aiState = 'WARRANT_PURSUIT';
  patrol.group.position.x = 300;
  for (let time = 0; time < 10; time += .1) {
    activity.prepareTraffic([follower, patrol], time);
    activity.stepVehicle(follower, .1, time);
  }
  assert.ok(follower.motionCoord > 100, 'stale police lane coordinates must not hold a ghost queue');
  patrol.group.position.x = follower.motionCoord + 12;
  activity.prepareTraffic([follower, patrol], 10);
  activity.stepVehicle(follower, .1, 10);
  assert.equal(follower.aiState, 'YIELD_VEHICLE');

  const junction = createCityActivity({ signals: [{ x: 0, z: 0 }] });
  const owner = car('x', -19), crossing = car('z', -20);
  junction.prepareTraffic([owner], 0);
  junction.stepVehicle(owner, .1, 0);
  owner.aiState = 'WARRANT_PURSUIT'; owner.group.position.x = 300;
  junction.prepareTraffic([owner, crossing], .2);
  junction.stepVehicle(crossing, .25, .2);
  assert.ok(crossing.motionCoord > -18, 'pursuit must release the old intersection reservation');
});

test('spatial lookups only return neighboring buckets and distant steering uses coarser decisions', () => {
  const near = person(), far = person({ x: 500, z: 500 });
  const grid = createSpatialGrid([near, far]);
  assert.deepEqual(grid.near(-18, 20), [near]);
  const activity = createCityActivity();
  activity.beginCrowd([near], 0, { x: 500, z: 500 });
  activity.stepPedestrian(near, .1, 0);
  assert.equal(near.activity.nextSteering, 1.2);
  activity.stepPedestrian(near, .1, .1);
  assert.equal(near.activity.nextSteering, 1.2);
});

test('pedestrian collision lookup respects footprint edges, additions, open gates and overhead structures', () => {
  const gate = { minX: 0, maxX: 4, minZ: 0, maxZ: 4, minY: 0, maxY: 3, enabled: true };
  const boxes = [gate];
  const blocked = createPedestrianBlocker(boxes);
  assert.equal(blocked(-.2, 2), true);
  assert.equal(blocked(-.4, 2), false);
  gate.enabled = false;
  assert.equal(blocked(2, 2), false);
  boxes.push({ minX: 100, maxX: 104, minZ: 100, maxZ: 104, minY: 0, maxY: 3, enabled: true });
  assert.equal(blocked(102, 102), true);
  boxes[1].minY = 4;
  assert.equal(blocked(102, 102), false);
});
