import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPoliceResponse,
  stepPoliceResponse,
  cruiserExit,
  moveOfficer,
  POLICE_RESPONSE,
  separateOfficerFromVehicles,
} from '../neon-district-app/src/police-response.mjs';
import {
  createCruiser,
  createPursuitNavigator,
  stepCruiser,
} from '../neon-district-app/src/police-pursuit.mjs';
import {
  createFighter,
  createMeleeWorld,
  bladePose,
  BATON_STRIKES,
} from '../neon-district-app/src/melee.mjs';
import { synthesizeMeleeCue } from '../neon-district-app/src/melee-audio.mjs';

function fixture() {
  const state = createPoliceResponse(),
    car = createCruiser({ x: -10, speed: 12 });
  const navigator = createPursuitNavigator([-66, 0, 66]);
  const target = { x: 0, y: 1.8, z: 0, heading: 0, speed: 0, vehicle: false };
  const options: any = { time: 0, car, target, wanted: true, assigned: true };
  const advance = (seconds: number) => {
    for (let t = 0; t < seconds - 1e-7; t += 1 / 60) {
      options.time += 1 / 60;
      stepPoliceResponse(state, 1 / 60, options);
      stepCruiser(car, 1 / 60, {
        time: options.time,
        wanted: options.wanted,
        assigned: true,
        target: options.target,
        navigator,
        hold: state.holdVehicle,
      });
    }
  };
  return { state, car, target, options, advance };
}
test('cruiser brakes before opening doors, officer walks out and returns before it drives', () => {
  const f = fixture();
  f.advance(0.2);
  assert.equal(f.state.phase, 'BRAKING');
  assert.equal(f.state.door, 0);
  assert.ok(f.car.speed > 0);
  f.advance(0.5);
  assert.equal(f.state.phase, 'EXITING');
  assert.equal(f.car.speed, 0);
  const stopped = { x: f.car.x, z: f.car.z };
  f.advance(2);
  assert.equal(f.state.phase, 'ON_FOOT');
  assert.equal(f.state.visible, true);
  assert.equal(f.state.aggressive, true);
  assert.deepEqual({ x: f.car.x, z: f.car.z }, stopped);
  f.options.wanted = false;
  f.options.target = null;
  f.advance(0.1);
  assert.equal(f.state.phase, 'RETURNING');
  assert.equal(f.state.aggressive, false);
  f.advance(4);
  assert.equal(f.state.phase, 'SEATED');
  assert.equal(f.state.visible, false);
  assert.equal(f.state.door, 0);
  assert.equal(f.state.holdVehicle, false);
  assert.equal(f.state.deployments, 1);
  assert.ok(f.car.speed > 0);
});
test('moving suspects, rooftops, blocked doors and deployment limits prevent unsafe exits', () => {
  for (const reason of ['speed', 'roof', 'doors', 'budget']) {
    const f = fixture();
    if (reason === 'speed')
      Object.assign(f.target, { vehicle: true, speed: 30 });
    if (reason === 'roof') f.target.y = 12;
    if (reason === 'doors') f.options.exitBlocked = () => true;
    if (reason === 'budget') f.options.canDeploy = false;
    f.advance(3);
    assert.equal(f.state.visible, false, reason);
    assert.equal(f.state.deployments, 0, reason);
    assert.equal(f.state.door, 0, reason);
  }
  const f = fixture();
  f.options.exitBlocked = (_x: number, z: number) => z < -1;
  f.advance(2);
  assert.equal(f.state.side, 1, 'use the unobstructed passenger-side door');
  assert.ok(f.state.visible);
});
test('losing sight searches the observed position and a fleeing vehicle makes the officer return', () => {
  for (const lost of [false, true]) {
    const f = fixture();
    f.advance(3);
    if (lost) f.options.target = null;
    else Object.assign(f.target, { vehicle: true, speed: 20 });
    f.advance(lost ? POLICE_RESPONSE.searchSeconds + 0.1 : 0.1);
    assert.equal(f.state.aggressive, false);
    assert.ok(['RETURNING', 'ENTERING', 'SEATED'].includes(f.state.phase));
    if (lost) assert.equal(f.state.lastSeen?.x, 0);
  }
});
test('downed officers keep their cruiser stopped and never respawn through the response controller', () => {
  const f = fixture();
  f.advance(3);
  f.options.alive = false;
  f.advance(30);
  assert.equal(f.state.phase, 'DOWN');
  assert.equal(f.state.visible, false);
  assert.equal(f.car.speed, 0);
  assert.equal(f.state.deployments, 1);
});
test('officer walks around the cruiser to board the other door when traffic blocks the original side', () => {
  const f = fixture();
  f.car.speed = 0;
  f.advance(2);
  const side = f.state.side;
  f.options.wanted = false;
  const parked = (x: number, z: number) =>
    Math.abs(x - f.car.x) < 3.9 && z * side > 2.5 && z * side < 6;
  f.options.exitBlocked = parked;
  f.options.blocked = (x: number, z: number) =>
    parked(x, z) ||
    (Math.abs(x - f.car.x) < 4.02 && Math.abs(z - f.car.z) < 2.02);
  // Begin at the clear front corner, as after following a departing suspect.
  f.state.x = f.car.x + 5;
  f.state.z = side * 3.15;
  const before = { x: f.state.x, z: f.state.z };
  f.advance(0.1);
  assert.equal(f.state.side, -side);
  assert.ok(Math.hypot(f.state.x - before.x, f.state.z - before.z) <= 0.43);
  f.advance(7);
  assert.equal(f.state.phase, 'SEATED');
  assert.equal(f.state.deployments, 1);
});
test('foot routes go around a cruiser and wall without clipping or frame-rate speed jumps', () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
    const state: any = { x: -5, z: 0, yaw: 0 };
    const blocked = (x: number, z: number) =>
      Math.abs(x) < 3.8 && Math.abs(z) < 2.05;
    const goal = { x: 5, z: 0 };
    for (let time = 0; time < 6; time += dt) {
      const before = { ...state };
      moveOfficer(state, goal, dt, { time, blocked });
      assert.ok(!blocked(state.x, state.z));
      assert.ok(
        Math.hypot(state.x - before.x, state.z - before.z) <= 5.2 * dt + 1e-6
      );
    }
    assert.ok(Math.hypot(state.x - goal.x, state.z - goal.z) < 0.3);
    assert.ok(state.plans < 9);
  }
  const p = cruiserExit({ x: 10, z: 10, heading: Math.PI / 2 }, -1);
  assert.ok(p.x < 7 && p.z < 10);
});
test('returning officers clear a grazing rotated cruiser corner and reboard', () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
    const car = {
      x: 459.15339983262095,
      z: -275.03456759113385,
      heading: -1.3588535065864142,
      speed: 0,
      halfLength: 3.6,
      halfWidth: 1.6,
    };
    const state = Object.assign(createPoliceResponse(), {
      phase: 'RETURNING',
      side: 1,
      x: 462.0513236481492,
      z: -271.6892409983606,
    });
    const blocked = (x: number, z: number) => {
      const dx = x - car.x,
        dz = z - car.z;
      return (
        Math.abs(dx * Math.cos(car.heading) - dz * Math.sin(car.heading)) <
          car.halfLength + 0.42 &&
        Math.abs(dx * Math.sin(car.heading) + dz * Math.cos(car.heading)) <
          car.halfWidth + 0.42
      );
    };
    for (let time = 0; time < 8 && state.phase !== 'SEATED'; time += dt) {
      const before = { x: state.x, z: state.z };
      stepPoliceResponse(state, dt, {
        time,
        car,
        blocked,
        exitBlocked: () => false,
      });
      if (state.phase === 'RETURNING') {
        assert.ok(!blocked(state.x, state.z), 'never walk through the hull');
        assert.ok(
          Math.hypot(state.x - before.x, state.z - before.z) <= 4.2 * dt + 1e-6
        );
      }
    }
    assert.equal(state.phase, 'SEATED', `reboard at ${1 / dt} fps`);
    assert.ok(state.plans < 15, 'keep route planning bounded');
  }
});
test('moving-car overlaps separate at walking speed without entering a neighboring wall or hull', () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
    const state: any = { x: 1.5, z: 0, yaw: 0 };
    const car = {
      x: 0,
      z: 0,
      heading: Math.PI / 2,
      halfLength: 3.6,
      halfWidth: 1.6,
    };
    const wall = (x: number) => x > 2.5;
    for (let time = 0; time < 1; time += dt) {
      const before = { ...state };
      separateOfficerFromVehicles(state, [car], dt, wall);
      assert.ok(
        Math.hypot(state.x - before.x, state.z - before.z) <= 5.2 * dt + 1e-6
      );
      assert.ok(!wall(state.x));
    }
    assert.ok(state.x >= 2.02 && state.x < 2.5);
    assert.equal(separateOfficerFromVehicles(state, [car], dt, wall), false);
  }
  const state: any = { x: 1.8, z: 0, yaw: 0 };
  const cars = [
    { x: 0, z: 0, heading: Math.PI / 2, halfLength: 3.6, halfWidth: 1.6 },
    { x: 4, z: 0, heading: Math.PI / 2, halfLength: 3.6, halfWidth: 1.6 },
  ];
  for (let i = 0; i < 30; i++) separateOfficerFromVehicles(state, cars, 1 / 30);
  assert.ok(state.x < 1.98, 'never enter the adjacent car to escape the first');
});

function duel() {
  const world = createMeleeWorld(),
    player = world.add(createFighter('player'));
  const officer = world.add(
    createFighter('officer', { weapon: 'baton', z: -1.58, yaw: Math.PI })
  );
  const advance = (seconds: number) => {
    for (let t = 0; t < seconds - 1e-7; t += 1 / 120) world.step(1 / 120);
  };
  return { world, player, officer, advance };
}
test('baton contact has shorter reach, readable windup and one blunt hit per swing', () => {
  for (let cut = 0; cut < 3; cut++) {
    const { world, player, officer, advance } = duel();
    world.slash(officer, cut);
    advance(BATON_STRIKES[cut].windup - 0.02);
    assert.equal(player.health, 100);
    const pose = bladePose(officer, world.time);
    assert.ok(
      Math.abs(
        Math.hypot(
          pose.tip.x - pose.base.x,
          pose.tip.y - pose.base.y,
          pose.tip.z - pose.base.z
        ) - 0.92
      ) < 1e-6
    );
    advance(1);
    assert.equal(player.health, 100 - BATON_STRIKES[cut].damage);
    assert.equal(world.stats.hits, 1);
    assert.equal(world.events.find((e) => e.type === 'hit')?.weapon, 'baton');
  }
  const { world, player, officer, advance } = duel();
  officer.z = -2.2;
  world.slash(officer);
  advance(1);
  assert.equal(player.health, 100);
});
test('katana and baton can block and parry all three attacks in either direction', () => {
  for (const attackingBaton of [true, false])
    for (const parry of [false, true])
      for (let cut = 0; cut < 3; cut++) {
        const { world, player, officer, advance } = duel();
        const a = attackingBaton ? officer : player,
          b = attackingBaton ? player : officer;
        if (!parry) {
          world.guard(b, true);
          advance(0.4);
        }
        world.slash(a, cut);
        if (parry) {
          advance(a.attack!.windup - 0.02);
          world.guard(b, true);
        }
        advance(0.8);
        assert.equal(player.health, 100);
        assert.equal(officer.health, 100);
        assert.equal(parry ? world.stats.parries : world.stats.blocks, 1);
        assert.ok(parry ? a.staggerUntil > 0 : b.posture < 100);
      }
});
test('crossing baton and katana clash; broken guard, height and walls use common contact rules', () => {
  const f = duel();
  f.world.slash(f.officer, 0);
  f.advance(0.07);
  f.world.slash(f.player, 1);
  f.advance(0.6);
  assert.equal(f.world.stats.clashes, 1);
  assert.equal(f.player.health, 100);
  assert.equal(f.officer.health, 100);
  const g = duel();
  g.player.posture = 10;
  g.world.guard(g.player, true);
  g.advance(0.4);
  g.world.slash(g.officer);
  g.advance(0.7);
  assert.equal(g.world.stats.guardBreaks, 1);
  assert.ok(g.player.health < 100);
  const h = duel();
  h.player.y = 4;
  h.world.slash(h.officer);
  h.advance(1);
  assert.equal(h.player.health, 100);
  const w = createMeleeWorld({ blocked: () => true }),
    p = w.add(createFighter('player'));
  const b = w.add(
    createFighter('officer', { weapon: 'baton', z: -1.58, yaw: Math.PI })
  );
  w.slash(b);
  for (let i = 0; i < 120; i++) w.step(1 / 120);
  assert.equal(p.health, 100);
  assert.equal(w.stats.worldHits, 1);
});
test('baton impacts have short bounded procedural tails distinct from katana steel', () => {
  for (const type of [
    'swing',
    'hit',
    'block',
    'parry',
    'clash',
    'world',
    'guard-break',
  ]) {
    const baton = synthesizeMeleeCue('baton-' + type),
      blade = synthesizeMeleeCue(type);
    assert.ok(baton.duration < blade.duration);
    assert.ok(
      baton.samples.every((n) => Number.isFinite(n) && Math.abs(n) < 0.7)
    );
    assert.ok(Math.abs(baton.samples[baton.samples.length - 1]) < 0.01);
  }
});
