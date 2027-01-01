import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createKabukiSceneKit } from './kabuki-scene-kit.js';
import {
  TATTOO_SHOP,
  GEORGE_ROUTE,
  createGeorgeRoaming,
} from './george-quest.mjs';

export async function loadGeorgeResidents() {
  const loader = new GLTFLoader();
  const [cat, artist] = await Promise.all([
    loader.loadAsync('./assets/models/george.glb'),
    loader.loadAsync('./assets/models/ren-irezumi.glb'),
  ]);
  return { cat: cat.scene, artist: artist.scene };
}

export function createGeorgeWorld({ assets, world, camera, collisionBoxes }) {
  const roaming = createGeorgeRoaming();
  const streetCat = assets.cat.clone(true),
    carriedCat = assets.cat.clone(true),
    homeCat = assets.cat.clone(true);
  streetCat.name = 'George-roaming';
  carriedCat.name = 'George-carried';
  homeCat.name = 'George-at-home';
  const carry = new THREE.Group();
  carry.name = 'George-carry-cradle';
  camera.add(carry);
  carry.add(carriedCat);
  carriedCat.rotation.y = -Math.PI / 2;
  carriedCat.position.set(0.02, -0.04, 0);
  // Keep the same projected size inside the player’s collision capsule.
  // Normal depth testing preserves the cat’s self-occlusion, while the small
  // camera-space rig cannot cross a wall before the courier’s body stops.
  carry.position.set(0, -0.196, -0.23);
  carry.scale.setScalar(0.17);
  carry.visible = false;
  streetCat.visible = false;
  homeCat.visible = false;
  world.add(streetCat);
  const handsMaterial = new THREE.MeshStandardMaterial({
    color: 0xa4765b,
    roughness: 0.88,
  });
  const sleeveMaterial = new THREE.MeshStandardMaterial({
    color: 0x273d47,
    roughness: 0.9,
  });
  const handGeometry = new THREE.SphereGeometry(1, 12, 8);
  for (const side of [-1, 1]) {
    const forearm = new THREE.Mesh(handGeometry, sleeveMaterial);
    forearm.scale.set(0.09, 0.09, 0.28);
    forearm.position.set(side * 0.29, 0.14, 0.06);
    forearm.rotation.y = side * 0.5;
    carry.add(forearm);
    const hand = new THREE.Mesh(handGeometry, handsMaterial);
    hand.scale.set(0.095, 0.045, 0.09);
    hand.position.set(side * 0.24, 0.2, -0.14);
    carry.add(hand);
  }
  for (const root of [streetCat, carry, homeCat])
    root.traverse((n) => {
      n.userData.grappleIgnore = true;
    });
  function rig(model) {
    return {
      head: model.getObjectByName('GeorgeHead'),
      tail: model.getObjectByName('GeorgeTail'),
      legs: ['FL', 'FR', 'HL', 'HR'].map((s) =>
        model.getObjectByName(`GeorgeLeg${s}`)
      ),
    };
  }
  const streetRig = rig(streetCat),
    carryRig = rig(carriedCat),
    homeRig = rig(homeCat);
  function pose(r, elapsed, moving, held = false) {
    r.legs.forEach((leg, i) => {
      leg.rotation.x = held
        ? -0.6
        : moving
          ? Math.sin(elapsed * 13 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.36
          : 0;
    });
    r.tail.rotation.y = Math.sin(elapsed * 1.4) * 0.18;
    r.head.rotation.y = Math.sin(elapsed * 0.7) * 0.12;
    r.head.rotation.x = held ? -0.14 : Math.sin(elapsed * 0.9) * 0.035;
  }
  const blocked = (x, z) =>
    collisionBoxes.some(
      (b) =>
        b.enabled !== false &&
        b.minY < 0.7 &&
        b.maxY > 0.05 &&
        x > b.minX - 0.23 &&
        x < b.maxX + 0.23 &&
        z > b.minZ - 0.23 &&
        z < b.maxZ + 0.23
    );
  function update(dt, elapsed, quest, player, interior, dead = false) {
    roaming.step(
      dt,
      player,
      quest.status === 'wandering' && !interior && !dead,
      blocked
    );
    const s = roaming.state;
    streetCat.visible =
      quest.status === 'wandering' &&
      !interior &&
      Math.hypot(player.x - s.x, player.z - s.z) < 160;
    carry.visible = quest.status === 'carrying' && !dead;
    homeCat.visible = quest.status === 'home' && interior === 'tattoo';
    streetCat.position.set(s.x, 0.035, s.z);
    streetCat.rotation.y = s.yaw;
    if (streetCat.visible) pose(streetRig, elapsed, s.moving);
    if (carry.visible) {
      pose(carryRig, elapsed, false, true);
      carry.position.y = -0.196 + Math.sin(elapsed * 1.6) * 0.0016;
    }
    if (homeCat.visible) pose(homeRig, elapsed, false);
  }
  const room = createTattooStudio(assets.artist.clone(true), homeCat);
  function dispose() {
    const geos = new Set(),
      mats = new Set(),
      textures = new Set();
    for (const root of [streetCat, carry, room.root])
      root.traverse((n) => {
        if (n.geometry) geos.add(n.geometry);
        for (const m of Array.isArray(n.material)
          ? n.material
          : n.material
            ? [n.material]
            : []) {
          mats.add(m);
          if (m.map) textures.add(m.map);
        }
      });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  }
  return {
    room,
    roaming,
    update,
    dispose,
    hideCarry: () => {
      carry.visible = false;
    },
    diagnostics: () => ({
      ...roaming.state,
      streetVisible: streetCat.visible,
      carriedVisible: carry.visible,
      homeVisible: homeCat.visible,
      shop: TATTOO_SHOP,
      nonCombat: true,
    }),
    fixtures: () => ({
      shop: TATTOO_SHOP,
      route: GEORGE_ROUTE,
      owner: { x: 0, z: 4 },
      bed: { x: 4.8, z: 3 },
    }),
  };
}

function createTattooStudio(artist, homeCat) {
  const root = new THREE.Group();
  root.name = 'Kage-Irezumi-studio';
  root.visible = false;
  const kit = createKabukiSceneKit(root),
    { materials: m, box, drum, sign } = kit;
  const colliders = [];
  function solid(mat, x, y, z, w, h, d, label) {
    box(root, mat, x, y, z, w, h, d);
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
  box(root, m.wood, 0, -0.15, 5, 14, 0.3, 26);
  // Narrow wood floorboards and vermilion lower wall panels.
  for (let x = -6.8; x < 7; x += 0.62)
    box(root, m.ink, x, 0.005, 5, 0.025, 0.012, 26);
  solid(m.plaster, -7, 2.7, 5, 0.35, 5.4, 26, 'Studio west wall');
  solid(m.plaster, 7, 2.7, 5, 0.35, 5.4, 26, 'Studio east wall');
  solid(m.plaster, 0, 2.7, -8, 14, 5.4, 0.35, 'Studio back wall');
  for (const x of [-4.7, 4.7])
    solid(m.ink, x, 2.7, 18, 4.6, 5.4, 0.35, 'Studio entrance');
  box(root, m.ink, 0, 5.45, 5, 14, 0.2, 26);
  for (const x of [-6.8, 6.8]) {
    box(root, m.red, x, 0.65, 5, 0.08, 1.3, 26);
    for (let z = -7; z < 18; z += 2.2)
      box(root, m.wood, x, 2.6, z, 0.15, 5.2, 0.14);
  }
  // The front room is an unblocked walk from the threshold to Ren.
  solid(m.wood, -4.5, 0.55, 10, 3.5, 1.1, 2, 'Reception desk');
  box(root, m.cream, -4.5, 1.15, 10, 3.7, 0.14, 2.15);
  box(root, m.ink, -4.6, 1.38, 10, 0.8, 0.4, 0.08);
  solid(m.cloth, 4.7, 0.4, 11, 2.8, 0.8, 1.4, 'Waiting bench');
  box(root, m.red, 4.7, 0.9, 11.6, 2.8, 0.8, 0.15);
  for (let i = 0; i < 4; i++)
    box(
      root,
      i % 2 ? m.cream : m.ink,
      4.1 + i * 0.3,
      0.83,
      11,
      0.25,
      0.04,
      0.5
    );
  // Two upholstered tattoo chairs, trays, rolling stools and articulated lamps.
  for (const x of [-3.5, 3.5]) {
    solid(m.metal, x, 0.45, -1, 1.25, 0.9, 2.8, 'Tattoo chair');
    box(root, m.cloth, x, 1, -1, 1.1, 0.2, 1.4);
    box(root, m.cloth, x, 1.48, -1.82, 1.1, 0.98, 0.25);
    box(root, m.cloth, x, 0.75, 0.2, 1, 0.17, 0.9);
    for (const side of [-1, 1])
      box(root, m.wood, x + side * 0.7, 1.08, -1, 0.22, 0.15, 1.1);
    drum(root, m.metal, x + 1.25, 0.24, -2.5, 0.65, 0.45);
    drum(root, m.red, x + 1.25, 0.52, -2.5, 0.72, 0.14);
    box(root, m.metal, x - 1.2, 0.7, -2.3, 0.1, 1.4, 0.1);
    box(root, m.metal, x - 0.85, 1.4, -2.3, 0.8, 0.08, 0.6);
    box(root, m.metal, x, 2.75, -2.6, 0.08, 1.3, 0.08);
    box(root, m.metal, x, 3.35, -1.9, 0.08, 0.08, 1.5);
    drum(root, m.cream, x, 3.28, -1.15, 0.7, 0.13);
    drum(root, m.paper, x, 3.2, -1.15, 0.6, 0.04);
  }
  solid(m.ink, 0, 0.55, -6.8, 11, 1.1, 1.5, 'Wash station and ink cabinet');
  box(root, m.cream, 0, 1.15, -6.8, 11.2, 0.1, 1.6);
  drum(root, m.metal, 3.3, 1.25, -6.8, 1.1, 0.18, 0.7);
  box(root, m.metal, 3.3, 1.5, -7.15, 0.08, 0.5, 0.08);
  box(root, m.metal, 3.3, 1.72, -6.95, 0.08, 0.08, 0.45);
  for (let i = 0; i < 20; i++) {
    const x = -4.7 + i * 0.3;
    drum(
      root,
      [m.ink, m.red, m.green, m.cyan][i % 4],
      x,
      1.32,
      -6.8,
      0.15,
      0.28
    );
    drum(root, m.metal, x, 1.49, -6.8, 0.12, 0.06);
  }
  // One shared, original ink study, printed on three physical flash sheets.
  const paper = document.createElement('canvas');
  paper.width = 512;
  paper.height = 512;
  const ink = paper.getContext('2d');
  ink.fillStyle = '#d7c7a6';
  ink.fillRect(0, 0, 512, 512);
  ink.strokeStyle = '#3c4d50';
  ink.lineWidth = 5;
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 5; col++) {
      ink.beginPath();
      ink.arc(
        col * 130 - 20 + (row % 2) * 55,
        395 + row * 35,
        85,
        Math.PI,
        Math.PI * 2
      );
      ink.stroke();
      ink.beginPath();
      ink.arc(
        col * 130 - 20 + (row % 2) * 55,
        395 + row * 35,
        66,
        Math.PI,
        Math.PI * 2
      );
      ink.stroke();
    }
  ink.save();
  ink.translate(260, 220);
  ink.rotate(-0.4);
  ink.fillStyle = '#9d4c3c';
  ink.strokeStyle = '#283d42';
  ink.lineWidth = 6;
  ink.beginPath();
  ink.moveTo(0, -130);
  ink.bezierCurveTo(90, -95, 72, 70, 0, 133);
  ink.bezierCurveTo(-73, 66, -64, -80, 0, -130);
  ink.fill();
  ink.stroke();
  ink.beginPath();
  ink.moveTo(0, 125);
  ink.lineTo(-58, 184);
  ink.quadraticCurveTo(5, 160, 54, 185);
  ink.closePath();
  ink.fill();
  ink.stroke();
  for (const side of [-1, 1]) {
    ink.beginPath();
    ink.moveTo(side * 48, -20);
    ink.quadraticCurveTo(side * 110, 32, side * 85, 65);
    ink.lineTo(side * 37, 38);
    ink.fill();
    ink.stroke();
  }
  ink.lineWidth = 2.5;
  for (let row = 0; row < 6; row++)
    for (let col = 0; col < 3; col++) {
      ink.beginPath();
      ink.arc(
        -29 + col * 28 + (row % 2 ? 7 : 0),
        -45 + row * 23,
        16,
        0,
        Math.PI
      );
      ink.stroke();
    }
  ink.fillStyle = '#e2cd9a';
  for (const x of [-23, 23]) {
    ink.beginPath();
    ink.arc(x, -83, 9, 0, Math.PI * 2);
    ink.fill();
    ink.fillStyle = '#253b40';
    ink.beginPath();
    ink.arc(x, -83, 4, 0, Math.PI * 2);
    ink.fill();
    ink.fillStyle = '#e2cd9a';
  }
  ink.restore();
  ink.fillStyle = '#884634';
  ink.fillRect(416, 35, 44, 65);
  ink.fillStyle = '#e0c8a2';
  ink.font = '24px serif';
  ink.fillText('影', 425, 63);
  const texture = new THREE.CanvasTexture(paper);
  texture.colorSpace = THREE.SRGBColorSpace;
  const flashMat = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.95,
  });
  const flashGeo = new THREE.PlaneGeometry(2.6, 2.3);
  for (const x of [-4.8, 0, 4.8]) {
    box(root, m.wood, x, 3.15, -7.7, 2.8, 2.5, 0.15);
    const sheet = new THREE.Mesh(flashGeo, flashMat);
    sheet.name = 'original-koi-flash';
    sheet.position.set(x, 3.15, -7.6);
    root.add(sheet);
  }
  sign(
    root,
    'KAGE IREZUMI',
    'REN · PRIVATE STUDIO',
    '影',
    '#dbb88d',
    0,
    4.65,
    -7.68,
    6,
    1.1
  );
  sign(
    root,
    'GEORGE’S NIGHT OUT',
    '$1,000 · ASK REN',
    '猫',
    '#dfcda9',
    -6.77,
    2.7,
    11,
    2,
    2,
    Math.PI / 2
  );
  sign(
    root,
    'EXIT / RAIN ALLEY',
    'COME BACK ANY TIME',
    '↗',
    '#a9c3bd',
    0,
    3.8,
    17.75,
    3,
    1,
    Math.PI
  );
  // Cat bed and bowls are permanent parts of the studio, before and after rescue.
  drum(root, m.red, 4.8, 0.12, 3, 1.65, 0.24, 1.25);
  drum(root, m.cream, 4.8, 0.25, 3, 1.35, 0.1, 1);
  for (const z of [4.5, 5.1]) {
    drum(root, m.metal, 5.3, 0.1, z, 0.42, 0.18);
    drum(root, z < 5 ? m.cyan : m.wood, 5.3, 0.19, z, 0.32, 0.025);
  }
  homeCat.position.set(4.8, 0.3, 3);
  homeCat.rotation.y = -0.7;
  root.add(homeCat);
  artist.position.set(0, 0, 4);
  root.add(artist);
  colliders.push({
    minX: -0.32,
    maxX: 0.32,
    minZ: 3.7,
    maxZ: 4.3,
    minY: 0,
    maxY: 1.85,
    label: 'Ren',
  });
  const artistHead = artist.getObjectByName('RenHead');
  // A single interior light; no new exterior sources or shadow maps.
  const light = new THREE.PointLight(0xffd4ad, 34, 26, 2);
  light.position.set(0, 4, 4);
  root.add(light);
  box(root, m.paper, 0, 5.16, 4, 6, 0.08, 0.2);
  const stats = kit.finish();
  const targets = [
    {
      kind: 'george-owner',
      label: 'TALK TO REN / KAGE IREZUMI',
      position: new THREE.Vector3(0, 1, 5.5),
      radius: 1.8,
    },
    {
      kind: 'exit',
      label: 'RETURN TO RAIN ALLEY',
      position: new THREE.Vector3(0, 1, 16.5),
      radius: 2.7,
    },
  ];
  function drawMap(ctx, w, h, player, yaw, route) {
    const scale = Math.min(w / 18, h / 30),
      cx = w / 2,
      cz = h / 2 - 5 * scale;
    const x = (v) => cx + v * scale,
      z = (v) => cz + v * scale;
    ctx.fillStyle = '#101c20';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b9b5a2';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('KAGE IREZUMI', 10, 18);
    ctx.strokeStyle = '#867766';
    ctx.strokeRect(x(-7), z(-8), 14 * scale, 26 * scale);
    ctx.fillStyle = '#394549';
    for (const b of colliders)
      ctx.fillRect(
        x(b.minX),
        z(b.minZ),
        (b.maxX - b.minX) * scale,
        (b.maxZ - b.minZ) * scale
      );
    if (route?.segments?.length) {
      ctx.strokeStyle = '#efbd77';
      ctx.lineWidth = 2;
      ctx.beginPath();
      route.segments.forEach((p, i) => {
        if (!i) ctx.moveTo(x(p.from.x), z(p.from.z));
        ctx.lineTo(x(p.to.x), z(p.to.z));
      });
      ctx.stroke();
    }
    ctx.fillStyle = '#efbd77';
    ctx.fillRect(x(0) - 3, z(4) - 3, 6, 6);
    ctx.font = '9px monospace';
    ctx.fillText('REN', x(0.8), z(4));
    ctx.fillStyle = '#b8d9db';
    ctx.fillText('EXIT', x(-1), z(17));
    ctx.fillStyle = '#74f0dd';
    ctx.beginPath();
    ctx.arc(x(player.x), z(player.z), 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return {
    root,
    targets,
    colliders,
    drawMap,
    update(elapsed) {
      artistHead.rotation.y = Math.sin(elapsed * 0.55) * 0.08;
    },
    diagnostics: () => ({ type: 'tattoo', owner: 'Ren', models: 2, ...stats }),
    fixtures: () => ({
      type: 'tattoo',
      walk: [
        { x: 0, z: 14 },
        { x: 0, z: 6 },
      ],
      owner: { x: 0, z: 4 },
    }),
  };
}
