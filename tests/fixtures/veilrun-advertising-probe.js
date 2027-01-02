import * as THREE from 'three/webgpu';
import {
  loadAdvertisingKit,
  CAMPAIGNS,
} from '../../neon-district-app/src/advertising.js';

const renderer = new THREE.WebGPURenderer({
  forceWebGL: location.search.includes('webgl'),
});
await renderer.init();
renderer.setSize(1024, 512);
renderer.setPixelRatio(1);
document.body.style.cssText = 'margin:0;background:#101820';
document.body.appendChild(renderer.domElement);
const font = new FontFace('Rajdhani', 'url(/font.woff2)', {
  weight: '200 800',
});
document.fonts.add(await font.load());
const kit = await loadAdvertisingKit('/art/');
const scene = new THREE.Scene();
const panel = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 1),
  kit.material('aster', 'landscape')
);
scene.add(panel);
const halo = kit.glow.attach(panel, 2, 1);
halo.visible = false;
const camera = new THREE.OrthographicCamera(-1, 1, 0.5, -0.5, 0.1, 10);
camera.position.z = 2;
renderer.render(scene, camera);
window.advertisingProbe = {
  async compareGlow() {
    const target = new THREE.RenderTarget(768, 384);
    renderer.setRenderTarget(target);
    camera.left = -1.5;
    camera.right = 1.5;
    camera.top = 0.75;
    camera.bottom = -0.75;
    camera.updateProjectionMatrix();
    const read = async () => {
      renderer.render(scene, camera);
      return renderer.readRenderTargetPixelsAsync(target, 0, 0, 768, 384);
    };
    halo.visible = false;
    const dark = await read();
    halo.visible = true;
    const blue = await read();
    halo.material = kit.glow.material('#ff8f4a');
    const amber = await read();
    const blocker = new THREE.Mesh(
      new THREE.PlaneGeometry(3, 1.5),
      new THREE.MeshBasicMaterial({ color: 0x000000 })
    );
    blocker.position.z = 1;
    scene.add(blocker);
    const occluded = await read();
    scene.remove(blocker);
    blocker.geometry.dispose();
    blocker.material.dispose();
    let glowPixels = 0,
      tintPixels = 0,
      centerChangedPixels = 0,
      occludedGlowPixels = 0;
    for (let y = 0; y < 384; y++)
      for (let x = 0; x < 768; x++) {
        const i = (y * 768 + x) * 4;
        const delta = (a, b) =>
          Math.abs(a[i] - b[i]) +
          Math.abs(a[i + 1] - b[i + 1]) +
          Math.abs(a[i + 2] - b[i + 2]);
        const outside = x < 126 || x > 642 || y < 62 || y > 322;
        if (outside && delta(blue, dark) > 30) glowPixels++;
        if (outside && delta(blue, amber) > 30) tintPixels++;
        if (x > 160 && x < 608 && y > 90 && y < 294 && delta(blue, dark) > 3)
          centerChangedPixels++;
        if (occluded[i] + occluded[i + 1] + occluded[i + 2] > 3)
          occludedGlowPixels++;
      }
    const ray = new THREE.Raycaster(
      new THREE.Vector3(1.15, 0, 2),
      new THREE.Vector3(0, 0, -1)
    );
    const glowRayHits = ray.intersectObject(halo).length;
    renderer.setRenderTarget(null);
    target.dispose();
    halo.material = kit.glow.material(
      panel.material.userData.billboardGlowTint
    );
    renderer.render(scene, camera);
    return {
      glowPixels,
      tintPixels,
      centerChangedPixels,
      occludedGlowPixels,
      glowRayHits,
      ...kit.glow.diagnostics(),
    };
  },
  async compare() {
    const target = new THREE.RenderTarget(512, 256);
    renderer.setRenderTarget(target);
    const read = async (id) => {
      panel.material = kit.material(id, 'landscape');
      renderer.render(scene, camera);
      return renderer.readRenderTargetPixelsAsync(target, 0, 0, 512, 256);
    };
    const fashion = await read('aster'),
      drink = await read('sol');
    let changedPixels = 0,
      bluePixels = 0,
      orangePixels = 0;
    for (let i = 0; i < fashion.length; i += 4) {
      if (
        Math.abs(fashion[i] - drink[i]) +
          Math.abs(fashion[i + 1] - drink[i + 1]) +
          Math.abs(fashion[i + 2] - drink[i + 2]) >
        60
      )
        changedPixels++;
      if (fashion[i + 2] > fashion[i] * 1.5 && fashion[i + 2] > 70)
        bluePixels++;
      if (
        drink[i] > drink[i + 1] * 1.3 &&
        drink[i + 1] > drink[i + 2] * 1.5 &&
        drink[i] > 100
      )
        orangePixels++;
    }
    const before = kit.diagnostics();
    for (let n = 0; n < 3; n++)
      for (const ad of CAMPAIGNS)
        for (const format of ['landscape', 'portrait', 'square', 'ribbon']) {
          panel.material = kit.material(ad.id, format);
          renderer.render(scene, camera);
        }
    const after = kit.diagnostics();
    renderer.setRenderTarget(null);
    target.dispose();
    panel.material = kit.material('aster', 'landscape');
    renderer.render(scene, camera);
    return {
      before,
      after,
      changedPixels,
      bluePixels,
      orangePixels,
      backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL',
    };
  },
};
