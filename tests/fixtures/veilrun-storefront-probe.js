import * as THREE from 'three/webgpu';
import { createStorefronts } from '../../neon-district-app/src/storefronts.js';
const font = new FontFace('Rajdhani', 'url(/font.woff2)');
document.fonts.add(await font.load());
const renderer = new THREE.WebGPURenderer({
  forceWebGL: location.search.includes('webgl'),
  antialias: true,
});
await renderer.init();
renderer.setSize(1200, 760);
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.style.cssText = 'margin:0;background:#101c23';
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0d1a20');
scene.add(new THREE.HemisphereLight(0xb0c8db, 0x434c43, 2));
const lamp = new THREE.DirectionalLight(0xffcf9f, 3);
lamp.position.set(8, 14, 12);
scene.add(lamp);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(100, 100),
  new THREE.MeshStandardMaterial({ color: '#33434a', roughness: 0.85 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.02;
scene.add(floor);
const camera = new THREE.PerspectiveCamera(40, 1200 / 760, 0.1, 300),
  kits = [];
for (const [district, title] of [
  ['lower', 'AFTERGLOW'],
  ['kabuki', '刀剣堂'],
  ['federal', 'CIVIC RESERVE'],
  ['signal', 'VOID RADIO'],
  ['glass', 'HELIOS LABS'],
  ['neon', 'NEON MART'],
  ['central', 'OCTANT EXCHANGE'],
  ['residential', 'STACK 09'],
]) {
  const root = new THREE.Group();
  scene.add(root);
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(19, 10, 5),
    new THREE.MeshStandardMaterial({ color: '#26353c', roughness: 0.75 })
  );
  wall.position.set(0, 5, -2.5);
  root.add(wall);
  const kit = createStorefronts(),
    boxes = [];
  kit.add({ x: 0, z: 0, yaw: 0, width: 19, district, title, enterable: true });
  kit.finalize(() => root, boxes);
  kits.push({ root, kit, boxes, district });
  root.visible = false;
}
function draw(district = 'lower') {
  for (const k of kits) k.root.visible = k.district === district;
  camera.position.set(11, 7, 22);
  camera.lookAt(0, 3, 0);
  renderer.render(scene, camera);
  const k = kits.find((k) => k.district === district);
  return {
    ...k.kit.diagnostics(),
    calls: renderer.info.render.drawCalls,
    colliders: k.boxes,
  };
}
draw();
window.storefrontProbe = {
  draw,
  async rearInk() {
    const k = kits[0],
      letter = k.root.getObjectByName('storefront-wall-lettering');
    const isolated = new THREE.Scene();
    isolated.background = new THREE.Color(0, 0, 0);
    const copy = letter.clone();
    isolated.add(copy);
    const target = new THREE.RenderTarget(500, 200),
      cam = new THREE.OrthographicCamera(-7, 7, 7, 1, 0.1, 30);
    renderer.setRenderTarget(target);
    const count = async (rear) => {
      cam.position.set(0, 0, rear ? -10 : 10);
      cam.lookAt(0, 0, 0);
      renderer.render(isolated, cam);
      const pixels = await renderer.readRenderTargetPixelsAsync(
        target,
        0,
        0,
        500,
        200
      );
      let ink = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) > 60) ink++;
      return ink;
    };
    const front = await count(false),
      rear = await count(true);
    renderer.setRenderTarget(null);
    target.dispose();
    draw();
    return { front, rear };
  },
};
