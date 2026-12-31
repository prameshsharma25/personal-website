import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  CSS2DRenderer,
  CSS2DObject,
} from 'three/addons/renderers/CSS2DRenderer.js';

import { cellStructures as details } from './data';

/**
 * @param {HTMLElement} mount
 * @param {(id: import('./data').CellStructureId) => void} onSelect
 * @param {() => void} onError
 */
export function mountCellAtlas(mount, onSelect = () => {}, onError = () => {}) {
  const root = mount;
  const compact = matchMedia('(max-width: 700px)').matches;
  let disposed = false;
  let inView = true;
  let cameraTween = null;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const listenerController = new AbortController();
  const listen = (target, type, handler) =>
    target.addEventListener(type, handler, {
      signal: listenerController.signal,
    });
  let frameId = 0;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#edf2e9');
  scene.fog = new THREE.FogExp2('#071326', 0.012);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 120);
  camera.position.set(7.7, 4.7, 10.0);
  const renderer = new THREE.WebGLRenderer({
    antialias: !compact,
    alpha: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, compact ? 1 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.32;
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  mount.appendChild(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(1, 1);
  labelRenderer.domElement.style.position = 'absolute';
  labelRenderer.domElement.style.inset = '0';
  labelRenderer.domElement.style.pointerEvents = 'none';
  mount.appendChild(labelRenderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.enableZoom = true;
  controls.zoomSpeed = 0.8;
  controls.enablePan = false;
  renderer.domElement.style.touchAction = 'none';
  controls.dampingFactor = 0.055;
  controls.minDistance = 3.5;
  controls.maxDistance = 42;
  controls.maxPolarAngle = Math.PI * 0.88;
  controls.target.set(0, 0, 0);
  controls.addEventListener('start', () => {
    cameraTween = null;
  });

  // A soft, studio-like lighting rig gives the membranes a glassy edge and
  // makes the saturated organelle materials read as rounded 3D objects.
  scene.add(new THREE.HemisphereLight('#dcecff', '#18213b', 2.15));
  const keyLight = new THREE.DirectionalLight('#fff1dc', 3.25);
  keyLight.position.set(-5, 8, 9);
  keyLight.castShadow = true;
  scene.add(keyLight);
  const coolFill = new THREE.DirectionalLight('#73c8ff', 2.0);
  coolFill.position.set(7, 2, 5);
  scene.add(coolFill);
  const lavenderRim = new THREE.PointLight('#8b7cff', 58, 20, 2);
  lavenderRim.position.set(-4, 2, -5);
  if (!compact) scene.add(lavenderRim);
  const warmRim = new THREE.PointLight('#ffb45c', 42, 18, 2);
  warmRim.position.set(5, -3, 4);
  if (!compact) scene.add(warmRim);
  const frontSoft = new THREE.PointLight('#9de8ff', 26, 15, 2);
  frontSoft.position.set(0, 1, 8);
  if (!compact) scene.add(frontSoft);

  const cellRoot = new THREE.Group();
  cellRoot.rotation.set(-0.035, -0.12, 0.02);
  scene.add(cellRoot);
  const pickables = [];
  const organelleGroups = new Map();
  const labels = new Map();
  const materialsToRestore = new Map();
  let selectedId = 'nucleus';
  let labelsEnabled = true;
  let pointerDown = null;
  const activePointers = new Set();

  const mat = (color, roughness = 0.32, metalness = 0.025, extra = {}) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness,
      metalness,
      clearcoat: 0.72,
      clearcoatRoughness: 0.2,
      ...extra,
    });
  const addMesh = (parent, geometry, material, organelleId, name = '') => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name || organelleId || 'cell-mesh';
    mesh.userData.organelleId = organelleId;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    if (organelleId) pickables.push(mesh);
    return mesh;
  };
  const sphereGeometry = new THREE.SphereGeometry(
    1,
    compact ? 16 : 24,
    compact ? 12 : 18
  );
  const sphere = (
    parent,
    position,
    scale,
    color,
    organelleId,
    materialOptions = {}
  ) => {
    const mesh = addMesh(
      parent,
      sphereGeometry,
      mat(color, 0.27, 0.025, materialOptions),
      organelleId
    );
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    return mesh;
  };
  const makeOrgan = (id, position = [0, 0, 0]) => {
    const group = new THREE.Group();
    group.position.set(...position);
    group.userData.organelleId = id;
    cellRoot.add(group);
    organelleGroups.set(id, group);
    return group;
  };
  const addTube = (
    parent,
    points,
    radius,
    color,
    organelleId,
    tubularSegments = 48,
    materialOptions = {}
  ) => {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p))
    );
    const geometry = new THREE.TubeGeometry(
      curve,
      compact ? Math.ceil(tubularSegments / 2) : tubularSegments,
      radius,
      compact ? 6 : 8,
      false
    );
    return addMesh(
      parent,
      geometry,
      mat(color, 0.24, 0.02, materialOptions),
      organelleId
    );
  };
  // Flattened, rounded membrane ribbons are used for ER and Golgi cisternae.
  const addRibbon = (
    parent,
    points,
    width,
    thickness,
    color,
    organelleId,
    tubularSegments = 64,
    materialOptions = {}
  ) => {
    // An elliptical swept surface: broad across the cisterna and very thin through
    // its depth. This reads more like a membrane sheet than a cylindrical tube.
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p))
    );
    tubularSegments = compact
      ? Math.ceil(tubularSegments / 2)
      : tubularSegments;
    const frames = curve.computeFrenetFrames(tubularSegments, false);
    const radialSegments = compact ? 8 : 12;
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i <= tubularSegments; i++) {
      const t = i / tubularSegments;
      const center = curve.getPointAt(t);
      const normal = frames.normals[i];
      const binormal = frames.binormals[i];
      for (let j = 0; j <= radialSegments; j++) {
        const a = (j / radialSegments) * Math.PI * 2;
        const v = normal
          .clone()
          .multiplyScalar(Math.cos(a) * width)
          .add(binormal.clone().multiplyScalar(Math.sin(a) * thickness));
        positions.push(center.x + v.x, center.y + v.y, center.z + v.z);
        uvs.push(t, j / radialSegments);
        if (i < tubularSegments && j < radialSegments) {
          const a0 = i * (radialSegments + 1) + j;
          const b0 = a0 + radialSegments + 1;
          indices.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(positions, 3)
    );
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return addMesh(
      parent,
      geometry,
      mat(color, 0.3, 0.01, { side: THREE.DoubleSide, ...materialOptions }),
      organelleId
    );
  };
  const addLabel = (id, position, labelText = details[id].name) => {
    const element = root.ownerDocument.createElement('div');
    element.className = 'cell-label';
    element.textContent = labelText;
    const label = new CSS2DObject(element);
    label.position.set(...position);
    organelleGroups.get(id).add(label);
    labels.set(id, element);
  };

  // Cell boundary: a thin phospholipid bilayer around a softly irregular cell.
  // The cytosol is deliberately subtle so internal structures remain readable.
  function organicSphereGeometry(radius = 1, amplitude = 0.035) {
    const geometry = new THREE.SphereGeometry(
      radius,
      compact ? 36 : 56,
      compact ? 24 : 40
    );
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i);
      const n =
        Math.sin(x * 7.4 + z * 3.1) * Math.cos(y * 6.1 - z * 4.3) +
        0.42 * Math.sin(y * 12.3 + x * 4.5) * Math.cos(z * 8.2);
      const factor = 1 + amplitude * n;
      position.setXYZ(i, x * factor, y * factor, z * factor);
    }
    geometry.computeVertexNormals();
    return geometry;
  }
  const cellScale = [4.05, 2.78, 3.3];
  const membraneGroup = makeOrgan('membrane');
  const cytosol = addMesh(
    cellRoot,
    organicSphereGeometry(1, 0.024),
    new THREE.MeshPhysicalMaterial({
      color: '#b98c67',
      roughness: 0.56,
      metalness: 0,
      transparent: true,
      opacity: 0.075,
      transmission: 0,
      thickness: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    null,
    'cytosol-volume'
  );
  cytosol.scale.set(
    cellScale[0] * 0.982,
    cellScale[1] * 0.982,
    cellScale[2] * 0.982
  );
  cytosol.userData.pickable = false;
  const membrane = addMesh(
    membraneGroup,
    organicSphereGeometry(1, 0.035),
    new THREE.MeshPhysicalMaterial({
      color: '#9edbff',
      roughness: 0.2,
      metalness: 0.015,
      transparent: true,
      opacity: 0.105,
      transmission: 0,
      thickness: 0.16,
      ior: 1.34,
      clearcoat: 1,
      clearcoatRoughness: 0.09,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    'membrane',
    'plasma-membrane-bilayer'
  );
  membrane.scale.set(...cellScale);
  const membranePickIndex = pickables.indexOf(membrane);
  if (membranePickIndex >= 0) pickables.splice(membranePickIndex, 1);
  // Two extremely close surfaces imply the two leaflets of the bilayer without
  // making the membrane look like a thick cell wall.
  const innerMembrane = new THREE.Mesh(
    organicSphereGeometry(1, 0.032),
    new THREE.MeshPhysicalMaterial({
      color: '#f1d5ff',
      roughness: 0.34,
      transparent: true,
      opacity: 0.055,
      side: THREE.BackSide,
      depthWrite: false,
    })
  );
  innerMembrane.scale.set(
    cellScale[0] * 0.992,
    cellScale[1] * 0.992,
    cellScale[2] * 0.992
  );
  innerMembrane.userData.pickable = false;
  cellRoot.add(innerMembrane);
  const membraneRim = new THREE.Mesh(
    organicSphereGeometry(1, 0.035),
    new THREE.MeshBasicMaterial({
      color: '#9ad6ff',
      wireframe: true,
      transparent: true,
      opacity: 0.035,
    })
  );
  membraneRim.scale.set(
    cellScale[0] * 1.002,
    cellScale[1] * 1.002,
    cellScale[2] * 1.002
  );
  membraneRim.userData.pickable = false;
  cellRoot.add(membraneRim);
  // A few membrane-spanning proteins make the boundary read as a living bilayer.
  const channelMaterial = mat('#65c9e8', 0.25, 0.025, {
    emissive: '#145b87',
    emissiveIntensity: 0.16,
  });
  const channelPositions = [
    [-2.75, 0.55],
    [-1.55, 1.92],
    [0.15, 2.35],
    [1.85, 1.78],
    [3.15, 0.45],
    [2.65, -1.35],
    [0.9, -2.25],
    [-1.1, -2.25],
    [-2.95, -1.05],
  ];
  for (const [x, y] of channelPositions) {
    const nx = x / cellScale[0],
      ny = y / cellScale[1];
    const nz = Math.sqrt(Math.max(0.06, 1 - nx * nx - ny * ny));
    const z = nz * cellScale[2];
    const normal = new THREE.Vector3(
      x / cellScale[0] ** 2,
      y / cellScale[1] ** 2,
      z / cellScale[2] ** 2
    ).normalize();
    const protein = addMesh(
      membraneGroup,
      new THREE.CylinderGeometry(0.075, 0.09, 0.3, 16),
      channelMaterial,
      'membrane',
      'membrane-protein-channel'
    );
    protein.position.set(x, y, z);
    protein.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
  }
  // Nucleus: a translucent double-envelope with visible chromatin, pores, and nucleolus.
  const nucleus = makeOrgan('nucleus', [-0.35, 0.52, -0.08]);
  sphere(nucleus, [0, 0, 0], [1.34, 1.19, 1.15], '#9168d9', 'nucleus', {
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    roughness: 0.22,
    clearcoat: 1,
    emissive: '#30145f',
    emissiveIntensity: 0.22,
  });
  sphere(
    nucleus,
    [-0.04, -0.02, 0.015],
    [1.24, 1.095, 1.055],
    '#b28be9',
    'nucleus',
    {
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      roughness: 0.26,
    }
  );
  const nuclearOutline = new THREE.Mesh(
    new THREE.SphereGeometry(1.355, 64, 48),
    new THREE.MeshBasicMaterial({
      color: '#d5b7ff',
      wireframe: true,
      transparent: true,
      opacity: 0.1,
    })
  );
  nuclearOutline.scale.set(1, 0.88, 0.85);
  nucleus.add(nuclearOutline);
  // Nuclear pore complexes are shown as small rings crossing the envelope.
  for (let i = 0; i < 28; i++) {
    const phi = Math.acos(-1 + (2 * (i + 0.5)) / 28);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const x = 1.355 * Math.sin(phi) * Math.cos(theta);
    const y = 1.16 * Math.cos(phi);
    const z = 1.12 * Math.sin(phi) * Math.sin(theta);
    const normal = new THREE.Vector3(
      x / 1.355 ** 2,
      y / 1.16 ** 2,
      z / 1.12 ** 2
    ).normalize();
    const pore = addMesh(
      nucleus,
      new THREE.TorusGeometry(0.052, 0.012, 8, 18),
      mat('#e9d6ff', 0.24, 0.01, {
        emissive: '#a46aff',
        emissiveIntensity: 0.25,
      }),
      'nucleus',
      'nuclear-pore-complex'
    );
    pore.position.set(x, y, z);
    pore.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  }
  // Chromatin strands inside the nuclear compartment.
  for (let i = 0; i < 13; i++) {
    const pts = [];
    for (let j = 0; j < 12; j++) {
      const t = (j / 11) * Math.PI * 2;
      const r = 0.38 + 0.22 * Math.sin(i * 1.73 + t * 2.1);
      pts.push([
        Math.cos(t + i * 0.49) * r,
        Math.sin(t * 1.31 + i) * 0.63,
        Math.sin(t + i * 0.63) * 0.58,
      ]);
    }
    addTube(nucleus, pts, 0.014, i % 2 ? '#edc9fb' : '#b6a1f4', 'nucleus', 34, {
      emissive: '#7444b8',
      emissiveIntensity: 0.14,
    });
  }

  const nucleolus = makeOrgan('nucleolus', [-0.06, 0.32, 0.72]);
  sphere(nucleolus, [0, 0, 0], [0.43, 0.39, 0.38], '#572e9b', 'nucleolus', {
    roughness: 0.22,
    clearcoat: 1,
    emissive: '#35116c',
    emissiveIntensity: 0.35,
  });
  sphere(
    nucleolus,
    [-0.08, 0.09, 0.13],
    [0.25, 0.23, 0.2],
    '#8654cb',
    'nucleolus',
    {
      transparent: true,
      opacity: 0.55,
      roughness: 0.24,
    }
  );
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7;
    sphere(
      nucleolus,
      [Math.cos(a) * 0.23, Math.sin(a) * 0.19, 0.19],
      [0.045, 0.045, 0.045],
      '#d7b4ff',
      'nucleolus',
      { emissive: '#8c4bdb', emissiveIntensity: 0.32 }
    );
  }

  // Ribosomes are depicted as two unequal subunits rather than single beads.
  const ribosomeLargeGeometry = new THREE.SphereGeometry(1, 16, 12);
  const ribosomeSmallGeometry = new THREE.SphereGeometry(1, 14, 10);
  const ribosomeLargeMaterial = mat('#f4d58e', 0.34, 0.015, {
    emissive: '#81531b',
    emissiveIntensity: 0.11,
  });
  const ribosomeSmallMaterial = mat('#ffe8b8', 0.31, 0.01, {
    emissive: '#9a692d',
    emissiveIntensity: 0.1,
  });
  function addRibosomeParticle(parent, position, scale = 0.035) {
    const particle = new THREE.Group();
    particle.position.set(...position);
    parent.add(particle);
    const large = addMesh(
      particle,
      ribosomeLargeGeometry,
      ribosomeLargeMaterial,
      'ribosome',
      'ribosome-large-subunit'
    );
    large.scale.set(scale * 1.3, scale * 0.88, scale);
    const small = addMesh(
      particle,
      ribosomeSmallGeometry,
      ribosomeSmallMaterial,
      'ribosome',
      'ribosome-small-subunit'
    );
    small.position.set(scale * 0.58, scale * 0.49, scale * 0.08);
    small.scale.set(scale * 0.83, scale * 0.68, scale * 0.78);
    return particle;
  }

  // Rough ER: flattened cisternae arranged around the lower and lateral surface
  // of the nucleus. Their ribosome-studded cytosolic faces remain visible.
  const roughER = makeOrgan('roughER', [-0.1, -0.55, 0.72]);
  const roughPaths = [
    [
      [-1.52, 0.18, -0.08],
      [-1.27, 0.48, -0.02],
      [-0.78, 0.56, 0.02],
      [-0.18, 0.47, 0.05],
      [0.48, 0.22, 0.08],
      [1.18, -0.06, 0.07],
    ],
    [
      [-1.5, -0.1, 0.04],
      [-1.12, 0.18, 0.15],
      [-0.52, 0.22, 0.18],
      [0.12, 0.05, 0.2],
      [0.82, -0.23, 0.17],
      [1.36, -0.48, 0.08],
    ],
    [
      [-1.32, -0.38, 0.13],
      [-0.95, -0.12, 0.23],
      [-0.36, -0.16, 0.27],
      [0.27, -0.34, 0.27],
      [0.91, -0.58, 0.22],
      [1.28, -0.76, 0.09],
    ],
    [
      [-1.02, -0.68, 0.1],
      [-0.65, -0.46, 0.23],
      [-0.08, -0.5, 0.28],
      [0.48, -0.66, 0.26],
      [0.92, -0.88, 0.17],
      [1.08, -1.02, 0.03],
    ],
    [
      [-0.62, -0.94, -0.02],
      [-0.28, -0.78, 0.14],
      [0.19, -0.8, 0.22],
      [0.62, -0.98, 0.16],
      [0.84, -1.15, 0.02],
    ],
  ];
  roughPaths.forEach((path, i) => {
    addRibbon(
      roughER,
      path,
      0.145 - i * 0.008,
      0.027,
      i % 2 ? '#e98532' : '#ffad4b',
      'roughER',
      76,
      {
        roughness: 0.29,
        clearcoat: 0.68,
        emissive: '#6c2f0c',
        emissiveIntensity: 0.08,
      }
    );
    // A brighter edge catches the light and helps each flattened cisterna read as a sheet.
    addRibbon(
      roughER,
      path.map(([x, y, z]) => [x, y - 0.13, z + 0.025]),
      0.018,
      0.009,
      '#ffd08a',
      'roughER',
      76,
      { roughness: 0.28 }
    );
  });
  // Continuous membrane necks visually join the rough ER to the outer nuclear envelope.
  [
    [
      [0.57, -0.1, 0.72],
      [0.72, -0.25, 0.78],
      [0.78, -0.43, 0.82],
      [0.76, -0.65, 0.83],
    ],
    [
      [-0.84, -0.03, 0.69],
      [-0.96, -0.19, 0.75],
      [-0.98, -0.38, 0.78],
      [-0.88, -0.55, 0.81],
    ],
  ].forEach((path) =>
    addRibbon(cellRoot, path, 0.065, 0.025, '#f3a04a', 'roughER', 36, {
      roughness: 0.3,
    })
  );
  // Ribosomes attach to the cytosolic face of the rough ER; their two subunits are visible.
  roughPaths.forEach((path, pathIndex) => {
    const curve = new THREE.CatmullRomCurve3(
      path.map((p) => new THREE.Vector3(...p))
    );
    for (let i = 0; i < 17; i++) {
      const t = (i + 0.35) / 17.7;
      const p = curve.getPointAt(t);
      addRibosomeParticle(
        roughER,
        [p.x + Math.sin(i * 1.7 + pathIndex) * 0.045, p.y + 0.13, p.z + 0.065],
        0.026
      );
    }
  });

  // Smooth ER: a connected, branching tubular membrane network without ribosomes.
  const smoothER = makeOrgan('smoothER', [1.42, -0.48, 0.22]);
  const smoothPaths = [
    [
      [-0.72, -0.16, 0.04],
      [-0.49, 0.12, 0.12],
      [-0.12, 0.28, 0.16],
      [0.28, 0.18, 0.12],
      [0.62, -0.08, 0.02],
      [0.88, -0.34, -0.08],
    ],
    [
      [-0.5, 0.38, -0.12],
      [-0.2, 0.62, -0.05],
      [0.17, 0.58, 0.03],
      [0.48, 0.36, 0.05],
      [0.76, 0.12, -0.04],
    ],
    [
      [-0.38, -0.46, 0.14],
      [-0.08, -0.26, 0.2],
      [0.28, -0.28, 0.17],
      [0.62, -0.5, 0.06],
      [0.82, -0.72, -0.08],
    ],
    [
      [-0.02, -0.04, 0.25],
      [0.2, 0.16, 0.29],
      [0.48, 0.1, 0.23],
      [0.7, -0.12, 0.14],
    ],
    [
      [-0.78, 0.02, -0.2],
      [-0.94, 0.28, -0.24],
      [-0.74, 0.53, -0.19],
      [-0.43, 0.6, -0.13],
    ],
    [
      [0.36, 0.47, -0.22],
      [0.64, 0.62, -0.3],
      [0.92, 0.55, -0.36],
      [1.08, 0.3, -0.39],
    ],
  ];
  smoothPaths.forEach((path, i) =>
    addTube(
      smoothER,
      path,
      0.052 - (i % 2) * 0.006,
      i % 2 ? '#f6ae52' : '#ffd078',
      'smoothER',
      64,
      {
        roughness: 0.25,
        clearcoat: 0.9,
        emissive: '#8a4a12',
        emissiveIntensity: 0.12,
      }
    )
  );
  // A narrow transition tubule links the smooth network to the ER sheet system.
  addTube(
    cellRoot,
    [
      [1.12, -1.16, 0.79],
      [0.98, -0.96, 0.65],
      [0.88, -0.76, 0.48],
      [0.78, -0.64, 0.3],
    ],
    0.052,
    '#f4b45f',
    'smoothER',
    44,
    { emissive: '#8a4a12', emissiveIntensity: 0.12 }
  );

  // Golgi apparatus: five distinct flattened, curved cisternae stacked in parallel.
  const golgi = makeOrgan('golgi', [-2.12, -0.56, 0.35]);
  function createGolgiCisterna(layer) {
    const shape = new THREE.Shape();
    shape.moveTo(-0.82, -0.13);
    shape.bezierCurveTo(-0.72, 0.13, -0.28, 0.24, 0.16, 0.18);
    shape.bezierCurveTo(0.48, 0.14, 0.72, -0.02, 0.84, -0.2);
    shape.bezierCurveTo(0.62, -0.11, 0.39, -0.015, 0.08, 0.02);
    shape.bezierCurveTo(-0.3, 0.065, -0.62, 0.005, -0.82, -0.13);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.018,
      bevelThickness: 0.014,
      curveSegments: 18,
    });
    geometry.translate(0, 0, -0.0225);
    const layerSpread = 1 - Math.abs(layer - 2) * 0.055;
    const colors = ['#d8c64b', '#e8d85b', '#d8c64b', '#eadb68', '#d8c64b'];
    const mesh = addMesh(
      golgi,
      geometry,
      mat(colors[layer], 0.28, 0.02, {
        clearcoat: 0.85,
        emissive: '#66531b',
        emissiveIntensity: 0.12,
      }),
      'golgi',
      'golgi-cisterna'
    );
    mesh.position.set(
      (layer - 2) * 0.018,
      (layer - 2) * 0.105,
      (layer - 2) * 0.09
    );
    mesh.scale.set(layerSpread, layerSpread, 1);
  }
  for (let layer = 0; layer < 5; layer++) createGolgiCisterna(layer);
  // Vesicles bud from the curved rims of the cis and trans faces.
  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 1 : -1;
    const t = Math.floor(i / 2) / 8;
    const y = -0.35 + t * 0.66 + Math.sin(i * 1.9) * 0.035;
    const x = side * (0.78 + 0.09 * Math.cos(i * 2.1));
    const z = 0.18 + Math.cos(i * 1.35) * 0.15;
    const r = 0.035 + (i % 3) * 0.012;
    sphere(
      golgi,
      [x, y, z],
      [r, r, r],
      i % 2 ? '#f5dc76' : '#eac45b',
      'golgi',
      {
        roughness: 0.22,
        clearcoat: 1,
        emissive: '#8b671e',
        emissiveIntensity: 0.15,
      }
    );
  }

  // Mitochondria: double-membrane beans with an inner matrix and folded cristae.
  function createMito(position, rotation, scale = 1, tilt = 0) {
    const g = makeOrgan('mitochondrion', position);
    g.rotation.z = rotation;
    g.rotation.y = tilt;
    g.scale.setScalar(scale);
    sphere(g, [0, 0, 0], [0.98, 0.49, 0.43], '#075b9d', 'mitochondrion', {
      roughness: 0.24,
      clearcoat: 1,
      emissive: '#032d5b',
      emissiveIntensity: 0.32,
    });
    // Matrix sits inside the outer membrane, leaving a narrow intermembrane-space rim.
    sphere(g, [0, 0, 0.005], [0.86, 0.385, 0.34], '#1688c1', 'mitochondrion', {
      roughness: 0.28,
      clearcoat: 0.72,
      emissive: '#07517e',
      emissiveIntensity: 0.2,
    });
    // Cristae are repeated inward folds of the inner membrane, modeled as thin curved sheets.
    for (let i = 0; i < 7; i++) {
      const x = -0.61 + i * 0.2;
      const fold = [
        [x - 0.08, -0.245, 0.19],
        [x - 0.14, -0.12, 0.235],
        [x - 0.06, -0.005, 0.25],
        [x + 0.08, 0.105, 0.235],
        [x + 0.1, 0.22, 0.18],
      ];
      addRibbon(
        g,
        fold,
        0.064,
        0.018,
        i % 2 ? '#8ee6ff' : '#b6f1ff',
        'mitochondrion',
        32,
        {
          roughness: 0.24,
          clearcoat: 1,
          emissive: '#2f9fce',
          emissiveIntensity: 0.28,
        }
      );
    }
    // Small ATP-synthase-like particles are distributed along the cristae surface.
    for (let i = 0; i < 10; i++) {
      const x = -0.68 + i * 0.15;
      sphere(
        g,
        [x, i % 2 ? 0.19 : -0.18, 0.25],
        [0.018, 0.018, 0.018],
        '#d6f8ff',
        'mitochondrion',
        {
          emissive: '#71d9ff',
          emissiveIntensity: 0.32,
          roughness: 0.2,
        }
      );
    }
    return g;
  }
  createMito([-1.38, -1.22, 0.72], -0.12, 0.92, 0.12);
  createMito([1.75, -1.13, 0.74], 0.48, 1.03, -0.1);
  createMito([2.2, 0.9, -1.22], -0.45, 0.72, 0.2);

  // Lysosome and peroxisome: enzyme-filled vesicles with glossy membranes.
  const lysosome = makeOrgan('lysosome', [-2.88, -0.5, 0.85]);
  sphere(lysosome, [0, 0, 0], [0.34, 0.34, 0.34], '#d65aa9', 'lysosome', {
    roughness: 0.18,
    clearcoat: 1,
    emissive: '#5c174e',
    emissiveIntensity: 0.25,
  });
  sphere(
    lysosome,
    [-0.06, 0.08, 0.16],
    [0.22, 0.19, 0.18],
    '#f3a2d3',
    'lysosome',
    { transparent: true, opacity: 0.48 }
  );
  for (let i = 0; i < 17; i++) {
    const a = i * 2.399;
    const r = 0.2 * Math.sqrt((i + 1) / 17);
    sphere(
      lysosome,
      [Math.cos(a) * r, Math.sin(a) * r, 0.12 * Math.sin(i * 3)],
      [0.027, 0.027, 0.027],
      '#ffd1ec',
      'lysosome'
    );
  }
  const peroxisome = makeOrgan('peroxisome', [2.65, -0.63, -0.85]);
  sphere(peroxisome, [0, 0, 0], [0.31, 0.29, 0.3], '#9fce69', 'peroxisome', {
    roughness: 0.2,
    clearcoat: 1,
    emissive: '#315d19',
    emissiveIntensity: 0.22,
  });
  sphere(
    peroxisome,
    [0.04, 0.02, 0.14],
    [0.15, 0.14, 0.12],
    '#d9ee9b',
    'peroxisome',
    { transparent: true, opacity: 0.55 }
  );

  // Free ribosomes are distributed through the cytosol as paired subunits.
  const ribosomes = makeOrgan('ribosome');
  let seed = 7123;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 48; i++) {
    let x,
      y,
      z,
      tries = 0;
    do {
      x = (rand() - 0.5) * 6.3;
      y = (rand() - 0.5) * 4.0;
      z = (rand() - 0.5) * 5.2;
      tries++;
    } while (
      tries < 60 &&
      ((x * x) / 8.9 + (y * y) / 2.7 + (z * z) / 5.0 > 1 ||
        (x + 0.35) ** 2 + (y - 0.52) ** 2 + (z + 0.08) ** 2 < 1.8)
    );
    addRibosomeParticle(ribosomes, [x, y, z], 0.027);
  }

  // Cytoskeleton: distinct microtubules, intermediate filaments, and cortical actin.
  const cytoskeleton = makeOrgan('cytoskeleton');
  const microtubulePaths = [
    [
      [2.72, 0.55, -0.55],
      [1.9, 1.15, -0.42],
      [0.85, 1.65, -0.18],
      [-0.35, 1.72, 0.05],
      [-1.85, 1.35, 0.32],
      [-3.1, 0.78, 0.48],
    ],
    [
      [2.72, 0.55, -0.55],
      [2.0, 0.05, -0.28],
      [0.92, -0.24, -0.02],
      [-0.45, -0.32, 0.22],
      [-1.9, -0.42, 0.47],
      [-3.35, -0.78, 0.5],
    ],
    [
      [2.72, 0.55, -0.55],
      [2.0, 0.93, -0.82],
      [1.02, 1.25, -1.02],
      [-0.35, 1.05, -1.2],
      [-1.8, 0.55, -1.32],
      [-3.05, 0.1, -1.35],
    ],
    [
      [2.72, 0.55, -0.55],
      [2.15, -0.15, -0.72],
      [1.2, -0.83, -0.65],
      [0.05, -1.35, -0.45],
      [-1.15, -1.65, -0.12],
      [-2.6, -1.72, 0.22],
    ],
    [
      [2.72, 0.55, -0.55],
      [2.45, 1.25, -0.15],
      [2.9, 1.8, 0.18],
      [3.25, 1.25, 0.44],
    ],
    [
      [2.72, 0.55, -0.55],
      [2.6, -0.25, -0.18],
      [3.15, -0.88, 0.15],
      [3.35, -1.42, 0.26],
    ],
  ];
  microtubulePaths.forEach((path) =>
    addTube(cytoskeleton, path, 0.025, '#71b9f4', 'cytoskeleton', 72, {
      roughness: 0.3,
      emissive: '#1d5d9e',
      emissiveIntensity: 0.18,
    })
  );
  // Cortical actin forms a loose mesh just inside the plasma membrane.
  for (let band = 0; band < 3; band++) {
    const path = [];
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const rx = 3.38 - band * 0.16;
      const ry = 2.2 - band * 0.13;
      path.push([
        rx * Math.cos(a),
        ry * Math.sin(a),
        1.15 + 0.22 * Math.sin(a * 3 + band),
      ]);
    }
    addTube(cytoskeleton, path, 0.0115, '#f3a2a0', 'cytoskeleton', 112, {
      roughness: 0.34,
      emissive: '#883c5b',
      emissiveIntensity: 0.1,
    });
  }
  // Intermediate filaments form a flexible, rope-like supporting network between organelles.
  [
    [
      [-3.0, 0.2, -0.85],
      [-2.1, 0.55, -0.45],
      [-1.2, 0.34, 0.15],
      [-0.25, 0.64, 0.55],
      [0.7, 0.42, 0.35],
      [1.65, 0.7, -0.08],
      [2.85, 0.28, -0.62],
    ],
    [
      [-2.8, -1.35, -0.45],
      [-1.9, -1.02, -0.75],
      [-0.9, -1.16, -0.92],
      [0.1, -0.9, -0.72],
      [1.1, -1.15, -0.42],
      [2.5, -1.28, -0.1],
    ],
    [
      [-2.3, 1.45, 0.58],
      [-1.5, 1.12, 0.82],
      [-0.7, 1.38, 0.72],
      [0.2, 1.12, 0.38],
      [1.05, 1.38, 0.08],
      [2.05, 1.18, -0.35],
    ],
  ].forEach((path) =>
    addTube(cytoskeleton, path, 0.018, '#c5a5ef', 'cytoskeleton', 72, {
      roughness: 0.38,
      emissive: '#67418f',
      emissiveIntensity: 0.12,
    })
  );

  // Centrosome: a perpendicular pair of centrioles, each with nine microtubule triplets.
  const centrosome = makeOrgan('centrosome', [2.82, 0.62, -0.65]);
  function createCentriole(position, rotation) {
    const centriole = new THREE.Group();
    centriole.position.set(...position);
    centriole.rotation.set(...rotation);
    centrosome.add(centriole);
    const tripletMaterial = mat('#f1c54f', 0.25, 0.04, {
      emissive: '#8d5c0e',
      emissiveIntensity: 0.2,
    });
    const tripletGeometry = new THREE.CylinderGeometry(0.016, 0.016, 0.56, 8);
    for (let i = 0; i < 9; i++) {
      const angle = (i * Math.PI * 2) / 9;
      const radial = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
      for (let member = 0; member < 3; member++) {
        const offset = 0.105 + member * 0.024;
        const rod = addMesh(
          centriole,
          tripletGeometry,
          tripletMaterial,
          'centrosome',
          'centriole-microtubule-triplet'
        );
        rod.position
          .copy(radial.clone().multiplyScalar(offset))
          .add(tangent.clone().multiplyScalar(member * 0.006));
      }
    }
    const capMaterial = mat('#ffe18a', 0.24, 0.025, {
      emissive: '#a36b12',
      emissiveIntensity: 0.18,
    });
    for (const y of [-0.285, 0.285]) {
      const cap = addMesh(
        centriole,
        new THREE.TorusGeometry(0.115, 0.012, 6, 28),
        capMaterial,
        'centrosome',
        'centriole-end-ring'
      );
      cap.rotation.x = Math.PI / 2;
      cap.position.y = y;
    }
    return centriole;
  }
  createCentriole([-0.16, 0, 0], [0.18, 0, Math.PI / 2]);
  createCentriole([0.16, 0.08, 0.05], [Math.PI / 2, 0, 0.72]);
  // Pericentriolar material and short radial microtubule seeds.
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI * 2) / 18;
    const r = 0.16 + (i % 3) * 0.025;
    sphere(
      centrosome,
      [Math.cos(a) * r, Math.sin(a) * r, 0.02 * Math.sin(i)],
      [0.035, 0.035, 0.035],
      '#e6bd56',
      'centrosome',
      {
        roughness: 0.32,
        emissive: '#8d641d',
        emissiveIntensity: 0.14,
      }
    );
    addTube(
      centrosome,
      [
        [Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.08],
        [Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0.12],
        [Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0.16],
      ],
      0.009,
      '#f5d77e',
      'centrosome',
      14,
      { emissive: '#b47c24', emissiveIntensity: 0.16 }
    );
  }

  // Transport vesicles: small, membrane-bound spheres scattered near the Golgi and ER.
  const vesicles = makeOrgan('vesicle');
  [
    [-1.58, 0.55, 1.12, 0.105],
    [-1.42, -1.55, 1.05, 0.11],
    [-2.7, -0.08, -0.72, 0.09],
    [1.45, 0.12, 1.48, 0.105],
    [0.95, -1.72, 0.95, 0.09],
    [2.9, 0.42, -0.18, 0.085],
    [0.12, 1.38, 1.06, 0.08],
    [-0.92, -1.9, -0.2, 0.085],
    [1.9, 1.3, 0.2, 0.075],
    [-2.1, 0.55, -0.8, 0.08],
  ].forEach(([x, y, z, r], i) =>
    sphere(
      vesicles,
      [x, y, z],
      [r, r, r],
      i % 2 ? '#ff9cbf' : '#8ce4ed',
      'vesicle',
      {
        roughness: 0.16,
        clearcoat: 1,
        emissive: i % 2 ? '#8b3157' : '#1a7286',
        emissiveIntensity: 0.23,
      }
    )
  );

  // Labels are positioned around the organelles rather than stacked at their centers.
  addLabel('nucleus', [-0.15, 1.58, 0.18]);
  addLabel('nucleolus', [0.48, -0.08, 0.62]);
  addLabel('roughER', [1.35, -0.92, 0.32], 'Rough ER');
  addLabel('smoothER', [0.98, 0.72, 0.12], 'Smooth ER');
  addLabel('golgi', [-0.92, 0.38, 0.24], 'Golgi apparatus');
  addLabel('mitochondrion', [0.08, 0.68, 0.18], 'Mitochondrion');
  addLabel('lysosome', [0.02, 0.52, 0.08]);
  addLabel('peroxisome', [-0.08, 0.55, 0.08]);
  addLabel('ribosome', [-0.12, 0.48, 0.12]);
  addLabel('cytoskeleton', [0, 2.18, 0.05]);
  addLabel('centrosome', [0, 0.72, 0.12]);
  addLabel('vesicle', [0.12, 0.56, 0.12]);
  addLabel('membrane', [0, 2.72, 0.12], 'Cell membrane');

  // Out-of-focus particles add depth to the navy scientific backdrop.
  const starGeometry = new THREE.BufferGeometry();
  const starPositions = [];
  for (let i = 0; i < 320; i++) {
    const x = (rand() - 0.5) * 20;
    const y = (rand() - 0.5) * 13;
    const z = -5 - rand() * 9;
    starPositions.push(x, y, z);
  }
  starGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(starPositions, 3)
  );
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({
      color: '#8ab9f2',
      size: 0.028,
      transparent: true,
      opacity: 0.44,
      sizeAttenuation: true,
    })
  );
  scene.add(stars);

  // Repeated ribosomal subunits share one draw call per geometry/material.
  cellRoot.updateMatrixWorld(true);
  for (const geometry of [ribosomeLargeGeometry, ribosomeSmallGeometry]) {
    const particles = pickables.filter((mesh) => mesh.geometry === geometry);
    const instances = new THREE.InstancedMesh(
      geometry,
      particles[0].material,
      particles.length
    );
    instances.userData.organelleId = 'ribosome';
    const inverse = cellRoot.matrixWorld.clone().invert();
    particles.forEach((mesh, index) => {
      instances.setMatrixAt(
        index,
        new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld)
      );
      mesh.removeFromParent();
      pickables.splice(pickables.indexOf(mesh), 1);
    });
    instances.instanceMatrix.needsUpdate = true;
    cellRoot.add(instances);
    pickables.push(instances);
  }

  function clearMaterialHighlights() {
    for (const [material, original] of materialsToRestore) {
      if (material.emissive) material.emissive.setHex(original.hex);
      if (material.emissiveIntensity !== undefined)
        material.emissiveIntensity = original.intensity;
    }
    materialsToRestore.clear();
    for (const [id, element] of labels)
      element.classList.toggle('selected', id === selectedId);
  }
  function highlightOrgan(id) {
    clearMaterialHighlights();
    // Highlight every instance of an organelle type (for example, all mitochondria or ribosomes).
    pickables.forEach((obj) => {
      if (obj.userData.organelleId === id && obj.material) {
        const mats = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        mats.forEach((m) => {
          if (m.emissive && !materialsToRestore.has(m)) {
            materialsToRestore.set(m, {
              hex: m.emissive.getHex(),
              intensity: m.emissiveIntensity || 0,
            });
            m.emissive.set(details[id].color);
            m.emissiveIntensity = 0.38;
          }
        });
      }
    });
    for (const [labelId, element] of labels) {
      element.classList.toggle('selected', labelId === id);
      element.hidden = !labelsEnabled || (compact && labelId !== id);
    }
  }
  function focusOn(id) {
    const matching = pickables.filter((obj) => obj.userData.organelleId === id);
    const group = organelleGroups.get(id);
    if (!matching.length && !group) return;
    const box = new THREE.Box3();
    if (matching.length) matching.forEach((obj) => box.expandByObject(obj));
    else box.setFromObject(group);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const target = sphere.center;
    const distance = Math.max(5.7, Math.min(9.3, sphere.radius * 3.0));
    const direction = new THREE.Vector3()
      .subVectors(camera.position, controls.target)
      .normalize();
    const newPosition = target.clone().add(direction.multiplyScalar(distance));
    animateCamera(newPosition, target);
  }
  function animateCamera(position, target) {
    cameraTween = {
      start: performance.now(),
      duration: reducedMotion.matches ? 0 : 450,
      fromPos: camera.position.clone(),
      toPos: position.clone(),
      fromTarget: controls.target.clone(),
      toTarget: target.clone(),
    };
    invalidate();
  }
  function selectOrganelle(id, focus = false) {
    if (!details[id]) return;
    selectedId = id;
    onSelect(id);
    highlightOrgan(id);
    if (focus) focusOn(id);
    invalidate();
  }

  // Mouse picking: only actual organelle meshes are selectable; the translucent cell shell is ignored.
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function pickAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    for (const hit of hits) {
      const id = hit.object.userData.organelleId;
      if (id && details[id]) return id;
    }
    return null;
  }
  listen(renderer.domElement, 'pointerdown', (e) => {
    activePointers.add(e.pointerId);
    pointerDown =
      activePointers.size === 1 && e.button === 0
        ? { id: e.pointerId, x: e.clientX, y: e.clientY }
        : null;
  });
  listen(renderer.domElement, 'pointerup', (e) => {
    activePointers.delete(e.pointerId);
    if (!pointerDown || pointerDown.id !== e.pointerId) return;
    const moved = Math.hypot(
      e.clientX - pointerDown.x,
      e.clientY - pointerDown.y
    );
    pointerDown = null;
    if (moved < 5) {
      const id = pickAt(e.clientX, e.clientY);
      if (id) selectOrganelle(id, true);
    }
  });
  let lastPick = 0;
  listen(renderer.domElement, 'pointermove', (e) => {
    if (compact || pointerDown || performance.now() - lastPick < 80) return;
    lastPick = performance.now();
    renderer.domElement.style.cursor = pickAt(e.clientX, e.clientY)
      ? 'pointer'
      : 'grab';
  });
  listen(renderer.domElement, 'pointercancel', (e) => {
    activePointers.delete(e.pointerId);
    pointerDown = null;
  });
  listen(renderer.domElement, 'webglcontextlost', (event) => {
    event.preventDefault();
    onError();
  });

  // Render only on interaction, resize, or a short camera transition.
  function invalidate() {
    if (!disposed && inView && !document.hidden && !frameId)
      frameId = requestAnimationFrame(render);
  }
  function render(now) {
    frameId = 0;
    if (disposed || !inView || document.hidden) return;
    if (cameraTween) {
      const t = cameraTween.duration
        ? Math.min(1, (now - cameraTween.start) / cameraTween.duration)
        : 1;
      const eased = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(
        cameraTween.fromPos,
        cameraTween.toPos,
        eased
      );
      controls.target.lerpVectors(
        cameraTween.fromTarget,
        cameraTween.toTarget,
        eased
      );
      if (t >= 1) cameraTween = null;
    }
    controls.update();
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
    // Keep the selected label readable; omit labels that overlap it or each other.
    const bounds = mount.getBoundingClientRect();
    const placed = [];
    const ordered = [...labels].sort(
      ([a], [b]) => Number(b === selectedId) - Number(a === selectedId)
    );
    ordered.forEach(([, element]) => {
      element.style.visibility = '';
    });
    for (const [, element] of ordered) {
      if (element.hidden) continue;
      const rect = element.getBoundingClientRect();
      const clipped =
        rect.left < bounds.left ||
        rect.right > bounds.right ||
        rect.top < bounds.top ||
        rect.bottom > bounds.bottom;
      const overlaps = placed.some(
        (other) =>
          rect.left < other.right + 5 &&
          rect.right + 5 > other.left &&
          rect.top < other.bottom + 5 &&
          rect.bottom + 5 > other.top
      );
      if (clipped || overlaps) element.style.visibility = 'hidden';
      else placed.push(rect);
    }
    mount.dataset.renderCount = String(
      Number(mount.dataset.renderCount || 0) + 1
    );
    if (cameraTween) invalidate();
  }
  controls.addEventListener('change', invalidate);
  function fittedPosition() {
    const halfVertical = THREE.MathUtils.degToRad(camera.fov / 2);
    const halfHorizontal = Math.atan(Math.tan(halfVertical) * camera.aspect);
    const distance = 4.6 / Math.sin(Math.min(halfVertical, halfHorizontal));
    return new THREE.Vector3(7.7, 4.7, 10).normalize().multiplyScalar(distance);
  }
  function resize() {
    const width = mount.clientWidth || 1,
      height = mount.clientHeight || 1;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    cameraTween = null;
    camera.position.copy(fittedPosition());
    controls.target.set(0, 0, 0);
    renderer.setSize(width, height, false);
    labelRenderer.setSize(width, height);
    invalidate();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(mount);
  const visibility = new IntersectionObserver((entries) => {
    inView = entries[entries.length - 1]?.isIntersecting ?? false;
    if (inView) invalidate();
    else {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
  });
  visibility.observe(mount);
  listen(document, 'visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    } else invalidate();
  });
  resize();
  selectOrganelle('nucleus');
  return {
    select: (id, focus = true) => selectOrganelle(id, focus),
    rotate: (angle) => {
      cellRoot.rotation.y += angle;
      invalidate();
    },
    zoom: (factor) => {
      cameraTween = null;
      const offset = camera.position.clone().sub(controls.target);
      offset.setLength(
        THREE.MathUtils.clamp(
          offset.length() * factor,
          controls.minDistance,
          controls.maxDistance
        )
      );
      camera.position.copy(controls.target).add(offset);
      controls.update();
      invalidate();
    },
    reset: () => {
      cellRoot.rotation.set(-0.035, -0.12, 0.02);
      animateCamera(fittedPosition(), new THREE.Vector3());
    },
    labels: (visible) => {
      labelsEnabled = visible;
      labels.forEach((el, id) => {
        el.hidden = !visible || (compact && id !== selectedId);
      });
      invalidate();
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frameId);
      listenerController.abort();
      resizeObserver.disconnect();
      visibility.disconnect();
      controls.dispose();
      const geometries = new Set(),
        materials = new Set();
      scene.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
        if (object.material)
          (Array.isArray(object.material)
            ? object.material
            : [object.material]
          ).forEach((m) => materials.add(m));
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      mount.replaceChildren();
    },
  };
}
