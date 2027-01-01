import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { districtAt } from './districts.mjs';

import { COLLISION_PROFILES } from './architecture-profiles.mjs';

export function variantFor(x, z) {
  return Math.abs((Math.round(x) * 73856093) ^ (Math.round(z) * 19349663)) % 3;
}

export function getCollisionProfile(id, variant = 0) {
  return (COLLISION_PROFILES[id] || COLLISION_PROFILES.central)[variant].map(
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

function raycastVisibleLandmark(raycaster, intersections) {
  for (let node = this; node; node = node.parent) if (!node.visible) return;
  THREE.Mesh.prototype.raycast.call(this, raycaster, intersections);
}

export async function loadArchitectureKit(
  baseURL = './assets/',
  { advertising } = {}
) {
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
        if (key === 'VEILRUN light neon')
          object.material.emissiveIntensity = 0.18;
        if (!materials.has(key)) materials.set(key, object.material);
        else if (object.material !== materials.get(key))
          object.material.dispose();
        parts.push({ geometry, material: materials.get(key) });
        object.geometry.dispose();
      });
      models.set(
        asset.kind === 'tree'
          ? `tree:${asset.species}:${asset.lod}`
          : asset.kind === 'landmark'
            ? `landmark:${asset.variant}:${asset.lod}`
            : `${asset.district}:${asset.variant || 0}:${asset.lod}`,
        parts
      );
    })
  );

  const pending = new Map();
  const batches = [];
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const mediaPlane = advertising ? new THREE.PlaneGeometry(1, 1) : null;
  const mediaRotation = new THREE.Quaternion();
  const mediaUp = new THREE.Vector3(0, 1, 0);
  let mediaPanels = 0;
  let buildingCount = 0;
  let currentLODCounts = [0, 0, 0];
  const stats = {
    models: manifest.assets.length,
    bytes: manifest.assets.reduce((sum, a) => sum + a.bytes, 0),
    source: manifest.generator,
    buildingModels: manifest.assets.filter((a) => a.kind === 'building').length,
    treeModels: manifest.assets.filter((a) => a.kind === 'tree').length,
    treeSpecies: [
      ...new Set(
        manifest.assets.filter((a) => a.kind === 'tree').map((a) => a.species)
      ),
    ],
    landmarkModels: manifest.assets.filter((a) => a.kind === 'landmark').length,
    variantsPerDistrict: 3,
  };
  return {
    getCollisionProfile,
    instantiateLandmark(id, lod = 0) {
      const group = new THREE.Group();
      group.name = 'kabuki-' + id;
      for (const part of models.get(`landmark:${id}:${lod}`) || []) {
        const mesh = new THREE.Mesh(part.geometry, part.material);
        mesh.userData.hookableBuilding = true;
        mesh.raycast = raycastVisibleLandmark;
        group.add(mesh);
      }
      return group;
    },
    instantiateLandmarkBatch(id, lod, transforms) {
      const group = new THREE.Group();
      group.name = `kabuki-${id}-instances-lod${lod}`;
      for (const part of models.get(`landmark:${id}:${lod}`) || []) {
        const mesh = new THREE.InstancedMesh(
          part.geometry,
          part.material,
          transforms.length
        );
        mesh.userData.hookableBuilding = true;
        mesh.raycast = raycastVisibleArchitecture;
        transforms.forEach((t, i) => {
          position.set(t.x, t.y, t.z);
          scale.setScalar(t.scale);
          matrix.compose(position, rotation, scale);
          mesh.setMatrixAt(i, matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
      }
      return group;
    },
    instantiateTreeBatch(id, lod, transforms) {
      const parts = models.get(`tree:${id}:${lod}`);
      if (!parts?.length)
        throw new Error(`Missing botanical model: ${id} / ${lod}`);
      const group = new THREE.Group(),
        treeRotation = new THREE.Quaternion(),
        up = new THREE.Vector3(0, 1, 0);
      group.name = `district-tree-${id}-lod${lod}`;
      for (const part of parts) {
        const mesh = new THREE.InstancedMesh(
          part.geometry,
          part.material,
          transforms.length
        );
        mesh.userData.grappleIgnore = true;
        // Leaves are not grapple anchors and do not need triangle picking.
        mesh.raycast = () => {};
        transforms.forEach((t, i) => {
          position.set(t.x, t.y, t.z);
          scale.setScalar(t.scale);
          treeRotation.setFromAxisAngle(up, t.yaw);
          matrix.compose(position, treeRotation, scale);
          mesh.setMatrixAt(i, matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
      }
      return group;
    },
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
      const variant = variantFor(x, z);
      const key = `${chunk}:${id}:${variant}`;
      if (!pending.has(key))
        pending.set(key, { id, variant, chunk, buildings: [] });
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
          for (const part of models.get(
            `${batch.id}:${batch.variant}:${lod}`
          ) || []) {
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
          if (batch.id === 'neon' && advertising) {
            // Match the media panels authored in the Blender kit. These share
            // the tower's chunk/LOD lifetime and never upload changing bitmaps.
            for (const [tier, [y, w, h]] of [
              [0.38, 0.6, 0.19],
              [0.65, 0.5, 0.2],
            ].entries()) {
              const ratio =
                batch.buildings.reduce(
                  (n, b) => n + (b.width * w) / (b.height * h),
                  0
                ) / batch.buildings.length;
              const screen = new THREE.InstancedMesh(
                mediaPlane,
                advertising.architectureMaterial(batch.variant, tier, ratio),
                batch.buildings.length * 2
              );
              screen.name = 'facade-digital-campaign';
              screen.userData.architecture = true;
              screen.raycast = raycastVisibleArchitecture;
              let index = 0;
              for (const b of batch.buildings)
                for (const side of [-1, 1]) {
                  position.set(
                    b.x,
                    b.height * y,
                    b.z + side * (b.depth * 0.467 + 0.06)
                  );
                  scale.set(b.width * w, b.height * h, 1);
                  mediaRotation.setFromAxisAngle(
                    mediaUp,
                    side < 0 ? Math.PI : 0
                  );
                  matrix.compose(position, mediaRotation, scale);
                  screen.setMatrixAt(index++, matrix);
                }
              screen.instanceMatrix.needsUpdate = true;
              screen.computeBoundingSphere();
              group.add(screen);
              // Nearby and middle LODs share one halo batch per campaign face.
              // Distant towers retain their lit artwork without extra overdraw.
              if (lod < 2) group.add(advertising.glow.instances(screen));
              if (lod === 0) mediaPanels += batch.buildings.length * 2;
            }
          }
          group.updateMatrix();
          root.add(group);
          // Tower batches never move; only their LOD visibility changes. Cache
          // rooted world transforms once for rendering, bounds, and raycasts.
          group.updateWorldMatrix(true, true);
          group.traverse((object) => {
            object.matrixWorldAutoUpdate = false;
          });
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
        mediaPanels,
      };
    },
    dispose() {
      for (const parts of models.values())
        for (const part of parts) part.geometry.dispose();
      for (const material of materials.values()) material.dispose();
      mediaPlane?.dispose();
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
