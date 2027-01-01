import * as THREE from 'three/webgpu';
import { addBlankSignBack } from './sign-backing.js';
import {
  SKY_PAGODAS,
  TEMPLE_PRECINCTS,
  pagodaAssembly,
  templeApproach,
  createTempleCollisionPlan,
} from './kabuki-skyline-plan.mjs';

export function createKabukiSkyline({
  world,
  architecture,
  collisionBoxes,
  getChunkRoot,
}) {
  // The skyline has its own distance budget: street chunks can disappear while
  // a cheap, complete pagoda silhouette remains visible across the city.
  const skylineBases = [];
  const skyline = new THREE.Group();
  skyline.name = 'kabuki-temple-skyline';
  world.add(skyline);
  const towers = SKY_PAGODAS.map((tower) => {
    const assembly = pagodaAssembly(tower),
      levels = [];
    for (let lod = 0; lod < 3; lod++) {
      const group = new THREE.Group();
      group.name = `${tower.id}-lod${lod}`;
      group.visible = lod === 2;
      group.add(
        architecture.instantiateLandmarkBatch(
          'pagoda-tier',
          lod,
          assembly.tiers
        )
      );
      group.add(
        architecture.instantiateLandmarkBatch('pagoda-spire', lod, [
          assembly.crown,
        ])
      );
      skyline.add(group);
      levels.push(group);
    }
    return { ...tower, height: assembly.height, levels, lod: 2, visible: true };
  });
  const colliders = createTempleCollisionPlan();
  collisionBoxes.push(...colliders);
  const resources = new Set(),
    own = (r) => (resources.add(r), r);
  const material = (color, roughness = 0.8, metalness = 0) =>
    own(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  const stone = material(0x384b52, 0.83),
    cap = material(0x80908c, 0.53, 0.12),
    wood = material(0x633a30),
    dark = material(0x172b32, 0.3, 0.4),
    moss = material(0x355b50),
    pine = material(0x305b4c);
  const amber = own(
    new THREE.MeshStandardMaterial({
      color: 0xffd2a0,
      emissive: 0xff9f4a,
      emissiveIntensity: 0.8,
      roughness: 0.4,
    })
  );
  const cyan = own(
    new THREE.MeshBasicMaterial({ color: 0x89dcd9, toneMapped: false })
  );
  const cube = own(new THREE.BoxGeometry(1, 1, 1)),
    trunk = own(new THREE.CylinderGeometry(0.15, 0.24, 1, 6)),
    leaves = own(new THREE.IcosahedronGeometry(1, 1));
  const lanternRoof = own(new THREE.CylinderGeometry(0, 0.8, 0.45, 4));
  lanternRoof.rotateY(Math.PI / 4);
  const pose = new THREE.Object3D(),
    batches = new Map(),
    streets = [],
    landmarks = [];
  function instance(parent, geometry, mat, t) {
    const key = `${parent.id}:${geometry.id}:${mat.id}`;
    if (!batches.has(key))
      batches.set(key, { parent, geometry, mat, transforms: [] });
    batches.get(key).transforms.push(t);
  }
  const box = (parent, mat, x, y, z, sx, sy, sz, yaw = 0) =>
    instance(parent, cube, mat, { x, y, z, sx, sy, sz, yaw });
  function solidBox(parent, mat, b) {
    box(
      parent,
      mat,
      (b.minX + b.maxX) / 2,
      (b.minY + b.maxY) / 2,
      (b.minZ + b.maxZ) / 2,
      b.maxX - b.minX,
      b.maxY - b.minY,
      b.maxZ - b.minZ
    );
  }
  function propCollider(x, z, w, d, minY, maxY, label) {
    const b = {
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      minY,
      maxY,
      label,
      isKabukiSkyline: true,
    };
    collisionBoxes.push(b);
    colliders.push(b);
    return b;
  }
  function landmark(parent, id, x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    const levels = [0, 1, 2].map((lod) => {
      const mesh = architecture.instantiateLandmark(id, lod);
      mesh.visible = lod === 1;
      group.add(mesh);
      return mesh;
    });
    landmarks.push({ x, z, levels, lod: 1 });
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  const labels = [
    ...TEMPLE_PRECINCTS.map((p) => [
      p.glyph,
      p.name,
      'PUBLIC TERRACE / SKY TEMPLE WALK',
    ]),
    ['茶', 'NIGHT TEA', 'STEEPED THROUGH THE NIGHT'],
    ['工', 'PAPER & CIRCUITS', 'REPAIR / PRINT / OFFERINGS'],
    ['灯', 'SKY TEMPLE WALK', 'NORTH / THOUSAND EAVES'],
  ];
  labels.forEach(([glyph, title, subtitle], i) => {
    const x = (i % 2) * 512,
      y = Math.floor(i / 2) * 160;
    context.fillStyle = '#142b30';
    context.fillRect(x, y, 512, 160);
    context.strokeStyle = '#bb9a67';
    context.lineWidth = 3;
    context.strokeRect(x + 6, y + 6, 500, 148);
    context.textAlign = 'left';
    context.fillStyle = '#ffd9a0';
    context.font = '48px sans-serif';
    context.fillText(glyph, x + 22, y + 68);
    context.font = 'bold 23px monospace';
    context.fillText(title, x + 88, y + 61, 405);
    context.fillStyle = '#9bdbd7';
    context.font = '14px monospace';
    context.fillText(subtitle, x + 22, y + 122, 465);
  });
  const texture = own(new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  const signMaterial = own(
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.FrontSide })
  );
  const signGeometries = labels.map((_, i) => {
    const geometry = own(new THREE.PlaneGeometry(1, 160 / 512)),
      uv = geometry.attributes.uv;
    for (let v = 0; v < uv.count; v++)
      uv.setXY(
        v,
        ((i % 2) + uv.getX(v)) * 0.5,
        1 - (Math.floor(i / 2) * 160 + (1 - uv.getY(v)) * 160) / 512
      );
    return geometry;
  });
  function sign(parent, index, x, y, z, width, yaw = 0) {
    const mesh = new THREE.Mesh(signGeometries[index], signMaterial);
    addBlankSignBack(mesh);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(width);
    mesh.rotation.y = yaw;
    parent.add(mesh);
  }

  for (const [index, p] of TEMPLE_PRECINCTS.entries()) {
    const root = new THREE.Group(),
      detail = new THREE.Group();
    root.name = `kabuki-${p.id}-street`;
    detail.name = 'temple-garden-detail';
    root.add(detail);
    getChunkRoot(p.x, p.z).add(root);
    streets.push({ root, detail, x: p.x, z: p.z });
    const approach = templeApproach(p);
    box(
      skyline,
      stone,
      p.x,
      (p.height - 0.08) / 2,
      p.z,
      p.width,
      p.height - 0.08,
      p.depth
    );
    box(skyline, cap, p.x, p.height - 0.04, p.z, p.width, 0.08, p.depth);
    for (const b of colliders.filter(
      (b) =>
        b.label === p.name + ' stair' ||
        (b.label.includes(p.name + ' ') && b.label.includes('parapet'))
    ))
      solidBox(root, b.label.includes('stair') ? cap : stone, b);
    // Dark rills and pale seams make the path legible from the public street.
    box(
      root,
      dark,
      p.stairX,
      0.14,
      (approach.gateZ + approach.startZ) / 2,
      9.8,
      0.03,
      approach.gateZ - approach.startZ + 5
    );
    for (const side of [-1, 1])
      box(
        root,
        cyan,
        p.stairX + side * 4.6,
        0.17,
        (approach.gateZ + approach.startZ) / 2,
        0.06,
        0.025,
        approach.gateZ - approach.startZ + 5
      );
    for (let y = 0.55; y < p.height - 0.1; y += 0.7) {
      box(detail, dark, p.x, y, p.z - p.depth / 2 - 0.01, p.width, 0.025, 0.03);
      for (const side of [-1, 1])
        box(
          detail,
          dark,
          p.x + side * (p.width / 2 + 0.01),
          y,
          p.z,
          0.03,
          0.025,
          p.depth
        );
    }
    landmark(root, 'gate', p.stairX, 0, approach.gateZ);
    sign(root, index, p.stairX, 3.05, approach.gateZ + 0.3, 5.1);
    for (const side of [-1, 1]) {
      const shopX = p.x + side * 23;
      landmark(root, 'machiya', shopX, 0, p.shopZ);
      sign(detail, side < 0 ? 3 : 4, shopX, 3.7, p.shopZ + 3.7, 4.8);
      // Long banners read at street scale without translucent animation layers.
      box(
        detail,
        wood,
        shopX + side * 4.2,
        3.5,
        p.shopZ + 3.8,
        0.08,
        5.2,
        0.08
      );
      box(
        detail,
        side < 0 ? amber : cyan,
        shopX + side * 4.2,
        3.65,
        p.shopZ + 3.88,
        0.75,
        3.7,
        0.025
      );
      for (const end of [-1, 1]) {
        const x = p.x + side * (p.width / 2 - 5),
          z = p.z + end * (p.depth / 2 - 5),
          base = p.height;
        box(root, stone, x, base + 0.25, z, 1.5, 0.5, 1.5);
        instance(detail, trunk, cap, {
          x,
          y: base + 1.3,
          z,
          sx: 1.4,
          sy: 1.6,
          sz: 1.4,
        });
        box(detail, wood, x, base + 2.35, z, 1.1, 0.85, 1.1);
        box(detail, amber, x, base + 2.35, z + 0.56, 0.72, 0.6, 0.025);
        instance(detail, lanternRoof, dark, {
          x,
          y: base + 3,
          z,
          sx: 1.2,
          sy: 1,
          sz: 1.2,
        });
        propCollider(
          x,
          z,
          1.5,
          1.5,
          base,
          base + 3.25,
          p.name + ' stone lantern'
        );
      }
      const treeX = p.x + side * (p.width / 2 - 8),
        treeZ = p.z - p.depth / 2 + 10,
        base = p.height;
      box(root, stone, treeX, base + 0.3, treeZ, 3.4, 0.6, 3.4);
      box(detail, moss, treeX, base + 0.62, treeZ, 3.1, 0.05, 3.1);
      instance(detail, trunk, wood, {
        x: treeX,
        y: base + 3.4,
        z: treeZ,
        sx: 1.8,
        sy: 5.5,
        sz: 1.8,
      });
      for (const [dx, dy, dz, size] of [
        [-1.2, 4.8, 0.2, 2.7],
        [1.4, 6.3, 0.1, 2.3],
        [0.1, 7.5, 0, 1.9],
      ]) {
        instance(detail, leaves, pine, {
          x: treeX + dx,
          y: base + dy,
          z: treeZ + dz,
          sx: size,
          sy: 0.72,
          sz: size * 0.72,
        });
        box(
          detail,
          wood,
          treeX + dx * 0.5,
          base + dy - 0.5,
          treeZ,
          Math.abs(dx) + 0.4,
          0.15,
          0.2
        );
      }
      propCollider(
        treeX,
        treeZ,
        3.4,
        3.4,
        base,
        base + 0.7,
        p.name + ' pine planter'
      );
      propCollider(
        treeX,
        treeZ,
        0.75,
        0.75,
        base,
        base + 6,
        p.name + ' pine trunk'
      );
      const benchX = p.stairX + side * 11,
        benchZ = approach.gateZ - 1.5;
      box(detail, wood, benchX, 0.65, benchZ, 3.2, 0.22, 0.85);
      for (const leg of [-1, 1])
        box(detail, stone, benchX + leg * 1.1, 0.3, benchZ, 0.25, 0.6, 0.65);
      propCollider(
        benchX,
        benchZ,
        3.2,
        0.85,
        0,
        0.8,
        p.name + ' forecourt bench'
      );
    }
    // A raked stone garden occupies the quiet rear corners, outside the approach.
    for (const side of [-1, 1]) {
      const x = p.x + side * (p.width / 2 - 10),
        z = p.z;
      box(detail, cap, x, p.height + 0.02, z, 10, 0.04, 14);
      for (let line = 0; line < 14; line++)
        box(
          detail,
          stone,
          x,
          p.height + 0.05,
          z - 6.5 + line,
          9.5,
          0.035,
          0.045
        );
      instance(detail, leaves, stone, {
        x: x + 1,
        y: p.height + 0.8,
        z: z + 2,
        sx: 1.5,
        sy: 1,
        sz: 1.1,
      });
    }
  }
  // A small, readable turn sign ties the existing alley to the wider district.
  const alleySign = new THREE.Group();
  getChunkRoot(-256, -271).add(alleySign);
  sign(alleySign, 5, -256, 3.1, -271, 3.8, -Math.PI / 2);
  for (const { parent, geometry, mat, transforms } of batches.values()) {
    const mesh = new THREE.InstancedMesh(geometry, mat, transforms.length);
    mesh.name = 'temple-static-detail-batch';
    transforms.forEach(({ x, y, z, sx = 1, sy = 1, sz = 1, yaw = 0 }, i) => {
      pose.position.set(x, y, z);
      pose.scale.set(sx, sy, sz);
      pose.rotation.set(0, yaw, 0);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    parent.add(mesh);
    if (parent === skyline) skylineBases.push(mesh);
  }
  for (const root of [skyline, ...streets.map((s) => s.root)]) {
    root.updateWorldMatrix(true, true);
    root.traverse((object) => {
      object.matrixAutoUpdate = false;
      object.matrixWorldAutoUpdate = false;
    });
  }
  const pedestrianRoutes = TEMPLE_PRECINCTS.map((p) => {
    const a = templeApproach(p),
      z = p.shopZ + 4.6,
      forecourtZ = Math.max(z + 2, a.gateZ + 2, p.forecourtZ ?? -Infinity);
    return {
      id: 'kabuki-' + p.id,
      name: p.name + ' tea and garden walk',
      loop: true,
      varied: true,
      captureRadius: 24,
      waypoints: [
        { x: p.x - 23, z, purpose: 'tea', dwell: 9 },
        { x: p.stairX - 8, z: forecourtZ, purpose: 'temple', dwell: 5 },
        { x: p.stairX + 8, z: forecourtZ, purpose: 'meet', dwell: 5 },
        { x: p.x + 23, z, purpose: 'craft', dwell: 8 },
        { x: p.x + 23, z: forecourtZ + 2, purpose: 'walk', dwell: 0 },
        { x: p.x - 23, z: forecourtZ + 2, purpose: 'walk', dwell: 0 },
      ],
    };
  });
  const fixtures = () => ({
    towers: towers.map(({ levels, ...t }) => t),
    precincts: TEMPLE_PRECINCTS.map((p) => ({
      ...p,
      approach: templeApproach(p),
    })),
    pedestrianRoutes,
  });
  return {
    pedestrianRoutes,
    grappleCandidates(player, range) {
      const nearby = towers.filter(
        (t) =>
          t.visible &&
          Math.hypot(player.x - t.x, player.z - t.z) < range + 17 * t.scale
      );
      return nearby.length
        ? [...nearby.map((t) => t.levels[t.lod]), ...skylineBases]
        : [];
    },
    colliders,
    fixtures,
    footprints: towers.map((t) => {
      const p = TEMPLE_PRECINCTS.find((p) => p.id === t.id);
      return {
        x: t.x,
        z: t.z,
        w: p?.width ?? 26 * t.scale,
        d: p?.depth ?? 24 * t.scale,
        h: t.height,
      };
    }),
    mapLandmarks: towers
      .filter((t) => t.scale > 0.9)
      .map(({ id, name, x, z, height }) => ({ id, name, x, z, height })),
    update(player, quality = 'BALANCED') {
      const near =
        quality === 'QUALITY' ? 150 : quality === 'PERFORMANCE' ? 65 : 105;
      for (const t of towers) {
        const distance = Math.hypot(player.x - t.x, player.z - t.z),
          bias = t.lod === 0 ? 12 : t.lod === 2 ? -12 : 0;
        const lod = distance < near + bias ? 0 : distance < 320 + bias ? 1 : 2;
        t.visible = distance < (quality === 'PERFORMANCE' ? 1100 : 1450);
        t.levels.forEach(
          (group, index) => (group.visible = t.visible && index === lod)
        );
        t.lod = lod;
      }
      for (const s of streets)
        s.detail.visible =
          Math.hypot(player.x - s.x, player.z - s.z) <
          (quality === 'PERFORMANCE' ? 110 : 190);
      for (const l of landmarks) {
        const distance = Math.hypot(player.x - l.x, player.z - l.z),
          lod = distance < near ? 0 : distance < 190 ? 1 : 2;
        l.levels.forEach((group, index) => (group.visible = index === lod));
        l.lod = lod;
      }
    },
    diagnostics: () => ({
      towers: towers.length,
      tiers: SKY_PAGODAS.reduce((sum, t) => sum + t.tiers, 0),
      maxHeight: Math.max(...towers.map((t) => t.height)),
      visibleTowers: towers.filter((t) => t.visible).length,
      lods: towers.map((t) => ({ id: t.id, lod: t.lod, visible: t.visible })),
      precincts: streets.length,
      visibleStreetPrecincts: streets.filter((s) => s.root.parent.visible)
        .length,
      colliders: colliders.length,
      staticBatches: batches.size,
      localLights: 0,
    }),
    dispose() {
      for (const root of [skyline, alleySign, ...streets.map((s) => s.root)]) {
        root.traverse((object) => {
          if (object.isInstancedMesh) object.dispose();
        });
        root.removeFromParent();
      }
      for (const resource of resources) resource.dispose();
    },
  };
}
