import * as THREE from 'three/webgpu';

// Opposite face culling keeps the artwork on the front and an opaque, unlit
// metal backing on the rear. Reuse the face geometry and one texture-free
// material, including for whole sign atlases batched into a single mesh.
const backingMaterial = new THREE.MeshBasicMaterial({
  color: 0x17232b,
  side: THREE.BackSide,
  toneMapped: false,
});

export function addBlankSignBack(face) {
  const back = new THREE.Mesh(face.geometry, backingMaterial);
  back.name = 'blank-sign-back';
  face.add(back);
  return back;
}
