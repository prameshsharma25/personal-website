import * as THREE from 'three/webgpu';
import { addBlankSignBack } from './sign-backing.js';
import {
  COURT_PASSAGES,
  COURT_WALL_SEGMENTS,
} from './kabuki-nightlife-plan.mjs';

// This block is reserved before the tower generator runs. Coordinates are world
// space, so traversal, crowd routes, and rendered geometry share one contract.
export const KABUKI_QUARTER = Object.freeze({
  name: 'Lantern Court',
  center: { x: -264, z: -264 },
  spawn: { x: -264, y: 1.8, z: -211 },
  pavilion: { x: -264, y: 1.78, z: -285 },
  bounds: { minX: -291, maxX: -237, minZ: -300, maxZ: -210 },
});

const SHOPS = [
  {
    id: 'akari-tea',
    name: 'AKARI / NIGHT TEA',
    short: '茶',
    side: -1,
    z: -226,
    color: '#ffd5a4',
    purpose: 'tea',
  },
  {
    id: 'thread-house',
    name: 'THREAD HOUSE / REPAIR',
    short: '修理',
    side: 1,
    z: -226,
    color: '#a6e9ec',
    purpose: 'repair',
  },
  {
    id: 'lantern-kitchen',
    name: 'LANTERN KITCHEN',
    short: '食堂',
    side: -1,
    z: -240,
    color: '#ffb293',
    purpose: 'food',
  },
  {
    id: 'paper-radio',
    name: 'PAPER RADIO / LISTEN',
    short: '声',
    side: 1,
    z: -240,
    color: '#e6bcff',
    purpose: 'meet',
  },
  {
    id: 'night-print',
    name: 'NIGHT PRINT / LETTERS',
    short: '便',
    side: -1,
    z: -254,
    color: '#bce7e0',
    purpose: 'letters',
  },
  {
    id: 'courtyard-repairs',
    name: 'COURTYARD / SMALL REPAIRS',
    short: '工房',
    side: 1,
    z: -254,
    color: '#ffd29b',
    purpose: 'repair',
  },
];

export function createKabukiQuarter({
  world,
  architecture,
  collisionBoxes,
  getChunkRoot,
}) {
  const { center } = KABUKI_QUARTER;
  const root = new THREE.Group();
  root.name = 'kabuki-lantern-court';
  (getChunkRoot?.(center.x, center.z) || world).add(root);
  const detail = new THREE.Group();
  detail.name = 'kabuki-near-street-detail';
  root.add(detail);
  const lods = [];
  const colliders = [];
  const lights = [];
  const resources = new Set();
  const own = (resource) => {
    resources.add(resource);
    return resource;
  };
  const standard = (color, roughness = 0.75, metalness = 0) =>
    own(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  const timber = standard(0x291d28, 0.62);
  const metal = standard(0x172731, 0.38, 0.55);
  const brick = standard(0x263443, 0.84);
  const red = standard(0x77312e, 0.62);
  const foliage = standard(0x294c45, 0.88);
  const paper = own(
    new THREE.MeshStandardMaterial({
      color: 0xd64b32,
      emissive: 0xff2818,
      emissiveIntensity: 0.75,
      roughness: 0.45,
    })
  );
  const stone = standard(0x182a35, 0.24, 0.3);
  const stoneAlternate = standard(0x24313d, 0.28, 0.28);
  const cube = own(new THREE.BoxGeometry(1, 1, 1));
  const cylinder = own(new THREE.CylinderGeometry(0.27, 0.31, 0.66, 8));
  const matrix = new THREE.Matrix4();
  const pose = new THREE.Object3D();
  const staticBatches = new Map();

  function box(parent, material, x, y, z, w, h, d) {
    const key = `${parent.id}:${material.id}`;
    if (!staticBatches.has(key))
      staticBatches.set(key, { parent, material, transforms: [] });
    staticBatches.get(key).transforms.push({ x, y, z, sx: w, sy: h, sz: d });
  }
  function instance(parent, geometry, material, transforms, name) {
    const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
    mesh.name = name;
    transforms.forEach(({ x, y, z, sx = 1, sy = 1, sz = 1, yaw = 0 }, i) => {
      pose.position.set(x, y, z);
      pose.scale.set(sx, sy, sz);
      pose.rotation.set(0, yaw, 0);
      pose.updateMatrix();
      matrix.copy(pose.matrix);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    parent.add(mesh);
    return mesh;
  }
  function collider(
    x,
    z,
    width,
    depth,
    minY,
    maxY,
    label,
    walkableTop = false
  ) {
    const entry = {
      minX: x - width / 2,
      maxX: x + width / 2,
      minZ: z - depth / 2,
      maxZ: z + depth / 2,
      minY,
      maxY,
      label,
      walkableTop,
      isKabukiQuarter: true,
      ...(walkableTop ? { roofY: maxY } : {}),
    };
    collisionBoxes.push(entry);
    colliders.push(entry);
    return entry;
  }
  function landmark(id, x, z, yaw = 0, scale = 1) {
    const group = new THREE.Group();
    group.name = `lantern-court-${id}`;
    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    group.scale.setScalar(scale);
    const levels = [0, 1, 2].map((lod) => {
      const mesh = architecture.instantiateLandmark(id, lod);
      mesh.visible = lod === 1;
      group.add(mesh);
      return mesh;
    });
    root.add(group);
    lods.push({ x, z, levels, current: 1 });
    return group;
  }
  function cable(points) {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
    );
    const geometry = own(new THREE.TubeGeometry(curve, 12, 0.035, 4, false));
    detail.add(new THREE.Mesh(geometry, metal));
  }
  function sign(text, glyph, color, x, y, z, yaw, width = 3.7) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 192;
    const context = canvas.getContext('2d');
    context.fillStyle = '#15202a';
    context.fillRect(0, 0, 512, 192);
    context.strokeStyle = color;
    context.lineWidth = 5;
    context.strokeRect(8, 8, 496, 176);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = color;
    context.font = 'bold 78px sans-serif';
    context.fillText(glyph, 256, 76);
    context.font = 'bold 22px monospace';
    context.fillText(text, 256, 148, 475);
    const texture = own(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = own(
      new THREE.MeshBasicMaterial({ map: texture, side: THREE.FrontSide })
    );
    const geometry = own(new THREE.PlaneGeometry(width, (width * 192) / 512));
    const mesh = new THREE.Mesh(geometry, material);
    addBlankSignBack(mesh);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    detail.add(mesh);
  }

  // A damp stone spine, drainage rills, and two tile batches. These materials
  // use inexpensive roughness/metalness highlights, not planar reflections.
  box(root, stone, -264, 0.13, -248, 18.2, 0.04, 76);
  const tiles = [[], []];
  for (let row = 0; row < 32; row++)
    for (let col = 0; col < 7; col++) {
      tiles[(row + col) % 2].push({
        x: -270 + col * 2,
        y: 0.16,
        z: -214 - row * 2,
        sx: 1.95,
        sy: 0.025,
        sz: 1.94,
      });
    }
  instance(root, cube, stone, tiles[0], 'wet-pavers-a');
  instance(root, cube, stoneAlternate, tiles[1], 'wet-pavers-b');
  for (const side of [-1, 1])
    box(root, metal, -264 + side * 6.9, 0.18, -246, 0.24, 0.04, 67);
  const puddleGeometry = own(new THREE.CircleGeometry(1, 9));
  puddleGeometry.rotateX(-Math.PI / 2);
  const puddleMaterial = own(
    new THREE.MeshStandardMaterial({
      color: 0x112837,
      roughness: 0.11,
      metalness: 0.62,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
    })
  );
  instance(
    detail,
    puddleGeometry,
    puddleMaterial,
    Array.from({ length: 17 }, (_, i) => ({
      x: -264 + Math.sin(i * 2.32) * 4.8,
      y: 0.179,
      z: -216 - i * 3.45,
      sx: 0.5 + (i % 3) * 0.42,
      sy: 1,
      sz: 0.26 + (i % 4) * 0.13,
      yaw: i * 1.17,
    })),
    'instanced-rain-puddles'
  );

  landmark('pavilion', -264, -285);
  collider(-264, -285, 8.8, 7.8, 0, 1.78, 'Lantern Court platform', true).step =
    true;
  for (let step = 0; step < 10; step++) {
    collider(
      -264,
      -285 + 6.95 - step * 0.31,
      4.2,
      0.32,
      0,
      (step + 1) * 0.17,
      `Pavilion step ${step + 1}`,
      true
    ).step = true;
  }
  for (const x of [-267.6, -260.4])
    for (const z of [-281.8, -285, -288.2]) {
      collider(x, z, 0.36, 0.36, 1.78, 5.35, 'Pavilion timber post');
    }
  collider(-264, -288.35, 7.2, 0.18, 1.78, 4.9, 'Pavilion rear screen');
  // Hipped roofs are solid overhead, but not flat landing platforms. Their
  // steep visual slopes cannot safely be represented as a walkable AABB top.
  collider(-264, -285, 10.4, 9.5, 5.3, 8.12, 'Pavilion tiled roof');
  landmark('gate', -264, -215);
  for (const x of [-268.1, -259.9])
    collider(x, -215, 0.42, 0.5, 0, 4.7, 'Lantern gate post');
  collider(-264, -215, 10.4, 3.2, 4.34, 5.87, 'Lantern gate roof');
  collider(-264, -215, 8.8, 0.24, 3.7, 3.9, 'Lantern gate lower beam');

  const shops = SHOPS.map((shop) => {
    const x = -264 + shop.side * 10;
    const yaw = (-shop.side * Math.PI) / 2;
    landmark('machiya', x, shop.z, yaw);
    collider(x, shop.z, 6.8, 7.7, 0, 5.2, shop.name);
    collider(x, shop.z, 6.95, 8.25, 5.2, 7.22, `${shop.name} tiled roof`);
    const frontX = x - shop.side * 3.66;
    sign(shop.name, shop.short, shop.color, frontX, 3.8, shop.z, yaw, 3.3);
    // Cloth noren strips over the service counter are closed after the shift.
    for (let strip = 0; strip < 4; strip++) {
      box(
        detail,
        shop.side < 0 ? red : timber,
        frontX - shop.side * 0.05,
        2.75,
        shop.z - 1.1 + strip * 0.73,
        0.045,
        0.65,
        0.66
      );
    }
    return {
      ...shop,
      x,
      entrance: { x: -264 + shop.side * 4.5, y: 0, z: shop.z },
    };
  });

  // Backing walls make this a narrow inhabited lane, with the district towers
  // still visible above the low roof line. Side passages remain 3 m wide.
  for (const side of [-1, 1]) {
    const wallX = -264 + side * 18;
    for (const [start, end] of COURT_WALL_SEGMENTS) {
      const z = (start + end) / 2,
        depth = end - start;
      box(root, brick, wallX, 5.6, z, 1.2, 11.2, depth);
      collider(
        wallX,
        z,
        1.2,
        depth,
        0,
        11.2,
        'Lantern Court boundary wall',
        true
      );
    }
    for (const z of COURT_PASSAGES) {
      box(root, brick, wallX, 7.3, z, 1.2, 7.8, 3.8);
      collider(wallX, z, 1.2, 3.8, 3.4, 11.2, 'Market passage lintel', true);
    }
    box(root, timber, wallX, 11.3, -241, 2, 0.3, 55);
    // A stair-free service lane behind each row connects both ends of the court.
    for (const z of [-221, -234, -248, -261]) {
      box(detail, metal, wallX - side * 0.7, 7.8, z, 0.12, 2, 3.4);
      box(detail, paper, wallX - side * 0.78, 7.8, z, 0.06, 1.7, 3.05);
    }
  }

  const lanterns = [],
    lanternCaps = [],
    lanternRibs = [],
    planters = [],
    plants = [],
    benches = [];
  for (const z of [-228, -242, -256, -270]) {
    cable([
      [-273, 6.5, z],
      [-264, 5.65, z + 0.2],
      [-255, 6.5, z],
    ]);
    for (const x of [-269, -264, -259]) {
      const y = 5.8 + Math.abs(x + 264) * 0.035;
      lanterns.push({ x, y: y - 0.48, z, sx: 0.82, sy: 0.9, sz: 0.82 });
      lanternCaps.push({ x, y: y - 0.16, z });
      lanternCaps.push({ x, y: y - 0.8, z });
      for (const offset of [-0.2, -0.1, 0, 0.1, 0.2]) {
        const radius = 0.2378 - offset * 0.0552 + 0.004;
        lanternRibs.push({
          x,
          y: y - 0.48 + offset,
          z,
          sx: radius,
          sz: radius,
        });
      }
    }
  }
  for (const side of [-1, 1]) {
    cable([
      [-264 + side * 9, 9.8, -216],
      [-264 + side * 8.4, 8.7, -244],
      [-264 + side * 9.5, 9.5, -275],
    ]);
    for (const z of [-219, -233, -247, -261]) {
      const x = -264 + side * 6.1;
      planters.push({ x, y: 0.43, z, sx: 0.65, sy: 0.55, sz: 0.8 });
      plants.push({ x, y: 0.89, z, sx: 0.78, sy: 0.55, sz: 0.78 });
      collider(x, z, 0.7, 0.85, 0, 1.15, 'Courtyard planter');
    }
    const x = -264 + side * 5.4;
    benches.push({ x, y: 0.62, z: -272.5, sx: 0.65, sy: 0.25, sz: 2.8 });
    benches.push({ x, y: 0.32, z: -273.5, sx: 0.45, sy: 0.5, sz: 0.35 });
    benches.push({ x, y: 0.32, z: -271.5, sx: 0.45, sy: 0.5, sz: 0.35 });
    collider(x, -272.5, 0.7, 2.8, 0, 0.75, 'Courtyard bench', true);
  }
  instance(detail, cylinder, paper, lanterns, 'instanced-paper-lanterns');
  instance(
    detail,
    own(new THREE.CylinderGeometry(0.265, 0.265, 0.055, 10)),
    timber,
    lanternCaps,
    'instanced-lantern-caps'
  );
  instance(
    detail,
    own(new THREE.CylinderGeometry(1, 1, 0.014, 8)),
    red,
    lanternRibs,
    'instanced-paper-ribs'
  );
  instance(detail, cube, red, planters, 'instanced-terracotta-pots');
  instance(
    detail,
    own(new THREE.IcosahedronGeometry(0.6, 0)),
    foliage,
    plants,
    'instanced-courtyard-plants'
  );
  instance(detail, cube, timber, benches, 'instanced-courtyard-benches');
  sign('LANTERN COURT / KABUKI', '灯', '#ffc0a1', -264, 4.4, -213.35, 0, 4.8);

  // Three local lights at most, no shadows and no per-lantern lights. Far chunks
  // use emissive surfaces alone; the detail budget can disable lights entirely.
  for (const [x, y, z, color, intensity, radius] of [
    [-264, 4.5, -279, 0xff8057, 42, 19],
    [-264, 4.8, -240, 0xffa165, 28, 17],
    [-271, 6, -271, 0x5c9fff, 50, 26],
  ]) {
    const light = new THREE.PointLight(color, intensity, radius, 2);
    light.position.set(x, y, z);
    light.castShadow = false;
    root.add(light);
    lights.push(light);
  }
  // Static woodwork, noren, walls, and window frames share material batches instead
  // of one draw call per plank. Their collision proxies remain individual.
  for (const { parent, material, transforms } of staticBatches.values()) {
    instance(parent, cube, material, transforms, 'kabuki-static-fixtures');
  }
  const pedestrianRoutes = [
    {
      id: 'kabuki-lantern-court',
      name: 'Lantern Court shops',
      loop: true,
      varied: true,
      waypoints: [
        { x: -267, z: -214, purpose: 'arrive', dwell: 0 },
        { x: -267, z: -226, purpose: 'tea', dwell: 6 },
        { x: -267, z: -240, purpose: 'food', dwell: 8 },
        { x: -267, z: -264, purpose: 'courtyard', dwell: 4 },
        { x: -261, z: -264, purpose: 'meet', dwell: 7 },
        { x: -261, z: -240, purpose: 'listen', dwell: 6 },
        { x: -261, z: -226, purpose: 'repair', dwell: 8 },
        { x: -261, z: -214, purpose: 'depart', dwell: 0 },
      ],
    },
  ];
  let activeLOD = 1;
  return {
    ...KABUKI_QUARTER,
    root,
    shops,
    colliders,
    pedestrianRoutes,
    landmarks: [
      {
        id: 'lantern-court',
        name: 'Lantern Court Pavilion',
        x: -264,
        y: 1.78,
        z: -285,
      },
    ],
    paths: [
      {
        id: 'lantern-spine',
        width: 7.2,
        points: [
          { x: -264, z: -211 },
          { x: -264, z: -277 },
        ],
      },
      {
        id: 'pavilion-steps',
        width: 4.2,
        points: [
          { x: -264, z: -277 },
          { x: -264, z: -282 },
        ],
      },
    ],
    fixtures: () => ({
      ...KABUKI_QUARTER,
      shops,
      pedestrianRoutes,
      stairCount: 10,
      stairRise: 0.17,
      porchFloor: 1.78,
      approach: { x: -264, z: -276 },
      porch: { x: -264, z: -283 },
      serviceJunction: { x: -264, z: -269 },
      serviceLanes: [
        { x: -279, fromZ: -214, toZ: -269 },
        { x: -249, fromZ: -214, toZ: -269 },
      ],
    }),
    update(player, quality = 'BALANCED') {
      const distance = Math.hypot(player.x + 264, player.z + 264);
      const near = quality === 'PERFORMANCE' ? 60 : 105;
      activeLOD = distance < near ? 0 : distance < 210 ? 1 : 2;
      for (const asset of lods)
        if (asset.current !== activeLOD) {
          asset.levels[asset.current].visible = false;
          asset.levels[activeLOD].visible = true;
          asset.current = activeLOD;
        }
      detail.visible = distance < (quality === 'PERFORMANCE' ? 95 : 175);
      for (const light of lights)
        light.visible = quality !== 'PERFORMANCE' && distance < 100;
    },
    diagnostics: () => ({
      name: KABUKI_QUARTER.name,
      buildings: lods.length,
      shops: shops.length,
      steps: 10,
      localLights: lights.filter((light) => light.visible).length,
      lod: activeLOD,
      colliders: colliders.length,
      pedestrianRoutes: pedestrianRoutes.length,
      staticFixtureBatches: staticBatches.size,
    }),
    dispose() {
      root.removeFromParent();
      for (const resource of resources) resource.dispose();
      root.traverse((object) => {
        if (object.isInstancedMesh) object.dispose();
      });
    },
  };
}
