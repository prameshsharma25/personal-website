import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  createExteriorLighting,
  prepareExterior,
} from '../neon-district-app/src/exterior-lighting.js';

test('district changes retain fixed render-light identities while preserving fixture positions and colors', () => {
  const world = new THREE.Group(),
    districts = [new THREE.Group(), new THREE.Group()];
  world.add(...districts);
  districts[1].position.x = 400;
  const lights = [];
  for (let district = 0; district < 2; district++)
    for (let i = 0; i < 4; i++) {
      const light = new THREE.PointLight(
        district ? 0xff8844 : 0x44ccff,
        40 + i,
        35,
        2
      );
      light.position.set(i * 8, 5, 0);
      districts[district].add(light);
      lights.push(light);
    }
  const pool = createExteriorLighting(world, 3);
  const rendered = () => {
    const out: any[] = [];
    world.traverseVisible((n) => {
      if ((n as any).isPointLight) out.push(n);
    });
    return out;
  };
  pool.update({ x: 0, y: 1.8, z: 0 }, 0, true);
  const ids = rendered().map((l) => l.id);
  assert.equal(ids.length, 3);
  assert.ok(
    rendered().some((l) => l.intensity > 0 && l.color.getHex() === 0x44ccff)
  );
  districts[0].visible = false;
  for (let i = 0; i < 120; i++) pool.update({ x: 400, y: 1.8, z: 0 }, 1 / 60);
  assert.deepEqual(
    rendered().map((l) => l.id),
    ids
  );
  assert.ok(
    rendered().every(
      (l) => l.position.x >= 400 && l.color.getHex() === 0xff8844
    )
  );
  assert.equal(new Set(pool.diagnostics().slots.map((s) => s.source)).size, 3);
  assert.ok(pool.diagnostics().stable);
  assert.equal(
    lights[4].parent,
    null,
    'fixture control is separate from the render light'
  );
  lights[4].intensity = 15;
  pool.update({ x: 400, y: 1.8, z: 0 }, 0, true);
  assert.ok(rendered().some((l) => l.position.x === 400 && l.intensity === 15));
  pool.dispose();
  assert.equal(rendered().length, 0);
});

test('hidden and distant districts fade out without removing lights or allocating new slots', () => {
  const world = new THREE.Group(),
    district = new THREE.Group();
  world.add(district);
  const source = new THREE.PointLight(0xff8844, 40, 35, 2);
  district.add(source);
  const pool = createExteriorLighting(world, 2);
  pool.update({ x: 0, z: 0 }, 0, true);
  const ids = pool.diagnostics().slots.map((s) => s.id);
  source.visible = false;
  for (let i = 0; i < 90; i++) pool.update({ x: 0, z: 0 }, 1 / 60);
  assert.ok(pool.diagnostics().slots.every((s) => s.intensity === 0));
  assert.deepEqual(
    pool.diagnostics().slots.map((s) => s.id),
    ids
  );
  source.visible = true;
  pool.update({ x: 1000, z: 1000 }, 0, true);
  assert.ok(pool.diagnostics().slots.every((s) => s.source === null));
  pool.update({ x: 0, z: 0 }, 0, true);
  assert.ok(pool.diagnostics().slots.some((s) => s.intensity === 40));
  district.visible = false;
  pool.update({ x: 0, z: 0 }, 0, true);
  assert.ok(pool.diagnostics().slots.every((s) => s.source === null));
  pool.dispose();
});

test('preparation includes hidden district LODs and restores visibility on success or failure', async () => {
  for (const fail of [false, true]) {
    const scene = new THREE.Scene(),
      world = new THREE.Group(),
      district = new THREE.Group();
    const interior = new THREE.Group(),
      aircraft = new THREE.Group();
    interior.visible = false;
    aircraft.visible = false;
    scene.add(world, interior, aircraft);
    world.add(district);
    district.visible = false;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshBasicMaterial()
    );
    district.add(mesh);
    let calls = 0;
    const renderer = {
      async compileAsync(s: any) {
        calls++;
        assert.equal(s, scene);
        assert.equal(district.visible, true);
        assert.equal(mesh.frustumCulled, false);
        assert.equal(interior.visible, false);
        assert.equal(aircraft.visible, true);
        if (fail) throw new Error('driver failure');
      },
    };
    const work = prepareExterior(
      renderer,
      scene,
      [world, district, aircraft],
      new THREE.PerspectiveCamera(),
      undefined
    );
    if (fail) await assert.rejects(work, /driver failure/);
    else await work;
    assert.equal(calls, 1);
    assert.equal(district.visible, false);
    assert.equal(aircraft.visible, false);
    assert.equal(mesh.frustumCulled, true);
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }
});
