import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createFlatlineClock,
  flatlineFrame,
  flatlineWorldTime,
  clipFlatlineCamera,
  chooseFlatlineCamera,
} from '../neon-district-app/src/flatline.mjs';

test('slow world, collapse and title follow the same real timeline at different frame rates', () => {
  for (const hz of [15, 30, 60, 144]) {
    const clock = createFlatlineClock();
    clock.start();
    let integrated = 0;
    for (let n = 0; n < hz * 5; n++)
      integrated += clock.advance(1 / hz).worldDelta;
    assert.equal(clock.snapshot().phase, 'hold');
    assert.equal(clock.snapshot().elapsed, 4.2);
    assert.equal(clock.snapshot().collapse, 1);
    assert.ok(Math.abs(integrated - 0.6776) < 1e-9);
  }
  assert.equal(flatlineFrame(0.1).timeScale, 0);
  assert.equal(flatlineFrame(1).reveal, 0);
  assert.equal(flatlineFrame(2).reveal, 1);
  assert.equal(flatlineFrame(3.6).timeScale, 0);
  assert.ok(flatlineFrame(1).collapse < flatlineFrame(2).collapse);
});
test('pause, invalid deltas, resume and repeat deaths cannot jump the sequence', () => {
  const clock = createFlatlineClock();
  clock.start();
  clock.advance(0.1);
  const before = clock.snapshot();
  for (const dt of [-1, NaN, Infinity]) clock.advance(dt);
  clock.advance(100, true);
  assert.deepEqual(clock.snapshot(), before);
  assert.ok(clock.advance(100).elapsed <= 0.2);
  clock.reset();
  assert.equal(clock.snapshot().active, false);
  clock.start();
  assert.equal(clock.snapshot().elapsed, 0);
});
test('reduced motion immediately presents a settled body without advancing the city', () => {
  const clock = createFlatlineClock();
  const frame = clock.start(true);
  assert.equal(frame.done, true);
  assert.equal(frame.collapse, 1);
  assert.equal(frame.reveal, 1);
  assert.equal(clock.advance(0.1).worldDelta, 0);
  assert.equal(flatlineWorldTime(4.2), flatlineWorldTime(40));
});
test('camera boom stops before solid walls including its near-plane margin', () => {
  const boxes = [{ minX: -2, maxX: 2, minY: 0, maxY: 8, minZ: 2, maxZ: 2.4 }];
  const target = { x: 0, y: 1, z: 0 };
  const clipped = clipFlatlineCamera(target, { x: 0, y: 2, z: 5 }, boxes);
  assert.ok(clipped.z < 1.78 && clipped.z > 1.5);
  assert.equal(
    clipFlatlineCamera(target, { x: 4, y: 2, z: 0 }, boxes).fraction,
    1
  );
  assert.equal(
    clipFlatlineCamera(target, { x: 0, y: 2, z: 5 }, [
      { ...boxes[0], enabled: false },
    ]).fraction,
    1
  );
  const chosen = chooseFlatlineCamera(target, 0, boxes);
  assert.ok(chosen.score > 4);
  assert.ok(Math.abs(chosen.position.x) > 2.22 || chosen.position.z < 1.78);
});
test('camera escapes a narrow alley upwards when every lateral angle is blocked', () => {
  const boxes = [
    { minX: -3, maxX: -0.7, minY: 0, maxY: 2, minZ: -3, maxZ: 3 },
    { minX: 0.7, maxX: 3, minY: 0, maxY: 2, minZ: -3, maxZ: 3 },
    { minX: -3, maxX: 3, minY: 0, maxY: 2, minZ: -3, maxZ: -0.7 },
    { minX: -3, maxX: 3, minY: 0, maxY: 2, minZ: 0.7, maxZ: 3 },
  ];
  const chosen = chooseFlatlineCamera({ x: 0, y: 0.8, z: 0 }, 0, boxes, true);
  assert.ok(chosen.position.y > 4);
  for (const v of Object.values(chosen.position)) assert.ok(Number.isFinite(v));
});
