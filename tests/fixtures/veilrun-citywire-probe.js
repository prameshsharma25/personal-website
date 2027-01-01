import * as THREE from 'three/webgpu';
import { createCitywireScreen } from '../../neon-district-app/src/citywire-screen.js';

const renderer = new THREE.WebGPURenderer({
  antialias: true,
  forceWebGL: location.search.includes('webgl'),
});
await renderer.init();
renderer.setSize(1280, 640);
renderer.setPixelRatio(1);
document.body.style.cssText = 'margin:0;background:#061119';
document.body.appendChild(renderer.domElement);
const font = new FontFace('Rajdhani', 'url(/font.woff2)', {
  weight: '200 800',
});
document.fonts.add(await font.load());
const scene = new THREE.Scene(),
  root = new THREE.Group();
scene.add(root);
const screen = createCitywireScreen(root, 54, 27, 0);
const camera = new THREE.OrthographicCamera(-27, 27, 13.5, -13.5, 0.1, 100);
const story = {
  id: 'live',
  live: true,
  district: 'NEON MILE',
  category: 'TRANSIT',
  state: 'SERVICE RESTORED',
  headline: 'CITY LOOP / NIGHT SERVICE RESTORED',
};
screen.draw(0, story, 'RAIN');
let tick = 0;
function draw(mouth = 0, eyes = 0, rear = false) {
  screen.animate(
    ++tick,
    { sample: () => ({ mouth, eyes, tilt: 0, breath: 0 }) },
    false
  );
  camera.position.set(0, 0, rear ? -40 : 40);
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
}
draw();
window.citywireProbe = {
  draw,
  preview: () => screen.preview(),
  async compare() {
    const target = new THREE.RenderTarget(640, 320);
    renderer.setRenderTarget(target);
    const read = () =>
      renderer.readRenderTargetPixelsAsync(target, 0, 0, 640, 320);
    draw();
    const front = await read();
    draw(0, 0, true);
    const rear = await read();
    draw(2);
    const talking = await read();
    draw(0, 1);
    const blinking = await read();
    let difference = 0,
      rearBrightPixels = 0,
      rearOpaquePixels = 0,
      mouthPixels = 0,
      blinkPixels = 0;
    for (let i = 0; i < front.length; i += 4) {
      const delta = (data) =>
        Math.abs(front[i] - data[i]) +
        Math.abs(front[i + 1] - data[i + 1]) +
        Math.abs(front[i + 2] - data[i + 2]);
      difference += delta(rear);
      if (Math.max(rear[i], rear[i + 1], rear[i + 2]) > 80) rearBrightPixels++;
      if (
        rear[i] > 0 &&
        rear[i + 1] > 0 &&
        rear[i + 2] > 0 &&
        rear[i + 3] === 255
      )
        rearOpaquePixels++;
      if (delta(talking) > 24) mouthPixels++;
      if (delta(blinking) > 24) blinkPixels++;
    }
    renderer.setRenderTarget(null);
    target.dispose();
    draw();
    return {
      ...screen.diagnostics(),
      difference: difference / (640 * 320 * 3 * 255),
      rearBrightPixels,
      rearOpaquePixels,
      mouthPixels,
      blinkPixels,
      backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL',
    };
  },
};
