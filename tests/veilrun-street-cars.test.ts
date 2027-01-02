import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STREET_CARS,
  MPS_TO_MPH,
  vehicleReadout,
} from '../neon-district-app/src/street-car-designs.mjs';
import { build } from 'esbuild';
// Geometry tests need the same Three version, without browser-only GPU globals.
const model = build({
  entryPoints: ['neon-district-app/src/street-cars.js'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  alias: { 'three/webgpu': 'three-neon', three: 'three-neon' },
}).then(
  (result) =>
    import(
      `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`
    )
);

test('six street silhouettes use finite shared geometry inside the existing collision footprint', async () => {
  const { createStreetCar, streetCarInventory } = await model;
  const bodies = new Set();
  for (const [index, spec] of STREET_CARS.entries()) {
    const car = createStreetCar(index);
    assert.ok(spec.length <= 7 && spec.width <= 2.9);
    const body = car.group.children[0].children.find(
      (m: any) => m.name === 'street-paint'
    ) as any;
    bodies.add(
      JSON.stringify(Array.from(body.geometry.attributes.position.array))
    );
    car.group.traverse((m: any) => {
      if (m.isMesh)
        for (const n of m.geometry.attributes.position.array)
          assert.ok(Number.isFinite(n));
    });
    assert.ok(
      car.diagnostics().triangles < 6500,
      `${spec.id}: ${car.diagnostics().triangles}`
    );
    assert.ok(car.diagnostics().draws <= 6);
    const repeated = createStreetCar(index + 6);
    assert.equal(
      (
        repeated.group.children[0].children.find(
          (m: any) => m.name === 'street-paint'
        ) as any
      ).geometry,
      body.geometry
    );
  }
  assert.equal(bodies.size, 6);
  assert.equal(streetCarInventory().kits, 12);
});
test('distance LOD reuses resources and always keeps a driven car detailed', async () => {
  const { createStreetCar, streetCarInventory } = await model;
  const c = createStreetCar(0),
    before = streetCarInventory();
  const near = c.diagnostics().triangles;
  c.update(0.1, { distance: 300, quality: 'PERFORMANCE', speed: 15 });
  assert.equal(c.diagnostics().lod, 'far');
  assert.ok(c.diagnostics().triangles < near * 0.6);
  c.update(0.1, { distance: 500, driven: true, speed: 15, steering: 0.6 });
  assert.equal(c.diagnostics().lod, 'near');
  assert.ok(c.diagnostics().roll !== 0);
  assert.deepEqual(streetCarInventory(), before);
  c.update(0.1, { speed: 0 });
  const stopped = c.diagnostics().updates;
  for (let i = 0; i < 30; i++) c.update(0.1, { speed: 0 });
  assert.equal(c.diagnostics().updates, stopped);
  c.group.visible = false;
  c.update(0.1, { speed: 20 });
  assert.equal(c.diagnostics().updates, stopped);
});
test('speedometer is calibrated to metres per second, with independent reverse and trip readings', () => {
  assert.ok(Math.abs(MPS_TO_MPH - 2.2369362920544025) < 1e-12);
  assert.equal(vehicleReadout({ speed: 26.8224 }).mph, 60);
  assert.equal(vehicleReadout({ speed: -26.8224 }).mph, 60);
  assert.equal(vehicleReadout({ speed: -12 }).gear, 'R');
  assert.equal(vehicleReadout({ speed: 25, throttle: -1 }).gear, 'D');
  assert.equal(vehicleReadout({ speed: 0, handbrake: true }).gear, 'P');
  assert.equal(vehicleReadout({ speed: 0 }).gear, 'N');
  assert.equal(vehicleReadout({ trip: 1609.344 }).miles, 1);
  assert.equal(vehicleReadout({ speed: Infinity }).mph, 0);
});
test('instrument warnings reflect actual fuel and chassis state and keep the needle within the dial', () => {
  const empty = vehicleReadout({ fuel: 0, health: 23, speed: 200 });
  assert.equal(empty.lowFuel, true);
  assert.equal(empty.damaged, true);
  assert.equal(empty.needle, 130);
  assert.equal(vehicleReadout({ speed: 0 }).needle, -130);
  assert.equal(vehicleReadout({ fuel: 11, health: 26 }).lowFuel, false);
  assert.equal(vehicleReadout({ fuel: 11, health: 26 }).damaged, false);
});
