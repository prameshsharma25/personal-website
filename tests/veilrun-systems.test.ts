import assert from 'node:assert/strict';
import test from 'node:test';
import {
  seededRandom,
  createSimulationClock,
} from '../neon-district-app/src/simulation.mjs';
import { canObserve } from '../neon-district-app/src/navigation.mjs';
import {
  readSave,
  writeSave,
  SAVE_KEY,
  normalizeSave,
} from '../neon-district-app/src/save.mjs';
import {
  buildCourierContracts,
  deliveryPayout,
} from '../neon-district-app/src/missions.mjs';

const storage = (initial: Record<string, string> = {}) => {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
};

test('a saved world seed reproduces geometry without sharing a global random stream', () => {
  const a = seededRandom(731204),
    b = seededRandom(731204),
    c = seededRandom(119);
  const first = Array.from({ length: 200 }, a);
  assert.deepEqual(first, Array.from({ length: 200 }, b));
  assert.notDeepEqual(first, Array.from({ length: 200 }, c));
  assert.ok(first.every((value) => value >= 0 && value < 1));
});

test('physics advances equally at 30 and 144 render frames per second and bounds a stalled frame', () => {
  const run = (fps: number) => {
    const clock = createSimulationClock();
    let distance = 0;
    for (let i = 0; i < fps * 3; i++)
      clock.advance(1 / fps, (dt: number) => {
        distance += dt * 7;
      });
    return distance;
  };
  assert.ok(Math.abs(run(30) - run(144)) < 1e-8);
  assert.ok(Math.abs(run(30) - 21) < 1e-8);
  let steps = 0;
  const clock = createSimulationClock();
  clock.advance(3, () => {
    steps++;
  });
  assert.equal(steps, 6);
  clock.reset();
  clock.advance(0, () => {
    steps++;
  });
  assert.equal(steps, 6);
});

test('police visibility respects walls, height and range rather than distance alone', () => {
  const walls = [{ minX: -2, maxX: 2, minY: 0, maxY: 8, minZ: 4, maxZ: 6 }];
  assert.equal(
    canObserve({ x: 0, y: 1.7, z: 0 }, { x: 0, y: 1.7, z: 10 }, walls),
    false
  );
  assert.equal(
    canObserve({ x: 4, y: 1.7, z: 0 }, { x: 4, y: 1.7, z: 10 }, walls),
    true
  );
  assert.equal(
    canObserve({ x: 0, y: 10, z: 0 }, { x: 0, y: 10, z: 10 }, walls),
    true
  );
  assert.equal(canObserve({ x: 4, z: 0 }, { x: 4, z: 100 }, walls, 40), false);
  // Locked route geometry is absent from gameplay and must not block sight.
  assert.equal(canObserve({x:0,y:1.7,z:0},{x:0,y:1.7,z:10},[{...walls[0],enabled:false}]),true);
  assert.equal(canObserve({x:0,y:1.7,z:0},{x:0,y:1.7,z:10},[{...walls[0],enabled:true}]),false);
});

test('legacy progression migrates and an active parcel survives a validated save roundtrip', () => {
  const local = storage({
    'neon-district-credits': '3210',
    'neon-district-reputation': '17',
    'neon-district-mission': '2',
    'neon-katana-owned': 'true',
  });
  const save = readSave(local);
  assert.equal(save.credits, 3210);
  assert.equal(save.missionStage, 2);
  assert.equal(save.katanaOwned, true);
  save.job = {
    status: 'delivery',
    elapsed: 23.5,
    integrity: 81,
    heat: 0,
    route: ['street', 'metro'],
  };
  assert.equal(writeSave(local, save), true);
  assert.deepEqual(readSave(local), save);
  assert.equal(JSON.parse(local.getItem(SAVE_KEY)!).version, 2);
});

test('invalid saves and denied storage cannot break startup or produce invalid progression', () => {
  const corrupt = storage({ [SAVE_KEY]: '{broken' });
  assert.equal(readSave(corrupt).credits, 1500);
  const denied = {
    getItem: () => {
      throw new Error('denied');
    },
    setItem: () => {
      throw new Error('denied');
    },
  };
  assert.equal(readSave(denied).credits, 1500);
  assert.equal(writeSave(denied, {}), false);
  const sanitized = normalizeSave({
    credits: 'NaN',
    reputation: Infinity,
    contractIndex: 999.4,
    job: { status: 'delivered', integrity: -50 },
    checkpoint: { x: Infinity, z: -10000 },
  });
  assert.equal(sanitized.credits, 1500);
  assert.equal(sanitized.contractIndex, 5);
  assert.equal(sanitized.job.status, 'idle');
  assert.equal(sanitized.job.integrity, 0);
  assert.ok(Number.isFinite(sanitized.checkpoint.x));
  assert.equal(sanitized.checkpoint.z, -510);
});

test('courier pay reflects deadline, parcel condition, discretion and route variety', () => {
  const door = { x: 66, z: 66, frontX: 66, frontZ: 66 };
  const contracts = buildCourierContracts({
    clinic: door,
    federal: door,
    apartment: door,
    lab: door,
    market: door,
  });
  assert.equal(contracts.length, 6);
  assert.equal(
    new Set(contracts.map((job: { kind: string }) => job.kind)).size,
    5
  );
  const fragile = contracts.find(
    (job: { kind: string }) => job.kind === 'fragile'
  );
  const full = deliveryPayout(fragile, { elapsed: 10, integrity: 100 });
  const damaged = deliveryPayout(fragile, { elapsed: 10, integrity: 50 });
  const late = deliveryPayout(fragile, { elapsed: 10000, integrity: 100 });
  assert.ok(damaged.payout < full.payout);
  assert.ok(late.payout < full.payout);
  const privateJob = contracts.find(
    (job: { kind: string }) => job.kind === 'confidential'
  );
  assert.equal(deliveryPayout(privateJob, { heat: 0 }).discretion, 80);
  assert.equal(deliveryPayout(privateJob, { heat: 1 }).discretion, 0);
  assert.equal(
    deliveryPayout(fragile, { route: ['street', 'street'] }).routeBonus,
    0
  );
  assert.equal(
    deliveryPayout(fragile, { route: ['street', 'metro'] }).routeBonus,
    20
  );
});
