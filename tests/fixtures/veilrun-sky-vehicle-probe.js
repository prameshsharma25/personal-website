import * as THREE from 'three/webgpu';
import {
  createSkyVehicle,
  skyVehicleInventory,
  SKY_DESIGNS,
} from '../../neon-district-app/src/sky-vehicles.js';

const renderer = new THREE.WebGPURenderer({
  antialias: true,
  forceWebGL: location.search.includes('webgl'),
});
await renderer.init();
renderer.setPixelRatio(1);
renderer.setSize(1440, 960);
document.body.style.cssText = 'margin:0;background:#101d27';
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101d27);
scene.add(new THREE.HemisphereLight(0xc2e3ec, 0x59677b, 2.6));
const key = new THREE.DirectionalLight(0xffdfbd, 4);
key.position.set(5, 10, 8);
scene.add(key);
const rim = new THREE.DirectionalLight(0x9bc7e8, 3);
rim.position.set(-5, 2, -7);
scene.add(rim);
const camera = new THREE.PerspectiveCamera(37, 1.5, 0.1, 100);
const vehicles = SKY_DESIGNS.map((_, index) =>
  createSkyVehicle({ index, police: index === 3 })
);
const road = createSkyVehicle({ index: 1, aerial: false, length: 4.7 });
vehicles.forEach((v) => scene.add(v.group));
scene.add(road.group);
road.group.visible = false;
const labels = document.createElement('div');
labels.style.cssText =
  'position:absolute;inset:0;pointer-events:none;display:grid;grid-template:1fr 1fr / 1fr 1fr;color:#c5d7dc;font:600 16px sans-serif';
for (const spec of SKY_DESIGNS) {
  const label = document.createElement('div');
  label.style.cssText = 'padding:24px';
  label.textContent = spec.name;
  labels.append(label);
}
document.body.append(labels);
function pose(under = false, far = false) {
  camera.position.set(10, under ? -6 : 6.1, 11);
  camera.lookAt(0, 0.2, 0);
  renderer.setScissorTest(true);
  for (let i = 0; i < vehicles.length; i++) {
    vehicles.forEach((v, j) => {
      v.group.visible = i === j;
      v.update(far ? 300 : 0, 0.016);
    });
    const x = (i % 2) * 720,
      y = i < 2 ? 0 : 480;
    renderer.setViewport(x, y, 720, 480);
    renderer.setScissor(x, y, 720, 480);
    renderer.render(scene, camera);
  }
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, 1440, 960);
}
pose();
window.skyVehicleProbe = {
  pose,
  inspect() {
    vehicles.forEach((v) => {
      v.group.visible = true;
      v.update(0);
    });
    const near = vehicles.map((v) => v.diagnostics());
    const bounds = vehicles.map((v) =>
      new THREE.Box3()
        .setFromObject(v.group)
        .getSize(new THREE.Vector3())
        .toArray()
    );
    const geometries = new Set();
    scene.traverse((n) => {
      if (n.geometry) geometries.add(n.geometry.uuid);
    });
    for (let tick = 0; tick < 600; tick++)
      vehicles.forEach((v) =>
        v.update(tick % 2 ? 30 : 400, 1 / 30, 'PERFORMANCE')
      );
    vehicles.forEach((v) => v.update(400));
    const far = vehicles.map((v) => v.diagnostics());
    const after = new Set();
    scene.traverse((n) => {
      if (n.geometry) after.add(n.geometry.uuid);
    });
    return {
      near,
      far,
      bounds,
      geometries: [...geometries].sort(),
      after: [...after].sort(),
      kits: skyVehicleInventory(),
      backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL',
    };
  },
  async pixels(under = false) {
    renderer.setScissorTest(false);
    const target = new THREE.RenderTarget(360, 240);
    renderer.setRenderTarget(target);
    camera.position.set(10, under ? -6 : 6.1, 11);
    camera.lookAt(0, 0.2, 0);
    const samples = [];
    for (let i = 0; i < vehicles.length; i++) {
      vehicles.forEach((v, j) => {
        v.group.visible = i === j;
        v.update(0, 0.016);
      });
      renderer.render(scene, camera);
      const p = await renderer.readRenderTargetPixelsAsync(
        target,
        0,
        0,
        360,
        240
      );
      let visible = 0;
      const background = [p[0], p[1], p[2]];
      for (let j = 0; j < p.length; j += 4)
        if (
          Math.abs(p[j] - background[0]) +
            Math.abs(p[j + 1] - background[1]) +
            Math.abs(p[j + 2] - background[2]) >
          35
        )
          visible++;
      samples.push(visible);
    }
    renderer.setRenderTarget(null);
    target.dispose();
    pose(under);
    return samples;
  },
};
