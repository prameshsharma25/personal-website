import * as THREE from 'three/webgpu';
import { createKabukiSceneKit } from './kabuki-scene-kit.js';
import { NIGHT_SERVICES } from './kabuki-nightlife-plan.mjs';
import { createCharacterBatch } from './npc-characters.js';
import { characterDesign } from './npc-design.mjs';

export function createKabukiInterior(type) {
  if (!NIGHT_SERVICES[type]) return null;
  const bath = type === 'bathhouse',
    blue = type === 'nightbar',
    root = new THREE.Group();
  root.name = `kabuki-interior-${type}`;
  root.visible = false;
  const { materials: m, box, drum, sign, finish } = createKabukiSceneKit(root);
  const colliders = [],
    targets = [],
    people = [],
    pools = [];
  const width = bath ? 24 : 14,
    back = bath ? -10 : -8,
    front = 18,
    depth = front - back;
  function solid(material, x, y, z, w, h, d, label) {
    box(root, material, x, y, z, w, h, d);
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      minY: y - h / 2,
      maxY: y + h / 2,
      label,
    });
  }
  function person(id, x, z, yaw = 0, seated = false, uniform = 'haori', y = 0) {
    people.push({
      design: characterDesign({
        id: `${type}-${id}`,
        seed: 81,
        district: 'kabuki',
        uniform,
      }),
      pose: { x, y, z, yaw, seated },
    });
  }
  function stool(x, z, occupied = false, yaw = 0) {
    drum(root, m.wood, x, 0.47, z, 0.62, 0.1);
    drum(root, m.red, x, 0.55, z, 0.65, 0.13);
    for (const dx of [-0.21, 0.21])
      for (const dz of [-0.21, 0.21])
        box(root, m.wood, x + dx, 0.24, z + dz, 0.065, 0.48, 0.065);
    colliders.push({
      minX: x - 0.34,
      maxX: x + 0.34,
      minZ: z - 0.34,
      maxZ: z + 0.34,
      minY: 0,
      maxY: 0.62,
      label: 'Stool',
    });
    if (occupied)
      person(
        `stool-${x}-${z}`,
        x,
        z,
        yaw,
        true,
        bath ? 'kimono' : 'haori',
        0.2
      );
  }
  box(
    root,
    bath ? m.stone : m.wood,
    0,
    -0.12,
    (front + back) / 2,
    width,
    0.24,
    depth
  );
  solid(bath ? m.plaster : m.ink, 0, 3.1, back, width, 6.2, 0.35, 'Rear wall');
  for (const x of [-width / 2, width / 2])
    solid(
      bath ? m.plaster : m.wood,
      x,
      3.1,
      (front + back) / 2,
      0.35,
      6.2,
      depth,
      'Side wall'
    );
  for (const side of [-1, 1])
    solid(
      m.wood,
      side * (width / 4 + 1),
      3.1,
      front,
      width / 2 - 2,
      6.2,
      0.35,
      'Entrance screen'
    );
  box(root, m.ink, 0, 3.1, front + 0.08, 4, 6.2, 0.15);
  box(root, m.paper, 0, 0.08, front - 0.2, 3.4, 0.06, 0.65);
  sign(
    root,
    bath ? 'EXIT TO RAIN ALLEY' : 'EXIT TO CINDER LANE',
    'E / RETURN TO STREET',
    '出口',
    '#b8ded7',
    0,
    3.2,
    front - 0.24,
    3.6,
    1.35,
    Math.PI
  );
  box(root, m.wood, 0, 6.2, (front + back) / 2, width, 0.2, depth);
  for (let z = back + 1; z < front; z += 3.5)
    box(root, m.wood, 0, 5.7, z, width, 0.4, 0.28);
  targets.push({
    kind: 'exit',
    label: 'RETURN TO KABUKI STREET',
    radius: 2.4,
    position: { x: 0, z: 16.3 },
  });
  const service = NIGHT_SERVICES[type];
  targets.push({
    kind: 'night-service',
    label: `${service.offer.toUpperCase()} · ${service.price}₡`,
    service,
    radius: 2.5,
    position: { x: bath ? -0.8 : 0, z: -2 },
  });
  let steam = null,
    water = null,
    ripples = null;
  const ripplePose = new THREE.Object3D();
  const steamPose = new THREE.Object3D();
  if (bath) {
    // A continuous, flat walking route connects genkan, lockers, wash stations
    // and the baths. Furniture has separate physical proxies, never whole rooms.
    for (let x = -11.5; x < 12; x += 1.2)
      for (let z = -9.5; z < 7; z += 1.2) {
        if (
          (Math.round((x + 11.5) / 1.2) + Math.round((z + 9.5) / 1.2)) % 3 ===
          0
        )
          box(root, m.cream, x, 0.012, z, 1.16, 0.018, 1.16);
      }
    for (const side of [-1, 1]) {
      solid(m.wood, side * 7, 1.7, 6, 10, 3.4, 0.25, 'Changing room screen');
      for (let x = side < 0 ? -11.5 : 2.5; x < (side < 0 ? -2 : 12); x += 0.45)
        box(root, m.cream, x, 3.9, 6, 0.07, 1, 0.1);
      box(root, m.wood, side * 7, 4.4, 6, 10, 0.18, 0.4);
    }
    sign(
      root,
      'BATHS / WASH FIRST',
      'LOCKERS →   ·   RECEPTION ←',
      '湯',
      '#e3d4ae',
      0,
      4.6,
      6.18,
      5.6,
      1.5
    );
    // Reception, shoe lockers, clean towels and the small dry lounge.
    solid(m.wood, -7, 0.65, 12, 7, 1.3, 1.8, 'Reception counter');
    box(root, m.cream, -7, 1.36, 12, 7.3, 0.12, 2);
    box(root, m.ink, -6, 1.65, 12, 0.8, 0.5, 0.16);
    person('attendant', -7, 13.6, Math.PI, false, 'apron');
    sign(
      root,
      'AMEYU / RAIN BATHS',
      'BATH & TOWEL 30 CR · RESTORE HEALTH',
      '湯',
      '#c4e2d5',
      -7,
      3.3,
      16.9,
      7.5,
      2.7,
      Math.PI
    );
    for (let z = 9; z <= 15; z += 1.25)
      for (let y = 0.6; y < 2.8; y += 0.75) {
        box(root, m.wood, 11.4, y, z, 0.65, 0.7, 1.15);
        box(root, m.cream, 11.01, y, z, 0.06, 0.56, 1);
        box(root, m.metal, 10.96, y, z + 0.31, 0.09, 0.08, 0.12);
      }
    solid(m.wood, 11.4, 1.5, 12, 0.8, 3, 7.5, 'Locker bank');
    solid(m.wood, 6.7, 0.3, 10, 4, 0.6, 1.1, 'Changing bench');
    person('resting-courier', 6.6, 10, Math.PI, true, 'haori', 0.2);
    solid(m.wood, -7.5, 0.3, 8, 5, 0.6, 1.1, 'Lounge bench');
    person('night-shift', -8, 8, 0, true, 'kimono', 0.2);
    for (let i = 0; i < 4; i++) {
      box(root, m.cream, -9 + i * 0.55, 1.48, 12, 0.48, 0.13, 0.7);
      box(root, m.cream, -9 + i * 0.55, 1.62, 12, 0.48, 0.12, 0.7);
    }
    sign(
      root,
      'LOCKERS / 靴',
      'SHOES OFF · KEEP YOUR KEY',
      '鍵',
      '#e8cd9b',
      9.5,
      3.6,
      8,
      4,
      1.3,
      Math.PI
    );
    function pool(x, z, w, d, label) {
      pools.push({ x, z, w, d, label });
      box(root, m.cyan, x, 0.02, z, w, 0.04, d);
      for (const sx of [-1, 1])
        solid(
          m.stone,
          x + (sx * w) / 2,
          0.3,
          z,
          0.42,
          0.6,
          d + 0.4,
          `${label} rim`
        );
      for (const sz of [-1, 1])
        solid(m.stone, x, 0.3, z + (sz * d) / 2, w, 0.6, 0.42, `${label} rim`);
    }
    pool(-6, -2, 7, 8, 'Hot bath');
    pool(7, -7, 6, 4, 'Cool bath');
    water = new THREE.MeshStandardMaterial({
      color: 0x28575e,
      emissive: 0x12353b,
      emissiveIntensity: 0.12,
      roughness: 0.24,
      metalness: 0.36,
    });
    for (const p of pools) {
      const surface = new THREE.Mesh(
        new THREE.PlaneGeometry(p.w - 0.36, p.d - 0.36),
        water
      );
      surface.rotation.x = -Math.PI / 2;
      surface.position.set(p.x, 0.43, p.z);
      root.add(surface);
    }
    const rippleGeometry = new THREE.RingGeometry(0.98, 1, 24);
    rippleGeometry.rotateX(-Math.PI / 2);
    ripples = new THREE.InstancedMesh(
      rippleGeometry,
      new THREE.MeshBasicMaterial({ color: 0x658e93 }),
      8
    );
    ripples.frustumCulled = false;
    root.add(ripples);
    // Wall tile bands and cedar slats retain a recognisable sento silhouette.
    for (const y of [0.45, 0.95, 1.45, 1.95])
      box(root, y === 0.95 ? m.cyan : m.cream, 0, y, -9.78, 23.6, 0.45, 0.08);
    for (let x = -11.5; x < 12; x += 0.48)
      box(root, m.wood, x, 4, -9.75, 0.16, 2.2, 0.12);
    for (const y of [0.45, 0.95, 1.45])
      box(root, y === 0.95 ? m.cyan : m.cream, -11.78, y, -2, 0.08, 0.45, 15);
    box(root, m.cream, -11.76, 3.25, -2, 0.06, 2.7, 14);
    // A simple ceramic mountain mural, built from original geometry.
    const mountainVertices = [],
      snowVertices = [];
    for (const [z, span, height] of [
      [-6.5, 4.8, 3.7],
      [-3.4, 6, 4.3],
      [0.7, 5.4, 4],
      [3.2, 3.7, 3.4],
    ]) {
      mountainVertices.push(
        -11.69,
        2,
        z - span / 2,
        -11.69,
        height,
        z,
        -11.69,
        2,
        z + span / 2
      );
      snowVertices.push(
        -11.68,
        height - 0.5,
        z - (0.5 * span) / (2 * (height - 2)),
        -11.68,
        height,
        z,
        -11.68,
        height - 0.5,
        z + (0.5 * span) / (2 * (height - 2))
      );
    }
    for (const [vertices, material] of [
      [mountainVertices, m.ink],
      [snowVertices, m.cream],
    ]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      g.computeVertexNormals();
      root.add(new THREE.Mesh(g, material));
    }
    sign(
      root,
      'AMEYU / 湯',
      'HOT BATH ←   ·   COOL BATH →',
      '雨',
      '#b9e1dd',
      -2,
      3.3,
      -9.58,
      9,
      2.5
    );
    for (const z of [2, -0.5, -3]) {
      box(root, m.metal, 11.7, 1.3, z, 0.13, 0.1, 1.1);
      box(root, m.metal, 11.4, 1.15, z, 0.45, 0.12, 0.12);
      box(root, m.cyan, 11.76, 2.3, z, 0.05, 1.25, 1.3);
      drum(root, m.cream, 10.7, 0.38, z, 0.62, 0.45);
      stool(9.3, z);
      box(root, m.metal, 11.7, 2, z - 0.75, 0.06, 2.5, 0.06);
    }
    person('washing', 9.3, 2, Math.PI / 2, true, 'kimono', 0.2);
    sign(
      root,
      'WASH BEFORE BATHING',
      'SOAP · BUCKET · STOOL',
      '洗',
      '#c4d8d8',
      11.76,
      4,
      -0.5,
      6,
      1.5,
      -Math.PI / 2
    );
    const mist = document.createElement('canvas');
    mist.width = 64;
    mist.height = 64;
    const ctx = mist.getContext('2d'),
      gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(199,231,228,.4)');
    gradient.addColorStop(0.4, 'rgba(199,231,228,.18)');
    gradient.addColorStop(1, 'rgba(199,231,228,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(mist);
    // Instanced billboards keep the same world-space size on both renderers;
    // native point sizes can collapse to pixels on WebGPU adapters.
    steam = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: texture,
        color: 0xc4e4e0,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
      48
    );
    steam.count = 0;
    steam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    steam.name = 'bounded-bath-steam';
    steam.frustumCulled = false;
    root.add(steam);
  } else {
    // Small counter bars, with an open central aisle and no inaccessible stair set.
    solid(m.wood, -4, 0.55, -1, 3, 1.1, 12, 'Bar counter');
    box(root, m.cream, -4, 1.15, -1, 3.3, 0.14, 12.4);
    person('bartender', -5.9, -1, Math.PI / 2, false, 'apron');
    for (const z of [-5, -1, 3]) stool(-1.5, z, z !== -1, -Math.PI / 2);
    for (const z of [-5, 2, 9]) {
      solid(m.wood, 4, 0.75, z, 2.3, 1.5, 1.5, 'Booth table');
      solid(m.red, 4, 0.32, z + 1.25, 2.5, 0.64, 0.8, 'Booth seat');
      person(
        `booth-${z}`,
        4,
        z + 1.25,
        Math.PI,
        true,
        z === 2 ? 'kimono' : 'haori',
        0.2
      );
      drum(root, m.cream, 3.7, 1.58, z, 0.24, 0.23);
      drum(root, m.green, 4.4, 1.7, z, 0.16, 0.45);
    }
    for (const y of [1.8, 2.7, 3.6]) {
      box(root, m.wood, -6.6, y, -2, 0.55, 0.12, 10);
      for (let z = -6; z <= 2; z += 0.55) {
        drum(
          root,
          Math.round(z * 20) % 3 ? m.green : m.cream,
          -6.5,
          y + 0.29,
          z,
          0.17,
          0.45
        );
        drum(root, m.wood, -6.5, y + 0.55, z, 0.09, 0.12);
      }
    }
    for (const z of [-4, 0, 4, 8, 12]) {
      drum(root, blue ? m.cyan : m.paper, 0, 4.45, z, 0.7, 1);
      drum(root, m.wood, 0, 5, z, 0.74, 0.1);
      box(root, m.wood, 0, 5.5, z, 0.04, 1, 0.04);
    }
    for (const z of [-4, 1, 6, 11]) {
      box(root, m.ink, 6.75, 3.1, z, 0.14, 2.9, 2.8);
      box(root, blue ? m.cyan : m.paper, 6.66, 3.1, z, 0.06, 2.6, 2.5);
      for (const dz of [-0.8, 0, 0.8])
        box(root, m.wood, 6.61, 3.1, z + dz, 0.08, 2.6, 0.05);
    }
    sign(
      root,
      service.name,
      blue
        ? 'COUNTER BAR · LAST TRAIN, LAST ROUND'
        : 'GRILL · RICE · PICKLES · GOOD COMPANY',
      blue ? '夜' : '酒',
      blue ? '#accff4' : '#f0be8d',
      0,
      3.7,
      back + 0.22,
      10,
      3
    );
    sign(
      root,
      service.offer.toUpperCase(),
      `${service.price} CR · RESTORES ${service.heal} HP`,
      '食',
      blue ? '#aecbdb' : '#e4c193',
      -6.6,
      3.1,
      4.8,
      4,
      1.5,
      Math.PI / 2
    );
    sign(
      root,
      'KABUKI AFTER HOURS',
      'KEEP THE NEIGHBOURS SLEEPING',
      '静',
      '#c5b4a7',
      4,
      3.3,
      16,
      4.4,
      2,
      Math.PI
    );
  }
  // Interior lighting exists only while its root is visible. No shadow maps,
  // mirrors, expensive refraction or constantly redrawn sign textures.
  const fill = new THREE.HemisphereLight(
    bath ? 0xadcdd0 : 0xb4c2d6,
    0x312727,
    1.1
  );
  root.add(fill);
  for (const [x, y, z, color, intensity] of bath
    ? [
        [0, 5, 11, 0xffcd90, 80],
        [-5, 4, -2, 0x9ce0e5, 85],
        [7, 4, -5, 0xdce6cb, 45],
      ]
    : [
        [0, 4.8, 8, blue ? 0x90baf8 : 0xffb974, 80],
        [0, 4, -3, blue ? 0x84c4df : 0xffc987, 75],
      ]) {
    const light = new THREE.PointLight(color, intensity, 22, 2);
    light.position.set(x, y, z);
    root.add(light);
  }
  const cast = createCharacterBatch(root, {
    capacity: people.length,
    name: `kabuki-${type}-patrons`,
    outfits: [...new Set(people.map((p) => p.design.outfit))],
    hairStyles: [...new Set(people.map((p) => p.design.hair))],
  });
  cast.begin();
  people.forEach((p) => cast.write(p.design, p.pose));
  cast.end();
  const stats = finish();
  let lastUpdate = -1,
    updates = 0;
  function update(elapsed, quality = 'BALANCED', viewQuaternion) {
    if (!root.visible || elapsed - lastUpdate < 0.1) return;
    lastUpdate = elapsed;
    updates++;
    if (steam) {
      const count = quality === 'PERFORMANCE' ? 20 : 48;
      steam.count = count;
      if (viewQuaternion) steamPose.quaternion.copy(viewQuaternion);
      for (let i = 0; i < count; i++) {
        const t = (elapsed * 0.16 + i * 0.381) % 1;
        steamPose.position.set(
          -6 + Math.sin(i * 12.13) * 2.8 + Math.sin(elapsed * 0.3 + i) * 0.25,
          0.6 + t * 2.9,
          -2 + Math.cos(i * 7.73) * 3.4
        );
        steamPose.scale.setScalar(1.1 + Math.sin(t * Math.PI) * 1.2);
        steamPose.updateMatrix();
        steam.setMatrixAt(i, steamPose.matrix);
      }
      steam.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 8; i++) {
        const pool = pools[i < 5 ? 0 : 1],
          t = (elapsed * 0.12 + i * 0.31) % 1;
        ripplePose.position.set(
          pool.x + Math.sin(i * 4.7) * 1.5,
          0.445,
          pool.z + Math.cos(i * 3.4) * (i < 5 ? 2.4 : 0.65)
        );
        ripplePose.scale.setScalar(0.24 + t * 0.75);
        ripplePose.updateMatrix();
        ripples.setMatrixAt(i, ripplePose.matrix);
      }
      ripples.instanceMatrix.needsUpdate = true;
    }
  }
  return {
    root,
    colliders,
    targets,
    update,
    diagnostics: () => ({
      ...stats,
      patrons: people.length,
      steamParticles: steam ? steam.count : 0,
      updates,
      visible: root.visible,
    }),
    fixtures: () => ({
      type,
      spawn: { x: 0, z: 14 },
      exit: { x: 0, z: 16.3 },
      service: { x: bath ? -0.8 : 0, z: -2 },
      pools,
      walk: [
        { x: 0, z: 14 },
        { x: 0, z: 8 },
        { x: 0, z: 3 },
        { x: bath ? -0.8 : 0, z: -2 },
      ],
    }),
    drawMap(ctx, w, h, player, yaw, route) {
      const s = (h - 30) / 32,
        cx = w / 2,
        cy = h / 2 - 4 * s;
      ctx.fillStyle = '#091b24';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#4b5e67';
      for (const b of colliders)
        ctx.fillRect(
          cx + b.minX * s,
          cy + b.minZ * s,
          (b.maxX - b.minX) * s,
          (b.maxZ - b.minZ) * s
        );
      ctx.fillStyle = '#4c9aa4';
      for (const p of pools)
        ctx.fillRect(
          cx + (p.x - p.w / 2) * s,
          cy + (p.z - p.d / 2) * s,
          p.w * s,
          p.d * s
        );
      if (route) {
        ctx.strokeStyle = '#f2c385';
        ctx.lineWidth = 2;
        ctx.beginPath();
        route.segments.forEach((r, i) => {
          if (!i) ctx.moveTo(cx + r.from.x * s, cy + r.from.z * s);
          ctx.lineTo(cx + r.to.x * s, cy + r.to.z * s);
        });
        ctx.stroke();
      }
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      for (const target of targets) {
        ctx.fillStyle = target.kind === 'exit' ? '#ade4d4' : '#edc484';
        ctx.fillText(
          target.kind === 'exit' ? 'EXIT' : bath ? 'BATH' : 'ORDER',
          cx + target.position.x * s,
          cy + target.position.z * s
        );
      }
      ctx.save();
      ctx.translate(cx + player.x * s, cy + player.z * s);
      ctx.rotate(-yaw);
      ctx.fillStyle = '#72fff0';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(-3, 4);
      ctx.lineTo(3, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#d5e6df';
      ctx.fillText(service.name, 7, 13);
    },
  };
}
