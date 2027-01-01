import * as THREE from 'three/webgpu';
import {
  createCharacterBatch,
  characterGeometryInventory,
} from '../../neon-district-app/src/npc-characters.js';
import {
  characterDesign,
  OUTFITS,
  PORTRAITS,
} from '../../neon-district-app/src/npc-design.mjs';

// Exercise the production meshes and shader in a controlled, lit view. Translating
// every instance and the camera equally must leave its rendered pixels unchanged.
const renderer = new THREE.WebGPURenderer({
  antialias: true,
  forceWebGL: location.search.includes('webgl'),
});
await renderer.init();
renderer.setSize(1200, 720);
renderer.setPixelRatio(1);
document.body.style.cssText = 'margin:0;background:#202c34';
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x202c34);
scene.add(new THREE.HemisphereLight(0xdfeeff, 0x6e675b, 2));
const light = new THREE.DirectionalLight(0xffe6cb, 3);
light.position.set(-3, 6, -8);
scene.add(light);
const camera = new THREE.OrthographicCamera(-6.4, 6.4, 3.84, -3.84, 0.1, 100);
const batch = createCharacterBatch(scene, { capacity: OUTFITS.length });
const designs = OUTFITS.map((outfit, i) =>
  characterDesign({
    id: `portrait-${i}`,
    uniform: outfit,
    portrait: PORTRAITS[i].id,
    seed: 12,
  })
);
function pose(offset = 0, stride = 0, seated = false, hidden = false) {
  batch.begin();
  designs.forEach((design, i) =>
    batch.write(design, {
      x: ((i % 6) - 2.5) * 2 + offset,
      y: i < 6 ? 3.3 : 0,
      z: offset * 0.37,
      yaw: 0.12,
      stride,
      seated,
      visible: !hidden,
    })
  );
  batch.end();
  camera.position.set(offset, 3.1, -15 + offset * 0.37);
  camera.lookAt(offset, 3.1, offset * 0.37);
  renderer.render(scene, camera);
}
pose();
window.characterProbe = {
  pose,
  async compare(stride = 0, seated = false) {
    const target = new THREE.RenderTarget(384, 256, { depthBuffer: true });
    renderer.setRenderTarget(target);
    pose(0, stride, seated);
    const first = await renderer.readRenderTargetPixelsAsync(
      target,
      0,
      0,
      384,
      256
    );
    pose(425, stride, seated);
    const translated = await renderer.readRenderTargetPixelsAsync(
      target,
      0,
      0,
      384,
      256
    );
    pose(0, stride, seated, true);
    const empty = await renderer.readRenderTargetPixelsAsync(
      target,
      0,
      0,
      384,
      256
    );
    let difference = 0,
      foreground = 0;
    for (let i = 0; i < first.length; i += 4) {
      difference +=
        Math.abs(first[i] - translated[i]) +
        Math.abs(first[i + 1] - translated[i + 1]) +
        Math.abs(first[i + 2] - translated[i + 2]);
      if (
        Math.abs(first[i] - empty[i]) +
          Math.abs(first[i + 1] - empty[i + 1]) +
          Math.abs(first[i + 2] - empty[i + 2]) >
        18
      )
        foreground++;
    }
    renderer.setRenderTarget(null);
    target.dispose();
    pose(0, stride, seated);
    return {
      difference: difference / (384 * 256 * 3 * 255),
      foreground,
      batch: batch.diagnostics(),
      geometry: characterGeometryInventory(),
      backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL',
    };
  },
};
