import * as THREE from 'three/webgpu';

// All duty and combat batons share these meshes; no resources are allocated
// when an officer draws, strikes, gets out of a cruiser or boards again.
const shaftGeometry = new THREE.CylinderGeometry(0.034, 0.046, 0.92, 8);
const gripGeometry = new THREE.CylinderGeometry(0.058, 0.06, 0.24, 8);
const collarGeometry = new THREE.CylinderGeometry(0.063, 0.063, 0.055, 8);
const steel = new THREE.MeshStandardMaterial({
  color: 0x7d8b95,
  metalness: 0.55,
  roughness: 0.34,
  emissive: 0x1c2733,
  emissiveIntensity: 0.2,
});
const rubber = new THREE.MeshStandardMaterial({
  color: 0x172029,
  roughness: 0.88,
});
export function createPoliceBaton() {
  const root = new THREE.Group();
  root.name = 'police-duty-baton';
  root.userData.grappleIgnore = true;
  const shaft = new THREE.Mesh(shaftGeometry, steel);
  shaft.position.y = 0.46;
  const grip = new THREE.Mesh(gripGeometry, rubber);
  grip.position.y = -0.12;
  const collar = new THREE.Mesh(collarGeometry, rubber);
  collar.position.y = 0.025;
  root.add(shaft, grip, collar);
  return root;
}

const doorPanel = new THREE.BoxGeometry(1.8, 0.8, 0.1);
const doorWindow = new THREE.BoxGeometry(1.8, 0.68, 0.07);
const doorRail = new THREE.BoxGeometry(1.85, 0.075, 0.13);
const doorHandle = new THREE.BoxGeometry(0.3, 0.075, 0.08);
const white = new THREE.MeshStandardMaterial({
  color: 0xd9e1e2,
  roughness: 0.3,
  metalness: 0.65,
});
const navy = new THREE.MeshStandardMaterial({
  color: 0x1c385e,
  roughness: 0.4,
  metalness: 0.5,
});
const glass = new THREE.MeshStandardMaterial({
  color: 0x172b3b,
  roughness: 0.24,
  metalness: 0.6,
});
export function createCruiserDoors(parent) {
  const doors = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? 'cruiser-driver-door' : 'cruiser-passenger-door';
    pivot.position.set(1.2, 0, side * 1.55);
    for (const [geometry, material, y, z] of [
      [doorPanel, white, 0.08, 0],
      [doorWindow, glass, 0.83, 0],
      [doorRail, navy, 0.16, side * 0.07],
      [doorHandle, steel, 0.28, side * 0.08],
    ]) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(-0.9, y, z);
      pivot.add(mesh);
    }
    parent.add(pivot);
    return { pivot, side };
  });
  return {
    update(side, amount) {
      for (const door of doors)
        door.pivot.rotation.y = door.side === side ? side * amount * 1.08 : 0;
    },
  };
}
