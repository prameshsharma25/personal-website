import * as THREE from 'three/webgpu';

// One shared geometry/material, one static batch per city block. Solid service
// decks make the simplified collision caps visible, including tapered towers.
export function createBuildingTerraces(boxes, getChunkRoot) {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.79,
    metalness: 0.24,
  });
  const batches = new Map(),
    pose = new THREE.Object3D();
  let decks = 0;
  for (const b of boxes) {
    if (!b.buildingId) continue;
    const x = (b.minX + b.maxX) / 2,
      z = (b.minZ + b.maxZ) / 2,
      w = b.maxX - b.minX,
      d = b.maxZ - b.minZ;
    const root = getChunkRoot(x, z);
    if (!batches.has(root)) batches.set(root, []);
    const parts = batches.get(root);
    // Cover the whole solid hull; no invisible band between wall and roof.
    b.maxY += 0.12;
    b.roofY = b.maxY;
    b.roofMinX = b.minX;
    b.roofMaxX = b.maxX;
    b.roofMinZ = b.minZ;
    b.roofMaxZ = b.maxZ;
    parts.push({ x, y: b.maxY - 0.18, z, w, h: 0.36, d, color: 0x455861 });
    // Flush painted edge strips and panel seams give readable footing without
    // introducing a raised rail that catches the player's capsule.
    for (const sign of [-1, 1]) {
      parts.push({
        x,
        y: b.maxY + 0.005,
        z: z + sign * (d / 2 - 0.16),
        w: w - 0.2,
        h: 0.01,
        d: 0.12,
        color: 0x9eafa8,
      });
      parts.push({
        x: x + sign * (w / 2 - 0.16),
        y: b.maxY + 0.005,
        z,
        w: 0.12,
        h: 0.01,
        d: d - 0.2,
        color: 0x9eafa8,
      });
    }
    for (let offset = -w / 2 + 4; offset < w / 2 - 1; offset += 4)
      parts.push({
        x: x + offset,
        y: b.maxY + 0.006,
        z,
        w: 0.035,
        h: 0.012,
        d: d - 0.5,
        color: 0x24343c,
      });
    decks++;
  }
  for (const [root, parts] of batches) {
    const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
    mesh.name = 'solid-rooftop-terraces';
    mesh.userData.hookableBuilding = true;
    parts.forEach((p, i) => {
      pose.position.set(p.x, p.y, p.z);
      pose.scale.set(p.w, p.h, p.d);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      mesh.setColorAt(i, new THREE.Color(p.color));
    });
    mesh.computeBoundingSphere();
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  }
  return { decks, batches: batches.size, geometries: 1, materials: 1 };
}
