import * as THREE from 'three/webgpu';
import { createUnderworld } from '../../neon-district-app/src/underworld-world.js';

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
scene.add(signs);
const camera = new THREE.OrthographicCamera(-5.4, 5.4, 0.85, -0.85, 0.1, 100);
function draw(rear = false) {
  camera.position.set(0, 4.1, rear ? 18 : -2);
  camera.lookAt(0, 4.1, 8);
  renderer.render(scene, camera);
}
draw();
window.signsProbe = {
  draw,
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
      if (Math.min(front[i], front[i + 1], front[i + 2]) > 90)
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
