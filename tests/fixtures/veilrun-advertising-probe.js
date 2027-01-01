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
const camera = new THREE.OrthographicCamera(-1, 1, 0.5, -0.5, 0.1, 10);
camera.position.z = 2;
renderer.render(scene, camera);
window.advertisingProbe = {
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
