import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { METRO, metroTime } from './metro-service.mjs';

// A single reusable station. Static furniture and commuters are instanced; only
// the current station's clock, doors and bounded passenger pool are animated.
export function createMetroStation() {
  const root = new THREE.Group();
  root.name = 'walkable-city-loop-station';
  root.visible = false;
  const station = new THREE.Group(),
    train = new THREE.Group(),
    cabin = new THREE.Group();
  root.add(station, train, cabin);
  train.position.set(0, METRO.floor, METRO.trainZ);
  cabin.visible = false;
  const cube = new THREE.BoxGeometry(1, 1, 1),
    dummy = new THREE.Object3D();
  const steel = new THREE.MeshStandardMaterial({
    color: 0x324551,
    roughness: 0.48,
    metalness: 0.65,
  });
  const tile = new THREE.MeshStandardMaterial({
    color: 0x91aaa9,
    roughness: 0.7,
    metalness: 0.08,
  });
  const floor = new THREE.MeshStandardMaterial({
    color: 0x253741,
    roughness: 0.52,
    metalness: 0.3,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: 0x101d2b,
    roughness: 0.55,
    metalness: 0.4,
  });
  const ivory = new THREE.MeshStandardMaterial({
    color: 0xbecac4,
    roughness: 0.46,
    metalness: 0.35,
  });
  const seat = new THREE.MeshStandardMaterial({
    color: 0x244859,
    roughness: 0.8,
  });
  const cyan = new THREE.MeshBasicMaterial({
    color: 0x65eedb,
    toneMapped: false,
  });
  const amber = new THREE.MeshBasicMaterial({
    color: 0xffbe5d,
    toneMapped: false,
  });
  const pink = new THREE.MeshBasicMaterial({
    color: 0xc870bc,
    toneMapped: false,
  });
  const white = new THREE.MeshBasicMaterial({
    color: 0xdcefe1,
    toneMapped: false,
  });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x447a86,
    transparent: true,
    opacity: 0.24,
    roughness: 0.25,
    metalness: 0.15,
    depthWrite: false,
  });
  const stationLight = new THREE.HemisphereLight(0xd8f7ef, 0x34324e, 1.35);
  root.add(stationLight);
  const carriageLight = new THREE.PointLight(0xb5f9e8, 32, 12, 2);
  carriageLight.position.set(0, 2.9, 0);
  cabin.add(carriageLight);
  function batch(parent) {
    const groups = new Map();
    return {
      box(w, h, d, x, y, z, material, rotation = 0) {
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, rotation, 0);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        if (!groups.has(material)) groups.set(material, []);
        groups.get(material).push(dummy.matrix.clone());
      },
      finish() {
        for (const [material, matrices] of groups) {
          const mesh = new THREE.InstancedMesh(cube, material, matrices.length);
          matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
          mesh.instanceMatrix.needsUpdate = true;
          mesh.computeBoundingSphere();
          parent.add(mesh);
        }
      },
    };
  }
  const b = batch(station);
  // Street-level vestibule, open stair shaft and lower platform form one space.
  b.box(36, 0.35, 20, 0, -0.175, 18, floor);
  b.box(56, 0.45, 12, 0, -12.225, -22, floor);
  b.box(56, 0.2, 7, 0, -13.25, -31, dark);
  // Grout, expansion joints and lower wall cladding make the scale readable.
  for (let x = -18; x <= 18; x += 2)
    b.box(0.018, 0.012, 20, x, 0.008, 18, steel);
  for (let z = 8; z <= 28; z += 2) b.box(36, 0.012, 0.018, 0, 0.008, z, steel);
  for (let x = -28; x <= 28; x += 2)
    b.box(0.018, 0.012, 12, x, -11.992, -22, steel);
  for (let z = -28; z <= -16; z += 2)
    b.box(56, 0.012, 0.018, 0, -11.992, z, steel);
  for (const side of [-1, 1]) {
    b.box(24.5, 6.2, 0.3, side * 15.75, -8.9, -15.65, tile);
    b.box(24.5, 1.5, 0.32, side * 15.75, -11.25, -15.66, steel);
    b.box(24.5, 0.1, 0.34, side * 15.75, -10.48, -15.67, pink);
    for (let z = 9; z < 28; z += 2)
      b.box(0.03, 4.7, 0.025, side * 17.81, 2.35, z, steel);
    for (let y = 0.7; y < 5; y += 0.7)
      b.box(0.03, 0.02, 20, side * 17.81, y, 18, steel);
    for (let x = 5; x < 28; x += 2)
      b.box(0.025, 5.8, 0.03, side * x, -9, -15.82, steel);
  }
  for (const x of [-18, 18]) b.box(0.35, 5.8, 20, x, 2.7, 18, tile);
  for (const side of [-1, 1]) {
    b.box(15, 5.8, 0.35, side * 10.5, 2.7, 28, tile);
    b.box(0.12, 3.8, 0.15, side * 3.05, 1.9, 27.76, amber);
  }
  b.box(6, 1.8, 0.35, 0, 4.7, 28, dark);
  b.box(36, 0.35, 20, 0, 5.5, 18, dark);
  for (const side of [-1, 1]) {
    b.box(13.7, 1.2, 0.2, side * 10.65, 0.65, 8, steel);
    b.box(13.7, 0.08, 0.22, side * 10.65, 1.3, 8, cyan);
    b.box(0.3, 16, 24, side * 3.45, -4, -4, dark);
    b.box(0.3, 6.2, 12, side * 28, -9, -22, tile);
  }
  for (let i = 0; i < METRO.steps; i++) {
    const top = -(i + 1) * METRO.stepRise,
      z = METRO.stairTop - (i + 0.5) * METRO.stepRun;
    b.box(6.6, 0.24, METRO.stepRun, 0, top - 0.12, z, steel);
    b.box(
      6.35,
      0.025,
      0.045,
      0,
      top + 0.013,
      z - METRO.stepRun / 2 + 0.035,
      i % 5 === 0 ? cyan : ivory
    );
    if (i % 3 === 0) {
      b.box(7, 0.8, 1.25, 0, top + 4.5, z, dark);
      b.box(5, 0.025, 0.08, 0, top + 4.08, z, cyan);
    }
    if (i % 3 === 0)
      for (const side of [-1, 1]) {
        b.box(0.09, 1.0, 0.09, side * 3.12, top + 0.5, z, ivory);
        b.box(0.1, 0.1, 1.2, side * 3.12, top + 1.02, z, amber);
      }
  }
  // Tunnel ribs, lighting troughs, tracks and tactile platform tiles.
  b.box(58, 0.35, 21, 0, -5.7, -24, dark);
  b.box(58, 6.1, 0.4, 0, -9, -35, tile);
  for (let x = -27; x <= 27; x += 3) {
    b.box(0.16, 5.8, 0.25, x, -8.9, -34.6, steel);
    b.box(0.16, 0.25, 19, x, -5.93, -24.7, steel);
    b.box(2.4, 0.04, 0.38, x, -5.98, -23, white);
    b.box(2.7, 0.02, 0.5, x, -11.98, -27.1, amber);
    for (let j = 0; j < 5; j++)
      b.box(0.05, 0.035, 0.5, x - 1.1 + j * 0.55, -11.96, -27.1, dark);
    b.box(2.9, 0.03, 0.025, x, -11.98, -20, steel);
  }
  for (const z of [-30, -32]) b.box(110, 0.13, 0.1, 0, -12.8, z, steel);
  for (let x = -53; x < 54; x += 1.8)
    b.box(0.25, 0.12, 3.8, x, -12.95, -31, dark);
  for (const x of [-25, -11, 11, 25]) {
    b.box(0.55, 5.9, 0.55, x, -8.95, -17.2, steel);
    b.box(0.6, 0.18, 0.6, x, -8, -17.2, pink);
    b.box(3.6, 0.12, 0.45, x, -6.1, -18, cyan);
    b.box(3.1, 0.45, 0.7, x, -11.35, -15.9, seat);
    b.box(3.1, 0.65, 0.15, x, -10.9, -15.55, steel);
  }
  // Concourse machines and gates sit beside the central walking aisle.
  for (const side of [-1, 1]) {
    for (const x of [7, 12]) {
      b.box(1.2, 1.15, 2.5, side * x, 0.575, 11, steel);
      b.box(0.5, 0.04, 0.4, side * x, 1.17, 10.6, cyan);
      b.box(2, 2.5, 0.8, side * (x + 1), 1.25, 26, dark);
      b.box(1.5, 1.2, 0.06, side * (x + 1), 1.65, 25.56, pink);
    }
    b.box(4.5, 0.08, 0.16, side * 10, 4.65, 10, cyan);
    b.box(0.12, 0.03, 14, side * 2.5, 0.025, 18, amber);
  }
  b.finish();

  function textPanel(
    parent,
    lines,
    x,
    y,
    z,
    w,
    h,
    rotation = 0,
    accent = '#68eedb'
  ) {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#101e2b';
    ctx.fillRect(0, 0, 768, 192);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 10, 192);
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(lines[0], 30, 73);
    ctx.fillStyle = '#d7e8e1';
    ctx.font = '24px monospace';
    ctx.fillText(lines[1] || '', 30, 133);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: texture,
        toneMapped: false,
        side: THREE.FrontSide,
      })
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotation;
    parent.add(mesh);
    return mesh;
  }
  textPanel(
    station,
    ['01  CITY LOOP  ↓', 'PLATFORM / 60 STEPS DOWN'],
    0,
    3.6,
    8.2,
    6.4,
    1.6
  );
  textPanel(
    station,
    ['PLATFORM 01  ↓', 'LET PEOPLE OFF BEFORE BOARDING'],
    0,
    -7.2,
    -16.05,
    6.5,
    1.6
  );
  textPanel(
    station,
    ['EXIT A  ↑  STREET', 'FOLLOW THE AMBER LINE'],
    0,
    -7.2,
    -16.1,
    6.5,
    1.6,
    Math.PI,
    '#ffbf63'
  );
  textPanel(
    station,
    ['EXIT A  /  STREET', 'KEEP THE STAIRWAY CLEAR'],
    0,
    3.5,
    27,
    8,
    2,
    Math.PI,
    '#ffbf63'
  );
  textPanel(
    station,
    ['LET PEOPLE OFF FIRST', 'WAIT BESIDE THE DOORS'],
    18,
    -8.6,
    -34.7,
    9,
    2.25
  );
  textPanel(
    station,
    ['NIGHT WORKERS / DAY RATES', 'WATER CO-OP / SHIFT EXCHANGE'],
    -18,
    -8.6,
    -34.7,
    9,
    2.25,
    0,
    '#d47cbd'
  );

  const doors = [];
  const doorParts = [
    new THREE.BoxGeometry(1.22, 0.95, 0.15).translate(0, -0.975, 0),
    new THREE.BoxGeometry(1.22, 0.3, 0.15).translate(0, 1.3, 0),
    ...[-1, 1].map((side) =>
      new THREE.BoxGeometry(0.12, 1.65, 0.15).translate(side * 0.55, 0.325, 0)
    ),
  ];
  const doorFrame = mergeGeometries(doorParts);
  doorParts.forEach((part) => part.dispose());
  const doorWindow = new THREE.BoxGeometry(0.98, 1.65, 0.055);
  function makeCars(parent, centres, recordDoors) {
    const t = batch(parent);
    for (const cx of centres) {
      t.box(17, 0.22, 5.6, cx, -0.14, 0, steel);
      t.box(17, 0.2, 5.7, cx, 3.4, 0, ivory);
      for (const side of [-1, 1]) {
        for (const end of [-1, 1])
          t.box(7.1, 0.6, 0.18, cx + end * 4.95, 0.3, side * 2.7, steel);
        t.box(17, 0.45, 0.18, cx, 3.05, side * 2.7, ivory);
        // A real two-leaf opening in the platform-facing wall, not a solid box.
        for (const end of [-1, 1]) {
          t.box(7.1, 0.6, 0.18, cx + end * 4.95, 0.85, side * 2.7, ivory);
          t.box(7.1, 1.45, 0.06, cx + end * 4.95, 1.98, side * 2.72, glass);
          for (const ox of [1.45, 4.6, 8.3])
            t.box(0.13, 2.2, 0.18, cx + end * ox, 1.95, side * 2.72, steel);
          t.box(5.9, 0.2, 0.65, cx + end * 4.8, 0.5, side * 2.05, seat);
          t.box(5.9, 0.85, 0.15, cx + end * 4.8, 0.95, side * 2.4, seat);
        }
        t.box(16, 0.06, 0.1, cx, 3.2, side * 2.2, white);
        for (const end of [-1, 1])
          t.box(7.1, 0.1, 0.08, cx + end * 4.95, 1.05, side * 2.82, cyan);
        for (const leaf of [-1, 1]) {
          const mesh = new THREE.Mesh(doorFrame, ivory);
          mesh.position.set(cx + leaf * 0.625, 1.45, side * 2.73);
          parent.add(mesh);
          const glassPane = new THREE.Mesh(doorWindow, glass);
          glassPane.position.set(0, 0.325, 0);
          mesh.add(glassPane);
          recordDoors.push({ mesh, cx, leaf, side });
        }
      }
      for (const end of [-1, 1]) {
        t.box(0.2, 3.3, 5.5, cx + end * 8.4, 1.55, 0, ivory);
        t.box(0.23, 1.5, 1.4, cx + end * 8.42, 1.9, 0, glass);
      }
      for (const x of [-5, -2, 2, 5]) {
        for (const side of [-1, 1])
          t.box(0.055, 2.8, 0.055, cx + x, 1.7, side * 1.45, amber);
      }
    }
    t.finish();
  }
  makeCars(train, METRO.doors, doors);
  const cabinDoors = [];
  makeCars(cabin, [0], cabinDoors);
  const tunnel = new THREE.Group();
  cabin.add(tunnel);
  const tb = batch(tunnel);
  for (const side of [-1, 1]) {
    tb.box(120, 8, 0.3, 0, 2, side * 5, dark);
    for (let x = -54; x <= 54; x += 6)
      tb.box(0.18, 3.8, 0.2, x, 2, side * 4.8, x % 12 === 0 ? cyan : pink);
  }
  tb.box(120, 0.3, 10, 0, 6, 0, dark);
  tb.finish();
  function setDoors(list, amount) {
    for (const d of list)
      d.mesh.position.x =
        d.cx + d.leaf * (0.625 + 1.28 * (d.side === 1 ? amount : 0));
  }

  function crowd(parent, capacity) {
    const cloth = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.87,
    });
    const skin = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
    });
    const pieces = [
      {
        geo: cube,
        mat: cloth,
        offset: [0, 1.13, 0],
        scale: [0.43, 0.63, 0.29],
      },
      {
        geo: new THREE.SphereGeometry(0.18, 8, 6),
        mat: skin,
        offset: [0, 1.69, 0],
        scale: [1, 1.12, 1],
      },
      {
        geo: cube,
        mat: dark,
        offset: [-0.12, 0.45, 0],
        scale: [0.16, 0.74, 0.18],
        limb: 1,
      },
      {
        geo: cube,
        mat: dark,
        offset: [0.12, 0.45, 0],
        scale: [0.16, 0.74, 0.18],
        limb: -1,
      },
      {
        geo: cube,
        mat: cloth,
        offset: [-0.28, 1.12, 0],
        scale: [0.12, 0.62, 0.15],
        limb: -1,
      },
      {
        geo: cube,
        mat: cloth,
        offset: [0.28, 1.12, 0],
        scale: [0.12, 0.62, 0.15],
        limb: 1,
      },
      {
        geo: cube,
        mat: seat,
        offset: [0, 1.13, 0.22],
        scale: [0.35, 0.42, 0.16],
      },
      {
        geo: new THREE.SphereGeometry(0.19, 8, 5, 0, Math.PI * 2, 0, 1.7),
        mat: dark,
        offset: [0, 1.76, 0],
        scale: [1, 1, 1],
      },
      {
        geo: cube,
        mat: cyan,
        offset: [-0.11, 1.19, -0.151],
        scale: [0.12, 0.035, 0.025],
      },
    ];
    const palette = [
      0x537c87, 0xb36682, 0xc49a5e, 0x5b626d, 0x657d54, 0x9a9ea0,
    ];
    const skinPalette = [0x996b54, 0xc69a7b, 0x654c42, 0xdbb397];
    for (const [p, piece] of pieces.entries()) {
      piece.mesh = new THREE.InstancedMesh(piece.geo, piece.mat, capacity);
      piece.mesh.frustumCulled = false;
      parent.add(piece.mesh);
      for (let i = 0; i < capacity; i++)
        piece.mesh.setColorAt(
          i,
          new THREE.Color(
            p === 1
              ? skinPalette[(i + Math.floor(i / 4)) % 4]
              : palette[(i * 17 + Math.floor(i / 5)) % 6]
          )
        );
    }
    return {
      count: 0,
      update(poses, time) {
        this.count = poses.length;
        for (const piece of pieces) {
          piece.mesh.count = poses.length;
          poses.forEach((p, i) => {
            const swing =
              Math.sin(time * 6 + i) *
              (p.walking ? 0.32 : 0.018) *
              (piece.limb || 0);
            const [ox, oy, oz] = piece.offset,
              c = Math.cos(p.yaw || 0),
              s = Math.sin(p.yaw || 0);
            const seated = p.seated
              ? oy > 1
                ? 0.38
                : oy > 0.7
                  ? 0.2
                  : 0.12
              : 0;
            dummy.position.set(
              p.x + ox * c + oz * s,
              p.y + oy - seated,
              p.z - ox * s + oz * c
            );
            dummy.rotation.set(
              p.seated && oy < 0.7 ? -0.8 : swing,
              p.yaw || 0,
              0
            );
            dummy.scale.set(...piece.scale);
            if (p.seated && oy < 0.7) dummy.scale.y *= 0.6;
            dummy.updateMatrix();
            piece.mesh.setMatrixAt(i, dummy.matrix);
          });
          piece.mesh.instanceMatrix.needsUpdate = true;
        }
      },
    };
  }
  const stationPeople = crowd(station, 64),
    trainPeople = crowd(train, 48),
    cabinPeople = crowd(cabin, 24);
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 1024;
  boardCanvas.height = 512;
  const boardContext = boardCanvas.getContext('2d'),
    boardTexture = new THREE.CanvasTexture(boardCanvas);
  boardTexture.colorSpace = THREE.SRGBColorSpace;
  const boardMaterial = new THREE.MeshBasicMaterial({
    map: boardTexture,
    toneMapped: false,
    side: THREE.FrontSide,
  });
  for (const [x, y, z, w, h] of [
    [0, 3.9, 17, 8, 2.4],
    [-15, -7.5, -25.8, 8, 2.4],
  ]) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), boardMaterial);
    mesh.position.set(x, y, z);
    station.add(mesh);
  }
  const rideBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 1.0),
    boardMaterial
  );
  rideBoard.position.set(0, 2.8, -2.6);
  cabin.add(rideBoard);
  let boardKey = '',
    crowdClock = 0,
    lastBoard = '',
    boardUploads = 0,
    crowdUpdates = 0,
    currentStation = null;
  function drawBoard(service, ride) {
    const next = ride
        ? Math.ceil(ride.remaining)
        : Math.ceil(service.arrivalSeconds),
      status = ride ? 'NEXT STOP' : service.state;
    const key = `${currentStation?.id}:${status}:${next}:${Math.ceil(service.departureSeconds)}:${ride?.name || ''}`;
    if (key === boardKey) return;
    boardKey = key;
    const c = boardContext;
    c.fillStyle = '#08191f';
    c.fillRect(0, 0, 1024, 512);
    c.fillStyle = '#66edda';
    c.fillRect(0, 0, 14, 512);
    c.font = 'bold 28px monospace';
    c.fillText('01 / CITY LOOP                         LIVE', 40, 55);
    c.fillStyle = '#e2ece2';
    c.font = 'bold 34px sans-serif';
    c.fillText((currentStation?.name || 'NIGHT LINE').slice(0, 37), 40, 110);
    c.fillStyle = '#41606a';
    c.fillRect(40, 138, 944, 2);
    c.fillStyle = '#f4bd68';
    c.font = 'bold 35px monospace';
    c.fillText(status, 40, 195);
    c.fillStyle = '#e5f4e9';
    c.font = 'bold 82px monospace';
    c.fillText(
      ride
        ? metroTime(ride.remaining)
        : service.boarding
          ? metroTime(service.departureSeconds)
          : metroTime(service.arrivalSeconds),
      40,
      288
    );
    c.font = '22px monospace';
    c.fillStyle = '#9ab9bb';
    c.fillText(
      ride
        ? ride.name.slice(0, 46)
        : service.boarding
          ? 'DEPARTS IN / WALK THROUGH OPEN DOORS'
          : 'NEXT AVAILABLE TRAIN / MIN:SEC',
      40,
      335
    );
    c.fillStyle = '#66edda';
    c.font = '21px monospace';
    c.fillText(
      ride
        ? 'EXIT THROUGH THE LIT DOORS ON ARRIVAL'
        : `FOLLOWING SERVICE   ${metroTime((service.boarding ? 0 : service.arrivalSeconds) + METRO.headway)}`,
      40,
      397
    );
    c.fillStyle = '#b6c6c1';
    c.font = '19px monospace';
    c.fillText('NEON MILE  →  FEDERAL  →  LOWER GRID  →  KABUKI', 40, 463);
    lastBoard = `${currentStation?.name} / ${status} / ${ride ? metroTime(ride.remaining) : metroTime(service.boarding ? service.departureSeconds : service.arrivalSeconds)}`;
    boardTexture.needsUpdate = true;
    boardUploads++;
  }
  function passengerPoses(count, centres, time) {
    return Array.from({ length: count }, (_, i) => {
      const cx = centres[i % centres.length],
        slot = Math.floor(i / centres.length),
        side = slot % 2 ? -1 : 1;
      const seats = [-6, -3.6, 3.6, 6],
        standing = [-6.5, 6.5, -4.8, 4.8, -3.1, 3.1, -1.4, 1.4];
      const x =
        slot < 8
          ? seats[Math.floor(slot / 2)]
          : standing[Math.floor((slot - 8) / 2)];
      return {
        x: cx + x,
        y: 0,
        z: side * (slot < 8 ? 1.95 : 0.75),
        yaw: (side > 0 ? 0 : Math.PI) + Math.sin(time * 0.6 + i) * 0.025,
        seated: slot < 8,
      };
    });
  }
  return {
    root,
    station,
    train,
    cabin,
    tunnel,
    setStation(value) {
      currentStation = value;
      boardKey = '';
    },
    update({ service, time, dt, quality = 'BALANCED', player, ride = null }) {
      if (!root.visible) return;
      stationLight.visible = !ride;
      train.position.x = service.x;
      setDoors(doors, service.doors);
      drawBoard(service, ride);
      crowdClock += dt;
      if (crowdClock < 0.1) return;
      crowdClock = 0;
      crowdUpdates++;
      if (ride) {
        cabinPeople.update(
          passengerPoses(quality === 'PERFORMANCE' ? 16 : 24, [0], time),
          time
        );
        return;
      }
      const count =
        quality === 'PERFORMANCE' ? 30 : quality === 'QUALITY' ? 60 : 46;
      const poses = [];
      for (let i = 0; i < count; i++) {
        const door = METRO.doors[i % 3],
          row = Math.floor(i / 6),
          side = Math.floor(i / 3) % 2 ? 1 : -1;
        let x = door + side * (1.6 + (row % 2) * 0.35),
          z = -25.5 + row * 0.6,
          walking = false;
        // The front row boards after alighting passengers clear the doors.
        if (i < 6 && service.boarding) {
          const progress = Math.max(
            0,
            Math.min(1, (service.phase - METRO.openAt - 2) / 7)
          );
          x = door + side * (1.6 - progress * 0.95);
          z -= progress * 4.7;
          walking = progress > 0 && progress < 1;
        } else if (
          i < 6 &&
          service.phase >= METRO.closeAt &&
          service.phase < METRO.clearAt
        )
          continue;
        if (player && Math.hypot(x - player.x, z - player.z) < 0.9)
          x += side * 0.9;
        poses.push({ x, y: METRO.floor, z, yaw: 0, walking });
      }
      for (let i = 0; i < 4; i++) {
        const progress = Math.max(
          0,
          Math.min(1, (service.phase - METRO.openAt) / 5)
        );
        if (service.boarding && progress < 1)
          poses.push({
            x: METRO.doors[i % 3] + (i % 2 ? -0.65 : 0.65),
            y: -12,
            z: -30 + progress * 7,
            yaw: Math.PI,
            walking: true,
          });
        else
          poses.push({
            x: (i % 2 ? 1 : -1) * (7 + i),
            y: 0,
            z: 19 + i * 1.2,
            yaw: Math.PI / 2,
          });
      }
      stationPeople.update(poses, time);
      trainPeople.update(
        passengerPoses(quality === 'PERFORMANCE' ? 36 : 48, METRO.doors, time),
        time
      );
      cabinPeople.update(
        passengerPoses(quality === 'PERFORMANCE' ? 16 : 24, [0], time),
        time
      );
    },
    cabinDoors(open) {
      setDoors(cabinDoors, open);
    },
    diagnostics() {
      return {
        waiting: stationPeople.count,
        trainPassengers: trainPeople.count,
        cabinPassengers: cabinPeople.count,
        board: lastBoard,
        boardUploads,
        crowdUpdates,
        stairs: METRO.steps,
      };
    },
    drawMap(ctx, w, h, player, route) {
      const scale = 2.2,
        cx = w / 2,
        cy = h / 2;
      ctx.fillStyle = '#08191f';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#27424c';
      ctx.fillRect(cx - 18 * scale, cy + 8 * scale, 36 * scale, 20 * scale);
      ctx.fillRect(cx - 3.2 * scale, cy - 16 * scale, 6.4 * scale, 24 * scale);
      ctx.fillRect(cx - 28 * scale, cy - 28 * scale, 56 * scale, 12 * scale);
      ctx.fillStyle = '#668c96';
      ctx.fillRect(cx - 27 * scale, cy - 34 * scale, 54 * scale, 6 * scale);
      ctx.fillStyle = '#f3bd64';
      for (let z = -16; z < 8; z += 2)
        ctx.fillRect(cx - 3 * scale, cy + z * scale, 6 * scale, 1);
      if (route) {
        ctx.strokeStyle = '#f4be67';
        ctx.lineWidth = 2;
        ctx.beginPath();
        route.segments.forEach((s, i) => {
          if (!i) ctx.moveTo(cx + s.from.x * scale, cy + s.from.z * scale);
          ctx.lineTo(cx + s.to.x * scale, cy + s.to.z * scale);
        });
        ctx.stroke();
      }
      ctx.fillStyle = '#66efdb';
      ctx.beginPath();
      ctx.arc(cx + player.x * scale, cy + player.z * scale, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 8px sans-serif';
      ctx.fillText('01 / PLATFORM', 5, 16);
      ctx.fillStyle = '#f3bd64';
      ctx.fillText('EXIT A ↑ STREET', cx - 32, h - 8);
    },
  };
}
