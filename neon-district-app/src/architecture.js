import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { districtAt } from './districts.mjs';

// Authored assets carry only surfaces. Collision remains explicit and independent.
const COLLISION_PROFILES = {
  lower: [
    [0, 0.48, 1, 1],
    [0.48, 0.76, 0.7, 0.9, 0.09, 0],
    [0.76, 1, 0.5, 0.74, -0.05, 0.08],
  ],
  neon: [
    [0, 0.16, 1, 1],
    [0.16, 0.88, 0.88, 0.88],
    [0.88, 1, 0.64, 0.72],
  ],
  kabuki: [
    [0, 0.23, 0.92, 0.92],
    [0.23, 0.52, 0.8, 0.8],
    [0.52, 0.78, 0.65, 0.65],
    [0.78, 1, 0.43, 0.43],
  ],
  federal: [
    [0, 0.12, 1, 1],
    [0.12, 0.72, 0.76, 0.76],
    [0.72, 0.9, 0.57, 0.57],
    [0.9, 1, 0.32, 0.32],
  ],
  glass: [
    [0, 0.15, 1, 1],
    [0.15, 0.77, 0.72, 0.72],
    [0.77, 1, 0.48, 0.48],
  ],
  central: [
    [0, 0.2, 1, 1],
    [0.2, 0.84, 0.82, 0.82],
    [0.84, 1, 0.66, 0.66],
  ],
  signal: [
    [0, 0.48, 1, 1],
    [0.48, 0.78, 0.74, 0.74],
    [0.78, 1, 0.42, 0.42],
  ],
  residential: [
    [0, 0.15, 1, 1],
    [0.15, 0.75, 0.82, 0.82],
    [0.75, 1, 0.64, 0.64],
  ],
};
export function getCollisionProfile(id) {
  return (COLLISION_PROFILES[id] || COLLISION_PROFILES.central).map(
    ([minY, maxY, w, d, x = 0, z = 0]) => {
      // Conservative body AABBs stop traversal through tapered surfaces.
      // Landing rectangles fit inside the actual chamfered top cap.
      const roofFactor =
        id === 'glass'
          ? 0.84 * 0.82
          : id === 'federal' && minY > 0
            ? 0.88 * 0.82
            : 1;
      return {
        minX: x - w / 2,
        maxX: x + w / 2,
        minY,
        maxY,
        minZ: -z - d / 2,
        maxZ: -z + d / 2,
        roofMinX: x - (w * roofFactor) / 2,
        roofMaxX: x + (w * roofFactor) / 2,
        roofMinZ: -z - (d * roofFactor) / 2,
        roofMaxZ: -z + (d * roofFactor) / 2,
        walkableTop: true,
      };
    }
  );
}

function raycastVisibleArchitecture(raycaster, intersections) {
  // Three's raycaster traverses invisible LOD children too. Reject those
  // before triangle tests, not just when choosing the final grapple hit.
  for (let node = this; node; node = node.parent) if (!node.visible) return;
  THREE.InstancedMesh.prototype.raycast.call(this, raycaster, intersections);
}

export async function loadArchitectureKit(baseURL = './assets/') {
  const base = new URL(baseURL, document.baseURI);
  const response = await fetch(new URL('manifest.json', base));
  if (!response.ok)
    throw new Error(
      `Architecture manifest could not load (${response.status}).`
    );
  const manifest = await response.json();
  const loader = new GLTFLoader();
  const models = new Map();
  const materials = new Map();
  await Promise.all(
    manifest.assets.map(async (asset) => {
      const gltf = await loader.loadAsync(new URL(asset.file, base).href);
      gltf.scene.updateMatrixWorld(true);
      const parts = [];
      gltf.scene.traverse((object) => {
        if (!object.isMesh) return;
        const geometry = object.geometry
          .clone()
          .applyMatrix4(object.matrixWorld);
        geometry.computeBoundingSphere();
        const key = object.material.name;
        if (!materials.has(key)) materials.set(key, object.material);
        else if (object.material !== materials.get(key))
          object.material.dispose();
        parts.push({ geometry, material: materials.get(key) });
        object.geometry.dispose();
      });
      models.set(`${asset.district}:${asset.lod}`, parts);
    })
  );

  const pending = new Map();
  const batches = [];
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  let buildingCount = 0;
  let currentLODCounts = [0, 0, 0];
  const stats = {
    models: manifest.assets.length,
    bytes: manifest.assets.reduce((sum, a) => sum + a.bytes, 0),
    source: manifest.generator,
  };
  return {
    getCollisionProfile,
    queueBuilding({
      districtId,
      x,
      z,
      width,
      height,
      depth,
      chunkId,
      chunkKey,
    }) {
      const id = districtId || districtAt(x, z).id;
      const chunk =
        chunkId ?? chunkKey ?? `${Math.round(x / 132)},${Math.round(z / 132)}`;
      const key = `${chunk}:${id}`;
      if (!pending.has(key)) pending.set(key, { id, chunk, buildings: [] });
      pending.get(key).buildings.push({ x, z, width, height, depth });
      buildingCount++;
    },
    finalize(getChunkRoot) {
      for (const batch of pending.values()) {
        const [gx, gz] = String(batch.chunk).split(',').map(Number);
        const root = getChunkRoot(gx * 132, gz * 132);
        const lodGroups = [];
        for (let lod = 0; lod < 3; lod++) {
          const group = new THREE.Group();
          group.name = `veilrun-${batch.id}-lod${lod}`;
          group.visible = lod === 1;
          for (const part of models.get(`${batch.id}:${lod}`) || []) {
            const mesh = new THREE.InstancedMesh(
              part.geometry,
              part.material,
              batch.buildings.length
            );
            mesh.name = group.name;
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            mesh.userData.architecture = true;
            mesh.raycast = raycastVisibleArchitecture;
            batch.buildings.forEach((building, index) => {
              position.set(building.x, 0, building.z);
              scale.set(building.width, building.height, building.depth);
              matrix.compose(position, rotation, scale);
              mesh.setMatrixAt(index, matrix);
            });
            mesh.instanceMatrix.needsUpdate = true;
            mesh.computeBoundingSphere();
            mesh.matrixAutoUpdate = false;
            group.add(mesh);
          }
          group.matrixAutoUpdate = false;
          group.updateMatrix();
          root.add(group);
          lodGroups.push(group);
        }
        batches.push({
          root,
          groups: lodGroups,
          x: gx * 132,
          z: gz * 132,
          count: batch.buildings.length,
          lod: 1,
        });
      }
      pending.clear();
    },
    updateLOD(player, quality = 'BALANCED') {
      // Chunk LOD avoids per-building scene nodes and changes only at visibility ticks.
      const near =
        quality === 'PERFORMANCE' ? 95 : quality === 'QUALITY' ? 210 : 150;
      const far =
        quality === 'PERFORMANCE' ? 180 : quality === 'QUALITY' ? 300 : 240;
      currentLODCounts = [0, 0, 0];
      for (const batch of batches) {
        const distance = Math.hypot(batch.x - player.x, batch.z - player.z);
        // A small deadband reduces popping at the distance boundary.
        const bias = batch.lod === 0 ? 10 : batch.lod === 2 ? -10 : 0;
        const lod = distance < near + bias ? 0 : distance < far + bias ? 1 : 2;
        if (lod !== batch.lod) {
          batch.groups[batch.lod].visible = false;
          batch.groups[lod].visible = true;
          batch.lod = lod;
        }
        if (batch.root.visible) currentLODCounts[lod] += batch.count;
      }
    },
    diagnostics() {
      return {
        ...stats,
        buildings: buildingCount,
        batches: batches.length,
        visibleBuildingsByLOD: [...currentLODCounts],
      };
    },
    dispose() {
      for (const parts of models.values())
        for (const part of parts) part.geometry.dispose();
      for (const material of materials.values()) material.dispose();
      for (const batch of batches)
        for (const group of batch.groups) {
          group.traverse((object) => {
            if (object.isInstancedMesh) object.dispose();
          });
          group.removeFromParent();
        }
    },
  };
}
