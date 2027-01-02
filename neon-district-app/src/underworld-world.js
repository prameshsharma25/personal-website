import * as THREE from 'three/webgpu';
import { createKabukiSceneKit } from './kabuki-scene-kit.js';
import { createCharacterBatch } from './npc-characters.js';
import { characterDesign } from './npc-design.mjs';
import { BLADES } from './underworld.mjs';
import {
  UNDERWORLD_FLOOR,
  UNDERWORLD_SPACES,
  UNDERWORLD_CONTACTS,
  UNDERWORLD_POINTS,
  buildUnderworldShell,
  underworldZone,
} from './underworld-plan.mjs';

export function createUnderworld() {
  const root = new THREE.Group();
  root.name = 'underworld-three-neighborhoods';
  root.position.y = UNDERWORLD_FLOOR;
  root.visible = false;
  const { materials: m, box, drum, sign, finish } = createKabukiSceneKit(root);
  m.plaster.color.setHex(0x586361);
  m.wood.color.setHex(0x38282a);
  m.cloth.color.setHex(0x614344);
  m.ink.color.setHex(0x263639);
  m.tile.color.setHex(0x3e4c4b);
  root.add(new THREE.HemisphereLight(0xd1c7b1, 0x455b63, 1.35));
  m.red.color.setHex(0x733b3e);
  const colliders = [],
    people = [],
    lights = [],
    shell = buildUnderworldShell();
  const b = (material, x, y, z, w, h, d, yaw = 0) =>
    box(root, material, x, y, z, w, h, d, yaw);
  const cylinder = (material, x, y, z, w, h, d = w) =>
    drum(root, material, x, y, z, w, h, d);
  function solid(material, x, y, z, w, h, d, label) {
    b(material, x, y, z, w, h, d);
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      minY: UNDERWORLD_FLOOR + y - h / 2,
      maxY: UNDERWORLD_FLOOR + y + h / 2,
      label,
    });
  }
  function placard(
    title,
    sub,
    x,
    y,
    z,
    w = 5,
    h = 1.4,
    yaw = 0,
    color = '#d9ad80',
    glyph = ''
  ) {
    sign(root, title, sub, glyph, color, x, y, z, w, h, yaw);
  }
  for (const f of shell.floors) {
    b(m.tile, f.x, -0.12, f.z, f.w, 0.24, f.d);
    b(m.ink, f.x, 5.8, f.z, f.w, 0.25, f.d);
  }
  for (const wall of shell.walls) {
    solid(
      m.plaster,
      wall.x,
      2.9,
      wall.z,
      wall.w,
      5.8,
      wall.d,
      'Underground outer wall'
    );
    b(m.wood, wall.x, 0.48, wall.z, wall.w + 0.03, 0.75, wall.d + 0.03);
    b(m.metal, wall.x, 5.25, wall.z, wall.w + 0.07, 0.18, wall.d + 0.07);
  }
  // Exposed water mains, bolted ribs, patchwork decking and district-colored wayfinding.
  for (let n = -78; n <= 78; n += 12) {
    for (const axis of [0, 1]) {
      const x = axis ? 0 : n,
        z = axis ? n : 0;
      b(m.metal, x, 5.1, z, axis ? 15.7 : 0.28, 0.36, axis ? 0.28 : 15.7);
      b(m.paper, x, 0.015, z, axis ? 0.12 : 1.1, 0.025, axis ? 1.1 : 0.12);
      for (const side of [-1, 1]) {
        const px = x + (axis ? side * 6.7 : 0),
          pz = z + (axis ? 0 : side * 6.7);
        b(m.red, px, 4.8, pz, axis ? 0.34 : 11.6, 0.35, axis ? 11.6 : 0.34);
        b(m.metal, px, 4.78, pz, axis ? 0.5 : 0.22, 0.55, axis ? 0.22 : 0.5);
      }
    }
  }
  for (const [x, z, yaw, district] of [
    [0, 86, Math.PI, 'LOWER GRID'],
    [-86, 0, Math.PI / 2, 'KABUKI WARD'],
    [86, 0, -Math.PI / 2, 'NEON MILE'],
    [0, -86, 0, 'FEDERAL DISTRICT'],
  ]) {
    // Mount wayfinding beside the ladder, clear of the rungs and climbing lane.
    placard(
      district,
      'E / STREET ACCESS',
      x + Math.cos(yaw) * 4 + Math.sin(yaw) * 0.3,
      3.3,
      z - Math.sin(yaw) * 4 + Math.cos(yaw) * 0.3,
      5.5,
      1.8,
      yaw,
      '#b8a4e8',
      '↑'
    );
    for (let i = 0; i < 9; i++)
      b(m.metal, x, 0.5 + i * 0.48, z, 2, 0.09, 0.17, yaw);
  }
  placard(
    'LOW SIGNAL →',
    'BAR · ROOK · BUNKS',
    6.8,
    3.3,
    22,
    7,
    1.8,
    -Math.PI / 2,
    '#e2aa8e',
    '04'
  );
  placard(
    '← DRAINAGE SIX',
    'CLINIC · VALE · SHELTER',
    -6.8,
    3.3,
    -21,
    7,
    1.8,
    Math.PI / 2,
    '#b0d8c0',
    '06'
  );
  placard(
    'DEADBOLT →',
    'BLADES · SALVAGE · PICKUPS',
    6.8,
    3.3,
    -47,
    7,
    1.8,
    -Math.PI / 2,
    '#e5c27f',
    '09'
  );
  placard(
    'THE CITY ENDS ABOVE',
    'KEEP YOUR WORD. KEEP YOUR BLADE DOWN.',
    0,
    4.1,
    8,
    11,
    1.8,
    Math.PI,
    '#c7b4a1'
  );
  function shelf(x, z, w = 5) {
    solid(m.metal, x, 1.35, z, w, 2.7, 1, 'Stock shelf');
    for (let level = 0; level < 3; level++)
      for (let i = 0; i < 5; i++)
        b(
          i % 3 ? m.wood : m.green,
          x - w * 0.4 + i * w * 0.2,
          0.4 + level * 0.75,
          z + 0.55,
          w * 0.16,
          0.42,
          0.55
        );
    for (const y of [0.12, 0.9, 1.66, 2.5])
      b(m.cream, x, y, z + 0.6, w, 0.08, 0.1);
  }
  function table(x, z, w = 3, d = 2) {
    solid(m.wood, x, 0.4, z, w, 0.8, d, 'Table');
    b(m.stone, x, 0.84, z, w + 0.12, 0.12, d + 0.12);
  }
  function seat(x, z, yaw = 0) {
    solid(m.cloth, x, 0.35, z, 1.5, 0.7, 1.3, 'Seat');
    b(
      m.cloth,
      x + Math.sin(yaw) * 0.62,
      1,
      z + Math.cos(yaw) * 0.62,
      1.5,
      1.25,
      0.22,
      yaw
    );
  }
  function bunk(x, z) {
    solid(m.wood, x, 0.4, z, 2.9, 0.8, 5.4, 'Bunk');
    for (const y of [0.84, 2.6]) {
      b(m.cloth, x, y, z, 2.8, 0.24, 5.3);
      b(m.cream, x, y + 0.17, z - 1.8, 2.3, 0.18, 0.9);
      b(m.red, x, y + 0.16, z + 0.8, 2.7, 0.09, 2.7);
    }
    for (const sx of [-1.5, 1.5])
      for (const sz of [-2.7, 2.7])
        b(m.metal, x + sx, 1.8, z + sz, 0.12, 3.6, 0.12);
  }
  function cups(x, z, y = 1.05) {
    for (let i = 0; i < 3; i++)
      cylinder(i === 0 ? m.cyan : m.cream, x + i * 0.45, y, z, 0.18, 0.32);
  }
  function person(
    id,
    x,
    z,
    outfit = 'techwear',
    yaw = 0,
    seated = false,
    walk = null,
    portrait
  ) {
    const design = characterDesign({
      id: `underworld-${id}`,
      seed: 214,
      district: 'lower',
      uniform: outfit === 'coat' ? 'raincoat' : outfit,
      portrait,
    });
    people.push({
      id,
      design,
      pose: { x, y: seated ? 0.2 : 0, z, yaw, seated },
      walk,
    });
  }
  // LOW SIGNAL: burgundy carpet, a bar built from an old transit carriage,
  // occupied card tables, private office and a curtained sleeping bay.
  b(m.red, 63, 0.012, 33, 49, 0.025, 35);
  for (const x of [34, 88])
    for (let z = 16; z < 54; z += 6) {
      if (x === 34 && z === 34) continue; // Keep the signed entrance and walking aisle open.
      b(m.wood, x, 2.7, z, 0.5, 5.4, 0.5);
      b(m.paper, x, 4.4, z, 0.22, 0.5, 0.25);
    }
  placard(
    'LOW SIGNAL',
    'NO CAMERAS · NO UNPAID TABS',
    33.35,
    3.8,
    34,
    9,
    2,
    -Math.PI / 2,
    '#e2a58e',
    '04'
  );
  // Twin hangers sit above the panel, behind its printed face.
  for (const z of [30.2, 37.8]) b(m.metal, 33.55, 5.31, z, 0.08, 1.02, 0.08);
  solid(m.wood, 48, 0.58, 46, 17, 1.16, 1.7, 'Bar counter');
  b(m.cream, 48, 1.22, 46, 17.3, 0.12, 1.9);
  shelf(48, 53, 17);
  for (let i = 0; i < 22; i++)
    cylinder(
      i % 3 ? m.green : m.paper,
      40 + i * 0.75,
      2.9,
      52.4,
      0.21,
      0.55 + (i % 3) * 0.16
    );
  for (const x of [42, 47, 52, 56]) {
    seat(x, 43.2, Math.PI);
    cups(x, 46, 1.44);
  }
  placard(
    'TALA’S LAST POUR',
    'BROTH 18₡ · THE WATER IS REAL',
    48,
    4.3,
    53.4,
    13,
    2,
    Math.PI,
    '#d5a78c'
  );
  table(63, 45, 3.6, 2.7);
  seat(60.2, 45, -Math.PI / 2);
  seat(65, 45, Math.PI / 2);
  for (let i = 0; i < 7; i++)
    b(
      i % 2 ? m.cream : m.pink,
      62 + i * 0.35,
      0.92,
      44.5 + (i % 2) * 0.55,
      0.24,
      0.02,
      0.4,
      0.2 * i
    );
  cups(62, 45.8);
  // Office screen leaves a four-metre door in the middle.
  solid(m.wood, 65.5, 2.6, 19, 0.4, 5.2, 12, 'Office screen');
  solid(m.wood, 65.5, 2.6, 32, 0.4, 5.2, 6, 'Office screen');
  b(m.paper, 65.2, 4.6, 27, 0.08, 0.12, 4);
  table(77, 25, 7, 2.5);
  seat(77, 22, Math.PI);
  cups(75, 25);
  b(m.ink, 79, 1.2, 24.5, 1.5, 0.9, 0.12);
  b(m.cyan, 79, 1.2, 24.4, 1.3, 0.7, 0.04);
  // Standoff-mounted panels sit ahead of conduits, vents and wall ribs.
  placard(
    'VESPER ROOK',
    'FAVORS ARE A FORM OF RENT',
    77,
    3.5,
    13.85,
    9,
    2,
    0,
    '#e0c39a'
  );
  for (const x of [71, 84]) {
    b(m.red, x, 2.8, 13.5, 3, 5.3, 0.1);
    cylinder(m.paper, x, 3.2, 14, 0.7, 1.2);
  }
  solid(m.wood, 74, 2.3, 45, 0.35, 4.6, 13, 'Sleeping bay screen');
  bunk(84, 50);
  shelf(87.5, 40, 2);
  b(m.cyan, 87.4, 2.4, 40, 1.4, 0.12, 1.1);
  placard(
    'COURIER LOCKER',
    'OWNED BLADES · E / CHANGE LOADOUT',
    82,
    3.5,
    37,
    9,
    1.5,
    0,
    '#a9d9d4'
  );
  placard(
    'BUNKS / SIGNAL MASK',
    'REST · LET THE WARRANT COOL',
    80,
    3.8,
    54.5,
    9,
    1.5,
    Math.PI,
    '#e3bd9a'
  );
  // DRAINAGE SIX: lived-in bunks, a shared kitchen, debt boss and backstreet clinic.
  b(m.green, -58, 0.012, -34, 49, 0.025, 36);
  placard(
    'DRAINAGE SIX',
    'SHELTER · CLINIC · CREW OFFICE',
    -31,
    3.8,
    -34,
    10,
    2,
    Math.PI / 2,
    '#acd8c9',
    '06'
  );
  for (const x of [-35, -40, -45, -50]) bunk(x, -50);
  for (const x of [-38, -43, -48]) {
    b(m.metal, x, 4.5, -46, 0.1, 0.1, 14);
    b(m.cloth, x, 3.9, -44, 2.5, 1.1, 0.1);
  }
  solid(m.wood, -59, 2.3, -46, 0.4, 4.6, 13, 'Clinic privacy screen');
  table(-73, -49, 7, 2);
  b(m.cream, -73, 0.95, -49, 6.5, 0.15, 1.7);
  shelf(-80, -51, 4);
  cylinder(m.cyan, -78, 1.9, -49, 0.25, 0.6);
  placard(
    'MOSS / PATCH CLINIC',
    'TREATMENT 35₡ · VESTS & REPAIRS',
    -73,
    3.8,
    -53.1,
    13,
    1.7,
    0,
    '#a2dbca',
    '+'
  );
  table(-72, -26, 7, 2.4);
  seat(-72, -23, 0);
  cups(-74, -26);
  placard(
    'IONA VALE',
    'EVERY BED HAS A NAME',
    -72,
    3.7,
    -14.95,
    12,
    1.7,
    Math.PI,
    '#b4d7bd'
  );
  shelf(-81, -35, 3);
  placard(
    'RUNNER LOCKER',
    'SEALED PICKUPS · LEAVE THE NEIGHBORS BE',
    -79.2,
    3.1,
    -35,
    7,
    1.4,
    Math.PI / 2,
    '#d1bc87'
  );
  table(-46, -22, 6, 3);
  seat(-42, -22, -Math.PI / 2);
  seat(-50, -22, Math.PI / 2);
  cups(-47, -22);
  solid(m.metal, -57, 1, -16, 5, 2, 2, 'Kitchen');
  cylinder(m.metal, -57, 2.3, -16, 1.4, 0.5);
  placard(
    'SIXTH SHIFT KITCHEN',
    'FEED YOUR CREW BEFORE YOUR PRIDE',
    -48,
    3.8,
    -14.95,
    12,
    1.7,
    Math.PI,
    '#d4cc9d'
  );
  // DEADBOLT: narrow racks, displayed blades, fenced-off stock and shipping desk.
  b(m.wood, 49, 0.012, -58, 60, 0.025, 38);
  placard(
    'DEADBOLT EXCHANGE',
    'NIX CALDER · CASH, NEVER CREDIT',
    18,
    3.8,
    -58,
    12,
    2,
    -Math.PI / 2,
    '#e4c184',
    '09'
  );
  solid(m.metal, 58, 0.56, -67, 16, 1.12, 1.5, 'Weapon counter');
  b(m.stone, 58, 1.18, -67, 16.2, 0.12, 1.8);
  for (const [i, id] of ['streetsteel', 'redline', 'ghost'].entries()) {
    const x = 52 + i * 5;
    const bladeMat = new THREE.MeshStandardMaterial({
      color: BLADES[id].color,
      metalness: 0.65,
      roughness: 0.3,
    });
    b(m.ink, x, 1.28, -67, 4, 0.14, 1.2);
    b(bladeMat, x, 1.4, -67, 2.5, 0.045, 0.14);
    b(m.wood, x - 1.5, 1.4, -67, 0.5, 0.1, 0.14);
    b(m.paper, x - 1.2, 1.4, -67, 0.08, 0.09, 0.4);
    placard(
      BLADES[id].name.toUpperCase(),
      `${BLADES[id].price}₡ / SPEAK TO NIX`,
      x,
      3.6,
      -71,
      4.6,
      1.4,
      0,
      '#d5c498'
    );
  }
  shelf(58, -77, 18);
  shelf(30, -76, 12);
  table(43, -71, 5, 2);
  b(m.red, 43, 0.98, -71, 1.2, 0.25, 0.9);
  placard(
    'HELD FOR COLLECTION',
    'PAPER LEDGER / CLINIC FILTERS',
    36,
    3.8,
    -77.5,
    17,
    1.6,
    0,
    '#d3c498'
  );
  solid(m.metal, 31, 1.2, -72, 5, 2.4, 2, 'Filter crate');
  for (const x of [23, 38, 50, 64]) {
    shelf(x, -40, 5);
    b(m.red, x, 4.3, -40, 5.5, 0.2, 4);
    placard(
      x === 23
        ? 'SPARE PARTS'
        : x === 38
          ? 'OLD MEMORY'
          : x === 50
            ? 'SECOND SKINS'
            : 'NO RETURNS',
      'RECLAIMED · REPAIRED · UNREGISTERED',
      x,
      3.4,
      -40.5,
      5,
      1.2,
      Math.PI,
      '#c3ad86'
    );
  }
  solid(m.wood, 77, 1.2, -48, 2.8, 2.4, 3, 'Abandoned lockbox');
  placard(
    'LOST PROPERTY',
    'ONE RUNNER’S LOSS',
    77,
    3.2,
    -47.4,
    4,
    1.3,
    Math.PI,
    '#aab7c4'
  );
  // Layer furniture into the waiting spaces, leaving the signed central lanes open.
  for (const x of [44, 54]) {
    table(x, 24, 4, 2);
    cups(x - 1, 24);
    for (const side of [-1, 1]) {
      solid(m.cloth, x, 0.38, 24 + side * 2.6, 5, 0.76, 1.4, 'Lounge sofa');
      b(m.red, x, 1, 24 + side * 3.2, 5, 1.25, 0.24);
      for (const dx of [-2.3, 2.3])
        b(m.wood, x + dx, 0.65, 24 + side * 2.6, 0.25, 1.1, 1.5);
    }
    cylinder(m.paper, x, 3.8, 24, 1.2, 0.4);
    b(m.metal, x, 4.75, 24, 0.05, 1.6, 0.05);
  }
  placard(
    'FAVORS / NOT CHARITY',
    'ASK THE BOSS · LEAVE THE DOOR OPEN',
    51,
    3.2,
    13.85,
    17,
    1.6,
    0,
    '#cb9c89'
  );
  // Small repair islands and hanging cages turn the armory into a working bazaar.
  for (const [x, z] of [
    [33, -54],
    [55, -53],
    [72, -56],
  ]) {
    table(x, z, 4.4, 2.2);
    for (let i = 0; i < 6; i++)
      b(i % 2 ? m.metal : m.cream, x - 1.6 + i * 0.58, 1.06, z, 0.4, 0.3, 0.65);
    for (const side of [-1, 1])
      b(m.metal, x + side * 2.4, 2.2, z, 0.09, 4.4, 0.09);
    b(m.cloth, x, 4.3, z, 5.4, 0.1, 3.3);
    b(m.paper, x, 3.9, z, 2.1, 0.08, 0.18);
    for (let i = 0; i < 6; i++)
      b(m.metal, x - 1.9 + i * 0.76, 3, z - 0.9, 0.035, 1.1, 0.035);
    b(m.metal, x, 2.45, z - 0.9, 4.3, 0.05, 0.05);
  }
  // Shared noticeboard, shoes, laundry and personal partitions in the shelter.
  placard(
    'SIX FAMILIES / ONE HOUSE',
    'NO EVICTIONS WHILE THE NIGHT CREW WORKS',
    -57,
    3.6,
    -14.95,
    9,
    1.9,
    Math.PI,
    '#c1d1b6'
  );
  for (let i = 0; i < 7; i++) {
    b(i % 2 ? m.cream : m.red, -53 + i * 0.8, 2.5, -14.25, 0.6, 0.8, 0.03);
    b(m.wood, -35 - i * 2.2, 0.12, -45.3, 0.45, 0.22, 0.8);
  }
  for (const x of [-82, -61]) {
    cylinder(m.metal, x, 0.75, -18, 1.2, 1.5);
    b(m.wood, x, 1.53, -18, 1.3, 0.1, 1.3);
  }
  // Wear marks, floor seams and colored skirting give the large rooms a human scale.
  for (const room of UNDERWORLD_SPACES.filter((s) => s.name)) {
    for (let x = room.x - room.w / 2 + 2; x < room.x + room.w / 2 - 1; x += 3) {
      b(m.metal, x, 0.03, room.z, 0.025, 0.015, room.d - 0.8);
      for (let z = room.z - room.d / 2 + 2; z < room.z + room.d / 2; z += 4)
        b(m.wood, x + Math.sin(x + z) * 0.6, 0.045, z, 0.35, 0.01, 0.025, 0.4);
    }
    for (let z = room.z - room.d / 2 + 2; z < room.z + room.d / 2; z += 4)
      b(m.metal, room.x, 0.03, z, room.w - 0.8, 0.015, 0.025);
    b(
      room.id === 'signal' ? m.paper : m.cyan,
      room.x,
      0.2,
      room.z - room.d / 2 + 0.25,
      room.w - 0.8,
      0.06,
      0.05
    );
  }
  // Ceiling cabling, duct fans, hanging tarps and clutter avoid the center aisles.
  for (const room of UNDERWORLD_SPACES.filter((s) => s.name)) {
    for (let x = room.x - room.w / 2 + 4; x < room.x + room.w / 2; x += 8) {
      b(m.metal, x, 5.4, room.z, 0.22, 0.28, room.d - 0.8);
      b(
        room.id === 'signal' ? m.paper : m.cyan,
        x,
        4.95,
        room.z,
        2.4,
        0.08,
        0.3
      );
    }
    for (let i = 0; i < 5; i++) {
      const x = room.x - room.w / 2 + 3 + i * 3;
      b(m.wood, x, 0.35, room.z + room.d / 2 - 1.8, 1.5, 0.7, 1.1);
      b(m.cream, x, 0.72, room.z + room.d / 2 - 1.8, 1.3, 0.06, 0.9);
    }
  }
  // Reclaimed wall panels, vents and exposed services break the municipal shell
  // into smaller domestic spaces. Everything shares the existing static batches.
  for (const room of UNDERWORLD_SPACES.filter((s) => s.name)) {
    for (const edge of [-1, 1]) {
      const z = room.z + edge * (room.d / 2 - 0.4);
      for (
        let x = room.x - room.w / 2 + 4;
        x < room.x + room.w / 2 - 2;
        x += 7
      ) {
        b(m.metal, x, 2.7, z, 0.12, 5.2, 0.14);
        b(m.ink, x + 2, 4.6, z, 2.2, 1.1, 0.2);
        for (let j = 0; j < 5; j++)
          b(m.metal, x + 2, 4.2 + j * 0.19, z - edge * 0.13, 2, 0.065, 0.05);
        b(m.wood, x + 1, 1.4, z - edge * 0.07, 1.6, 1.2, 0.035);
        b(m.cream, x + 1.2, 1.6, z - edge * 0.1, 0.6, 0.65, 0.025, 0.06);
      }
      b(m.red, room.x, 3.9, z, room.w - 0.8, 0.1, 0.1);
      b(m.metal, room.x, 3.65, z, room.w - 0.8, 0.08, 0.08);
    }
  }
  // Bed curtains, mats and bedside possessions give every shelter bay an owner.
  for (const x of [-35, -40, -45, -50]) {
    b(m.cloth, x + 1.65, 2.2, -50, 0.08, 3.7, 5.4);
    b(m.cloth, x, 3.5, -47.15, 3.3, 1.4, 0.08);
    b(m.wood, x - 0.6, 1.13, -48.8, 0.65, 0.22, 1);
    b(m.paper, x + 0.8, 2.1, -52.45, 0.35, 0.4, 0.1);
    b(m.cream, x + 0.8, 1.4, -52.5, 0.45, 0.7, 0.05);
    b(m.wood, x, 0.04, -45.9, 2.7, 0.05, 1.2);
  }
  // Open slatted office dividers and a low communal table preserve clear lanes.
  solid(m.wood, -62, 0.55, -24, 0.4, 1.1, 9, 'Vale office divider');
  for (let z = -28; z <= -20; z += 0.65) b(m.wood, -62, 2.5, z, 0.12, 2.8, 0.1);
  b(m.wood, -62, 4, -24, 0.22, 0.18, 9);
  table(-46, -31, 4.5, 2);
  cups(-47, -31);
  for (const z of [-28.8, -33.2]) {
    solid(m.wood, -46, 0.38, z, 5, 0.76, 0.8, 'Kitchen bench');
    b(m.cloth, -46, 0.8, z, 4.8, 0.08, 0.7);
  }
  // Stacked transit trunks and cable spools sit in the exchange's side pockets.
  for (const [x, z] of [
    [21, -65],
    [77, -71],
    [68, -39],
  ]) {
    solid(m.wood, x, 0.8, z, 3, 1.6, 2.2, 'Salvage trunk');
    b(m.cream, x, 0.95, z + 1.12, 0.9, 0.5, 0.035);
    for (const dx of [-1, 1]) b(m.metal, x + dx, 0.82, z, 0.1, 1.65, 2.28);
    b(m.metal, x - 0.3, 2.05, z, 1.8, 0.9, 1.6);
    cylinder(m.wood, x + 0.3, 2.72, z, 1, 0.45);
  }
  // Low canopies over stalls, warm booth shades and a damaged wall terminal.
  for (const x of [33, 55, 72]) {
    b(m.cloth, x, 3.55, -51.3, 5.4, 1.4, 0.08);
    for (let i = 0; i < 4; i++)
      b(m.cream, x - 2 + i * 1.3, 3.05, -51.25, 0.55, 0.4, 0.03);
  }
  for (const x of [43, 50, 57]) {
    cylinder(m.red, x, 3.1, 46, 1.1, 0.6);
    cylinder(m.paper, x, 2.78, 46, 0.75, 0.08);
    b(m.metal, x, 4.3, 46, 0.04, 1.8, 0.04);
  }
  b(m.metal, 88.4, 2.2, 30, 0.5, 2.4, 2.5);
  b(m.cyan, 88.1, 2.5, 30, 0.08, 1.3, 1.8);
  for (let i = 0; i < 4; i++)
    b(m.ink, 88.04, 2.1 + i * 0.27, 30, 0.04, 0.12, 1.4);
  // Named contacts are always present. Background patrons are capped by quality.
  for (const c of UNDERWORLD_CONTACTS)
    person(c.id, c.x, c.z, c.outfit, c.yaw, c.seated, null, c.portrait);
  person('rook-guard', 83, 28, 'suit', Math.PI / 2);
  person('door-guard', 37, 38, 'techwear', Math.PI / 2);
  person('bar-regular', 42, 43.2, 'raincoat', Math.PI, true);
  person('tired-courier', 52, 43.2, 'courier', Math.PI, true);
  person('cards', 60.2, 45, 'suit', -Math.PI / 2, true);
  person('office-runner', 72, 32, 'techwear', 0, false, [
    { x: 70, z: 32 },
    { x: 83, z: 32 },
  ]);
  person('bar-runner', 49, 37, 'apron', 0, false, [
    { x: 43, z: 37 },
    { x: 61, z: 37 },
  ]);
  person('shelter-meal', -42, -22, 'workwear', -Math.PI / 2, true);
  person('shelter-meal-two', -50, -22, 'raincoat', Math.PI / 2, true);
  person('clinic-wait', -63, -49, 'courier', 0, true);
  seat(-63, -49, 0);
  person('shelter-runner', -47, -36, 'workwear', 0, false, [
    { x: -53, z: -36 },
    { x: -35, z: -36 },
  ]);
  person('broker-runner', 33, -58, 'courier', 0, false, [
    { x: 24, z: -58 },
    { x: 46, z: -58 },
  ]);
  person('buyer', 68, -63, 'suit', 0, false, [
    { x: 67, z: -62 },
    { x: 76, z: -62 },
  ]);
  person('scavenger', 38, -43, 'workwear', 0);
  person('second-skins', 50, -43, 'apron', 0);
  person('parts-buyer', 23, -43, 'raincoat', 0);
  person('debtor', 69, 37, 'techwear', Math.PI / 2);
  person('night-driver', 58, 22, 'courier', 0);
  seat(58, 22, 0);
  person('sleepless', -54, -43, 'techwear', 0);
  person('salvage-pair', 70, -43, 'workwear', Math.PI / 2);
  const cast = createCharacterBatch(root, {
    capacity: people.length,
    name: 'underworld-residents',
    outfits: [...new Set(people.map((p) => p.design.outfit))],
    hairStyles: [...new Set(people.map((p) => p.design.hair))],
  });
  for (const [x, z, color] of [
    [62, 34, 0xe39b78],
    [-57, -34, 0x9bcdbb],
    [49, -58, 0xb6c9bc],
    [0, 0, 0x94b6bb],
  ]) {
    const light = new THREE.PointLight(color, 90, 52, 1.4);
    light.position.set(x, 4.1, z);
    light.visible = false;
    root.add(light);
    lights.push(light);
  }
  const stats = finish();
  let last = -Infinity,
    updates = 0,
    count = 0;
  function update(elapsed, quality, player) {
    if (
      !root.visible ||
      elapsed - last < (quality === 'PERFORMANCE' ? 1 / 6 : 0.1)
    )
      return;
    last = elapsed;
    updates++;
    count = quality === 'PERFORMANCE' ? 22 : people.length;
    cast.begin();
    people.slice(0, count).forEach((p, i) => {
      const pose = { ...p.pose };
      if (p.walk) {
        const [a, b] = p.walk,
          length = Math.hypot(b.x - a.x, b.z - a.z),
          period = length / 1.1 + 3;
        const phase = (elapsed + i * 1.71) % (period * 2),
          reverse = phase >= period,
          t = Math.min(1, (phase % period) / (period - 3));
        pose.x = a.x + (b.x - a.x) * (reverse ? 1 - t : t);
        pose.z = a.z + (b.z - a.z) * (reverse ? 1 - t : t);
        pose.yaw = Math.atan2(
          (reverse ? 1 : -1) * (b.x - a.x),
          (reverse ? 1 : -1) * (b.z - a.z)
        );
        pose.stride = t < 1 ? Math.sin(elapsed * 6 + i) * 0.45 : 0;
      } else pose.stride = Math.sin(elapsed * 0.6 + i) * 0.025;
      p.current = { x: pose.x, z: pose.z };
      cast.write(p.design, pose);
    });
    cast.end();
    const nearby = [...lights].sort(
      (a, b) =>
        Math.hypot(a.position.x - player.x, a.position.z - player.z) -
        Math.hypot(b.position.x - player.x, b.position.z - player.z)
    );
    lights.forEach(
      (l) =>
        (l.visible = nearby.indexOf(l) < (quality === 'PERFORMANCE' ? 1 : 2))
    );
  }
  const targets = UNDERWORLD_POINTS.map((p) => ({
    kind: 'underworld-contact',
    id: p.id,
    label: p.label,
    position: new THREE.Vector3(p.x, 0, p.z),
    radius: 2.6,
  }));
  return {
    root,
    colliders,
    targets,
    update,
    crowdAt(player, yaw) {
      let density = 0,
        pan = 0;
      for (let i = 0; i < count; i++) {
        const p = people[i].current || people[i].pose;
        const dx = p.x - player.x,
          dz = p.z - player.z,
          d = Math.hypot(dx, dz),
          weight = Math.max(0, 1 - d / 20);
        density += weight;
        pan +=
          (weight * (dx * Math.cos(yaw) - dz * Math.sin(yaw))) / Math.max(1, d);
      }
      return {
        proximity: Math.min(0.75, density * 0.14),
        pan: Math.max(-0.8, Math.min(0.8, pan / Math.max(1, density))),
      };
    },
    diagnostics: () => ({
      ...stats,
      visible: root.visible,
      residents: people.length,
      visibleResidents: root.visible ? count : 0,
      updates,
      lights: root.visible ? lights.filter((l) => l.visible).length : 0,
      people: people.map((p) => ({
        id: p.id,
        ...p.current,
        outfit: p.design.outfit,
      })),
    }),
    fixtures: () => ({
      spaces: UNDERWORLD_SPACES,
      contacts: UNDERWORLD_CONTACTS,
      points: UNDERWORLD_POINTS,
      colliders,
    }),
    drawMap(ctx, w, h, player, yaw, route, goal, exit) {
      const scale = Math.min(w - 20, h - 34) / 192,
        cx = w / 2,
        cy = h / 2 + 4;
      ctx.fillStyle = '#101819';
      ctx.fillRect(0, 0, w, h);
      for (const r of UNDERWORLD_SPACES) {
        ctx.fillStyle = r.color || '#465754';
        ctx.globalAlpha = r.name ? 0.25 : 0.5;
        ctx.fillRect(
          cx + (r.x - r.w / 2) * scale,
          cy + (r.z - r.d / 2) * scale,
          r.w * scale,
          r.d * scale
        );
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#80918b';
      for (const b of colliders)
        ctx.fillRect(
          cx + b.minX * scale,
          cy + b.minZ * scale,
          Math.max(1, (b.maxX - b.minX) * scale),
          Math.max(1, (b.maxZ - b.minZ) * scale)
        );
      for (const p of UNDERWORLD_CONTACTS) {
        ctx.fillStyle = ['rook', 'vale'].includes(p.id) ? '#edb076' : '#a8c8ba';
        ctx.beginPath();
        ctx.arc(cx + p.x * scale, cy + p.z * scale, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (route) {
        ctx.strokeStyle = '#f5c477';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const [i, s] of route.segments.entries()) {
          if (!i) ctx.moveTo(cx + s.from.x * scale, cy + s.from.z * scale);
          ctx.lineTo(cx + s.to.x * scale, cy + s.to.z * scale);
        }
        ctx.stroke();
      }
      for (const [p, color] of [
        ...[
          { x: 0, z: 80 },
          { x: 0, z: -80 },
          { x: 80, z: 0 },
          { x: -80, z: 0 },
        ].map((p) => [p, '#b3a0e1']),
        [goal, '#ffcf79'],
        [exit, '#dfccff'],
      ])
        if (p) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(cx + p.x * scale, cy + p.z * scale, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      for (const r of UNDERWORLD_SPACES.filter((s) => s.name)) {
        ctx.fillStyle = r.color;
        ctx.font = 'bold 7px monospace';
        ctx.fillText(
          r.name,
          cx + (r.x - r.w / 2) * scale,
          cy + (r.z - r.d / 2) * scale - 3
        );
      }
      ctx.save();
      ctx.translate(cx + player.x * scale, cy + player.z * scale);
      ctx.rotate(-yaw);
      ctx.fillStyle = '#a5ffe8';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(-3, 4);
      ctx.lineTo(3, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#e5d5b7';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(underworldZone(player)?.name || 'THE UNDERGROUND', 8, 13);
      ctx.font = '7px monospace';
      ctx.fillStyle = '#bbc4bb';
      ctx.fillText('● CONTACTS   ● JOB   ● EXITS', 8, h - 7);
    },
  };
}
