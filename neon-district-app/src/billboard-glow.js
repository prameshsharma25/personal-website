import * as THREE from 'three/webgpu';

// A shared feathered halo outside the panel. The transparent center preserves
// the photograph and lettering; depth testing keeps glow behind real geometry.
export function createBillboardGlowKit() {
  const size = 256,
    expansion = 1.4;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const pixels = context.createImageData(size, size);
  const edge = 0.5 / expansion,
    sigma = 0.043;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = Math.abs((x + 0.5) / size - 0.5) - edge;
      const dy = Math.abs((y + 0.5) / size - 0.5) - edge;
      const outside = dx >= 0 || dy >= 0;
      const distance = Math.hypot(Math.max(0, dx), Math.max(0, dy));
      const alpha = outside
        ? Math.exp((-distance * distance) / (2 * sigma * sigma)) * 0.58
        : 0;
      const offset = (y * size + x) * 4;
      pixels.data.set([255, 255, 255, Math.round(255 * alpha)], offset);
    }
  context.putImageData(pixels, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.name = 'billboard-soft-led-halo';
  const geometry = new THREE.PlaneGeometry(1, 1);
  const materials = new Map();
  let meshCount = 0,
    instanceCount = 0;
  function material(tint = '#a0dcff') {
    if (!materials.has(tint))
      materials.set(
        tint,
        new THREE.MeshBasicMaterial({
          map,
          color: tint,
          transparent: true,
          opacity: 0.8,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: true,
          toneMapped: false,
        })
      );
    return materials.get(tint);
  }
  function configure(mesh) {
    mesh.name = 'billboard-digital-glow';
    mesh.userData.grappleIgnore = true;
    mesh.raycast = () => {};
    mesh.renderOrder = 1;
    meshCount++;
    return mesh;
  }
  return {
    material,
    attach(
      screen,
      width,
      height,
      tint = screen.material.userData.billboardGlowTint
    ) {
      const halo = configure(new THREE.Mesh(geometry, material(tint)));
      halo.scale.set(width * expansion, height * expansion, 1);
      halo.position.z = 0.035;
      halo.updateMatrix();
      halo.matrixAutoUpdate = false;
      screen.add(halo);
      return halo;
    },
    instances(screen) {
      const halo = configure(
        new THREE.InstancedMesh(
          geometry,
          material(screen.material.userData.billboardGlowTint),
          screen.count
        )
      );
      const transform = new THREE.Matrix4();
      // Local z is world-sized in the facade matrices, so it remains a small
      // offset in front of the display even for very tall building instances.
      const padding = new THREE.Matrix4().makeScale(expansion, expansion, 1);
      padding.setPosition(0, 0, 0.035);
      for (let i = 0; i < screen.count; i++) {
        screen.getMatrixAt(i, transform);
        halo.setMatrixAt(i, transform.multiply(padding));
      }
      halo.instanceMatrix.needsUpdate = true;
      halo.computeBoundingSphere();
      instanceCount += screen.count;
      return halo;
    },
    diagnostics() {
      return {
        meshes: meshCount,
        instances: instanceCount,
        materials: materials.size,
        textures: 1,
        textureBytes: size * size * 4,
        textureVersion: map.version,
      };
    },
    dispose() {
      map.dispose();
      geometry.dispose();
      for (const mat of materials.values()) mat.dispose();
    },
  };
}
