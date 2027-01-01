import * as THREE from 'three/webgpu';
import { createMetroStation } from '../../neon-district-app/src/metro-station.js';
import { createUnderworld } from '../../neon-district-app/src/underworld-world.js';
import { createKabukiInterior } from '../../neon-district-app/src/kabuki-interiors.js';
import { createKabukiQuarter } from '../../neon-district-app/src/kabuki-quarter.js';
import { loadArchitectureKit } from '../../neon-district-app/src/architecture.js';
import { createKabukiNightlife } from '../../neon-district-app/src/kabuki-nightlife.js';

const renderer = new THREE.WebGPURenderer({
  forceWebGL: location.search.includes('webgl'),
});
await renderer.init();
renderer.setSize(880, 144);
document.body.style.cssText = 'margin:0';
document.body.appendChild(renderer.domElement);

// Render the actual underground atlas, including the hanging sign reported in
// the screenshot. Its authored yaw is PI, unlike the front-facing TV fixture.
const underground = createUnderworld();
const signs = underground.root.getObjectByName('kabuki-sign-atlas');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xff00ff);
scene.add(signs.clone());
scene.add(new THREE.HemisphereLight(0xffffff, 0x687777, 1.5));
const camera = new THREE.OrthographicCamera(-5.4, 5.4, 0.85, -0.85, 0.1, 100);
function draw(rear = false) {
  camera.position.set(0, 4.1, rear ? 18 : -2);
  camera.lookAt(0, 4.1, 8);
  renderer.render(scene, camera);
}
draw();
function clearance(root) {
  root.visible = true;
  root.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(),
    results = [];
  const atlases = [];
  root.traverse((o) => {
    if (o.userData.signPanels) atlases.push(o);
  });
  for (const atlas of atlases)
    for (const s of atlas.userData.signPanels) {
      const normal = new THREE.Vector3(Math.sin(s.yaw), 0, Math.cos(s.yaw));
      const right = new THREE.Vector3(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
      const eye = new THREE.Vector3(s.x, s.eyeY ?? 1.8, s.z).addScaledVector(
        normal,
        s.readingDistance ?? 5
      );
      atlas.parent.localToWorld(eye);
      const blocked = [];
      for (const u of [-0.35, 0, 0.35])
        for (const v of [-0.2, 0.1, 0.3]) {
          const target = new THREE.Vector3(
            s.x,
            s.y + s.h * v,
            s.z
          ).addScaledVector(right, s.w * u);
          atlas.parent.localToWorld(target);
          ray.set(eye, target.clone().sub(eye).normalize());
          ray.far = eye.distanceTo(target) - 0.025;
          const hit = ray.intersectObject(root, true).find((h) => {
            for (let o = h.object; o; o = o.parent)
              if (!o.visible) return false;
            return (
              h.object !== atlas &&
              h.object.name !== 'blank-sign-back' &&
              !/patrons|residents|vendors/.test(h.object.name)
            );
          });
          if (hit) {
            const matrix = new THREE.Matrix4();
            const p = new THREE.Vector3(),
              scale = new THREE.Vector3();
            if (hit.object.isInstancedMesh)
              hit.object.getMatrixAt(hit.instanceId, matrix);
            else matrix.copy(hit.object.matrix);
            matrix.decompose(p, new THREE.Quaternion(), scale);
            blocked.push({
              u,
              v,
              object: hit.object.name,
              position: p.toArray(),
              scale: scale.toArray(),
            });
          }
        }
      results.push({ title: s.title, position: [s.x, s.y, s.z], blocked });
    }
  return { count: results.length, results };
}

window.signsProbe = {
  draw,
  clearance() {
    return {
      ...clearance(underground.root),
      atlasBytes: underground.diagnostics().signAtlasBytes,
    };
  },
  async otherSigns() {
    const spaces = ['bathhouse', 'izakaya', 'nightbar'].map(
      createKabukiInterior
    );
    spaces.push(
      createKabukiNightlife({ world: new THREE.Group(), collisionBoxes: [] })
    );
    const architecture = await loadArchitectureKit('/assets/');
    spaces.push(
      createKabukiQuarter({
        world: new THREE.Group(),
        collisionBoxes: [],
        architecture,
        districtTrees: { add() {} },
      })
    );
    const metro = createMetroStation();
    // A departing train naturally passes in front of the far-wall posters.
    // Inspect permanent station fixtures from the actual platform and stair heights.
    metro.station.name = 'metro-station-signs';
    spaces.push({ root: metro.station });
    return spaces.map((space) => ({
      space: space.root.name,
      ...clearance(space.root),
      atlasBytes: space.diagnostics?.().signAtlasBytes,
    }));
  },
  entrance() {
    const full = new THREE.Scene();
    full.background = new THREE.Color('#111d21');
    full.add(underground.root);
    underground.root.visible = true;
    underground.update(1, 'QUALITY', { x: 10, z: 34 });
    const cam = new THREE.PerspectiveCamera(58, 880 / 550, 0.1, 200);
    cam.position.set(10, -16.2, 34);
    cam.lookAt(34, -14.2, 34);
    renderer.setSize(880, 550);
    renderer.render(full, cam);
  },
  async compare() {
    const target = new THREE.RenderTarget(880, 144);
    renderer.setRenderTarget(target);
    const read = () =>
      renderer.readRenderTargetPixelsAsync(target, 0, 0, 880, 144);
    draw();
    const front = await read();
    draw(true);
    const rear = await read();
    let frontLetterPixels = 0,
      rearBrightPixels = 0,
      rearOpaquePixels = 0;
    for (let i = 0; i < front.length; i += 4) {
      // Render targets contain linear RGB; this separates painted letters from enamel.
      if (Math.min(front[i], front[i + 1], front[i + 2]) > 30)
        frontLetterPixels++;
      if (Math.max(rear[i], rear[i + 1], rear[i + 2]) > 80) rearBrightPixels++;
      if (
        rear[i] > 0 &&
        rear[i + 1] > 0 &&
        rear[i + 2] > 0 &&
        rear[i + 3] === 255
      )
        rearOpaquePixels++;
    }
    renderer.setRenderTarget(null);
    target.dispose();
    draw();
    return {
      frontLetterPixels,
      rearBrightPixels,
      rearOpaquePixels,
      backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL',
    };
  },
};
