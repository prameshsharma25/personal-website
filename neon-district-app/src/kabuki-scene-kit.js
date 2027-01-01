import * as THREE from 'three/webgpu';
import { addBlankSignBack } from './sign-backing.js';
import { paintSign } from './sign-artwork.js';

// A small static kit: repeated woodwork, shelves, lamps and roof tiles share draw
// calls. Every sign in a space uses one atlas, generated once when the city loads.
export function createKabukiSceneKit(root) {
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
  const batches = new Map(),
    signs = [];
  const standard = (color, roughness = 0.76, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const glow = (color) =>
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.65,
      roughness: 0.48,
    });
  const materials = {
    wood: standard(0x30252a),
    red: standard(0x753e35),
    plaster: standard(0x82908a),
    ink: standard(0x152d3c),
    stone: standard(0x46565b, 0.32, 0.12),
    metal: standard(0x34434d, 0.45, 0.55),
    tile: standard(0x1c3443, 0.32, 0.2),
    cloth: standard(0x304957),
    paper: glow(0xf4bc79),
    cyan: glow(0x7dc5ce),
    pink: glow(0xb27d99),
    cream: standard(0xc8bea0),
    green: standard(0x57786a),
  };
  function shape(parent, geometry, material, x, y, z, w, h, d, yaw = 0) {
    const key = `${parent.id}:${geometry.id}:${material.id}`;
    if (!batches.has(key))
      batches.set(key, { parent, geometry, material, poses: [] });
    batches.get(key).poses.push({ x, y, z, w, h, d, yaw });
  }
  const box = (parent, material, x, y, z, w, h, d, yaw = 0) =>
    shape(parent, cube, material, x, y, z, w, h, d, yaw);
  const drum = (parent, material, x, y, z, w, h, d = w) =>
    shape(parent, cylinder, material, x, y, z, w, h, d);
  const profile = new THREE.Shape();
  profile.moveTo(-0.5, 0);
  profile.lineTo(-0.39, 0.07);
  profile.lineTo(0, 0.5);
  profile.lineTo(0.39, 0.07);
  profile.lineTo(0.5, 0);
  profile.lineTo(0.49, -0.06);
  profile.lineTo(0.38, 0.01);
  profile.lineTo(0, 0.43);
  profile.lineTo(-0.38, 0.01);
  profile.lineTo(-0.49, -0.06);
  profile.closePath();
  const roofGeometry = new THREE.ExtrudeGeometry(profile, {
    depth: 1,
    bevelEnabled: false,
    steps: 1,
  });
  roofGeometry.translate(0, 0, -0.5);
  function roof(parent, x, y, z, w, h, d, yaw = 0) {
    shape(parent, roofGeometry, materials.tile, x, y, z, w, h, d, yaw);
  }
  function sign(parent, title, subtitle, glyph, color, x, y, z, w, h, yaw = 0) {
    signs.push({ parent, title, subtitle, glyph, color, x, y, z, w, h, yaw });
    const nx = Math.sin(yaw),
      nz = Math.cos(yaw);
    // The face stays ahead of its casing; brackets and fasteners never cross ink.
    box(
      parent,
      materials.metal,
      x - nx * 0.11,
      y,
      z - nz * 0.11,
      w + 0.14,
      h + 0.14,
      0.18,
      yaw
    );
    for (const u of [-0.38, 0.38])
      box(
        parent,
        materials.metal,
        x + Math.cos(yaw) * w * u - nx * 0.23,
        y,
        z - Math.sin(yaw) * w * u - nz * 0.23,
        0.12,
        h * 0.65,
        0.12,
        yaw
      );
  }
  function finish() {
    const dummy = new THREE.Object3D();
    for (const { parent, geometry, material, poses } of batches.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, poses.length);
      mesh.name = 'kabuki-shared-fixtures';
      poses.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.scale.set(p.w, p.h, p.d);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      parent.add(mesh);
    }
    const cols = 4,
      rows = Math.max(1, Math.ceil(signs.length / cols)),
      // Keep each static atlas within the existing 8 MiB texture budget.
      cw = signs.length > 32 ? 384 : 512,
      ch = signs.length > 32 ? 96 : 128;
    const canvas = document.createElement('canvas');
    canvas.width = cols * cw;
    canvas.height = rows * ch;
    const ctx = canvas.getContext('2d');
    const groups = new Map();
    signs.forEach((s, i) => {
      const x = (i % cols) * cw,
        y = Math.floor(i / cols) * ch;
      const tile = document.createElement('canvas');
      tile.width = cw;
      tile.height = ch;
      paintSign(tile.getContext('2d'), { ...s, width: s.w, height: s.h });
      ctx.drawImage(tile, x, y);
      if (!groups.has(s.parent))
        groups.set(s.parent, { positions: [], uvs: [] });
      const g = groups.get(s.parent),
        c = Math.cos(s.yaw),
        sin = Math.sin(s.yaw);
      const corners = [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
      ];
      for (const [a, b] of corners) {
        g.positions.push(s.x + a * s.w * c, s.y + b * s.h, s.z - a * s.w * sin);
        g.uvs.push(
          (x + (a + 0.5) * cw) / canvas.width,
          1 - (y + (0.5 - b) * ch) / canvas.height
        );
      }
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.68,
      metalness: 0.18,
      emissive: 0xffffff,
      emissiveMap: texture,
      emissiveIntensity: 0.12,
      side: THREE.FrontSide,
    });
    for (const [parent, g] of groups) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(g.positions, 3)
      );
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uvs, 2));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = 'kabuki-sign-atlas';
      mesh.userData.signPanels = signs
        .filter((s) => s.parent === parent)
        .map(({ parent, ...s }) => s);
      addBlankSignBack(mesh);
      parent.add(mesh);
    }
    return {
      batches: batches.size,
      signs: signs.length,
      signAtlases: 1,
      signAtlasBytes: canvas.width * canvas.height * 4,
    };
  }
  return { root, materials, box, drum, roof, sign, finish };
}
