import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizeGeorge,
  pickUpGeorge,
  returnGeorge,
  canPickUpGeorge,
  recoverGeorge,
  createGeorgeRoaming,
  GEORGE_ROUTE,
  georgeGoal,
} from '../neon-district-app/src/george-quest.mjs';
import {
  normalizeSave,
  serializeSave,
  parseSaveFile,
} from '../neon-district-app/src/save.mjs';

test('old and malformed saves start George roaming, without changing existing progress', () => {
  for (const raw of [undefined, null, [], { status: 'paid' }, { status: 123 }])
    assert.deepEqual(normalizeGeorge(raw), {
      status: 'wandering',
      metRen: false,
    });
  const saved = normalizeSave({ credits: 723, missionStage: 2 });
  assert.equal(saved.credits, 723);
  assert.equal(saved.missionStage, 2);
  assert.equal(saved.george.status, 'wandering');
});
test('pickup requires ground-level proximity and a clear path, without a vehicle or interior', () => {
  const q = normalizeGeorge(),
    cat = { x: -229, z: -218 },
    p = { x: -229, z: -216, y: 1.8 };
  assert.equal(canPickUpGeorge(q, cat, p), true);
  for (const opts of [{ blocked: true }, { interior: true }, { vehicle: true }])
    assert.equal(canPickUpGeorge(q, cat, p, opts), false);
  for (const y of [-12, 0, 4, 90])
    assert.equal(canPickUpGeorge(q, cat, { ...p, y }), false);
  assert.equal(canPickUpGeorge(q, cat, { ...p, z: -210 }), false);
});
test('George can be found before meeting Ren; carried saves export/import and reward exactly once', () => {
  const q = normalizeGeorge();
  assert.equal(pickUpGeorge(q), true);
  assert.equal(pickUpGeorge(q), false);
  const s = parseSaveFile(serializeSave({ credits: 350, george: q }));
  assert.equal(s.george.status, 'carrying');
  assert.equal(returnGeorge(s.george), 0);
  assert.equal(returnGeorge(s.george, { inShop: true }), 0);
  s.credits += returnGeorge(s.george, { inShop: true, nearRen: true });
  assert.equal(s.credits, 1350);
  const reloaded = parseSaveFile(serializeSave(s));
  assert.equal(reloaded.george.status, 'home');
  assert.equal(
    returnGeorge(reloaded.george, { inShop: true, nearRen: true }),
    0
  );
  assert.equal(pickUpGeorge(reloaded.george), false);
  assert.equal(georgeGoal(reloaded.george), null);
});
test('recovery releases carried George safely, retaining the search and never undoing a completed rescue', () => {
  const q = normalizeGeorge({ status: 'carrying' });
  assert.equal(recoverGeorge(q), true);
  assert.equal(q.status, 'wandering');
  assert.equal(q.metRen, true);
  assert.equal(georgeGoal(q)?.phase, 'FIND GEORGE');
  assert.equal(recoverGeorge(normalizeGeorge({ status: 'home' })), false);
});
test('roaming is bounded, collision checked and inactive away from the player', () => {
  const r = createGeorgeRoaming(),
    start = { ...r.state };
  r.step(1, { x: 66, z: 66, y: 1.8 }, true);
  assert.deepEqual(r.state, start);
  const p = { x: -264, z: -210, y: 1.8 };
  for (let i = 0; i < 100; i++) r.step(0.05, p, true, () => true);
  assert.equal(r.state.x, start.x);
  assert.equal(r.state.z, start.z);
  for (let i = 0; i < 15000; i++) {
    r.step(0.05, p, true);
    assert.ok(r.state.x >= -298 && r.state.x <= -229);
    assert.ok(r.state.z >= -248.5 && r.state.z <= -210);
  }
  assert.ok(r.state.distance > 300);
  const paused = { ...r.state };
  r.step(0.05, p, false);
  assert.equal(r.state.distance, paused.distance);
  r.reset();
  assert.equal(r.state.x, GEORGE_ROUTE[0].x);
  assert.equal(r.state.z, GEORGE_ROUTE[0].z);
});
test('authored residents have compact, self-contained models and animation joints', () => {
  for (const [name, joints] of [
    ['george', ['GeorgeHead', 'GeorgeTail', 'GeorgeLegFL', 'GeorgeLegHR']],
    ['ren-irezumi', ['RenHead', 'RenArmL', 'RenArmR']],
  ] as const) {
    const b = readFileSync(`neon-district-app/assets/models/${name}.glb`);
    assert.ok(b.length < 750000);
    assert.equal(b.toString('ascii', 0, 4), 'glTF');
    const gltf = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
    for (const joint of joints)
      assert.ok(
        gltf.nodes.some((n: any) => n.name === joint),
        joint
      );
    assert.equal(gltf.materials.length, 1);
    assert.ok(!gltf.images?.length);
    assert.ok(gltf.buffers.every((v: any) => !v.uri));
  }
});
