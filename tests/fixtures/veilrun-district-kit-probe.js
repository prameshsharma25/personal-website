import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const renderer = new THREE.WebGPURenderer({ antialias: true });
await renderer.init();
renderer.setSize(1440, 900);
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
document.body.style.cssText = 'margin:0;background:#131e24';
document.body.append(renderer.domElement);
const title = document.createElement('div');
title.style.cssText =
  'position:absolute;left:24px;top:20px;font:20px monospace;color:#d3d9d6';
document.body.append(title);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#18252e');
scene.add(new THREE.HemisphereLight(0xdbeeff, 0x394537, 2.2));
const sun = new THREE.DirectionalLight(0xffdbb0, 3.4);
sun.position.set(45, 110, 100);
scene.add(sun);
const camera = new THREE.PerspectiveCamera(40, 1.6, 0.1, 700),
  loader = new GLTFLoader(),
  loaded = new Map();
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(500, 500),
  new THREE.MeshStandardMaterial({ color: '#243841', roughness: 0.9 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.08;
scene.add(floor);
let group = new THREE.Group();
scene.add(group);
async function model(path) {
  if (!loaded.has(path))
    loaded.set(
      path,
      (await loader.loadAsync('/assets/models/' + path + '.glb')).scene
    );
  return loaded.get(path).clone();
}
async function draw(kind, lod = 0) {
  group.removeFromParent();
  group = new THREE.Group();
  scene.add(group);
  if (kind === 'trees') {
    const species = [
      'locust',
      'fan-palm',
      'cloud-pine',
      'bonsai',
      'cypress',
      'birch',
      'ginkgo',
      'poplar',
      'cherry',
    ];
    for (const [i, id] of species.entries()) {
      const tree = await model('tree-' + id + '-lod' + lod);
      tree.position.set((i - 4) * 6.6, 0, 0);
      group.add(tree);
    }
    camera.position.set(31, 15, 63);
    camera.lookAt(0, 3, 0);
    title.textContent = 'DISTRICT BOTANICAL KIT · ' + species.join(' / ');
  } else {
    for (let i = 0; i < 3; i++) {
      const tower = await model(kind + '-v' + i + '-lod' + lod);
      tower.scale.set(30, 72, 30);
      tower.position.set((i - 1) * 48, 0, 0);
      group.add(tower);
    }
    camera.position.set(100, 55, 166);
    camera.lookAt(0, 35, 0);
    title.textContent =
      kind.toUpperCase() + ' · THREE BUILDING FAMILIES · LOD ' + lod;
  }
  renderer.render(scene, camera);
  return {
    calls: renderer.info.render.drawCalls,
    triangles: renderer.info.render.triangles,
  };
}
await draw('lower');
window.districtKitProbe = { draw };
