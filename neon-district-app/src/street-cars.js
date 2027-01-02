import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STREET_CARS, streetCarDesign } from './street-car-designs.mjs';

const kits = new Map(),
  paints = new Map();
const trimMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.64,
  metalness: 0.35,
  side: THREE.DoubleSide,
});
const glassMaterial = new THREE.MeshStandardMaterial({
  color: 0x6b9fa8,
  roughness: 0.12,
  metalness: 0.25,
  transparent: true,
  opacity: 0.36,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const farGlass = new THREE.MeshStandardMaterial({
  color: 0x2d4853,
  roughness: 0.24,
  metalness: 0.4,
});
const lightsMaterial = new THREE.MeshBasicMaterial({
  vertexColors: true,
  toneMapped: false,
});
const brakeDim = new THREE.MeshBasicMaterial({
  color: 0xa9322e,
  toneMapped: false,
});
const brakeBright = new THREE.MeshBasicMaterial({
  color: 0xff6853,
  toneMapped: false,
});
const wheelMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.7,
  metalness: 0.3,
});
const dummy = new THREE.Object3D();
function paint(color) {
  if (!paints.has(color))
    paints.set(
      color,
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.32,
        metalness: 0.48,
        side: THREE.DoubleSide,
      })
    );
  return paints.get(color);
}
function builder() {
  const parts = new Map();
  function add(
    key,
    geometry,
    color = 0xffffff,
    position = [0, 0, 0],
    rotation = [0, 0, 0]
  ) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.deleteAttribute('uv');
    dummy.position.set(...position);
    dummy.rotation.set(...rotation);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    g.applyMatrix4(dummy.matrix);
    const c = new THREE.Color(color),
      rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) {
      rgb[i] = c.r;
      rgb[i + 1] = c.g;
      rgb[i + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key).push(g);
  }
  const box = (key, size, at, color, rotation) =>
    add(key, new THREE.BoxGeometry(...size), color, at, rotation);
  function beam(key, a, b, r, color) {
    const from = new THREE.Vector3(...a),
      to = new THREE.Vector3(...b),
      d = to.clone().sub(from);
    const g = new THREE.CylinderGeometry(r, r, d.length(), 6);
    g.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        d.normalize()
      )
    );
    add(key, g, color, from.add(to).multiplyScalar(0.5).toArray());
  }
  function quad(key, a, b, c, d, color) {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)
    );
    g.computeVertexNormals();
    add(key, g, color);
  }
  return {
    add,
    box,
    beam,
    quad,
    finish() {
      return Object.fromEntries(
        [...parts].map(([key, geos]) => {
          const g = mergeGeometries(geos);
          geos.forEach((p) => p.dispose());
          g.computeBoundingBox();
          g.computeBoundingSphere();
          return [key, g];
        })
      );
    },
  };
}
// Faceted, tapered sheet metal instead of a rectangular body slab.
function hull(sections) {
  const positions = [],
    indices = [];
  for (const [x, w, lo, hi] of sections)
    for (const [y, z] of [
      [hi, w * 0.84],
      [hi, -w * 0.84],
      [hi - 0.12, -w],
      [lo + 0.09, -w],
      [lo, -w * 0.8],
      [lo, w * 0.8],
      [lo + 0.09, w],
      [hi - 0.12, w],
    ])
      positions.push(x, y, z);
  for (let s = 0; s < sections.length - 1; s++)
    for (let k = 0; k < 8; k++) {
      const a = s * 8 + k,
        b = s * 8 + ((k + 1) % 8),
        c = a + 8,
        d = b + 8;
      indices.push(a, c, b, b, c, d);
    }
  for (let k = 1; k < 7; k++) {
    indices.push(0, k, k + 1);
    const a = (sections.length - 1) * 8;
    indices.push(a, a + k + 1, a + k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
function wheelKit(detailed) {
  const b = builder(),
    n = detailed ? 16 : 8;
  b.add(
    'wheel',
    new THREE.CylinderGeometry(0.55, 0.55, 0.27, n),
    0x141a20,
    [0, 0, 0],
    [Math.PI / 2, 0, 0]
  );
  for (const side of [-1, 1]) {
    b.add(
      'wheel',
      new THREE.CylinderGeometry(0.33, 0.33, 0.025, n),
      0xa5b4b9,
      [0, 0, side * 0.145],
      [Math.PI / 2, 0, 0]
    );
    b.add(
      'wheel',
      new THREE.CylinderGeometry(0.1, 0.1, 0.04, 8),
      0x26343e,
      [0, 0, side * 0.17],
      [Math.PI / 2, 0, 0]
    );
    if (detailed)
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        b.beam(
          'wheel',
          [0, 0, side * 0.17],
          [Math.cos(a) * 0.3, Math.sin(a) * 0.3, side * 0.17],
          0.043,
          0x35444e
        );
      }
  }
  return b.finish().wheel;
}
const wheelGeometries = [wheelKit(true), wheelKit(false)];
function buildKit(s, detailed) {
  const key = `${s.id}:${detailed}`;
  if (kits.has(key)) return kits.get(key);
  const b = builder(),
    L = s.length,
    w = s.width / 2,
    R = s.roof;
  const coupe = s.kind === 'coupe',
    van = s.kind === 'van',
    pickup = s.kind === 'pickup',
    taxi = s.kind === 'taxi',
    hatch = s.kind === 'hatch';
  b.add(
    'paint',
    hull([
      [-L * 0.5, w * 0.83, -0.28, 0.34],
      [-L * 0.39, w, -0.43, 0.56],
      [L * 0.25, w, -0.43, coupe ? 0.44 : 0.57],
      [L * 0.5, w * 0.8, -0.27, coupe ? 0.2 : 0.36],
    ])
  );
  b.box('trim', [L * 0.8, 0.18, w * 1.9], [0, -0.43, 0], 0x283139);
  const rearFoot = pickup ? s.rear - 0.25 : van ? -L * 0.45 : s.rear - 0.57,
    frontFoot = s.front + (van ? 0.58 : 1.0),
    roofWidth = w * 0.79,
    baseWidth = w * 0.89;
  // Separate window panes and a closed roof leave real room for a seated driver.
  b.box(
    'paint',
    [s.front - s.rear + 0.16, 0.13, roofWidth * 2],
    [(s.front + s.rear) / 2, R, 0]
  );
  b.quad(
    'glass',
    [s.front, R - 0.05, -roofWidth],
    [s.front, R - 0.05, roofWidth],
    [frontFoot, 0.53, baseWidth],
    [frontFoot, 0.53, -baseWidth]
  );
  b.quad(
    'glass',
    [s.rear, R - 0.05, roofWidth],
    [s.rear, R - 0.05, -roofWidth],
    [rearFoot, 0.54, -baseWidth],
    [rearFoot, 0.54, baseWidth]
  );
  for (const side of [-1, 1]) {
    b.quad(
      van ? 'paint' : 'glass',
      [s.rear, R - 0.06, side * roofWidth],
      [van ? s.front - 0.87 : s.front, R - 0.06, side * roofWidth],
      [van ? s.front - 0.87 : frontFoot, 0.53, side * baseWidth],
      [rearFoot, 0.53, side * baseWidth]
    );
    if (van) {
      b.quad(
        'glass',
        [s.front - 0.82, R - 0.12, side * (roofWidth + 0.025)],
        [s.front - 0.03, R - 0.12, side * (roofWidth + 0.025)],
        [frontFoot - 0.08, 0.62, side * (baseWidth + 0.025)],
        [s.front - 0.82, 0.62, side * (baseWidth + 0.025)]
      );
      b.box(
        'paint',
        [0.15, R - 0.52, baseWidth * 2],
        [s.rear + 0.05, (R + 0.52) / 2, 0]
      );
    }
    for (const [a, c] of [
      [
        [s.front, R, side * roofWidth],
        [frontFoot, 0.5, side * baseWidth],
      ],
      [
        [s.rear, R, side * roofWidth],
        [rearFoot, 0.5, side * baseWidth],
      ],
    ])
      b.beam('trim', a, c, detailed ? 0.065 : 0.075, 0x22313a);
    if (detailed) {
      if (!coupe && !pickup)
        b.beam(
          'trim',
          [-0.38, R, side * roofWidth],
          [-0.38, 0.52, side * baseWidth],
          0.065,
          0x22313a
        );
      b.beam(
        'trim',
        [rearFoot, 0.55, side * baseWidth],
        [frontFoot, 0.55, side * baseWidth],
        0.035,
        0xb6b9ae
      );
      for (const x of coupe || pickup ? [0.0] : [-1.48, 0.25]) {
        b.box(
          'trim',
          [0.3, 0.06, 0.04],
          [x, 0.38, side * (w + 0.012)],
          0xb9c5c5
        );
        b.beam(
          'trim',
          [x + 0.27, 0.46, side * (w + 0.01)],
          [x + 0.27, -0.25, side * (w + 0.01)],
          0.012,
          0x29363d
        );
      }
      b.box(
        'trim',
        [0.3, 0.2, 0.2],
        [frontFoot - 0.15, 0.73, side * (w + 0.04)],
        0x71868a
      );
      b.box(
        'lights',
        [0.25, 0.08, 0.04],
        [L * 0.32, -0.03, side * (w + 0.01)],
        0xe5ae63
      );
      for (const axle of [-L * 0.29, L * 0.29]) {
        b.add(
          'trim',
          new THREE.TorusGeometry(0.63, 0.065, 4, 16, Math.PI),
          0x26343c,
          [axle, -0.4, side * (w * 0.93 + 0.07)]
        );
      }
    }
    b.box(
      'lights',
      [0.06, hatch ? 0.22 : 0.13, hatch ? 0.44 : 0.75],
      [L * 0.5 + 0.015, 0.09, side * w * 0.57],
      0xdce4cc
    );
    b.box(
      'brakes',
      [0.07, pickup || van ? 0.42 : 0.14, pickup || van ? 0.17 : 0.77],
      [-L * 0.5 - 0.015, 0.03, side * w * 0.61]
    );
  }
  b.box('trim', [0.1, 0.3, w * 1.15], [L * 0.5 + 0.025, -0.2, 0], 0x172329);
  b.box('trim', [0.13, 0.18, w * 1.85], [-L * 0.5 - 0.025, -0.27, 0], 0x45555a);
  if (detailed) {
    for (let z = -0.55; z <= 0.55; z += 0.14)
      b.box('trim', [0.04, 0.16, 0.035], [L * 0.5 + 0.085, -0.2, z], 0x98aaa9);
    b.box('trim', [0.05, 0.17, 0.54], [-L * 0.5 - 0.1, -0.1, 0], 0xd1c9a6);
    for (const side of [-1, 1])
      b.beam(
        'trim',
        [frontFoot + 0.12, 0.5, side * 0.55],
        [L * 0.45, 0.3, side * 0.58],
        0.017,
        0x829497
      );
    // Dashboard, seats, console and steering wheel, visible through the glazing.
    b.box(
      'trim',
      [0.58, 0.27, s.width * 0.76],
      [s.front + 0.1, R - 0.62, 0],
      0x24333b
    );
    for (const z of [-0.55, 0.55]) {
      b.box('trim', [0.65, 0.22, 0.65], [-0.05, R - 1.12, z], 0x233034);
      b.box('trim', [0.21, 0.8, 0.7], [-0.38, R - 0.83, z], 0x34464a);
      b.box('trim', [0.18, 0.22, 0.4], [-0.38, R - 0.32, z], 0x34464a);
    }
    b.add(
      'trim',
      new THREE.TorusGeometry(0.24, 0.035, 5, 14),
      0x1b262d,
      [s.front - 0.2, R - 0.7, 0.54],
      [0, Math.PI / 2, 0]
    );
    b.box(
      'lights',
      [0.025, 0.12, 0.36],
      [s.front - 0.21, R - 0.55, 0.54],
      0x739c93
    );
  }
  if (coupe) {
    b.box('trim', [0.6, 0.1, w * 1.75], [-L * 0.35, 0.94, 0], 0x26313c);
    for (const z of [-0.7, 0.7])
      b.box('trim', [0.13, 0.38, 0.08], [-L * 0.35, 0.73, z], 0x718286);
    if (detailed)
      for (let i = 0; i < 6; i++)
        b.box(
          'trim',
          [0.1, 0.07, w * 1.35],
          [-1.4 - i * 0.17, 0.65 + i * 0.055, 0],
          0x28333a
        );
  }
  if (taxi) {
    b.box('trim', [0.85, 0.23, 0.7], [-0.6, R + 0.2, 0], 0x243139);
    b.box('lights', [0.6, 0.14, 0.71], [-0.6, R + 0.2, 0], 0xf1c973);
    if (detailed)
      for (const side of [-1, 1])
        for (let i = 0; i < 12; i++)
          b.box(
            'trim',
            [0.22, 0.14, 0.025],
            [-1.9 + i * 0.25, 0.17, side * (w + 0.025)],
            i % 2 ? 0xd9cda7 : 0x202d33
          );
  }
  if (van && detailed) {
    for (const side of [-1, 1]) {
      b.box(
        'trim',
        [2, 0.18, 0.04],
        [-1.55, 1.18, side * (roofWidth + 0.03)],
        0x364e56
      );
      b.box(
        'trim',
        [1.3, 0.32, 0.045],
        [-1.55, 1.48, side * (roofWidth + 0.04)],
        0xe0b976
      );
      b.beam(
        'trim',
        [-0.62, 0.6, side * baseWidth],
        [-0.62, R - 0.14, side * roofWidth],
        0.025,
        0x3b5258
      );
      b.box(
        'trim',
        [0.08, 0.3, 0.05],
        [-0.8, 1.02, side * (baseWidth + 0.04)],
        0xa6b3ad
      );
    }
    for (const x of [-2.15, -1.35, -0.55])
      b.box('trim', [0.09, 0.12, w * 1.9], [x, R + 0.17, 0], 0x41575c);
  }
  if (pickup) {
    b.box('trim', [2.25, 0.11, w * 1.7], [-1.95, 0.62, 0], 0x283a3d);
    for (const side of [-1, 1]) {
      b.box('paint', [2.55, 0.52, 0.2], [-1.95, 0.78, side * w * 0.88]);
      b.beam(
        'trim',
        [-0.85, 0.8, side * w * 0.8],
        [-0.85, 1.85, side * w * 0.8],
        0.08,
        0x91a2a4
      );
    }
    b.box('paint', [0.17, 0.52, w * 1.85], [-L * 0.47, 0.78, 0]);
    b.beam(
      'trim',
      [-0.85, 1.85, -w * 0.8],
      [-0.85, 1.85, w * 0.8],
      0.08,
      0x91a2a4
    );
    if (detailed)
      for (let i = 0; i < 5; i++)
        b.box(
          'trim',
          [1.9, 0.025, 0.05],
          [-1.95, 0.69, -0.9 + i * 0.45],
          0x6d8284
        );
  }
  const kit = b.finish();
  kits.set(key, kit);
  return kit;
}
export function createStreetCar(index = 0) {
  const spec = streetCarDesign(index),
    group = new THREE.Group(),
    levels = [],
    brakes = [],
    wheels = [];
  group.name = `street-${spec.id}-${index}`;
  let far = false,
    roll = 0,
    updates = 0,
    previousSteering = NaN;
  const color = Math.floor(index / 6) % 2 ? spec.alternate : spec.paint;
  for (const [level, detailed] of [true, false].entries()) {
    const kit = buildKit(spec, detailed),
      root = new THREE.Group();
    root.name = detailed ? 'street-near' : 'street-far';
    levels.push(root);
    group.add(root);
    for (const [key, geometry] of Object.entries(kit)) {
      const material =
        key === 'paint'
          ? paint(color)
          : key === 'glass'
            ? detailed
              ? glassMaterial
              : farGlass
            : key === 'lights'
              ? lightsMaterial
              : key === 'brakes'
                ? brakeDim
                : trimMaterial;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `street-${key}`;
      root.add(mesh);
      if (key === 'brakes') brakes.push(mesh);
    }
    const wheel = new THREE.InstancedMesh(
      wheelGeometries[level],
      wheelMaterial,
      4
    );
    wheel.name = 'rolling-road-wheels';
    root.add(wheel);
    wheels.push(wheel);
    // Conservative bounds include full steering lock; no bounds recalculation per frame.
    wheel.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(),
      spec.length * 0.5 + 1
    );
  }
  function poseWheels(steering = 0) {
    for (const [i, [x, side]] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ].entries()) {
      dummy.position.set(
        x * spec.length * 0.29,
        -0.4,
        side * spec.width * 0.465
      );
      dummy.rotation.set(0, x > 0 ? -steering * 0.44 : 0, roll, 'YXZ');
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wheels[far ? 1 : 0].setMatrixAt(i, dummy.matrix);
    }
    wheels[far ? 1 : 0].instanceMatrix.needsUpdate = true;
  }
  function update(
    dt,
    {
      distance = 0,
      quality = 'BALANCED',
      speed = 0,
      steering = 0,
      braking = false,
      driven = false,
    } = {}
  ) {
    if (!group.visible && !driven) return;
    const wasFar = far;
    far =
      !driven &&
      distance >
        (quality === 'PERFORMANCE' ? 55 : quality === 'QUALITY' ? 125 : 85);
    levels[0].visible = !far;
    levels[1].visible = far;
    for (const mesh of brakes) mesh.material = braking ? brakeBright : brakeDim;
    roll = (roll - (speed * dt) / 0.55) % (Math.PI * 2);
    if (
      far !== wasFar ||
      (!far && (speed !== 0 || steering !== previousSteering))
    ) {
      poseWheels(steering);
      updates++;
    }
    previousSteering = steering;
  }
  update(0);
  far = true;
  poseWheels();
  far = false;
  return {
    group,
    spec,
    update,
    onRender(callback) {
      for (const root of levels)
        root.children.find((m) => m.name === 'street-paint').onAfterRender =
          callback;
    },
    diagnostics() {
      const level = levels[far ? 1 : 0];
      return {
        id: spec.id,
        name: spec.name,
        lod: far ? 'far' : 'near',
        roof: spec.roof,
        draws: level.children.length,
        triangles: level.children.reduce(
          (n, m) =>
            n +
            ((m.geometry.index?.count ?? m.geometry.attributes.position.count) /
              3) *
              (m.count ?? 1),
          0
        ),
        roll,
        updates,
      };
    },
  };
}
export function streetCarInventory() {
  return {
    designs: STREET_CARS.map((s) => s.id),
    kits: kits.size,
    materials: paints.size + 6,
    geometries: [...kits.values()].reduce(
      (n, k) => n + Object.keys(k).length,
      2
    ),
  };
}
