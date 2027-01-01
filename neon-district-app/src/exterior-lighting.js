import { Group, PointLight, Vector3 } from 'three';

// Streaming a Light object into/out of Three's render list changes the lighting
// shader key for every lit surface. Keep six identities in the exterior scene;
// district fixtures only change their uniforms, never the shader topology.
export function createExteriorLighting(world, capacity = 6) {
  const sources = [];
  world.traverse((object) => {
    if (!object.isPointLight) return;
    const owners = [];
    for (let parent = object.parent; parent; parent = parent.parent)
      owners.push(parent);
    sources.push({
      light: object,
      owners,
      position: object.getWorldPosition(new Vector3()),
      score: 0,
    });
  });
  for (const source of sources) source.light.removeFromParent();
  const root = new Group();
  root.name = 'exterior-light-pool';
  world.add(root);
  const slots = Array.from({ length: capacity }, (_, index) => {
    const light = new PointLight(0xffffff, 0, 1, 2);
    light.name = `exterior-light-slot-${index}`;
    light.castShadow = false;
    root.add(light);
    return { light, source: null };
  });
  const listener = new Vector3();
  let assignments = 0;
  function update(player, dt = 0, immediate = false) {
    listener.set(player.x, player.y ?? 1.8, player.z);
    const current = new Set(slots.map((slot) => slot.source));
    const eligible = [];
    for (const source of sources) {
      const light = source.light;
      if (!light.visible || !source.owners.every((owner) => owner.visible))
        continue;
      const d = source.position.distanceToSquared(listener);
      if (d > ((light.distance || 60) + 75) ** 2 || light.intensity <= 0)
        continue;
      source.score =
        (light.intensity / (25 + d)) * (current.has(source) ? 1.2 : 1);
      eligible.push(source);
    }
    const selected = eligible
      .sort((a, b) => b.score - a.score)
      .slice(0, capacity);
    const waiting = selected.filter((source) => !current.has(source));
    const blend = immediate ? 1 : 1 - Math.exp(-18 * Math.min(dt, 0.1));
    for (const slot of slots) {
      if (!selected.includes(slot.source)) {
        slot.light.intensity *= 1 - blend;
        if (slot.light.intensity < 0.01 || immediate) {
          slot.source = waiting.shift() || null;
          slot.light.intensity = 0;
          if (slot.source) assignments++;
        }
      }
      if (slot.source && selected.includes(slot.source)) {
        const light = slot.source.light;
        slot.light.position.copy(slot.source.position);
        slot.light.color.copy(light.color);
        slot.light.distance = light.distance;
        slot.light.decay = light.decay;
        slot.light.intensity +=
          (light.intensity - slot.light.intensity) * blend;
      }
    }
  }
  return {
    update,
    diagnostics: () => ({
      sources: sources.length,
      capacity,
      assignments,
      slots: slots.map((s) => ({
        id: s.light.id,
        source: s.source?.light.id ?? null,
        intensity: s.light.intensity,
      })),
      stable: slots.every((s) => s.light.visible && s.light.parent === root),
    }),
    dispose() {
      root.removeFromParent();
      for (const s of slots) s.light.dispose();
    },
  };
}

// Prepare existing exterior buffers/material variants while the loading screen
// is up. This draws no frame and retains the actual scene/light cache keys.
// Restore all culling and visibility even if a graphics driver rejects a shader.
export async function prepareExterior(
  renderer,
  scene,
  roots,
  camera,
  onProgress
) {
  const states = new Map();
  for (const root of roots)
    root.traverse((object) => {
      if (states.has(object)) return;
      states.set(object, [object.visible, object.frustumCulled]);
      object.visible = true;
      object.frustumCulled = false;
    });
  try {
    await renderer.compileAsync(scene, camera, null, onProgress);
  } finally {
    for (const [object, [visible, culled]] of states) {
      object.visible = visible;
      object.frustumCulled = culled;
    }
  }
}
