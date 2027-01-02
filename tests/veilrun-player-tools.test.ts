import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_BINDINGS,
  normalizeBindings,
  remapBinding,
  canonicalKey,
} from '../neon-district-app/src/controls.mjs';
import {
  normalizeSave,
  normalizeStory,
  serializeSave,
  parseSaveFile,
} from '../neon-district-app/src/save.mjs';
test('remapping swaps occupied keys without leaving an action unreachable', () => {
  const changed = remapBinding({ ...DEFAULT_BINDINGS }, 'KeyW', 'KeyE');
  assert.equal(canonicalKey(changed, 'KeyE'), 'KeyW');
  assert.equal(canonicalKey(changed, 'KeyW'), 'KeyE');
  assert.equal(
    new Set(Object.values(changed)).size,
    Object.keys(DEFAULT_BINDINGS).length
  );
  assert.deepEqual(normalizeBindings(changed), changed);
  assert.throws(() => remapBinding(changed, 'KeyW', 'Escape'));
});
test('remapping suppresses the original binding and malformed settings recover', () => {
  const changed = remapBinding({ ...DEFAULT_BINDINGS }, 'KeyW', 'ArrowUp');
  assert.equal(canonicalKey(changed, 'ArrowUp'), 'KeyW');
  assert.equal(canonicalKey(changed, 'KeyW'), null);
  assert.deepEqual(normalizeBindings({ KeyW: 'Escape' }), DEFAULT_BINDINGS);
});
test('portable saves preserve live parcel, story consequences and checkpoint', () => {
  const save = normalizeSave({
    credits: 2410,
    worldSeed: 99,
    completed: 6,
    checkpoint: { x: -198, z: 198 },
    story: {
      stage: 3,
      choice: 'corporate',
      integrity: 68,
      communityRep: 15,
      corporateRep: 8,
      unlocks: ['skybridge'],
    },
    job: {
      status: 'delivery',
      elapsed: 21,
      integrity: 73,
      heat: 2,
      route: ['metro'],
    },
  });
  assert.deepEqual(parseSaveFile(serializeSave(save)), save);
  assert.deepEqual(parseSaveFile(JSON.stringify(save)), save);
});
test('invalid imports cannot be interpreted as progress and story values are bounded', () => {
  for (const input of [
    'null',
    '{}',
    '[]',
    '{"version":999}',
    'invalid',
    'x'.repeat(131073),
  ])
    assert.throws(() => parseSaveFile(input));
  assert.deepEqual(normalizeStory(null), normalizeStory());
  const story = normalizeStory({
    stage: 100,
    integrity: -3,
    communityRep: 1000,
    unlocks: ['admin', 'skybridge', 'skybridge'],
  });
  assert.equal(story.stage, 4);
  assert.equal(story.integrity, 0);
  assert.equal(story.communityRep, 100);
  assert.deepEqual(story.unlocks, ['skybridge']);
});
