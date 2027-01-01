import { districtAt } from './districts.mjs';

export const DISTRICT_TREES = Object.freeze({
  lower: 'locust',
  neon: 'fan-palm',
  kabuki: 'cloud-pine',
  federal: 'cypress',
  glass: 'birch',
  central: 'ginkgo',
  signal: 'poplar',
  residential: 'cherry',
});

// The Blender kits are metre-scale, opaque leaf/branch meshes. All copies share
// their imported geometry and one botanical material, with one active LOD.
export function createDistrictTrees(architecture) {
  const placements = [],
    batches = [];
  return {
    add({ x, y = 0, z, scale = 1, yaw = 0, species, district }) {
      district ??= districtAt(x, z).id;
      placements.push({
        x,
        y,
        z,
        scale,
        yaw,
        species: species || DISTRICT_TREES[district],
        district,
      });
    },
    finalize(getChunkRoot) {
      const groups = new Map();
      for (const p of placements) {
        const root = getChunkRoot(p.x, p.z),
          key = `${root.id}:${p.species}`;
        if (!groups.has(key))
          groups.set(key, { root, species: p.species, transforms: [] });
        groups.get(key).transforms.push(p);
      }
      for (const group of groups.values()) {
        const levels = [];
        for (let lod = 0; lod < 3; lod++) {
          const mesh = architecture.instantiateTreeBatch(
            group.species,
            lod,
            group.transforms
          );
          mesh.visible = lod === 1;
          mesh.userData.grappleIgnore = true;
          group.root.add(mesh);
          mesh.updateWorldMatrix(true, true);
          mesh.traverse((node) => {
            node.matrixAutoUpdate = false;
            node.matrixWorldAutoUpdate = false;
          });
          levels.push(mesh);
        }
        batches.push({ ...group, levels, lod: 1 });
      }
    },
    updateLOD(player, quality = 'BALANCED') {
      const near =
        quality === 'PERFORMANCE' ? 75 : quality === 'QUALITY' ? 135 : 100;
      const far = quality === 'PERFORMANCE' ? 160 : 240;
      for (const b of batches) {
        // Position in the block matters: a tree beside the player should stay
        // detailed even when the centre of its block is on the LOD boundary.
        let distance = Infinity;
        for (const p of b.transforms)
          distance = Math.min(
            distance,
            Math.hypot(player.x - p.x, player.z - p.z)
          );
        const bias = b.lod === 0 ? 8 : b.lod === 2 ? -8 : 0;
        const lod = distance < near + bias ? 0 : distance < far + bias ? 1 : 2;
        if (lod !== b.lod) {
          b.levels[b.lod].visible = false;
          b.levels[lod].visible = true;
          b.lod = lod;
        }
      }
    },
    diagnostics() {
      const visible = [0, 0, 0],
        byDistrict = {},
        bySpecies = {},
        geometries = new Set(),
        materials = new Set();
      for (const p of placements) {
        byDistrict[p.district] = (byDistrict[p.district] || 0) + 1;
        bySpecies[p.species] = (bySpecies[p.species] || 0) + 1;
      }
      for (const b of batches) {
        if (b.root.visible) visible[b.lod] += b.transforms.length;
        for (const level of b.levels)
          level.traverse((node) => {
            if (node.geometry) geometries.add(node.geometry.uuid);
            if (node.material) materials.add(node.material.uuid);
          });
      }
      return {
        trees: placements.length,
        batches: batches.length,
        byDistrict,
        bySpecies,
        visibleByLOD: visible,
        materials: materials.size,
        geometries: geometries.size,
        geometryIds: [...geometries].sort(),
        animated: false,
      };
    },
    fixtures() {
      return placements.map((p) => ({ ...p }));
    },
    dispose() {
      for (const b of batches)
        for (const root of b.levels) {
          root.traverse((node) => {
            if (node.isInstancedMesh) node.dispose();
          });
          root.removeFromParent();
        }
    },
  };
}
