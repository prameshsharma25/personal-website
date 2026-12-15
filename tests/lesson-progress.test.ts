import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLessonProgress,
  updateLessonProgress,
} from '../lib/lesson-progress';

test('progress preserves each lesson and resumes the most recently opened topic', () => {
  let progress = updateLessonProgress(null, 'amino-acids', 1);
  progress = updateLessonProgress(progress, 'protein-folding', 2);
  progress = updateLessonProgress(progress, 'amino-acids', 2);
  progress = updateLessonProgress(progress, 'amino-acids', 1);
  assert.equal(progress.lastLesson, 'amino-acids');
  assert.deepEqual(progress.lessons['amino-acids'], {
    topic: 1,
    visited: [1, 2],
  });
  assert.deepEqual(progress.lessons['protein-folding'], {
    topic: 2,
    visited: [2],
  });
  assert.deepEqual(parseLessonProgress(JSON.stringify(progress)), progress);
});

test('invalid, outdated, and out-of-range saved data cannot become a lesson URL or topic', () => {
  for (const raw of [
    null,
    '',
    '{',
    'null',
    '[]',
    JSON.stringify({ version: 2 }),
    JSON.stringify({ version: 1, lastLesson: '__proto__', lessons: {} }),
    JSON.stringify({
      version: 1,
      lastLesson: 'amino-acids',
      lessons: { 'amino-acids': { topic: 999, visited: [] } },
    }),
  ]) {
    assert.equal(parseLessonProgress(raw), null);
  }
  const clean = parseLessonProgress(
    JSON.stringify({
      version: 1,
      lastLesson: 'amino-acids',
      lessons: {
        'amino-acids': { topic: 1, visited: [0, 1, 1, -1, 99, '2', null] },
      },
    })
  );
  assert.deepEqual(clean.lessons['amino-acids'].visited, [0, 1]);
  assert.equal(
    updateLessonProgress(null, 'amino-acids', 999).lessons['amino-acids'].topic,
    0
  );
});
