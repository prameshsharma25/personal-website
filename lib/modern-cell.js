import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = (a, b, t) => THREE.MathUtils.smoothstep(t, a, b);
const mix = THREE.MathUtils.lerp;
const TAU = Math.PI * 2;
const deformation = `
  vec3 cellShape(vec3 p, float pinch, float axis) {
    vec3 q = mix(p, p.yxz, axis);
    q.x *= 1. + .62 * pinch;
    q.yz *= 1. - .93 * pinch * exp(-p[int(axis)] * p[int(axis)] * 12.);
    return mix(q, q.yxz, axis);
  }
`;

function material(color, opacity = 1, roughness = 0.48) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.08,
    transparent: true,
    opacity,
    depthWrite: opacity === 1,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
}

function strand(points, radius, segments = 48, sides = 5) {
  return new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points),
    segments,
    radius,
    sides,
    false
  );
}

// Bake repeated structures into a handful of meshes. Daughter cells reuse
// the same geometry; only their transforms and fade uniforms are independent.
function batch(group, geometries, surface, name) {
  const pieces = geometries.map((g) => {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.deleteAttribute('uv');
    if (flat !== g) g.dispose();
    return flat;
  });
  const geometry = mergeGeometries(pieces);
  pieces.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(geometry, surface);
  mesh.name = name;
  group.add(mesh);
  return mesh;
}

function sphere(radius, position, scale = [1, 1, 1], compact = false) {
  const geometry = new THREE.SphereGeometry(
    radius,
    compact ? 12 : 20,
    compact ? 8 : 14
  );
  geometry.scale(...scale).translate(...position);
  return geometry;
}

function bead(radius, position) {
  return new THREE.IcosahedronGeometry(radius, 0).translate(...position);
}

function sheetGeometry(sample, nu, nv) {
  const positions = [],
    indices = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      positions.push(...sample(i / nu, j / nv));
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const k = j * (nu + 1) + i;
      indices.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createAnatomy(compact) {
  const anatomy = new THREE.Group();
  const er = [],
    erEdges = [],
    ribosomes = [];
  // Nested, fenestrated-looking cisternae around the nuclear envelope.
  for (let layer = 0; layer < 6; layer++) {
    const sample = (u, w) => {
      const angle = 0.65 + layer * 0.038 + w * (4.6 - layer * 0.075);
      const radius =
        0.37 +
        layer * 0.056 +
        u * (0.105 + 0.018 * Math.sin(angle * 5 + layer)) +
        0.014 * Math.sin(angle * 6 + layer * 0.6);
      return [
        -0.14 + Math.cos(angle) * radius,
        0.1 + Math.sin(angle) * radius * 0.84,
        -0.035 +
          layer * 0.026 +
          Math.sin(angle * 3 + u * 2) * 0.035 +
          u * u * Math.sin(angle * 7) * 0.024,
      ];
    };
    er.push(sheetGeometry(sample, compact ? 8 : 12, compact ? 36 : 64));
    const edge = [];
    for (let i = 0; i <= 40; i++) edge.push(V(...sample(1, i / 40)));
    erEdges.push(strand(edge, 0.012, compact ? 48 : 80));
    const n = compact ? 23 : 48;
    for (let i = 0; i < n; i++) {
      const p = sample(0.1 + ((i * 0.618) % 0.8), (i + 0.5) / n);
      p[2] += 0.012;
      ribosomes.push(bead(0.009, p));
    }
  }
  batch(anatomy, er, material('#3e789c'), 'Rough endoplasmic reticulum');
  batch(anatomy, erEdges, material('#87b6cb'), 'ER membrane edges');

  const smoothER = [];
  for (let i = 0; i < 12; i++) {
    const points = [];
    for (let j = 0; j < 24; j++) {
      const a = (j / 23) * 2.4 + i * 0.23;
      points.push(
        V(
          0.43 + Math.cos(a) * (0.16 + i * 0.011),
          0.26 + Math.sin(a) * 0.28,
          0.1 + Math.sin(a * 3 + i) * 0.055
        )
      );
    }
    smoothER.push(strand(points, 0.012, compact ? 28 : 42));
  }
  batch(anatomy, smoothER, material('#5898a9'), 'Smooth endoplasmic reticulum');

  const mitochondria = [],
    cristae = [],
    mitochondrialRims = [];
  const sites = [
    [-0.66, 0.43, 0.12, -0.65, 0.86],
    [0.54, -0.18, 0.25, 0.58, 1],
    [-0.46, -0.56, 0.12, -0.34, 0.87],
    [0.12, 0.73, -0.02, 0.2, 0.82],
    [0.57, 0.47, -0.14, 1.05, 0.72],
    [0.28, -0.72, -0.12, -0.4, 0.7],
  ];
  sites.forEach(([x, y, z, angle, scale]) => {
    const matrix = new THREE.Matrix4().compose(
      V(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, -0.12, angle)),
      V(scale, scale, scale)
    );
    // A section through each mitochondrion exposes the folded inner membrane.
    const wall = new THREE.SphereGeometry(
      1,
      compact ? 24 : 40,
      16,
      0,
      Math.PI * 2,
      Math.PI * 0.21,
      Math.PI * 0.79
    );
    wall.rotateX(Math.PI / 2).scale(0.19, 0.085, 0.075);
    mitochondria.push(wall.applyMatrix4(matrix));
    const edge = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * TAU;
      edge.push(V(Math.cos(a) * 0.173, Math.sin(a) * 0.077, 0.027));
    }
    mitochondrialRims.push(strand(edge, 0.006, 56).applyMatrix4(matrix));
    for (let fold = 0; fold < 8; fold++) {
      const along = (fold - 3.5) * 0.036;
      const width = 0.067 * Math.sqrt(1 - (along / 0.19) ** 2);
      const sample = (u, w) => [
        along + (u - 0.5) * 0.014 + Math.sin(w * Math.PI) * 0.015,
        (w - 0.5) * width * 2,
        -0.025 + Math.sin(w * Math.PI) * 0.055 + Math.cos(u * Math.PI) * 0.009,
      ];
      cristae.push(
        sheetGeometry(sample, 3, compact ? 10 : 16).applyMatrix4(matrix)
      );
    }
  });
  batch(
    anatomy,
    mitochondria,
    material('#286c91'),
    'Mitochondrial outer membranes'
  );
  batch(anatomy, cristae, material('#8bbfc4'), 'Mitochondrial cristae');
  batch(
    anatomy,
    mitochondrialRims,
    material('#b1d8db'),
    'Mitochondrial membrane rims'
  );

  const golgi = [],
    golgiEdges = [];
  for (let layer = 0; layer < 6; layer++) {
    const sample = (u, w) => {
      const x = (w - 0.5) * (0.43 - layer * 0.024);
      return [
        0.12 + x,
        -0.42 + layer * 0.034 + x * x * 1.4,
        0.15 +
          (u - 0.5) * (0.16 - layer * 0.013) +
          Math.cos(w * Math.PI * 3) * 0.007,
      ];
    };
    golgi.push(sheetGeometry(sample, 5, 30));
    const points = [];
    for (let i = 0; i <= 28; i++) points.push(V(...sample(1, i / 28)));
    golgiEdges.push(strand(points, 0.008, 32));
  }
  batch(anatomy, golgi, material('#638cae'), 'Golgi cisternae');
  batch(anatomy, golgiEdges, material('#a1c1d6'), 'Golgi rims');

  const vesicles = [],
    cores = [],
    cytoskeleton = [];
  for (let i = 0; i < (compact ? 20 : 34); i++) {
    const a = i * 2.399963;
    const r = 0.56 + (i % 5) * 0.066;
    const p = [Math.cos(a) * r, Math.sin(a) * r, Math.sin(i * 3.7) * 0.22];
    const radius = 0.018 + (i % 4) * 0.01;
    vesicles.push(sphere(radius, p, [1, 1, 1], compact));
    cores.push(sphere(radius * 0.55, p, [1, 0.9, 1], true));
  }
  batch(anatomy, vesicles, material('#77a7c7', 0.32), 'Transport vesicles');
  batch(anatomy, cores, material('#416f99'), 'Vesicle contents');
  for (let i = 0; i < (compact ? 11 : 19); i++) {
    const angle = i * 2.399963;
    const points = [];
    for (let j = 0; j <= 24; j++) {
      const a = angle + (j / 24) * 2.1;
      points.push(
        V(
          Math.cos(a) * 0.86,
          Math.sin(a) * 0.85,
          -0.15 + Math.sin(a * 2 + i) * 0.15
        )
      );
    }
    cytoskeleton.push(strand(points, 0.0026, compact ? 28 : 48, 3));
  }
  batch(
    anatomy,
    cytoskeleton,
    material('#70a0bb', 0.3),
    'Cortical cytoskeleton'
  );
  // Free ribosomes share the ER ribosome batch, avoiding hundreds of draw calls.
  for (let i = 0; i < (compact ? 90 : 210); i++) {
    const a = i * 2.399963;
    const r = 0.46 + ((i * 0.317) % 0.41);
    ribosomes.push(
      bead(0.005 + (i % 3) * 0.0015, [
        Math.cos(a) * r,
        Math.sin(a) * r,
        Math.sin(i * 1.75) * 0.3,
      ])
    );
  }
  batch(anatomy, ribosomes, material('#c0d7df'), 'Bound and free ribosomes');
  return anatomy;
}

function createNucleus(compact) {
  const group = new THREE.Group();
  const shells = [],
    pores = [],
    fibers = [],
    beads = [];
  // A front cutaway reveals dense chromatin and the nucleolus; the back of
  // the double envelope remains visible, with pores spanning both membranes.
  for (const radius of [0.345, 0.327]) {
    const geometry = new THREE.SphereGeometry(
      radius,
      compact ? 32 : 48,
      24,
      0,
      TAU,
      Math.PI * 0.3,
      Math.PI * 0.7
    );
    geometry.rotateX(Math.PI / 2);
    shells.push(geometry);
  }
  batch(group, shells, material('#547da9', 0.38), 'Double nuclear envelope');
  for (let i = 0; i < (compact ? 38 : 68); i++) {
    const z = 0.18 - (i / (compact ? 38 : 68)) * 0.49;
    const r = Math.sqrt(0.345 ** 2 - z ** 2),
      a = i * 2.399963;
    const p = V(Math.cos(a) * r, Math.sin(a) * r, z);
    const geometry = new THREE.TorusGeometry(0.015, 0.004, 5, 10);
    const matrix = new THREE.Matrix4().compose(
      p,
      new THREE.Quaternion().setFromUnitVectors(
        V(0, 0, 1),
        p.clone().normalize()
      ),
      V(1, 1, 1)
    );
    pores.push(geometry.applyMatrix4(matrix));
  }
  batch(group, pores, material('#a9c8d9'), 'Nuclear pore complexes');
  let seed = 1977;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < (compact ? 12 : 18); i++) {
    const points = [];
    const p = V(random() - 0.5, random() - 0.5, random() - 0.5)
      .normalize()
      .multiplyScalar(0.23);
    const velocity = V();
    for (let j = 0; j < 80; j++) {
      velocity
        .multiplyScalar(0.7)
        .add(
          V(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(
            0.037
          )
        );
      p.add(velocity);
      if (p.length() > 0.275) {
        p.setLength(0.275);
        velocity.addScaledVector(p, -0.075);
      }
      const fromNucleolus = p.clone().sub(V(0.055, -0.055, 0.11));
      if (fromNucleolus.length() < 0.115)
        p.copy(fromNucleolus.setLength(0.115).add(V(0.055, -0.055, 0.11)));
      points.push(p.clone());
      if (j % (compact ? 12 : 6) === 0) beads.push(bead(0.007, p.toArray()));
    }
    fibers.push(strand(points, 0.004, compact ? 90 : 140, 4));
  }
  batch(group, fibers, material('#9aafca'), 'Chromatin fibers');
  batch(group, beads, material('#b4c3d7'), 'Chromatin packing');
  const nucleolus = sphere(
    0.1,
    [0.055, -0.055, 0.11],
    [1, 0.93, 0.96],
    compact
  );
  const p = nucleolus.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setZ(
      i,
      p.getZ(i) + 0.003 * Math.sin(p.getX(i) * 190) * Math.cos(p.getY(i) * 130)
    );
  }
  nucleolus.computeVertexNormals();
  batch(group, [nucleolus], material('#476e9c', 1, 0.7), 'Nucleolus');
  return group;
}

function createMembrane(compact) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      pinch: { value: 0 },
      axis: { value: 0 },
      fade: { value: 1 },
      time: { value: 0 },
    },
    vertexShader: `${deformation}
      uniform float pinch; uniform float axis; uniform float time;
      varying vec3 local; varying vec3 norm; varying vec3 eye;
      void main() {
        vec3 p = position * (1. + .003 * sin(position.x * 19. + time * .3) * cos(position.y * 21.));
        p = cellShape(p, pinch, axis);
        local = position; norm = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(p, 1.); eye = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float fade; varying vec3 local; varying vec3 norm; varying vec3 eye;
      void main() {
        if (local.z > .32) discard;
        float rim = pow(1. - abs(dot(normalize(norm), normalize(eye))), 2.2);
        float edge = 1. - smoothstep(0., .035, abs(local.z - .32));
        float texture = .5 + .5 * sin(local.x * 170.) * sin(local.y * 156.) * sin(local.z * 161.);
        vec3 color = mix(vec3(.12, .31, .45), vec3(.49, .77, .87), rim * .7 + edge * .3);
        gl_FragColor = vec4(color, fade * (.045 + .31 * rim + .3 * edge + .025 * texture));
      }`,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, compact ? 48 : 72, compact ? 32 : 48),
    material
  );
  mesh.name = 'Cell membrane cutaway';
  return mesh;
}

function createMembraneEdge(compact) {
  const group = new THREE.Group(),
    heads = [],
    tails = [];
  const count = compact ? 190 : 340;
  const radius = Math.sqrt(1 - 0.32 ** 2);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    for (const r of [radius, radius - 0.023]) {
      heads.push(bead(0.0065, [Math.cos(a) * r, Math.sin(a) * r, 0.32]));
    }
    tails.push(
      V(Math.cos(a) * (radius - 0.006), Math.sin(a) * (radius - 0.006), 0.32),
      V(Math.cos(a) * (radius - 0.017), Math.sin(a) * (radius - 0.017), 0.32)
    );
  }
  batch(group, heads, material('#9cc6d4', 0.88), 'Membrane lipid heads');
  const lipids = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(tails),
    new THREE.LineBasicMaterial({
      color: '#699caf',
      transparent: true,
      opacity: 0.65,
    })
  );
  lipids.name = 'Membrane bilayer';
  group.add(lipids);
  return group;
}

function createDivisionStructures(compact) {
  const group = new THREE.Group();
  const chromatids = [];
  const colors = ['#e5bd78', '#a4ddec', '#e5bd78', '#a4ddec'];
  for (let i = 0; i < 4; i++)
    for (let sister = 0; sister < 2; sister++) {
      const h = i < 2 ? 0.085 : 0.065;
      const side = sister ? 1 : -1;
      const chromosomeMaterial = material(colors[i]);
      chromosomeMaterial.emissive.set(colors[i]);
      chromosomeMaterial.emissiveIntensity = 0.16;
      // The two coincident copies must not depth-occlude one another while
      // ownership transfers from the mother model to a daughter model.
      chromosomeMaterial.depthWrite = false;
      const rod = new THREE.Mesh(
        strand(
          [
            V(side * 0.034, -h, 0),
            V(side * 0.024, -h * 0.6, 0.008),
            V(0, 0, 0),
            V(side * 0.024, h * 0.6, -0.006),
            V(side * 0.034, h, 0),
          ],
          0.016,
          28,
          7
        ),
        chromosomeMaterial
      );
      rod.name = `Chromosome ${i + 1}, chromatid ${sister + 1}`;
      group.add(rod);
      chromatids.push(rod);
    }
  const positions = new Float32Array((compact ? 28 : 44) * 18 * 2 * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage)
  );
  const spindle = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({
      color: '#82cfdb',
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  );
  spindle.frustumCulled = false;
  spindle.name = 'Mitotic spindle microtubules';
  group.add(spindle);
  const poles = [];
  for (const side of [-1, 1]) {
    const centrosome = new THREE.Group();
    const rods = [];
    for (let i = 0; i < 9; i++)
      for (let pair = 0; pair < 2; pair++) {
        const a = (i / 9) * TAU;
        const geo = new THREE.CylinderGeometry(0.0035, 0.0035, 0.045, 5);
        geo.translate(Math.cos(a) * 0.014, 0, Math.sin(a) * 0.014);
        if (pair) geo.rotateZ(Math.PI / 2).translate(0.018, 0.025, 0);
        rods.push(geo);
      }
    batch(centrosome, rods, material('#d0dfdd'), 'Centriole pair');
    centrosome.position.set(side * 0.72, 0, 0.18);
    group.add(centrosome);
    poles.push(centrosome);
  }
  return { group, chromatids, spindle, poles };
}

function cloneSurfaces(group) {
  const result = group.clone(true);
  result.traverse((object) => {
    if (object.material) {
      object.material = object.material.clone();
      object.userData.opacity = object.material.opacity;
    }
  });
  return result;
}

function fadeGroup(group, alpha) {
  group.visible = alpha > 0.008;
  group.traverse((object) => {
    if (object.material)
      object.material.opacity = (object.userData.opacity ?? 1) * alpha;
  });
}

function fadeNuclearContents(nucleus, amount) {
  for (const name of ['Chromatin fibers', 'Chromatin packing', 'Nucleolus']) {
    const object = nucleus.getObjectByName(name);
    object.material.opacity *= amount;
  }
}

function makeCell(compact, anatomy, nucleus, edge) {
  const group = new THREE.Group(),
    membrane = createMembrane(compact);
  const contents = cloneSurfaces(anatomy);
  const nuclei = [cloneSurfaces(nucleus), cloneSurfaces(nucleus)];
  const membraneEdge = cloneSurfaces(edge);
  membraneEdge.traverse((object) => {
    if (!object.material) return;
    object.material.onBeforeCompile = (shader) => {
      shader.uniforms.pinch = membrane.material.uniforms.pinch;
      shader.uniforms.axis = membrane.material.uniforms.axis;
      shader.vertexShader = `uniform float pinch; uniform float axis; ${deformation}\n${shader.vertexShader}`;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed = cellShape(transformed, pinch, axis);'
      );
    };
    object.material.customProgramCacheKey = () => 'cell-membrane-edge';
  });
  contents.traverse((object) => {
    if (!object.material) return;
    object.material.onBeforeCompile = (shader) => {
      shader.uniforms.pinch = membrane.material.uniforms.pinch;
      shader.uniforms.axis = membrane.material.uniforms.axis;
      shader.vertexShader = `uniform float pinch; uniform float axis; ${deformation}\n${shader.vertexShader}`;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed = cellShape(transformed, pinch, axis);'
      );
    };
    object.material.customProgramCacheKey = () => 'cell-cytoplasm';
  });
  group.add(contents, membrane, membraneEdge, ...nuclei);
  const division = createDivisionStructures(compact);
  group.add(division.group);
  const transport = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.013, 10, 7),
    material('#9bc8d1', 0.75),
    compact ? 8 : 16
  );
  transport.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  transport.name = 'Vesicle traffic';
  group.add(transport);
  return {
    group,
    membrane,
    membraneEdge,
    contents,
    nuclei,
    division,
    transport,
  };
}

// A few representative chromosome pairs keep the sequence legible; these are
// not a human karyotype. Meiosis I keeps sister chromatids together, and the
// second division separates them. Reference: NCBI Bookshelf NBK9958 / NBK26840.
export function createModernCellStudy(compact) {
  const group = new THREE.Group();
  group.name = 'Modern cell anatomy and division';
  const anatomy = createAnatomy(compact),
    nucleus = createNucleus(compact),
    edge = createMembraneEdge(compact);
  const cells = Array.from({ length: 7 }, () =>
    makeCell(compact, anatomy, nucleus, edge)
  );
  cells.forEach((cell) => group.add(cell.group));
  // Templates own no geometry after cloning; materials are copied per cell.
  for (const template of [anatomy, nucleus, edge])
    template.traverse((object) => object.material?.dispose());
  const dummy = new THREE.Object3D();
  const nuclearOrigin = V(-0.1, 0.08, 0.09);
  const transferMatrix = new THREE.Matrix4();
  const inverseMatrix = new THREE.Matrix4();

  function recipientNuclei(parent, children) {
    return children.map((child) => ({
      center: nuclearOrigin
        .clone()
        .multiply(child.group.scale)
        .add(child.group.position)
        .sub(parent.group.position)
        .divide(parent.group.scale),
      scale: child.group.scale.x / parent.group.scale.x,
    }));
  }

  function inheritChromosomes(child, parent, side, homologs, opacity) {
    if (opacity <= 0.008 || !child.group.visible) return;
    child.division.group.visible = true;
    inverseMatrix.copy(child.division.group.matrixWorld).invert();
    child.division.chromatids.forEach((rod, index) => {
      const chromosome = Math.floor(index / 2);
      const source = parent.division.chromatids[index];
      rod.visible =
        source.visible &&
        (homologs ? chromosome % 2 === side : index % 2 === side);
      if (!rod.visible) return;
      // Both copies occupy exactly the same world-space pose during the
      // membrane crossfade, including the vertical second meiotic division.
      transferMatrix.multiplyMatrices(inverseMatrix, source.matrixWorld);
      transferMatrix.decompose(rod.position, rod.quaternion, rod.scale);
      rod.material.opacity = opacity;
    });
  }

  function animateCell(
    cell,
    t,
    progress,
    kind,
    fade = 1,
    axis = 0,
    inherited = -1,
    recipients = []
  ) {
    const { membrane, membraneEdge, contents, nuclei, division, transport } =
      cell;
    cell.group.visible = fade > 0.008;
    if (!cell.group.visible && !recipients.length) return;
    const condensation = ease(0.16, 0.28, progress);
    const aligned = ease(0.28, 0.43, progress);
    const separation = ease(0.47, 0.69, progress);
    const packing = ease(0.47, 0.76, progress);
    const pinch = ease(0.62, 0.94, progress);
    const reform = ease(0.76, 0.88, progress);
    const decondense = ease(0.98, 1.08, progress);
    membrane.material.uniforms.pinch.value = pinch;
    membrane.material.uniforms.axis.value = axis;
    membrane.material.uniforms.time.value = t;
    membrane.material.uniforms.fade.value = fade;
    fadeGroup(membraneEdge, fade);
    fadeGroup(contents, fade * (1 - pinch * 0.35));
    contents.rotation.z = Math.sin(t * 0.09) * 0.008;
    nuclei.forEach((object, i) => {
      const alpha = i ? reform : Math.max(1 - condensation, reform);
      fadeGroup(object, alpha * fade);
      object.position.copy(reform > 0 ? recipients[i].center : nuclearOrigin);
      object.scale.setScalar(reform > 0 ? recipients[i].scale : 1);
      object.rotation.z = Math.sin(t * 0.055) * 0.035;
      if (reform > 0) fadeNuclearContents(object, decondense);
    });
    division.group.rotation.z = (axis * Math.PI) / 2;
    division.group.visible = condensation > 0 && decondense < 1;
    const chrFade = fade * condensation * (1 - decondense);
    division.chromatids.forEach((rod, index) => {
      const chromosome = Math.floor(index / 2),
        sister = index % 2;
      const homolog = chromosome % 2,
        pair = Math.floor(chromosome / 2);
      const keep = inherited < 0 || homolog === inherited;
      rod.visible = keep;
      const direction =
        kind === 'meiosis-I' ? (homolog ? 1 : -1) : sister ? 1 : -1;
      const row =
        kind === 'meiosis-I' || inherited >= 0
          ? (pair - 0.5) * 0.36
          : (chromosome - 1.5) * 0.22;
      const x = kind === 'meiosis-I' ? (homolog ? 0.045 : -0.045) : 0;
      const recipient = recipients[direction > 0 ? 1 : 0];
      const target = recipient
        ? recipient.center.clone()
        : V(direction * 0.64, 0, 0.09);
      if (axis) target.applyAxisAngle(V(0, 0, 1), -Math.PI / 2);
      const ratio = recipient?.scale ?? 1;
      // Keep the individual chromosomes distinct as they settle inside a
      // smaller nucleus: four singles use two columns, two pairs use one.
      const column =
        kind === 'mitosis' && inherited < 0 ? (homolog - 0.5) * 0.18 : 0;
      const chromosomeScale = mix(1, ratio, packing);
      rod.position.set(
        mix(
          mix(Math.sin(chromosome * 2.4) * 0.18, x, aligned),
          target.x + column * ratio,
          separation
        ) +
          (sister ? 0.014 : -0.014) *
            chromosomeScale *
            (kind === 'meiosis-I' ? 1 : 1 - separation),
        mix(
          mix(Math.cos(chromosome * 2.4) * 0.16, row, aligned),
          target.y + (pair - 0.5) * 0.24 * ratio,
          packing
        ),
        mix(0.24, target.z + 0.12 * ratio, separation)
      );
      rod.rotation.set(0, 0, mix((chromosome - 1.5) * 0.4, 0, aligned));
      rod.scale.setScalar(chromosomeScale);
      rod.material.opacity = chrFade;
    });
    division.poles.forEach((pole, i) => {
      pole.position.x = (i ? 1 : -1) * (0.66 + separation * 0.15);
      fadeGroup(pole, chrFade * (1 - reform));
    });
    const attribute = division.spindle.geometry.attributes.position;
    const lineCount = compact ? 28 : 44;
    let cursor = 0;
    for (let i = 0; i < lineCount; i++) {
      const side = i % 2 ? 1 : -1;
      const k =
        kind === 'meiosis-I'
          ? (Math.floor(i / 2) % 2) * 2 + (side > 0 ? 1 : 0)
          : inherited >= 0
            ? (Math.floor(i / 2) % 2) * 2 + inherited
            : Math.floor(i / 2) % 4;
      const rod = division.chromatids[k * 2 + (side > 0 ? 1 : 0)];
      const start = V(side * (0.66 + separation * 0.15), 0, 0.18);
      const end =
        i < 16
          ? rod.position
          : V(-side * 0.15, Math.sin(i * 2.4) * 0.38, Math.cos(i * 2.4) * 0.3);
      for (let j = 0; j < 18; j++)
        for (const u of [j / 18, (j + 1) / 18]) {
          attribute.setXYZ(
            cursor++,
            mix(start.x, end.x, u),
            mix(start.y, end.y, u) +
              Math.sin(u * Math.PI) * Math.sin(i * 2.4) * 0.12,
            mix(start.z, end.z, u) - Math.sin(u * Math.PI) * 0.03
          );
        }
    }
    attribute.needsUpdate = true;
    division.spindle.material.opacity = 0.38 * chrFade * aligned * (1 - reform);
    transport.visible = pinch < 0.6;
    transport.material.opacity = 0.75 * fade;
    for (let i = 0; i < transport.count; i++) {
      const a = i * 2.399963 + t * 0.06;
      const r = 0.54 + (i % 4) * 0.08;
      dummy.position.set(
        Math.cos(a) * r,
        Math.sin(a) * r,
        0.2 + Math.sin(t * 0.18 + i) * 0.08
      );
      dummy.updateMatrix();
      transport.setMatrixAt(i, dummy.matrix);
    }
    transport.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    update(time, meiosis, still = false) {
      if (still) time = 0;
      // Start on the anatomy, hold each major event, then dissolve before the
      // next cycle. Changing modes starts a new cycle in the parent renderer.
      const cycle = still
        ? 0
        : (time % (meiosis ? 58 : 36)) / (meiosis ? 58 : 36);
      const fade = 1 - ease(0.965, 1, cycle);
      const first = meiosis
        ? Math.min(1.1, cycle / 0.52)
        : Math.min(1.1, cycle / 0.9);
      const handoff = ease(0.86, 0.98, first);
      const second = meiosis ? Math.max(0, (cycle - 0.53) / 0.4) : 0;
      const secondHandoff = ease(0.86, 0.98, second);
      group.position.y = 0.42;
      group.rotation.set(0.21, -0.1 + Math.sin(time * 0.035) * 0.035, -0.08);
      cells[0].group.position.set(0, 0, 0);
      cells[0].group.scale.setScalar(1.82 - ease(0.4, 0.9, first) * 0.25);
      for (let i = 0; i < 2; i++) {
        const cell = cells[i + 1],
          side = i ? 1 : -1;
        cell.group.position.set(side * (1.03 + handoff * 0.16), 0, 0);
        cell.group.scale.setScalar(meiosis ? 0.86 : 1.02);
      }
      for (let i = 0; i < 4; i++) {
        const cell = cells[i + 3];
        cell.group.position.set(
          (i % 2 ? 1 : -1) * 1.19,
          (i < 2 ? 1 : -1) * 0.72,
          0
        );
        cell.group.scale.setScalar(0.62);
      }
      const daughters = [cells[1], cells[2]];
      // Meiosis II is vertical: negative spindle pole -> lower cell.
      const grandchildren = [
        [cells[5], cells[3]],
        [cells[6], cells[4]],
      ];
      animateCell(
        cells[0],
        time,
        first,
        meiosis ? 'meiosis-I' : 'mitosis',
        (1 - handoff) * fade,
        0,
        -1,
        recipientNuclei(cells[0], daughters)
      );
      daughters.forEach((cell, i) => {
        animateCell(
          cell,
          time + i,
          second,
          'meiosis-II',
          handoff * (1 - secondHandoff) * fade,
          1,
          meiosis ? i : -1,
          meiosis ? recipientNuclei(cell, grandchildren[i]) : []
        );
        if (handoff > 0)
          fadeNuclearContents(cell.nuclei[0], ease(0.98, 1.08, first));
      });
      for (let i = 0; i < 4; i++) {
        animateCell(cells[i + 3], time + i, 0, 'mitosis', secondHandoff * fade);
        if (secondHandoff > 0)
          fadeNuclearContents(cells[i + 3].nuclei[0], ease(0.98, 1.08, second));
      }
      group.updateMatrixWorld(true);
      daughters.forEach((cell, side) =>
        inheritChromosomes(
          cell,
          cells[0],
          side,
          meiosis,
          handoff * (1 - ease(0.98, 1.08, first)) * fade
        )
      );
      if (meiosis)
        grandchildren.forEach((pair, lineage) => {
          pair.forEach((cell, side) =>
            inheritChromosomes(
              cell,
              daughters[lineage],
              side,
              false,
              secondHandoff * (1 - ease(0.98, 1.08, second)) * fade
            )
          );
        });
      let phase = 'A cell at work';
      if (cycle >= 0.965) phase = 'The cycle continues';
      else if (secondHandoff > 0.99)
        phase = 'Four cells · half the chromosome sets';
      else if (second > 0.16)
        phase =
          second > 0.62
            ? 'Meiosis II · cells divide again'
            : second > 0.47
              ? 'Meiosis II · sisters separate'
              : 'Meiosis II · a second spindle';
      else if (handoff > 0.99)
        phase = meiosis
          ? 'Two cells · sisters still joined'
          : 'Two cells · the same chromosome sets';
      else if (first > 0.76) phase = 'New nuclei · a dividing membrane';
      else if (first > 0.47)
        phase = meiosis
          ? 'Meiosis I · homologs separate'
          : 'Anaphase · sisters separate';
      else if (first > 0.28) phase = 'Metaphase · chromosomes align';
      else if (first > 0.16) phase = 'Prophase · chromosomes condense';
      return {
        phase,
        visibleCells: cells.filter((cell) => cell.group.visible).length,
      };
    },
  };
}
