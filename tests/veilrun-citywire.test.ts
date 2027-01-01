import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createBroadcastPerformance,
  fitNewsHeadline,
} from '../neon-district-app/src/citywire-performance.mjs';

test('presenter waits for speech, follows boundaries, and rests on end or replacement', () => {
  const anchor = createBroadcastPerformance();
  const story = {
    id: 'night',
    script: 'Alice follows our bus.',
    headline: 'NIGHT SERVICE',
  };
  anchor.setStory(story, 10);
  anchor.queueSpeech();
  assert.equal(anchor.sample(12, true).mouth, 0);
  anchor.startSpeech(12);
  assert.equal(anchor.sample(12, true).mouth, 2);
  anchor.boundary(6, 13); // f
  assert.equal(anchor.sample(13, true).mouth, 4);
  anchor.boundary(14, 14); // o
  assert.equal(anchor.sample(14, true).mouth, 3);
  assert.equal(anchor.setStory(story, 15), false);
  assert.equal(anchor.diagnostics().speech, 'speaking');
  anchor.endSpeech();
  assert.equal(anchor.sample(15, true).mouth, 0);
  anchor.setStory({ ...story, id: 'breaking' }, 16);
  assert.equal(anchor.diagnostics().speech, 'idle');
  assert.equal(anchor.sample(16, true).mouth, 0);
});

test('silent screens still perform and blink, with bounded deterministic poses', () => {
  const anchor = createBroadcastPerformance();
  anchor.setStory({ id: 1, script: 'Alice follows our bus.' }, 0);
  const mouths = new Set(),
    eyes = new Set();
  for (let time = 0; time < 40; time += 1 / 12) {
    const pose = anchor.sample(time);
    assert.deepEqual(pose, anchor.sample(time));
    mouths.add(pose.mouth);
    eyes.add(pose.eyes);
    assert.ok(Math.abs(pose.tilt) <= 0.003 && Math.abs(pose.breath) <= 0.035);
  }
  assert.equal(mouths.size, 5);
  assert.equal(eyes.size, 2);
  anchor.boundary(Number.NaN, 40);
  assert.equal(anchor.sample(40, true).mouth, 0);
  anchor.setStory({ id: 2, headline: '' }, 40);
  assert.equal(anchor.sample(41).mouth, 0);
});

test('headlines wrap within the news panel and truncate overflow without dropping the opening', () => {
  const measure = (s: string) => s.length * 10;
  assert.deepEqual(fitNewsHeadline('NIGHT SERVICE', measure, 180), [
    'NIGHT SERVICE',
  ]);
  const long = fitNewsHeadline(
    'NEON MILE / MUGGING / MEDIA ROW / DISPATCHED / WITNESSES REQUESTED',
    measure,
    180,
    3
  );
  assert.equal(long.length, 3);
  assert.ok(long.every((s: string) => measure(s) <= 180));
  assert.ok(long[0].startsWith('NEON MILE'));
  assert.ok(long[2].endsWith('…'));
  assert.ok(
    fitNewsHeadline('SUPERCALIFRAGILISTICEXPIALIDOCIOUS', measure, 120)[0]
      .length <= 12
  );
});
