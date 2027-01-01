import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createFirstShift,
  finishShift,
  shiftPayout,
  shiftGoal,
  FIRST_SHIFT,
} from '../neon-district-app/src/first-shift.mjs';
import {
  normalizeSave,
  serializeSave,
  parseSaveFile,
} from '../neon-district-app/src/save.mjs';

test('the first shift progresses across three distinct clients', () => {
  const story = createFirstShift();
  assert.equal(shiftGoal(story), null);
  for (const [stage, goal] of [
    [1, FIRST_SHIFT.pickup],
    [2, FIRST_SHIFT.handover],
    [3, FIRST_SHIFT.roof],
  ] as const) {
    story.stage = stage;
    assert.deepEqual(shiftGoal(story), goal);
  }
  assert.notDeepEqual(FIRST_SHIFT.pickup, FIRST_SHIFT.handover);
  assert.equal(FIRST_SHIFT.roof.y, FIRST_SHIFT.lift.top);
});
test('fragile cargo and late arrival reduce payment without ending the route', () => {
  const pristine = createFirstShift({ stage: 3, integrity: 100, elapsed: 20 });
  const damaged = createFirstShift({ ...pristine, integrity: 40 });
  const late = createFirstShift({
    ...damaged,
    elapsed: FIRST_SHIFT.deadline + 1,
  });
  assert.ok(shiftPayout(pristine).credits > shiftPayout(damaged).credits);
  assert.ok(shiftPayout(damaged).credits > shiftPayout(late).credits);
  assert.equal(shiftPayout(late).late, true);
  assert.ok(shiftPayout(late).credits > 0);
});
test('faction choices produce different persistent rewards and never pay twice', () => {
  for (const choice of ['community', 'corporate']) {
    const story = createFirstShift({ stage: 3, choice });
    const payment = finishShift(story);
    assert.ok(payment.credits > 0);
    assert.equal(story.stage, 4);
    assert.equal(story.completed, true);
    assert.ok(
      story.unlocks.includes(
        choice === 'community' ? 'skybridge' : 'priority-transit'
      )
    );
    assert.ok(
      choice === 'community'
        ? story.communityRep > story.corporateRep
        : story.corporateRep > story.communityRep
    );
    const snapshot = JSON.stringify(story);
    assert.equal(finishShift(story), null);
    assert.equal(JSON.stringify(story), snapshot);
    const restored = parseSaveFile(
      serializeSave(normalizeSave({ story }))
    ).story;
    assert.deepEqual(restored.unlocks, story.unlocks);
    assert.equal(restored.choice, choice);
  }
  assert.equal(finishShift(createFirstShift({ stage: 1 })), null);
});
