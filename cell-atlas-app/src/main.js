import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import './style.css';

const previewMode = new URLSearchParams(window.location.search).get('preview') === '1';
document.documentElement.classList.toggle('atlas-preview', previewMode);
const previewMotionAllowed = previewMode && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const details = {
  nucleus: {
    name: 'Nucleus', category: 'NUCLEAR ORGANELLE', color: '#b89af2', colorName: 'Lavender · Nuclear compartment', symbol: '◉',
    lead: 'The cell’s information center, where most of its genetic material is stored and used to direct cellular activity.',
    function: 'The nucleus houses DNA and regulates gene expression. It helps coordinate processes such as growth, metabolism, and cell division.',
    structure: 'A double-membrane nuclear envelope surrounds chromatin and the nucleolus. Nuclear pores control traffic between the nucleus and cytoplasm.',
    fact: 'The nuclear envelope is continuous with the membrane of the endoplasmic reticulum.'
  },
  nucleolus: {
    name: 'Nucleolus', category: 'NUCLEAR SUBSTRUCTURE', color: '#e5a1bd', colorName: 'Rose · Nuclear substructure', symbol: '●',
    lead: 'A dense region inside the nucleus where the molecular components of ribosomes are assembled.',
    function: 'The nucleolus produces ribosomal RNA (rRNA) and combines it with ribosomal proteins to form the small and large ribosomal subunits.',
    structure: 'It is a membrane-free compartment formed around ribosomal DNA regions. Its appearance and number can change with cellular activity.',
    fact: 'Cells making large amounts of protein often have prominent nucleoli.'
  },
  roughER: {
    name: 'Rough ER', category: 'ENDOMEMBRANE SYSTEM', color: '#70b9d5', colorName: 'Blue · Endomembrane system', symbol: '⌁',
    lead: 'A network of membrane sheets covered with ribosomes that helps produce proteins destined for membranes, organelles, or secretion.',
    function: 'Ribosomes translate messenger RNA into proteins. As many proteins are made, they enter the ER lumen or membrane, where folding and early processing begin.',
    structure: 'The rough endoplasmic reticulum consists of interconnected flattened membrane sacs called cisternae. Ribosomes attached to its cytosolic surface give it a “rough” appearance.',
    fact: 'Not every protein is made on the rough ER. Many proteins that remain in the cytosol are synthesized on free ribosomes.'
  },
  smoothER: {
    name: 'Smooth ER', category: 'ENDOMEMBRANE SYSTEM', color: '#4fc6b0', colorName: 'Teal · Endomembrane system', symbol: '≈',
    lead: 'A membrane network involved in lipid metabolism, detoxification, and calcium storage.',
    function: 'The smooth ER synthesizes many lipids, participates in the metabolism of certain compounds, and stores calcium ions. Its exact roles vary by cell type.',
    structure: 'Unlike rough ER, it lacks ribosomes on its surface and often forms a branching tubular network.',
    fact: 'In muscle cells, a specialized smooth ER called the sarcoplasmic reticulum stores and releases calcium to help control contraction.'
  },
  golgi: {
    name: 'Golgi apparatus', category: 'ENDOMEMBRANE SYSTEM', color: '#e7b66c', colorName: 'Amber · Endomembrane system', symbol: '≋',
    lead: 'The cell’s processing and distribution center for many proteins and lipids.',
    function: 'The Golgi modifies, sorts, and packages proteins and lipids received from the ER. It helps direct these molecules to the plasma membrane, lysosomes, or other destinations.',
    structure: 'It is made of stacks of flattened, membrane-bound sacs called cisternae. Transport vesicles deliver cargo to and from its different regions.',
    fact: 'The Golgi has a receiving side (cis) and a shipping side (trans), giving the organelle a distinct direction of traffic.'
  },
  mitochondrion: {
    name: 'Mitochondrion', category: 'ENERGY CONVERSION', color: '#ed9270', colorName: 'Coral · Energy conversion', symbol: 'ϟ',
    lead: 'A membrane-bound organelle that converts energy from nutrients into ATP, the cell’s widely used energy currency.',
    function: 'Mitochondria carry out key stages of aerobic cellular respiration, including the citric acid cycle and oxidative phosphorylation. They also participate in signaling and programmed cell death.',
    structure: 'Two membranes enclose the organelle. The inner membrane folds into cristae, which increase the area available for the protein complexes involved in ATP production.',
    fact: 'Mitochondria contain their own small genome and have a bacterial evolutionary origin.'
  },
  lysosome: {
    name: 'Lysosome', category: 'CELLULAR RECYCLING', color: '#d58cda', colorName: 'Orchid · Cellular recycling', symbol: '✳',
    lead: 'An acidic compartment containing enzymes that break down cellular waste and material brought into the cell.',
    function: 'Lysosomes digest macromolecules, worn-out organelles, and material taken up by endocytosis. Their components can then be reused by the cell.',
    structure: 'A single membrane encloses hydrolytic enzymes. Proton pumps help maintain the acidic interior where many of these enzymes work best.',
    fact: 'Lysosomes are sometimes described as the cell’s recycling centers because breakdown products can be reused.'
  },
  peroxisome: {
    name: 'Peroxisome', category: 'METABOLIC ORGANELLE', color: '#a8c875', colorName: 'Green · Metabolic organelle', symbol: '✣',
    lead: 'A small metabolic organelle that helps break down fatty acids and handle reactive oxygen species.',
    function: 'Peroxisomes carry out oxidation reactions, including the breakdown of certain fatty acids. Enzymes such as catalase help convert hydrogen peroxide into water and oxygen.',
    structure: 'A single membrane surrounds a concentrated collection of oxidative enzymes. Peroxisomes can vary in size and number depending on cell type and conditions.',
    fact: 'The name comes from their role in reactions that produce or consume peroxide.'
  },
  ribosome: {
    name: 'Ribosome', category: 'PROTEIN SYNTHESIS', color: '#e5d08b', colorName: 'Sand · Protein synthesis', symbol: '⁙',
    lead: 'A molecular machine that reads messenger RNA and links amino acids together to build proteins.',
    function: 'Ribosomes translate the genetic instructions carried by mRNA into a polypeptide chain. They can be free in the cytosol or attached to the rough ER.',
    structure: 'Each ribosome consists of a small and a large subunit, both made of ribosomal RNA and proteins. Ribosomes are not surrounded by a membrane.',
    fact: 'Ribosomes are found in all forms of cellular life, although their sizes and molecular details vary.'
  },
  cytoskeleton: {
    name: 'Cytoskeleton', category: 'CELL SUPPORT & MOVEMENT', color: '#8caedc', colorName: 'Periwinkle · Structural support', symbol: '⌘',
    lead: 'A dynamic network of protein filaments that gives the cell shape, organization, and the ability to move materials internally.',
    function: 'The cytoskeleton supports cell shape, helps position organelles, enables cell movement, and provides tracks for motor proteins that transport cargo.',
    structure: 'It includes actin filaments, intermediate filaments, and microtubules. These fibers differ in size, composition, and mechanical properties.',
    fact: 'Microtubules help form the mitotic spindle that separates chromosomes during cell division.'
  },
  centrosome: {
    name: 'Centrosome', category: 'CELL SUPPORT & MOVEMENT', color: '#93b8c2', colorName: 'Pale blue · Microtubule organization', symbol: '✣',
    lead: 'A major microtubule-organizing center in many animal cells.',
    function: 'The centrosome helps organize microtubules and contributes to the formation of the mitotic spindle during cell division.',
    structure: 'In many animal cells, it contains a pair of centrioles arranged roughly perpendicular to one another, surrounded by protein-rich pericentriolar material.',
    fact: 'Centrosomes duplicate before cell division so that each daughter cell can receive a spindle-organizing center.'
  },
  vesicle: {
    name: 'Transport vesicle', category: 'CELLULAR TRANSPORT', color: '#7dd0c5', colorName: 'Sea glass · Cellular transport', symbol: '○',
    lead: 'A small membrane-bound carrier that moves cargo between compartments or to and from the cell surface.',
    function: 'Vesicles shuttle proteins, lipids, and other molecules through the endomembrane system. They can bud from one membrane and fuse with another.',
    structure: 'A lipid-bilayer membrane encloses a small lumen. Coat proteins and targeting factors help control vesicle formation and delivery.',
    fact: 'Vesicle trafficking helps maintain the distinct compositions of organelles while still allowing them to exchange material.'
  },
  membrane: {
    name: 'Plasma membrane', category: 'CELL BOUNDARY', color: '#67cbb9', colorName: 'Mint · Cell boundary', symbol: '◌',
    lead: 'A selectively permeable boundary that separates the cell from its surroundings and controls exchange with the environment.',
    function: 'The plasma membrane regulates the movement of ions and molecules, receives signals, and supports cell recognition and adhesion.',
    structure: 'It is primarily a phospholipid bilayer with embedded proteins, cholesterol, and carbohydrate-containing molecules. Its components are dynamic rather than fixed in place.',
    fact: 'The membrane is selectively permeable: some substances cross readily, while others require channels, carriers, or energy-dependent transport.'
  }
};

const groups = {
  organelles: ['nucleus', 'nucleolus', 'roughER', 'smoothER', 'golgi', 'mitochondrion', 'lysosome', 'peroxisome', 'ribosome'],
  support: ['cytoskeleton', 'centrosome', 'vesicle', 'membrane']
};

const scene = new THREE.Scene();
scene.background = new THREE.Color('#071326');
scene.fog = new THREE.FogExp2('#071326', 0.012);

const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 120);
camera.position.set(8.2, 5.0, 10.7);
const mount = document.getElementById('three-canvas');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.32;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
mount.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(1, 1);
labelRenderer.domElement.style.position = 'absolute';
labelRenderer.domElement.style.inset = '0';
labelRenderer.domElement.style.pointerEvents = 'none';
mount.appendChild(labelRenderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.minDistance = 5.6;
controls.maxDistance = 19;
controls.maxPolarAngle = Math.PI * 0.88;
controls.target.set(0, 0, 0);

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
scene.add(lavenderRim);
const warmRim = new THREE.PointLight('#ffb45c', 42, 18, 2);
warmRim.position.set(5, -3, 4);
scene.add(warmRim);
const frontSoft = new THREE.PointLight('#9de8ff', 26, 15, 2);
frontSoft.position.set(0, 1, 8);
scene.add(frontSoft);

const cellRoot = new THREE.Group();
cellRoot.rotation.set(-0.035, -0.12, 0.02);
scene.add(cellRoot);
const pickables = [];
const organelleGroups = new Map();
const labels = new Map();
const materialsToRestore = new Map();
let selectedId = 'nucleus';
let labelsVisible = true;
let pointerDown = null;

const mat = (color, roughness = 0.32, metalness = 0.025, extra = {}) => new THREE.MeshPhysicalMaterial({
  color, roughness, metalness, clearcoat: 0.72, clearcoatRoughness: 0.2, ...extra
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
const sphere = (parent, position, scale, color, organelleId, materialOptions = {}) => {
  const mesh = addMesh(parent, new THREE.SphereGeometry(1, 44, 32), mat(color, 0.27, 0.025, materialOptions), organelleId);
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
const addTube = (parent, points, radius, color, organelleId, tubularSegments = 48, materialOptions = {}) => {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const geometry = new THREE.TubeGeometry(curve, tubularSegments, radius, 10, false);
  return addMesh(parent, geometry, mat(color, 0.24, 0.02, materialOptions), organelleId);
};
// Flattened, rounded membrane ribbons are used for ER and Golgi cisternae.
const addRibbon = (parent, points, width, thickness, color, organelleId, tubularSegments = 64) => {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const radialSegments = 12;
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
      const v = normal.clone().multiplyScalar(Math.cos(a) * width)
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
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return addMesh(parent, geometry, mat(color, 0.28, 0.015, { side: THREE.DoubleSide, ...{} }), organelleId);
};
const addLabel = (id, position, labelText = details[id].name) => {
  const element = document.createElement('div');
  element.className = 'cell-label';
  element.textContent = labelText;
  const label = new CSS2DObject(element);
  label.position.set(...position);
  organelleGroups.get(id).add(label);
  labels.set(id, element);
};

// Cell boundary: a softly irregular ellipsoid, with a translucent outer
// plasma membrane and a warm, semi-transparent cytosolic volume.
function organicSphereGeometry(radius = 1, amplitude = 0.035) {
  const geometry = new THREE.SphereGeometry(radius, 112, 80);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const n = Math.sin(x * 7.4 + z * 3.1) * Math.cos(y * 6.1 - z * 4.3)
      + 0.42 * Math.sin(y * 12.3 + x * 4.5) * Math.cos(z * 8.2);
    const factor = 1 + amplitude * n;
    position.setXYZ(i, x * factor, y * factor, z * factor);
  }
  geometry.computeVertexNormals();
  return geometry;
}
const cellScale = [4.05, 2.78, 3.3];
const membraneGroup = makeOrgan('membrane');
const cytosol = addMesh(cellRoot, organicSphereGeometry(1, 0.027), new THREE.MeshPhysicalMaterial({
  color: '#b98c67', roughness: 0.38, metalness: 0, transparent: true, opacity: 0.17,
  transmission: 0.22, thickness: 1.1, side: THREE.DoubleSide, depthWrite: false
}), null, 'cytosol-volume');
cytosol.scale.set(cellScale[0] * 0.965, cellScale[1] * 0.96, cellScale[2] * 0.965);
cytosol.userData.pickable = false;
const membrane = addMesh(membraneGroup, organicSphereGeometry(1, 0.035), new THREE.MeshPhysicalMaterial({
  color: '#b9d9ff', roughness: 0.17, metalness: 0.035, transparent: true, opacity: 0.19,
  transmission: 0.64, thickness: 0.85, ior: 1.34, clearcoat: 1, clearcoatRoughness: 0.08,
  side: THREE.DoubleSide, depthWrite: false
}), 'membrane', 'plasma-membrane-shell');
membrane.scale.set(...cellScale);
const membranePickIndex = pickables.indexOf(membrane);
if (membranePickIndex >= 0) pickables.splice(membranePickIndex, 1);
// A second, very subtle inner membrane edge creates depth at the cell boundary.
const innerMembrane = new THREE.Mesh(organicSphereGeometry(1, 0.027), new THREE.MeshPhysicalMaterial({
  color: '#f0d5b6', roughness: 0.3, transparent: true, opacity: 0.08,
  side: THREE.BackSide, depthWrite: false
}));
innerMembrane.scale.set(cellScale[0] * 0.986, cellScale[1] * 0.986, cellScale[2] * 0.986);
innerMembrane.userData.pickable = false;
cellRoot.add(innerMembrane);
const membraneRim = new THREE.Mesh(organicSphereGeometry(1, 0.035), new THREE.MeshBasicMaterial({
  color: '#99caff', wireframe: true, transparent: true, opacity: 0.075
}));
membraneRim.scale.set(cellScale[0] * 1.003, cellScale[1] * 1.003, cellScale[2] * 1.003);
membraneRim.userData.pickable = false;
cellRoot.add(membraneRim);

// Nucleus: a translucent double-envelope with visible chromatin, pores, and nucleolus.
const nucleus = makeOrgan('nucleus', [-0.35, 0.52, -0.08]);
sphere(nucleus, [0, 0, 0], [1.34, 1.19, 1.15], '#9168d9', 'nucleus', {
  transparent: true, opacity: 0.7, depthWrite: false, roughness: 0.22, clearcoat: 1,
  emissive: '#30145f', emissiveIntensity: 0.22
});
sphere(nucleus, [-0.04, -0.02, 0.015], [1.24, 1.095, 1.055], '#b28be9', 'nucleus', {
  transparent: true, opacity: 0.24, depthWrite: false, roughness: 0.26
});
const nuclearOutline = new THREE.Mesh(new THREE.SphereGeometry(1.355, 64, 48), new THREE.MeshBasicMaterial({
  color: '#d5b7ff', wireframe: true, transparent: true, opacity: 0.1
}));
nuclearOutline.scale.set(1, 0.88, 0.85);
nucleus.add(nuclearOutline);
// Nuclear pores: tiny luminous complexes around the envelope.
for (let i = 0; i < 30; i++) {
  const phi = Math.acos(-1 + (2 * (i + 0.5)) / 30);
  const theta = Math.PI * (1 + Math.sqrt(5)) * i;
  const x = 1.355 * Math.sin(phi) * Math.cos(theta);
  const y = 1.16 * Math.cos(phi);
  const z = 1.12 * Math.sin(phi) * Math.sin(theta);
  sphere(nucleus, [x, y, z], [0.035, 0.035, 0.035], '#e5caff', 'nucleus', { emissive: '#a46aff', emissiveIntensity: 0.45, roughness: 0.2 });
}
// Chromatin strands inside the nuclear compartment.
for (let i = 0; i < 13; i++) {
  const pts = [];
  for (let j = 0; j < 12; j++) {
    const t = j / 11 * Math.PI * 2;
    const r = 0.38 + 0.22 * Math.sin(i * 1.73 + t * 2.1);
    pts.push([Math.cos(t + i * 0.49) * r, Math.sin(t * 1.31 + i) * 0.63, Math.sin(t + i * 0.63) * 0.58]);
  }
  addTube(nucleus, pts, 0.014, i % 2 ? '#edc9fb' : '#b6a1f4', 'nucleus', 34, { emissive: '#7444b8', emissiveIntensity: 0.14 });
}

const nucleolus = makeOrgan('nucleolus', [-0.06, 0.32, 0.72]);
sphere(nucleolus, [0, 0, 0], [0.43, 0.39, 0.38], '#572e9b', 'nucleolus', {
  roughness: 0.22, clearcoat: 1, emissive: '#35116c', emissiveIntensity: 0.35
});
sphere(nucleolus, [-0.08, 0.09, 0.13], [0.25, 0.23, 0.2], '#8654cb', 'nucleolus', {
  transparent: true, opacity: 0.55, roughness: 0.24
});
for (let i = 0; i < 7; i++) {
  const a = i * Math.PI * 2 / 7;
  sphere(nucleolus, [Math.cos(a) * 0.23, Math.sin(a) * 0.19, 0.19], [0.045, 0.045, 0.045], '#d7b4ff', 'nucleolus', { emissive: '#8c4bdb', emissiveIntensity: 0.32 });
}

// Rough ER: broad, orange folded cisternae wrapping around the nucleus.
const roughER = makeOrgan('roughER', [-0.1, -0.55, 0.18]);
const roughPaths = [
  [[-1.32, 0.45, -0.12], [-1.0, 0.78, -0.02], [-0.45, 0.82, 0.08], [0.16, 0.63, 0.13], [0.88, 0.35, 0.1], [1.38, 0.05, 0.04]],
  [[-1.43, 0.08, 0.02], [-1.08, 0.39, 0.17], [-0.5, 0.42, 0.23], [0.12, 0.25, 0.24], [0.83, -0.04, 0.19], [1.45, -0.28, 0.06]],
  [[-1.32, -0.3, 0.12], [-0.95, 0.0, 0.29], [-0.36, 0.02, 0.32], [0.29, -0.16, 0.3], [0.95, -0.42, 0.22], [1.42, -0.62, 0.07]],
  [[-1.1, -0.66, 0.13], [-0.75, -0.42, 0.31], [-0.18, -0.42, 0.37], [0.45, -0.59, 0.34], [0.98, -0.85, 0.19], [1.24, -1.03, 0.02]],
  [[-0.75, -0.96, -0.03], [-0.37, -0.79, 0.18], [0.15, -0.83, 0.28], [0.62, -1.0, 0.21], [0.91, -1.2, 0.02]]
];
roughPaths.forEach((path, i) => {
  addRibbon(roughER, path, 0.115 - i * 0.008, 0.055, i % 2 ? '#f58d35' : '#ffad4b', 'roughER', 72);
  addRibbon(roughER, path.map(([x, y, z]) => [x, y - 0.095, z + 0.035]), 0.025, 0.015, '#ffd08a', 'roughER', 72);
});
// Ribosomes are attached to the cytosolic face of rough ER cisternae.
for (let i = 0; i < 170; i++) {
  const path = roughPaths[i % roughPaths.length];
  const t = ((i * 37) % 169) / 168;
  const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
  const p = curve.getPointAt(t);
  sphere(roughER, [p.x + (Math.sin(i * 8.1) * 0.11), p.y + (Math.cos(i * 3.7) * 0.11), p.z + 0.07], [0.032, 0.032, 0.032], '#ffe2a0', 'ribosome', { roughness: 0.29, emissive: '#9d5416', emissiveIntensity: 0.13 });
}

// Smooth ER: branching golden tubules behind and to the right of the nucleus.
const smoothER = makeOrgan('smoothER', [1.62, 0.74, -0.72]);
[
  [[-0.72, -0.12, 0], [-0.48, 0.2, 0.1], [-0.12, 0.36, 0.12], [0.25, 0.25, 0.08], [0.6, -0.02, -0.02], [0.8, -0.28, -0.1]],
  [[-0.52, 0.42, -0.12], [-0.24, 0.65, -0.06], [0.12, 0.62, 0.02], [0.42, 0.4, 0.05], [0.68, 0.18, -0.04]],
  [[-0.42, -0.4, 0.15], [-0.1, -0.2, 0.21], [0.26, -0.22, 0.18], [0.58, -0.46, 0.06], [0.72, -0.68, -0.08]],
  [[-0.08, 0.0, 0.25], [0.14, 0.2, 0.29], [0.43, 0.14, 0.24], [0.62, -0.08, 0.15]],
  [[-0.8, 0.06, -0.2], [-0.95, 0.32, -0.24], [-0.74, 0.57, -0.19], [-0.44, 0.64, -0.13]]
].forEach((path, i) => addTube(smoothER, path, 0.082, i % 2 ? '#f7a544' : '#ffc267', 'smoothER', 56, { emissive: '#743c10', emissiveIntensity: 0.11 }));

// Golgi apparatus: stacked, curved yellow-green flattened sacs with budding vesicles.
const golgi = makeOrgan('golgi', [-2.12, -0.56, 0.35]);
for (let layer = 0; layer < 6; layer++) {
  const y = (layer - 2.5) * 0.17;
  const spread = 1 - Math.abs(layer - 2.5) * 0.055;
  const path = [
    [-0.82 * spread, -0.12 + y, 0], [-0.64 * spread, 0.12 + y, 0.04],
    [-0.27, 0.25 + y, 0.08], [0.17, 0.22 + y, 0.1],
    [0.55 * spread, 0.03 + y, 0.07], [0.78 * spread, -0.19 + y, 0.02]
  ];
  addRibbon(golgi, path, 0.095, 0.045, layer % 2 ? '#b6d83c' : '#d9e84e', 'golgi', 64);
  addRibbon(golgi, path.map(([x, yy, z]) => [x, yy - 0.065, z + 0.035]), 0.018, 0.012, '#f3f58e', 'golgi', 64);
}
for (let i = 0; i < 12; i++) {
  const a = i * Math.PI * 2 / 12;
  sphere(golgi, [Math.cos(a) * 0.88, Math.sin(a) * 0.38 - 0.03, 0.12 * Math.sin(a)], [0.075, 0.07, 0.07], '#e4e96a', 'golgi', { emissive: '#7f781f', emissiveIntensity: 0.13 });
}

// Mitochondria: blue, bean-shaped organelles with clearly visible inner cristae.
function createMito(position, rotation, scale = 1, tilt = 0) {
  const g = makeOrgan('mitochondrion', position);
  g.rotation.z = rotation;
  g.rotation.y = tilt;
  g.scale.setScalar(scale);
  const body = sphere(g, [0, 0, 0], [0.94, 0.47, 0.42], '#087fc2', 'mitochondrion', {
    roughness: 0.2, clearcoat: 1, emissive: '#063d77', emissiveIntensity: 0.28
  });
  // A bright inner matrix surface gives the outer membrane a layered appearance.
  sphere(g, [0, 0.012, 0.035], [0.83, 0.365, 0.335], '#35b9ed', 'mitochondrion', {
    transparent: true, opacity: 0.75, roughness: 0.22, emissive: '#075c9e', emissiveIntensity: 0.22
  });
  for (let i = 0; i < 7; i++) {
    const x = -0.62 + i * 0.205;
    const z = 0.17;
    addTube(g, [[x, -0.17, z], [x - 0.11, -0.04, z + 0.07], [x + 0.015, 0.09, z + 0.08], [x + 0.11, 0.18, z + 0.035], [x + 0.14, 0.06, z - 0.015], [x + 0.02, -0.1, z - 0.035]], 0.027, '#a9ecff', 'mitochondrion', 26, { emissive: '#53cfff', emissiveIntensity: 0.38 });
  }
  return g;
}
createMito([-1.38, -1.22, 0.72], -0.12, 0.92, 0.12);
createMito([1.75, -1.13, 0.74], 0.48, 1.03, -0.1);
createMito([2.2, 0.9, -1.22], -0.45, 0.72, 0.2);

// Lysosome and peroxisome: enzyme-filled vesicles with glossy membranes.
const lysosome = makeOrgan('lysosome', [-2.88, -0.5, 0.85]);
sphere(lysosome, [0, 0, 0], [0.34, 0.34, 0.34], '#d65aa9', 'lysosome', {
  roughness: 0.18, clearcoat: 1, emissive: '#5c174e', emissiveIntensity: 0.25
});
sphere(lysosome, [-0.06, 0.08, 0.16], [0.22, 0.19, 0.18], '#f3a2d3', 'lysosome', { transparent: true, opacity: 0.48 });
for (let i = 0; i < 17; i++) {
  const a = i * 2.399;
  const r = 0.2 * Math.sqrt((i + 1) / 17);
  sphere(lysosome, [Math.cos(a) * r, Math.sin(a) * r, 0.12 * Math.sin(i * 3)], [0.027, 0.027, 0.027], '#ffd1ec', 'lysosome');
}
const peroxisome = makeOrgan('peroxisome', [2.65, -0.63, -0.85]);
sphere(peroxisome, [0, 0, 0], [0.31, 0.29, 0.3], '#9fce69', 'peroxisome', { roughness: 0.2, clearcoat: 1, emissive: '#315d19', emissiveIntensity: 0.22 });
sphere(peroxisome, [0.04, 0.02, 0.14], [0.15, 0.14, 0.12], '#d9ee9b', 'peroxisome', { transparent: true, opacity: 0.55 });

// Free ribosomes are scattered through the cytosol; ER-bound ribosomes above
// use the same selectable identity to make the distinction easy to inspect.
const ribosomes = makeOrgan('ribosome');
let seed = 7123;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
for (let i = 0; i < 92; i++) {
  let x, y, z, tries = 0;
  do {
    x = (rand() - 0.5) * 6.3;
    y = (rand() - 0.5) * 4.0;
    z = (rand() - 0.5) * 5.2;
    tries++;
  } while (tries < 60 && ((x * x / 8.9 + y * y / 2.7 + z * z / 5.0) > 1 || ((x + 0.35) ** 2 + (y - 0.52) ** 2 + (z + 0.08) ** 2) < 1.8));
  sphere(ribosomes, [x, y, z], [0.028, 0.028, 0.028], '#f5d990', 'ribosome', { roughness: 0.24, emissive: '#8e5c19', emissiveIntensity: 0.2 });
}

// Cytoskeleton: slender, blue filaments provide a sense of internal architecture.
const cytoskeleton = makeOrgan('cytoskeleton');
[
  [[-3.35, -0.2, -0.9], [-2.45, 0.2, -0.6], [-1.35, 0.5, -0.22], [-0.25, 0.28, 0.2], [0.95, -0.05, 0.55], [2.15, -0.32, 0.68], [3.35, -0.02, 0.45]],
  [[-3.1, -1.2, 0.25], [-2.1, -0.82, 0.5], [-1.1, -0.6, 0.86], [0.05, -0.78, 1.0], [1.55, -0.95, 0.76], [3.12, -1.18, 0.12]],
  [[-3.1, 1.05, 0.2], [-2.1, 1.25, 0.1], [-1.05, 1.4, 0.05], [0.1, 1.62, -0.12], [1.25, 1.45, -0.35], [2.7, 1.1, -0.48]],
  [[-2.8, -1.6, -0.65], [-1.8, -1.4, -0.95], [-0.65, -1.23, -1.12], [0.6, -1.45, -1.18], [1.8, -1.68, -0.78], [3.1, -1.5, -0.4]],
  [[-2.45, 0.25, 1.0], [-1.45, 0.1, 1.25], [-0.35, -0.18, 1.45], [0.75, -0.3, 1.28], [2.1, -0.12, 1.0], [3.1, 0.3, 0.65]]
].forEach((path, i) => addTube(cytoskeleton, path, i === 0 ? 0.026 : 0.019, i % 2 ? '#69b9ec' : '#a0caff', 'cytoskeleton', 74, { emissive: '#256aa8', emissiveIntensity: 0.18 }));

// Centrosome: a golden pair of perpendicular centrioles with radial microtubules.
const centrosome = makeOrgan('centrosome', [2.82, 0.62, -0.65]);
const centrioleMat = mat('#f2c23d', 0.22, 0.05, { emissive: '#96610c', emissiveIntensity: 0.25 });
const c1 = addMesh(centrosome, new THREE.CylinderGeometry(0.12, 0.12, 0.66, 24), centrioleMat, 'centrosome');
c1.rotation.z = Math.PI / 2;
c1.rotation.x = 0.18;
const c2 = addMesh(centrosome, new THREE.CylinderGeometry(0.12, 0.12, 0.66, 24), mat('#ffdc62', 0.22, 0.04, { emissive: '#91600c', emissiveIntensity: 0.24 }), 'centrosome');
c2.rotation.x = Math.PI / 2;
c2.rotation.z = 0.72;
for (let i = 0; i < 12; i++) {
  const a = i * Math.PI * 2 / 12;
  addTube(centrosome, [[Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0], [Math.cos(a) * 0.44, Math.sin(a) * 0.44, 0.08], [Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.17], [Math.cos(a) * 0.96, Math.sin(a) * 0.96, 0.22]], 0.012, '#ffd96a', 'centrosome', 18, { emissive: '#d18a1b', emissiveIntensity: 0.36 });
}

// Transport vesicles: small, membrane-bound spheres scattered near the Golgi and ER.
const vesicles = makeOrgan('vesicle');
[
  [-1.58, 0.55, 1.12, 0.105], [-1.42, -1.55, 1.05, 0.11], [-2.7, -0.08, -0.72, 0.09],
  [1.45, 0.12, 1.48, 0.105], [0.95, -1.72, 0.95, 0.09], [2.9, 0.42, -0.18, 0.085],
  [0.12, 1.38, 1.06, 0.08], [-0.92, -1.9, -0.2, 0.085], [1.9, 1.3, 0.2, 0.075], [-2.1, 0.55, -0.8, 0.08]
].forEach(([x, y, z, r], i) => sphere(vesicles, [x, y, z], [r, r, r], i % 2 ? '#ff9cbf' : '#8ce4ed', 'vesicle', {
  roughness: 0.16, clearcoat: 1, emissive: i % 2 ? '#8b3157' : '#1a7286', emissiveIntensity: 0.23
}));

// Labels are positioned around the organelles rather than stacked at their centers.
addLabel('nucleus', [-0.15, 1.55, 0.1]);
addLabel('nucleolus', [0.34, -0.02, 0.55]);
addLabel('roughER', [1.28, -0.62, 0.24], 'Rough ER');
addLabel('smoothER', [0.78, 0.74, 0.02], 'Smooth ER');
addLabel('golgi', [-0.95, 0.32, 0.08], 'Golgi apparatus');
addLabel('mitochondrion', [0.1, 0.58, 0.15], 'Mitochondrion');
addLabel('lysosome', [0.02, 0.43, 0.02]);
addLabel('peroxisome', [0.02, 0.38, 0.02]);
addLabel('ribosome', [0.02, 0.28, 0.02]);
addLabel('cytoskeleton', [0, 2.0, 0]);
addLabel('centrosome', [0, 0.62, 0]);
addLabel('vesicle', [0, 0.32, 0]);
addLabel('membrane', [0, 2.55, 0], 'Cell membrane');

// Out-of-focus particles add depth to the navy scientific backdrop.
const starGeometry = new THREE.BufferGeometry();
const starPositions = [];
for (let i = 0; i < 320; i++) {
  const x = (rand() - 0.5) * 20;
  const y = (rand() - 0.5) * 13;
  const z = -5 - rand() * 9;
  starPositions.push(x, y, z);
}
starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: '#8ab9f2', size: 0.028, transparent: true, opacity: 0.44, sizeAttenuation: true }));
scene.add(stars);

// UI: searchable parts list and detail panel.
const listEls = new Map();
function buildList(containerId, ids) {
  const container = document.getElementById(containerId);
  ids.forEach((id, index) => {
    const d = details[id];
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'organelle-item'; button.dataset.id = id;
    button.innerHTML = `<span class="organelle-swatch" style="--swatch:${d.color}"></span><span class="organelle-name">${d.name}</span><span class="organelle-shortcut">${String(index+1).padStart(2,'0')}</span>`;
    button.addEventListener('click', () => selectOrganelle(id, true));
    container.appendChild(button); listEls.set(id, button);
  });
}
buildList('organelle-list', groups.organelles);
buildList('support-list', groups.support);

function updateDetail(id) {
  const d = details[id];
  document.getElementById('detail-symbol').textContent = d.symbol;
  document.getElementById('detail-category').textContent = d.category;
  document.getElementById('detail-title').textContent = d.name;
  document.getElementById('detail-lead').textContent = d.lead;
  document.getElementById('detail-function').textContent = d.function;
  document.getElementById('detail-structure').textContent = d.structure;
  document.getElementById('detail-fact').textContent = d.fact;
  const allIds = [...groups.organelles, ...groups.support];
  document.getElementById('detail-index').textContent = `${String(allIds.indexOf(id)+1).padStart(2,'0')} / ${String(allIds.length).padStart(2,'0')}`;
  document.getElementById('detail-color').style.setProperty('--key-color', d.color);
  document.getElementById('detail-color-name').textContent = d.colorName;
  document.getElementById('view-selection').textContent = d.name;
}

function clearMaterialHighlights() {
  for (const [material, original] of materialsToRestore) {
    if (material.emissive) material.emissive.setHex(original.hex);
    if (material.emissiveIntensity !== undefined) material.emissiveIntensity = original.intensity;
  }
  materialsToRestore.clear();
  for (const [id, element] of labels) element.classList.toggle('selected', id === selectedId);
}
function highlightOrgan(id) {
  clearMaterialHighlights();
  // Highlight every instance of an organelle type (for example, all mitochondria or ribosomes).
  pickables.forEach(obj => {
    if (obj.userData.organelleId === id && obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(m => {
        if (m.emissive && !materialsToRestore.has(m)) {
          materialsToRestore.set(m, { hex: m.emissive.getHex(), intensity: m.emissiveIntensity || 0 });
          m.emissive.set(details[id].color); m.emissiveIntensity = .38;
        }
      });
    }
  });
  for (const [labelId, element] of labels) element.classList.toggle('selected', labelId === id);
}
function focusOn(id) {
  const matching = pickables.filter(obj => obj.userData.organelleId === id);
  const group = organelleGroups.get(id);
  if (!matching.length && !group) return;
  const box = new THREE.Box3();
  if (matching.length) matching.forEach(obj => box.expandByObject(obj));
  else box.setFromObject(group);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const target = sphere.center;
  const distance = Math.max(5.7, Math.min(9.3, sphere.radius * 3.0));
  const direction = new THREE.Vector3().subVectors(camera.position, controls.target).normalize();
  const newPosition = target.clone().add(direction.multiplyScalar(distance));
  animateCamera(newPosition, target);
}
let cameraTween = null;
function animateCamera(position, target) {
  cameraTween = { start: performance.now(), duration: 650, fromPos: camera.position.clone(), toPos: position.clone(), fromTarget: controls.target.clone(), toTarget: target.clone() };
}
function selectOrganelle(id, focus = false) {
  if (!details[id]) return;
  selectedId = id;
  listEls.forEach((el, key) => el.classList.toggle('active', key === id));
  updateDetail(id);
  highlightOrgan(id);
  if (focus) focusOn(id);
}

// Search filters the structure list without changing the current selection.
const search = document.getElementById('organelle-search');
search.addEventListener('input', () => {
  const q = search.value.trim().toLowerCase();
  listEls.forEach((el, id) => { el.style.display = details[id].name.toLowerCase().includes(q) || details[id].category.toLowerCase().includes(q) ? '' : 'none'; });
});
document.addEventListener('keydown', e => {
  if (e.key === '/' && document.activeElement !== search && !['INPUT','TEXTAREA'].includes(document.activeElement.tagName)) { e.preventDefault(); search.focus(); }
  if (e.key === 'Escape') { search.blur(); search.value = ''; search.dispatchEvent(new Event('input')); }
});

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
renderer.domElement.addEventListener('pointerdown', e => { pointerDown = { x:e.clientX, y:e.clientY }; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!pointerDown) return;
  const moved = Math.hypot(e.clientX-pointerDown.x, e.clientY-pointerDown.y);
  pointerDown = null;
  if (moved < 5) { const id = pickAt(e.clientX,e.clientY); if (id) selectOrganelle(id, true); }
});
renderer.domElement.addEventListener('pointermove', e => {
  if (pointerDown && Math.hypot(e.clientX-pointerDown.x,e.clientY-pointerDown.y) > 5) return;
  const id = pickAt(e.clientX,e.clientY);
  renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
});

// Toolbar controls.
document.getElementById('labels-toggle').addEventListener('click', e => {
  labelsVisible = !labelsVisible;
  labels.forEach(el => el.classList.toggle('hidden-label', !labelsVisible));
  const button = e.currentTarget;
  button.setAttribute('aria-pressed', String(labelsVisible));
  button.querySelector('.toggle-state').textContent = labelsVisible ? 'On' : 'Off';
});
document.getElementById('reset-view').addEventListener('click', () => {
  animateCamera(new THREE.Vector3(8.2,5.0,10.7), new THREE.Vector3(0,0,0));
  selectOrganelle('nucleus', false);
});
document.getElementById('show-all').addEventListener('click', () => {
  animateCamera(new THREE.Vector3(8.2,5.0,10.7), new THREE.Vector3(0,0,0));
  selectOrganelle('membrane', false);
});
document.getElementById('explore-random').addEventListener('click', () => {
  const ids = [...groups.organelles, ...groups.support].filter(id => id !== selectedId);
  selectOrganelle(ids[Math.floor(Math.random()*ids.length)], true);
});
document.getElementById('zoom-in').addEventListener('click', () => { camera.position.lerp(controls.target, .13); });
document.getElementById('zoom-out').addEventListener('click', () => { camera.position.lerp(controls.target, -.15); });
document.getElementById('fullscreen').addEventListener('click', async () => {
  const el = document.getElementById('canvas-wrap');
  try { if (!document.fullscreenElement) await el.requestFullscreen(); else await document.exitFullscreen(); } catch { /* Fullscreen may be unavailable in embedded previews. */ }
});

function resize() {
  const width = mount.clientWidth || 1, height = mount.clientHeight || 1;
  camera.aspect = width / height; camera.updateProjectionMatrix();
  renderer.setSize(width, height, false); labelRenderer.setSize(width, height);
}
const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(mount); resize();

function animate(now) {
  requestAnimationFrame(animate);
  if (previewMotionAllowed) cellRoot.rotation.y += 0.0011;
  if (cameraTween) {
    const t = Math.min(1, (now-cameraTween.start)/cameraTween.duration);
    const eased = 1 - Math.pow(1-t, 3);
    camera.position.lerpVectors(cameraTween.fromPos, cameraTween.toPos, eased);
    controls.target.lerpVectors(cameraTween.fromTarget, cameraTween.toTarget, eased);
    if (t >= 1) cameraTween = null;
  }
  controls.update();
  renderer.render(scene,camera);
  labelRenderer.render(scene,camera);
}
requestAnimationFrame(animate);
selectOrganelle('nucleus', false);
setTimeout(() => document.getElementById('loading-cover').classList.add('hidden'), 500);
