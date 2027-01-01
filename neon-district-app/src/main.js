import * as THREE from 'three/webgpu';
import { loadArchitectureKit, getCollisionProfile, variantFor } from './architecture.js';
import { districtAt, DISTRICTS } from './districts.mjs';
import { readPreferences, savePreferences } from './preferences.js';
import { budgetFor, createRateGate, createResolutionController, MIN_RENDER_SCALE, selectNearbyCrowd } from './performance.mjs';
import { seededRandom, createSimulationClock } from './simulation.mjs';
import { canObserve, segmentBlocked } from './navigation.mjs';
import { createRoutePlanner, formatRouteDistance } from './route-guidance.mjs';
import { createDeliveryNetwork } from './delivery-network.mjs';
import { createPatrolFlight, stepPatrolFlight } from './patrol-flight.mjs';
import { readSave, writeSave, SAVE_VERSION } from './save.mjs';
import { buildCourierContracts, deliveryPayout, DISPATCH, FIRST_HANDOVER } from './missions.mjs';
import { FIRST_SHIFT, createFirstShift, shiftGoal, finishShift } from './first-shift.mjs';
import { createFirstShiftWorld } from './first-shift-world.js';
import { createKabukiQuarter } from './kabuki-quarter.js';
import { installPlayerTools } from './player-tools.js';
import { createCityActivity, createPedestrianBlocker } from './city-activity.mjs';

let saveStorage;
try { saveStorage = window.localStorage; } catch (_) { saveStorage = null; }
const savedGame = readSave(saveStorage);
const random = seededRandom(savedGame.worldSeed);
const physicsClock = createSimulationClock();
const simulationEvents = [];
let saveReady = false;
let importingSave = false;
window.addEventListener('veilrun-import-save', () => { importingSave = true; });
const story = createFirstShift(savedGame.story);
let routeFocus=savedGame.job.status!=='idle'?'courier':story.stage>0&&story.stage<4?'story':'mission';
const storyLift = { active:false, startY:0, endY:0, progress:0, duration:0 };
const routeGuidance={key:'',networkKey:'',route:null,field:null,localField:null,objective:null,status:'idle',local:false,lastAt:-Infinity,instruction:''};
let landingFeedback = 0;
let lastAutosave = -Infinity;

const preferences = readPreferences();
const runtimeOptions = new URLSearchParams(window.location.search);
let autoQualityTier = 'BALANCED';
let activityBudget = budgetFor(preferences.quality, autoQualityTier);
const activityCounters = { crowd: 0, traffic: 0, citizens: 0, hud: 0, adTextures: 0, maxAdUploadsPerFrame: 0 };

// WebGPURenderer selects WebGPU when available and transparently falls back to WebGL 2.
// Top-level await ensures the backend is ready before the world is constructed.
const forceWebGL = runtimeOptions.get('renderer') === 'webgl';
const rendererOptions = { antialias: !forceWebGL, powerPreference: 'high-performance', forceWebGL };
const compatibilityRendererOptions = { ...rendererOptions, antialias: false, forceWebGL: true };
let renderer = new THREE.WebGPURenderer(rendererOptions);
try {
  await renderer.init();
} catch (webgpuError) {
  console.warn('Default WebGPU backend initialization failed; retrying with WebGL 2.', webgpuError);
  renderer = new THREE.WebGPURenderer(compatibilityRendererOptions);
  await renderer.init();
}
// Keep the WebGL compatibility path inexpensive on software rasterizers.
// Select its lifetime MSAA policy before any scene resources or DOM are attached.
if (renderer.backend?.isWebGLBackend && renderer.samples > 0) {
  renderer.dispose();
  renderer = new THREE.WebGPURenderer(compatibilityRendererOptions);
  await renderer.init();
}
const architecture = await loadArchitectureKit();
const rendererBackend = renderer.backend?.isWebGPUBackend ? 'WEBGPU' : 'WEBGL2';
const devicePixelRatio = Math.min(window.devicePixelRatio || 1, 1.4);
let adaptiveResolution = 1;
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.domElement.className = 'webgl';
renderer.domElement.tabIndex = -1;
renderer.domElement.setAttribute('aria-label', 'Three dimensional cyberpunk city exploration scene');
// Keep the WebGL canvas inside the app stacking context, beneath the HUD but
// above the page background. Appending it to body placed it behind #app's
// opaque full-screen background, hiding the entire 3D world while the HUD ran.
const appRoot = document.getElementById('app') || document.body;
appRoot.prepend(renderer.domElement);

const $ = (id) => document.getElementById(id);
const loading = $('loading-screen');
const intro = $('intro');
const hud = $('hud');
const pauseHint = $('pause-hint');
const help = $('help');
const vehicleHud = $('vehicle-hud');
const audioToggle = $('audio-toggle');

// Street-level CITYWIRE captions appear only when the courier is close enough
// to hear the suspended broadcast. Speech itself uses the browser's local
// speech synthesis voice; no remote audio service or downloaded recording.
const citywireVoicePanel = document.createElement('div');
citywireVoicePanel.id = 'citywire-voice-panel';
citywireVoicePanel.setAttribute('aria-live', 'polite');
citywireVoicePanel.style.cssText = 'display:none;position:fixed;z-index:12;left:50%;bottom:118px;transform:translateX(-50%);width:min(560px,calc(100vw - 36px));padding:11px 15px;background:rgba(3,11,19,.88);border:1px solid rgba(98,244,255,.42);border-left:3px solid #62f4ff;box-shadow:0 8px 34px rgba(0,0,0,.38),0 0 22px rgba(54,214,229,.10);backdrop-filter:blur(10px);pointer-events:none;color:#e8fbff;font-family:Rajdhani,Arial,sans-serif;';
const citywireVoiceLabel = document.createElement('div');
citywireVoiceLabel.textContent = 'CITYWIRE STREETCAST  /  MIRA VEX';
citywireVoiceLabel.style.cssText = 'font:700 9px ui-monospace,monospace;letter-spacing:.16em;color:#62f4ff;margin-bottom:5px;';
const citywireVoiceText = document.createElement('div');
citywireVoiceText.style.cssText = 'font:600 15px/1.3 Rajdhani,Arial,sans-serif;color:#e7f3f5;';
citywireVoicePanel.append(citywireVoiceLabel, citywireVoiceText);
(hud || appRoot).appendChild(citywireVoicePanel);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060a14);
scene.fog = new THREE.FogExp2(0x080d19, 0.00165);

const camera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.1, 1800);
camera.position.set(66, 1.8, 66);
camera.rotation.order = 'YXZ';
// The camera must be part of the scene graph for camera-attached first-person
// meshes (weapon, hands and slash effects) to be traversed and rendered.
scene.add(camera);

// Renderer initialization happens above; both GPU backends use local visitor hardware.

const hemi = new THREE.HemisphereLight(0x93b5c8, 0x242b35, 1.12);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0x8bb6d2, 1.15);
moon.position.set(-180, 260, 90);
// Dynamic shadow maps were the biggest avoidable GPU cost in the original prototype.
// We use baked-looking façade contrast and selective emissive accents for this web build.
moon.castShadow = false;
scene.add(moon);

const sharedMaterialCache = new Map();
const mat = (color, roughness = 0.8, metalness = 0.1, extra = {}) => {
  const extraKey = Object.keys(extra).sort().map((key) => {
    const value = extra[key];
    return `${key}:${value?.uuid || String(value)}`;
  }).join('|');
  const key = `${String(color)}|${roughness}|${metalness}|${extraKey}`;
  if (sharedMaterialCache.has(key)) return sharedMaterialCache.get(key);
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  sharedMaterialCache.set(key, material);
  return material;
};
const boxGeometryCache = new Map();
const cylinderGeometryCache = new Map();
function sharedBoxGeometry(w, h, d) {
  const key = `${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}`;
  if (!boxGeometryCache.has(key)) boxGeometryCache.set(key, new THREE.BoxGeometry(w, h, d));
  return boxGeometryCache.get(key);
}
function sharedCylinderGeometry(rt, rb, h, segments) {
  const key = `${rt.toFixed(3)}:${rb.toFixed(3)}:${h.toFixed(3)}:${segments}`;
  if (!cylinderGeometryCache.has(key)) cylinderGeometryCache.set(key, new THREE.CylinderGeometry(rt, rb, h, segments));
  return cylinderGeometryCache.get(key);
}
const sphereGeometryCache=new Map(),torusGeometryCache=new Map();
function sharedSphereGeometry(...args){const key=args.join(':');if(!sphereGeometryCache.has(key))sphereGeometryCache.set(key,new THREE.SphereGeometry(...args));return sphereGeometryCache.get(key);}
function sharedTorusGeometry(...args){const key=args.join(':');if(!torusGeometryCache.has(key))torusGeometryCache.set(key,new THREE.TorusGeometry(...args));return torusGeometryCache.get(key);}
const asphaltMat = mat(0x101722, 0.95, 0.12);
const sidewalkMat = mat(0x202936, 0.9, 0.12);
const concreteMat = mat(0x151d2b, 0.86, 0.22);
const darkGlassMat = new THREE.MeshStandardMaterial({ color: 0x0a1725, roughness: 0.22, metalness: 0.72, emissive: 0x06121d, emissiveIntensity: 0.7 });
const trimMat = mat(0x354351, 0.44, 0.72);
const cyanGlow = new THREE.MeshStandardMaterial({ color: 0x72fff4, emissive: 0x22cfc7, emissiveIntensity: 2.5, roughness: 0.3 });
const pinkGlow = new THREE.MeshStandardMaterial({ color: 0xff6fb6, emissive: 0xd3156f, emissiveIntensity: 2.15, roughness: 0.32 });
const amberGlow = new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xb76a19, emissiveIntensity: 1.8, roughness: 0.35 });
const whiteGlow = new THREE.MeshStandardMaterial({ color: 0xdafcff, emissive: 0x9cdde8, emissiveIntensity: 1.6, roughness: 0.35 });

const world = new THREE.Group();
scene.add(world);
const collisionBoxes = [];
const buildingFootprints = [];
const buildingEntries = [];
const cityRadius = 520;
const spacing = 132;
const blockCenters = [];
const tempObject = new THREE.Object3D();
const chunkRoots = new Map();
const facadeBatches = new Map();
const windowBatches = new Map();
const storefrontBatches = new Map();
let activeChunkKey = '0,0';
const STREAM_UPDATE_INTERVAL = 0.35;
let streamUpdateClock = 0;

function batchFor(map, key) {
  if (!map.has(key)) map.set(key, []);
  return map.get(key);
}
function chunkKeyFromWorld(x, z) {
  const gx = Math.round(x / spacing);
  const gz = Math.round(z / spacing);
  return gx >= -3 && gx <= 3 && gz >= -3 && gz <= 3 ? `${gx},${gz}` : null;
}
function getChunkRoot(x, z) {
  const key = chunkKeyFromWorld(x, z);
  if (!key) return world;
  let root = chunkRoots.get(key);
  if (!root) {
    root = new THREE.Group();
    root.name = `city-chunk-${key}`;
    root.userData.chunkKey = key;
    root.userData.gridX = Math.round(x / spacing);
    root.userData.gridZ = Math.round(z / spacing);
    root.frustumCulled = true;
    chunkRoots.set(key, root);
    world.add(root);
  }
  return root;
}
function updateChunkStreaming(force = false) {
  streamUpdateClock = 0;
  for (const root of chunkRoots.values()) {
    const dx = root.userData.gridX * spacing - player.x;
    const dz = root.userData.gridZ * spacing - player.z;
    const distance = Math.hypot(dx, dz);
    root.visible = distance < activityBudget.streamRadius;
  }
}

function rand(min, max) { return min + random() * (max - min); }
function pick(arr) { return arr[Math.floor(random() * arr.length)]; }
function queueStorefront(x, y, z, color, rotationY = 0) {
  tempObject.position.set(x, y, z);
  tempObject.rotation.set(0, rotationY, 0);
  tempObject.scale.set(1, 1, 1);
  tempObject.updateMatrix();
  batchFor(storefrontBatches, activeChunkKey).push({ matrix: tempObject.matrix.clone(), color: new THREE.Color(color) });
}
function queueFacadeBox(x, y, z, w, h, d, color, rotationY = 0) {
  tempObject.position.set(x, y, z);
  tempObject.rotation.set(0, rotationY, 0);
  tempObject.scale.set(w, h, d);
  tempObject.updateMatrix();
  batchFor(facadeBatches, activeChunkKey).push({ matrix: tempObject.matrix.clone(), color: new THREE.Color(color) });
}
function makeFacadeBumpTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(256, 256);
  for (let i = 0; i < image.data.length; i += 4) {
    const grain = 208 + Math.floor(random() * 30);
    image.data[i] = grain;
    image.data[i + 1] = grain;
    image.data[i + 2] = grain;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  ctx.strokeStyle = 'rgba(30, 35, 36, .28)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
  for (let y = 0; y <= 256; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(245, 245, 235, .14)';
  ctx.lineWidth = 5;
  for (let y = 12; y < 256; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y + 2); ctx.stroke(); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.5, 8);
  texture.anisotropy = 4;
  return texture;
}
const facadeBumpTexture = makeFacadeBumpTexture();
function addBox(parent, w, h, d, material, x, y, z, cast = false, receive = true) {
  if (parent === world) parent = getChunkRoot(x, z);
  const mesh = new THREE.Mesh(sharedBoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.userData.collisionSolid = cast && h > 0.65;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}
function addCylinder(parent, rTop, rBottom, h, material, x, y, z, segments = 8) {
  if (parent === world) parent = getChunkRoot(x, z);
  const mesh = new THREE.Mesh(sharedCylinderGeometry(rTop, rBottom, h, segments), material);
  mesh.userData.collisionSolid = h > 1;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// Endless-feeling ground plane and the city's road grid.
const roadMarkingRecords = [];
function queueRoadMark(x, y, z, width, depth) {
  tempObject.position.set(x, y, z);
  tempObject.rotation.set(0, 0, 0);
  tempObject.scale.set(width, 0.035, depth);
  tempObject.updateMatrix();
  roadMarkingRecords.push(tempObject.matrix.clone());
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1250, 1250), mat(0x080d17, 0.98, 0.08));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.42;
ground.receiveShadow = true;
world.add(ground);

const roadSpan = 1120;
const roadAxes = [];
for (let i = -4; i <= 3; i++) {
  const axis = (i + 0.5) * spacing;
  roadAxes.push(axis);
  // Lane paint is collected now, then clipped against footprints after the
  // building pass. Road meshes themselves are also built in clear segments.
  for (let p = -540; p <= 540; p += 24) {
    queueRoadMark(axis - 4, -0.16, p, 0.22, 9);
    queueRoadMark(p, -0.16, axis + 4, 9, 0.22);
  }
}

// Crosswalks at selected intersections.
for (let ix = -3; ix <= 3; ix += 2) {
  for (let iz = -3; iz <= 3; iz += 2) {
    const x = ix * spacing;
    const z = iz * spacing;
    for (let n = -4; n <= 4; n++) {
      queueRoadMark(x + n * 2.1, -0.145, z - 12.5, 1.1, 7);
      queueRoadMark(x + 12.5, -0.14, z + n * 2.1, 7, 1.1);
    }
  }
}

let roadMarkings = null;

// Signalized city grid. Poles, housings and lamp lenses are instanced so the
// full intersection network costs only three draw calls.
const trafficSignals = [];
const signalRoadAxes = Array.from({ length: 8 }, (_, i) => (i - 3.5) * spacing);
const signalHeadCount = signalRoadAxes.length * signalRoadAxes.length * 2;
const signalPoleMesh = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.11, 0.16, 6.2, 7), mat(0x26313b, 0.68, 0.55), signalHeadCount
);
const signalHousingMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.78, 1.72, 0.42), mat(0x101821, 0.58, 0.36), signalHeadCount
);
const signalBulbMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, toneMapped: false });
const signalBulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 7), signalBulbMaterial, signalHeadCount * 3);
signalPoleMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
signalHousingMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
signalBulbMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
const signalDummy = new THREE.Object3D();
const signalBright = { RED: new THREE.Color(0xff243c), AMBER: new THREE.Color(0xffc34a), GREEN: new THREE.Color(0x58ff9d) };
const signalDim = { RED: new THREE.Color(0x35131b), AMBER: new THREE.Color(0x352b15), GREEN: new THREE.Color(0x123322) };
let signalHeadIndex = 0;
for (let ix = 0; ix < signalRoadAxes.length; ix++) {
  for (let iz = 0; iz < signalRoadAxes.length; iz++) {
    const signal = { x: signalRoadAxes[ix], z: signalRoadAxes[iz], phaseOffset: (ix * 3.7 + iz * 5.3) % 24, lastXState: '', lastZState: '', headX: signalHeadIndex, headZ: signalHeadIndex + 1 };
    const heads = [
      { axis: 'x', x: signal.x - 9, z: signal.z - 9, yaw: Math.PI / 2, index: signal.headX },
      { axis: 'z', x: signal.x + 9, z: signal.z + 9, yaw: 0, index: signal.headZ }
    ];
    for (const head of heads) {
      signalDummy.position.set(head.x, 3.1, head.z);
      signalDummy.rotation.set(0, 0, 0);
      signalDummy.scale.set(1, 1, 1);
      signalDummy.updateMatrix();
      signalPoleMesh.setMatrixAt(head.index, signalDummy.matrix);
      signalDummy.position.set(head.x, 5.55, head.z);
      signalDummy.rotation.set(0, head.yaw, 0);
      signalDummy.updateMatrix();
      signalHousingMesh.setMatrixAt(head.index, signalDummy.matrix);
      const lampOffsets = [0.49, 0, -0.49]; // red, amber, green
      for (let li = 0; li < 3; li++) {
        const bulbPosition = new THREE.Vector3(0, lampOffsets[li], 0.235).applyAxisAngle(new THREE.Vector3(0, 1, 0), head.yaw);
        signalDummy.position.set(head.x + bulbPosition.x, 5.55 + bulbPosition.y, head.z + bulbPosition.z);
        signalDummy.rotation.set(0, head.yaw, 0);
        signalDummy.scale.set(1, 1, 1);
        signalDummy.updateMatrix();
        signalBulbMesh.setMatrixAt(head.index * 3 + li, signalDummy.matrix);
        signalBulbMesh.setColorAt(head.index * 3 + li, signalDim[['RED', 'AMBER', 'GREEN'][li]]);
      }
    }
    signalHeadIndex += 2;
    trafficSignals.push(signal);
  }
}
world.add(signalPoleMesh, signalHousingMesh, signalBulbMesh);
function getTrafficSignalState(signal, axis, elapsed) {
  const t = (elapsed + signal.phaseOffset) % 24;
  if (axis === 'x') return t < 9 ? 'GREEN' : t < 11 ? 'AMBER' : 'RED';
  return t >= 12 && t < 21 ? 'GREEN' : t >= 21 && t < 23 ? 'AMBER' : 'RED';
}
function updateTrafficSignals(elapsed, force = false) {
  let changed = false;
  for (const signal of trafficSignals) {
    const xState = getTrafficSignalState(signal, 'x', elapsed);
    const zState = getTrafficSignalState(signal, 'z', elapsed);
    if (force || xState !== signal.lastXState) {
      signal.lastXState = xState;
      for (let i = 0; i < 3; i++) signalBulbMesh.setColorAt(signal.headX * 3 + i, ['RED', 'AMBER', 'GREEN'][i] === xState ? signalBright[xState] : signalDim[['RED', 'AMBER', 'GREEN'][i]]);
      changed = true;
    }
    if (force || zState !== signal.lastZState) {
      signal.lastZState = zState;
      for (let i = 0; i < 3; i++) signalBulbMesh.setColorAt(signal.headZ * 3 + i, ['RED', 'AMBER', 'GREEN'][i] === zState ? signalBright[zState] : signalDim[['RED', 'AMBER', 'GREEN'][i]]);
      changed = true;
    }
  }
  if (changed) signalBulbMesh.instanceColor.needsUpdate = true;
}
updateTrafficSignals(0, true);

function makeBillboardTexture(title, subtitle, accent = '#55f6ef') {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#07101b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 12, canvas.height);
  ctx.fillStyle = 'rgba(72, 246, 235, 0.10)';
  ctx.fillRect(20, 18, canvas.width - 40, canvas.height - 36);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 18, canvas.width - 40, canvas.height - 36);
  ctx.font = '700 68px Orbitron, sans-serif';
  ctx.fillStyle = '#e9ffff';
  ctx.shadowColor = accent;
  ctx.shadowBlur = 22;
  ctx.fillText(title.toUpperCase(), 48, 126, 660);
  ctx.shadowBlur = 0;
  ctx.font = '600 25px Rajdhani, sans-serif';
  ctx.fillStyle = accent;
  ctx.fillText(subtitle.toUpperCase(), 52, 180, 650);
  ctx.fillStyle = 'rgba(230,255,255,.42)';
  ctx.font = '14px Orbitron, sans-serif';
  ctx.fillText('NIGHT CITY NETWORK  /  EST. 2091', 52, 220);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function addBillboard(parent, width, height, x, y, z, rotationY, title, subtitle, accent) {
  const texture = makeBillboardTexture(title, subtitle, accent);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
  sign.position.set(x, y, z);
  sign.rotation.y = rotationY;
  parent.add(sign);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.7, height + 0.7, 0.38), trimMat);
  rim.position.copy(sign.position);
  rim.rotation.copy(sign.rotation);
  rim.position.add(new THREE.Vector3(0, 0, 0));
  // Put the frame just behind the luminous canvas.
  const normal = new THREE.Vector3(0, 0, -0.25).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
  rim.position.add(normal);
  parent.add(rim);
  return sign;
}

const newsDisplays = [];
const crimeWireStories = [
  ['LOWER GRID', 'COMMUNITY DISPATCH / WATER AND MEDICAL PARCELS', 'SERVICE'],
  ['UNDERCITY', 'SERVICE HATCHES / FOLLOW AMBER WAYFINDING', 'TRANSIT'],
  ['FEDERAL DISTRICT', 'CIVIC RESERVE / CONTROLLED PRIVATE ACCESS', 'NOTICE'],
  ['KABUKI WARD', 'NIGHT MARKET / SHOPS OPEN THROUGH NIGHT SHIFT', 'SERVICE'],
  ['EASTERN STACKS', 'RESIDENTIAL DELIVERY / KEEP WALKWAYS CLEAR', 'NOTICE'],
  ['MEDIA ROW', 'COURIER GUILD / NEW RIDERS WELCOME', 'SERVICE'],
  ['OLD SIGNAL', 'CITY LOOP / PUBLIC TRANSIT RUNNING', 'TRANSIT']
];
const newsDaySeed = Math.floor(Date.now() / 86400000);
const liveCitywireReports = [];
let liveCitywireReportSequence = 1;
function citywireBaseStory(index) {
  const [district,headline,category] = crimeWireStories[index % crimeWireStories.length];
  return { id:`NOTICE-${index}`, district, headline, category, script:`CityWire public service. ${district}. ${headline.toLowerCase().replaceAll('/', '. ')}.`, baseIndex:index % crimeWireStories.length, live:false };
}
function getLatestLiveCitywireReport(elapsed = gameElapsed) {
  for (const report of liveCitywireReports) {
    if (elapsed - report.createdAt <= report.lifetime) return report;
  }
  return null;
}
function getCitywireStoryForScreen(elapsed, offset = 0) {
  const latest = getLatestLiveCitywireReport(elapsed);
  // Keep live crime visible across most public screens while it is still current;
  // every third screen can continue carrying its district's daily notices.
  if (latest && (Math.floor(elapsed / 13) + offset) % 3 !== 2) return latest;
  const baseIndex = (newsDaySeed + Math.floor(elapsed / 24) + offset * 2) % crimeWireStories.length;
  return citywireBaseStory(baseIndex);
}
function recordLiveCitywireCrime({district,headline,category='CRIME',script,x=0,z=0,eventId=null,state='REPORTED'}) {
  const report = {
    id:`LIVE-${liveCitywireReportSequence++}`,
    district, headline, category, script, x, z, eventId, state,
    createdAt:gameElapsed, lifetime:150, live:true
  };
  liveCitywireReports.unshift(report);
  while (liveCitywireReports.length > 8) liveCitywireReports.pop();
  // Invalidate the displays so the nearby reporter and visible screens pick
  // up the same report without waiting for the daily story rotation.
  // The visible-screen queue picks this up without uploading every district's
  // textures on the incident frame.
  for (const display of newsDisplays) display.lastStory = null;
  if (cityNewsBridge) cityNewsBridge.lastDraw = -Infinity;
  citywireReporterState.lastStoryStarted = -1;
  citywireReporterState.nextSpeakAt = gameElapsed + 0.2;
  return report;
}
const signNames = [
  ['KITSUNE', 'NIGHT MARKET / FOOD + ARCADE', '#ff5fa6'],
  ['NEXUS', 'DATA EXCHANGE / ACCESS TERMINAL', '#54f8ee'],
  ['AFTERGLOW', 'SYNTHETIC JAZZ / LIVE TONIGHT', '#ffbd6e'],
  ['MIRAGE', 'HOTEL + IMMERSIVE EXPERIENCES', '#b29aff'],
  ['SYN//TH', 'AUGMENTATION CLINIC / LEVEL 08', '#5effc0'],
  ['VOID RADIO', '99.7 FM / SIGNAL FROM ELSEWHERE', '#ff679c'],
  ['NEON MART', 'OPEN ALL NIGHT / 24 HOUR', '#62f2ff']
];

// Building clusters: each block has four independently generated towers.
function addNewsBillboard(parent, width, height, x, y, z, rotationY, accent = '#f4c96b') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
  board.position.set(x, y, z); board.rotation.y = rotationY; parent.add(board);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, height + 0.8, 0.38), trimMat);
  frame.position.copy(board.position); frame.rotation.copy(board.rotation);
  frame.position.add(new THREE.Vector3(0, 0, -0.24).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY));
  parent.add(frame);
  const scanline = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.96, 0.10), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.62, side: THREE.DoubleSide }));
  scanline.position.set(x, y - height * 0.45, z - 0.035); scanline.rotation.y = rotationY; parent.add(scanline);
  const display = { ctx, canvas, texture, accent, lastStory: -1, scanline, screen: board, baseY: y, height, width };
  newsDisplays.push(display); drawNewsBoard(display, newsDisplays.length - 1, 0);
  return board;
}
function drawNewsBoard(display, index, elapsed) {
  const { ctx, canvas, texture, accent } = display;
  const story = getCitywireStoryForScreen(elapsed,index);
  const {district,headline,category,live} = story;
  display.lastStory = story.id;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#070c12'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = live ? '#241317' : '#18242b'; ctx.fillRect(18, 18, 988, 220);
  ctx.fillStyle = live ? '#ff516b' : accent; ctx.fillRect(18, 18, 11, 220);
  ctx.fillStyle = 'rgba(255,255,255,.07)'; for (let y = 24; y < 238; y += 7) ctx.fillRect(32, y, 960, 1);
  ctx.fillStyle = live ? '#ff667b' : accent; ctx.font = '700 24px Orbitron, sans-serif'; ctx.fillText(live ? '◈ CITYWIRE  /  BREAKING CRIME' : '◈ CITYWIRE  /  CRIME & CIVIC ALERTS', 52, 58);
  ctx.fillStyle = '#8fa3a9'; ctx.font = '600 18px Rajdhani, sans-serif'; ctx.fillText(`${district}   /   ${category}   /   ${live ? 'LIVE INCIDENT FEED' : 'DAILY INCIDENT FEED'}`, 54, 91);
  ctx.fillStyle = '#f0f4ed'; ctx.font = '700 36px Rajdhani, sans-serif'; ctx.shadowColor = live ? '#ff516b' : accent; ctx.shadowBlur = 8; ctx.fillText(headline, 54, 151, 900); ctx.shadowBlur = 0;
  ctx.fillStyle = live ? '#ff667b' : accent; ctx.font = '700 20px Orbitron, sans-serif'; ctx.fillText(live ? 'BREAKING' : 'LIVE', 54, 207);
  ctx.fillStyle = '#9aa9ac'; ctx.font = '16px Rajdhani, sans-serif'; ctx.fillText(`WIRE ${String((newsDaySeed + index * 17) % 99).padStart(2, '0')}  •  ${String(Math.floor(elapsed / 5) % 24).padStart(2, '0')}:${String(Math.floor(elapsed * 3) % 60).padStart(2, '0')}  •  ${live ? 'FIELD REPORT / POLICE DISPATCH' : 'VERIFIED / PUBLIC'}`, 138, 207);
  texture.needsUpdate = true;
}

// District-specific public screens: staggered campaign playlists, scanlines and broadcast flicker.
// Each screen keeps its district identity, but rotates through several fictional promotions.
const districtAdPromotions = {
  luxury: [
    { brand: 'AURELIA SKY RESIDENCES', title: 'LIVE ABOVE THE NOISE.', subtitle: 'PRIVATE SKYWAY ACCESS  ·  VIEWINGS BY INVITATION', ticker: 'AURELIA / FEDERAL DISTRICT / YOUR OWN HORIZON', accent: '#f1dba7', background: '#211d18', deep: '#463826', theme: 'luxury' },
    { brand: 'CIVIC RESERVE / PRIVATE BANKING', title: 'TIME IS THE REAL CURRENCY.', subtitle: 'PRIORITY CLEARANCE  ·  PRIVATE WEALTH SERVICES', ticker: 'CIVIC RESERVE / FAST TRACK YOUR FEDERAL ACCESS', accent: '#d9c38e', background: '#171b20', deep: '#302c25', theme: 'luxury' },
    { brand: 'VELLUM / EXECUTIVE MOBILITY', title: 'ARRIVE ABOVE EXPECTATION.', subtitle: 'AUTONOMOUS SKY CARS  ·  MEMBER FLEET', ticker: 'VELLUM / FEDERAL DISTRICT PICKUP / MEMBERS ONLY', accent: '#f0c9a0', background: '#21191a', deep: '#402d2e', theme: 'luxury' }
  ],
  japan: [
    { brand: 'KATANA HOUSE / KABUKI WARD', title: 'PRECISION IS A TRADITION.', subtitle: 'MONOFILAMENT EDGE  ·  LICENSED CARRIERS', ticker: 'KATANA HOUSE / KENDO FINALS / KABUKI WARD', accent: '#ff8064', background: '#2a1013', deep: '#4a1b21', theme: 'japan' },
    { brand: 'KITSUNE NIGHT MARKET', title: 'TASTE THE AFTERHOURS.', subtitle: 'RAMEN ROW  ·  OPEN UNTIL FIRST LIGHT', ticker: 'KITSUNE / STREET FOOD FESTIVAL / TONIGHT ONLY', accent: '#ff5eaa', background: '#260c25', deep: '#4b1747', theme: 'japan' },
    { brand: 'SHIRO AUTOMATA', title: 'HONOR IN EVERY CIRCUIT.', subtitle: 'PRECISION CYBERNETICS  ·  KABUKI SHOWROOM', ticker: 'SHIRO / AUGMENTED PERFORMANCE / DEMONSTRATIONS DAILY', accent: '#edbd82', background: '#21130f', deep: '#46251c', theme: 'japan' }
  ],
  food: [
    { brand: 'BABA\'S NIGHT KITCHEN', title: 'HOT BROTH. NO QUESTIONS.', subtitle: 'PROTEIN NOODLES  ·  FROM 25 CREDITS', ticker: 'BABA\'S / LOWER GRID / SERVING ALL NIGHT', accent: '#ff9a70', background: '#21110f', deep: '#54251c', theme: 'food' },
    { brand: 'KITSUNE RAMEN CLUB', title: 'FIND YOUR SECOND WIND.', subtitle: 'TONKOTSU  ·  MISO  ·  SYNTHETIC SEAFOOD', ticker: 'KITSUNE / NIGHT MARKET / HEALTH RESTORE MEALS', accent: '#ffbc68', background: '#25150b', deep: '#4a2916', theme: 'food' },
    { brand: 'NEON MART / QUICK MEALS', title: 'DINNER IS STILL A THING.', subtitle: 'HOT BOXES  ·  COLD DRINKS  ·  ZERO WAIT', ticker: 'NEON MART / 24 HOUR PICKUP / LOWER GRID + CENTRAL', accent: '#76f4e8', background: '#092120', deep: '#16423d', theme: 'food' }
  ],
  data: [
    { brand: 'NEXUS MEMORY SYSTEMS', title: 'KEEP EVERY VERSION.', subtitle: 'MEMORY STORAGE  ·  IDENTITY CLOUD  ·  NEURAL SYNC', ticker: 'NEXUS CLOUD / ENCRYPTED BACKUP / FIRST MONTH FREE', accent: '#56eeff', background: '#092033', deep: '#123d59', theme: 'data' },
    { brand: 'VANTA MOBILE', title: 'YOUR CITY. YOUR SIGNAL.', subtitle: 'NEURAL DEVICES  ·  CITYWIDE NETWORK ACCESS', ticker: 'VANTA X9 / TRADE IN YOUR OLD MEMORY CHIP / NOW AVAILABLE', accent: '#8ceaff', background: '#071c31', deep: '#153e67', theme: 'data' },
    { brand: 'GHOSTLINE / SECURE COMMS', title: 'SAY IT WITHOUT BEING SEEN.', subtitle: 'PRIVATE CHANNELS  ·  ENCRYPTED CALLS', ticker: 'GHOSTLINE / ZERO-TRACE MESSAGING / DOWNLOAD AT ANY TERMINAL', accent: '#bd9aff', background: '#170d2d', deep: '#342057', theme: 'data' }
  ],
  biotech: [
    { brand: 'SYN//TH BIOLOGICS', title: 'UPGRADE YOUR TOMORROW.', subtitle: 'REGENERATIVE AUGMENTATION  ·  LICENSED CLINICS', ticker: 'SYN//TH / CLINICS OPEN ALL NIGHT / BOOK TODAY', accent: '#77f2bc', background: '#0b3029', deep: '#124c3b', theme: 'data' },
    { brand: 'HELIOS RESEARCH', title: 'LIVE LONGER. WORK BETTER.', subtitle: 'CELLULAR REPAIR  ·  PERFORMANCE MEDICINE', ticker: 'HELIOS / PRIVATE TRIAL ENROLLMENT / EMPLOYER PLANS', accent: '#b2f58f', background: '#19331e', deep: '#27512d', theme: 'data' },
    { brand: 'REVITA / CELLULAR HEALTH', title: 'A BETTER KIND OF RESET.', subtitle: 'RECOVERY THERAPY  ·  WALK-IN CONSULTATIONS', ticker: 'REVITA / GLASS QUARTER / ACCEPTING NEW PATIENTS', accent: '#81ffd8', background: '#082b28', deep: '#145047', theme: 'data' }
  ],
  news: [
    { brand: 'CITYWIRE / PUBLIC INFORMATION', title: 'THE CITY IS WATCHING.', subtitle: 'LIVE INCIDENTS  ·  TRANSIT  ·  CIVIC ALERTS', ticker: 'CITYWIRE LIVE / LOWER GRID INCIDENT UPDATE / FEDERAL GATE 4 CLOSED', accent: '#ffc66e', background: '#2c2112', deep: '#513719', theme: 'news' },
    { brand: 'CITYWIRE / NIGHT SHIFT', title: 'KNOW BEFORE YOU GO.', subtitle: 'ROAD CLOSURES  ·  SEARCH ZONES  ·  PUBLIC NOTICES', ticker: 'CITYWIRE / LIVE STREET FEED / CHECK YOUR ROUTE BEFORE DEPARTURE', accent: '#ff936d', background: '#2b1511', deep: '#4c241a', theme: 'news' },
    { brand: 'METRO ALERT / CIVIC NETWORK', title: 'EXPECT THE UNEXPECTED.', subtitle: 'TRANSIT STATUS  ·  WEATHER  ·  DISTRICT ADVISORIES', ticker: 'METRO ALERT / SERVICE CHANGES / LIVE EVERY 60 SECONDS', accent: '#ffe08b', background: '#29220e', deep: '#51421b', theme: 'news' }
  ],
  mobility: [
    { brand: 'METRO-LOOP / CENTRAL TRANSIT', title: 'SKIP THE STREET.', subtitle: 'EXPRESS SKYRAIL  ·  90-SECOND HEADWAYS', ticker: 'METRO-LOOP / CENTRAL INTERCHANGE OPEN / LOWER GRID DELAYS', accent: '#68fff0', background: '#082b30', deep: '#104b50', theme: 'default' },
    { brand: 'VELLUM AUTONOMOUS', title: 'TRAFFIC IS OPTIONAL.', subtitle: 'SELF-DRIVING CITY CABS  ·  PICKUP IN 90 SECONDS', ticker: 'VELLUM / TAP FOR A RIDE / FEDERAL + CENTRAL SERVICE', accent: '#9de8ff', background: '#0b2430', deep: '#16445c', theme: 'default' },
    { brand: 'THE SPINDLE / VERTICAL TRANSIT', title: 'YOUR NEXT STOP IS ABOVE.', subtitle: 'ROOFTOP EXPRESS  ·  CORPORATE + PUBLIC ROUTES', ticker: 'THE SPINDLE / SKYWALK CONNECTIONS / LIVE DEPARTURES', accent: '#8dffeb', background: '#082a2a', deep: '#14504b', theme: 'default' }
  ],
  nightlife: [
    { brand: 'KITSUNE AFTERHOURS', title: 'THE NIGHT HAS NO OFF SWITCH.', subtitle: 'MUSIC  ·  FOOD  ·  PRIVATE ROOMS', ticker: 'KITSUNE / ROOFTOP FESTIVAL / DOORS OPEN NOW', accent: '#ff5aaf', background: '#260c25', deep: '#4b1747', theme: 'food' },
    { brand: 'AFTERGLOW / LIVE ROOM', title: 'LOSE TRACK OF TOMORROW.', subtitle: 'SYNTH JAZZ  ·  LIVE SETS  ·  NO COVER BEFORE 22:00', ticker: 'AFTERGLOW / KITSUNE MARKET / TONIGHT UNTIL SUNRISE', accent: '#ffbc70', background: '#28150e', deep: '#4c271a', theme: 'food' },
    { brand: 'MIRAGE IMMERSIVE', title: 'STEP OUT OF YOURSELF.', subtitle: 'DREAM ROOMS  ·  FULL-SENSE EXPERIENCES', ticker: 'MIRAGE / CENTRAL GRID / RESERVATIONS OPEN', accent: '#c49aff', background: '#1b1030', deep: '#3a2358', theme: 'food' }
  ],
  music: [
    { brand: 'VOID RADIO / 99.7 FM', title: 'HEAR WHAT THEY HIDE.', subtitle: 'PIRATE SIGNAL  ·  LIVE FROM BELOW', ticker: 'VOID RADIO / UNLICENSED TRANSMISSION / NO ARCHIVE', accent: '#df83ff', background: '#271536', deep: '#48265d', theme: 'data' },
    { brand: 'AFTERGLOW / SYNTHETIC JAZZ', title: 'SOUND HAS A NEW SHAPE.', subtitle: 'LIVE IMPROVISATION  ·  KITSUNE ROOFTOP', ticker: 'AFTERGLOW / LIVE TONIGHT / KABUKI TO CENTRAL GRID', accent: '#ff9cbd', background: '#2a1024', deep: '#51213d', theme: 'food' },
    { brand: 'SIGNAL GARDEN', title: 'TUNE OUT THE CITY.', subtitle: 'AMBIENT NETWORK  ·  IMMERSIVE AUDIO', ticker: 'SIGNAL GARDEN / NIGHT CHANNEL / STREAM NOW', accent: '#91c8ff', background: '#101a34', deep: '#243b62', theme: 'data' }
  ],
  default: [
    { brand: 'METRO-LOOP / CITY TRANSIT', title: 'THE CITY IS YOURS TO CROSS.', subtitle: 'EXPRESS ROUTES  ·  LIVE DEPARTURES', ticker: 'METRO-LOOP / CENTRAL INTERCHANGE / SERVICE RUNNING', accent: '#75fff2', background: '#071c22', deep: '#102a35', theme: 'default' },
    { brand: 'NEON MART / OPEN 24 HOURS', title: 'WHATEVER YOU NEED. RIGHT NOW.', subtitle: 'FOOD  ·  POWER  ·  COURIER SUPPLIES', ticker: 'NEON MART / ALL DISTRICTS / OPEN ALL NIGHT', accent: '#62f2ff', background: '#071d2a', deep: '#153b4c', theme: 'default' },
    { brand: 'CITYWIRE PUBLIC NETWORK', title: 'STAY AHEAD OF THE GRID.', subtitle: 'LOCAL UPDATES  ·  LIVE CITY FEED', ticker: 'CITYWIRE / THE CITY NEVER SLEEPS / STAY INFORMED', accent: '#ffca73', background: '#261b0c', deep: '#493018', theme: 'default' }
  ]
};
function buildDistrictAdPlaylist(seedAd) {
  const variants = districtAdPromotions[seedAd.theme] || districtAdPromotions.default;
  return [seedAd, ...variants].map(campaign => ({ ...seedAd, ...campaign, frame: seedAd.frame }));
}

const animatedAdDisplays = [];
const hologramAds = [];
function drawDistrictAd(display, elapsed) {
  const { ctx, canvas, texture, ad } = display;
  const w = canvas.width, h = canvas.height;
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, ad.background || '#07121b');
  bg.addColorStop(1, ad.deep || '#111b2c');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ad.accent; ctx.fillRect(0, 0, 16, h);
  ctx.strokeStyle = `${ad.accent}88`; ctx.lineWidth = 3; ctx.strokeRect(22, 20, w - 44, h - 40);
  ctx.fillStyle = 'rgba(255,255,255,.055)';
  for (let y = 24; y < h; y += 9) ctx.fillRect(26, y, w - 52, 1);
  // Graphic language varies by district: luxury geometry, market circles, Kabuki emblems, etc.
  ctx.save(); ctx.translate(w - 180, h * 0.49); ctx.strokeStyle = ad.accent; ctx.fillStyle = `${ad.accent}24`; ctx.lineWidth = 7;
  if (ad.theme === 'luxury') {
    ctx.rotate(Math.PI / 4); ctx.fillRect(-63, -63, 126, 126); ctx.strokeRect(-63, -63, 126, 126);
    ctx.beginPath(); ctx.moveTo(-90, 0); ctx.lineTo(90, 0); ctx.moveTo(0, -90); ctx.lineTo(0, 90); ctx.stroke();
  } else if (ad.theme === 'japan') {
    ctx.beginPath(); ctx.arc(0, 0, 68, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 47, 0, Math.PI * 2); ctx.stroke();
    ctx.font = '700 78px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = ad.accent; ctx.fillText('狐', 0, 2);
  } else if (ad.theme === 'food') {
    ctx.beginPath(); ctx.arc(0, 8, 70, 0, Math.PI); ctx.lineTo(-78, 8); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 4, 81, 28, 0, 0, Math.PI * 2); ctx.stroke();
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 20, -36); ctx.quadraticCurveTo(i * 12 - 10, -68, i * 17, -87); ctx.stroke(); }
  } else if (ad.theme === 'data') {
    for (let r = 25; r <= 76; r += 25) { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); }
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + elapsed * .1; ctx.beginPath(); ctx.arc(Math.cos(a) * 76, Math.sin(a) * 76, 7, 0, Math.PI * 2); ctx.fill(); }
  } else {
    ctx.beginPath(); ctx.arc(0, 0, 70, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-88, 0); ctx.lineTo(88, 0); ctx.moveTo(0, -88); ctx.lineTo(0, 88); ctx.stroke();
    ctx.rotate(elapsed * .13); ctx.strokeRect(-48, -48, 96, 96);
  }
  ctx.restore();
  ctx.fillStyle = ad.accent; ctx.font = '700 25px Orbitron, sans-serif'; ctx.fillText(ad.brand, 52, 58, 680);
  ctx.fillStyle = '#f1f5f4'; ctx.font = '800 58px Rajdhani, sans-serif'; ctx.shadowColor = ad.accent; ctx.shadowBlur = 18; ctx.fillText(ad.title, 52, 145, 650); ctx.shadowBlur = 0;
  ctx.fillStyle = ad.accent; ctx.font = '600 26px Rajdhani, sans-serif'; ctx.fillText(ad.subtitle, 54, 192, 650);
  ctx.fillStyle = 'rgba(230,245,245,.6)'; ctx.font = '16px Orbitron, sans-serif';
  const ticker = ad.ticker || 'CITYWIDE NETWORK  /  ADVERTISEMENT';
  const offset = Math.floor(elapsed * 34) % 330;
  ctx.save(); ctx.beginPath(); ctx.rect(30, 215, w - 60, 48); ctx.clip(); ctx.fillText(`${ticker}     ◆     ${ticker}     ◆     ${ticker}`, 52 - offset, 248); ctx.restore();
  const sweepX = 32 + ((elapsed * 110 + display.phase) % (w - 64));
  ctx.fillStyle = `${ad.accent}28`; ctx.fillRect(sweepX, 22, 5, h - 44);
  // Intermittent horizontal signal tears and chromatic bars emulate a live LED broadcast.
  const glitchPhase = Math.sin((elapsed + display.phase) * 4.7);
  if (glitchPhase > 0.955) {
    const gy = 34 + ((elapsed * 137 + display.phase * 19) % (h - 70));
    ctx.fillStyle = `${ad.accent}66`; ctx.fillRect(24, gy, w - 48, 3 + (glitchPhase - 0.955) * 190);
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(24, gy + 5, w - 48, 1);
    if (glitchPhase > 0.99) { ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(24, gy + 10, w - 48, 8); }
  }
  texture.needsUpdate = true;
}
function addDistrictAdScreen(x, z, y, rotationY, ad, width = 24, height = 10, wallMounted = false) {
  const root = getChunkRoot(x, z);
  const group = new THREE.Group(); group.position.set(x, 0, z); group.rotation.y = rotationY; root.add(group);
  const frameMat = mat(ad.frame || 0x18232c, 0.48, 0.72);
  addBox(group, width + 1.5, height + 1.4, 0.9, frameMat, 0, y, 0, false);
  if (wallMounted) {
    // Compact mounting brackets keep giant media panels tight to the building skin.
    addBox(group, 1.45, 0.52, 1.25, frameMat, -width * .34, y, -0.68, false, false);
    addBox(group, 1.45, 0.52, 1.25, frameMat, width * .34, y, -0.68, false, false);
    addBox(group, width * .78, 0.22, 1.05, frameMat, 0, y - height * .5 - 0.48, -0.62, false, false);
  } else {
    addBox(group, 0.32, y + height + 1.8, 0.32, frameMat, -width * .45, (y - height / 2) / 2, 0, false);
    addBox(group, 0.32, y + height + 1.8, 0.32, frameMat, width * .45, (y - height / 2) / 2, 0, false);
  }
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 280;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, toneMapped: false }));
  screen.position.set(0, y, 0.49); group.add(screen);
  const scanline = new THREE.Mesh(new THREE.PlaneGeometry(width * .99, .14), new THREE.MeshBasicMaterial({ color: ad.accent, transparent: true, opacity: .4, side: THREE.DoubleSide, toneMapped: false }));
  scanline.position.set(0, y - height * .43, .51); group.add(scanline);
  const campaigns = buildDistrictAdPlaylist(ad);
  const campaignDuration = rand(6.2, 9.4);
  const campaignPhase = rand(0, campaigns.length * campaignDuration);
  const campaignIndex = Math.floor(campaignPhase / campaignDuration) % campaigns.length;
  const display = {
    ctx, canvas, texture, screen, scanline, screenMaterial: screen.material,
    campaigns, campaignDuration, campaignPhase, campaignIndex, ad: campaigns[campaignIndex],
    phase: rand(0, 500), flickerPhase: rand(0, 40), baseY: y, height, lastUpdate: -10
  };
  scanline.material.color.set(display.ad.accent);
  animatedAdDisplays.push(display); drawDistrictAd(display, 0);
  return group;
}
function addHologramAd(x, z, y, theme, accent) {
  const root = getChunkRoot(x, z);
  const group = new THREE.Group(); group.position.set(x, y, z); root.add(group);
  const glow = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: .88, toneMapped: false });
  const glass = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: .13, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const base = new THREE.Mesh(new THREE.TorusGeometry(5.0, .14, 8, 48), glow); base.rotation.x = Math.PI / 2; base.position.y = .55; group.add(base);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(3.5, .07, 6, 40), glow); inner.rotation.x = Math.PI / 2; inner.position.y = .72; group.add(inner);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.25, 4.4, 13, 20, 1, true), glass); beam.position.y = 6.9; group.add(beam);
  const art = new THREE.Group(); art.position.y = 10.0; group.add(art);
  if (theme === 'ramen') {
    const bowlMat = new THREE.MeshBasicMaterial({ color: 0xff9a70, transparent: true, opacity: .84, wireframe: true, toneMapped: false });
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 1.5, 1.45, 24, 1, true), bowlMat); bowl.position.y = -.25; art.add(bowl);
    const broth = new THREE.Mesh(new THREE.TorusGeometry(1.78, .12, 6, 32), glow); broth.position.y = .5; art.add(broth);
    for (let i = 0; i < 5; i++) { const noodle = new THREE.Mesh(new THREE.TorusGeometry(.48 + i * .14, .055, 5, 24), glow); noodle.rotation.x = Math.PI / 2; noodle.position.set((i - 2) * .23, .62, (i % 2 ? .3 : -.3)); art.add(noodle); }
  } else if (theme === 'koi') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.75, 16, 12), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: .72, wireframe: true, toneMapped: false })); body.scale.set(1.55, .62, .55); art.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.1, 4), glow); tail.position.x = -3.0; tail.rotation.z = Math.PI / 2; art.add(tail);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(.8, 1.3, 4), glass); fin.position.set(.1, 1.0, 0); fin.rotation.z = Math.PI; art.add(fin);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 8), glow); eye.position.set(2.05, .25, .45); art.add(eye);
  } else if (theme === 'diamond') {
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(2.25, 0), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: .84, wireframe: true, toneMapped: false })); art.add(diamond);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(3.05, .08, 6, 40), glow); halo.rotation.x = Math.PI / 2.8; art.add(halo);
  } else if (theme === 'data') {
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 2), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: .72, wireframe: true, toneMapped: false })); art.add(orb);
    for (let i = 0; i < 8; i++) { const node = new THREE.Mesh(new THREE.SphereGeometry(.18, 8, 8), glow); const a = i * Math.PI / 4; node.position.set(Math.cos(a) * 3.5, Math.sin(a * 2) * 1.1, Math.sin(a) * 3.5); art.add(node); }
  } else if (theme === 'lantern') {
    const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(2.4, 0), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: .7, wireframe: true, toneMapped: false })); lantern.scale.set(.8, 1.25, .8); art.add(lantern);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(3.2, .10, 6, 40), glow); halo.rotation.x = Math.PI / 2; art.add(halo);
  } else {
    const core = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: .76, wireframe: true, toneMapped: false })); art.add(core);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(3.0, .08, 6, 40), glow); halo.rotation.x = Math.PI / 2; art.add(halo);
  }
  hologramAds.push({ group, art, base, inner, phase: rand(0, 10), baseY: 10, theme });
  return group;
}

for (let bx = -3; bx <= 3; bx++) {
  for (let bz = -3; bz <= 3; bz++) {
    const cx = bx * spacing;
    const cz = bz * spacing;
    blockCenters.push({ x: cx, z: cz });
    const chunkRoot = getChunkRoot(cx, cz);
    activeChunkKey = `${bx},${bz}`;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(104, 0.62, 104), sidewalkMat);
    slab.position.set(cx, -0.17, cz);
    slab.receiveShadow = true;
    chunkRoot.add(slab);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(107, 0.7, 107), concreteMat);
    curb.position.set(cx, -0.32, cz);
    chunkRoot.add(curb);
    // Top slab restores the sidewalk surface above the curb edge.
    const top = new THREE.Mesh(new THREE.BoxGeometry(104, 0.34, 104), sidewalkMat);
    top.position.set(cx, -0.04, cz);
    top.receiveShadow = true;
    chunkRoot.add(top);

    const offsets = [
      [-25, -25], [25, -25], [-25, 25], [25, 25]
    ];
    offsets.forEach(([ox, oz], bi) => {
      if (bx === -2 && bz === -2) return; // Authored Kabuki shrine and shop courtyard.
      const isNexus = bx === 2 && bz === -1 && bi === 0;
      const isMarket = bx === -2 && bz === 1 && bi === 2;
      const isSpindle = bx === -1 && bz === -2 && bi === 1;
      const isLab = bx === 1 && bz === 1 && bi === 0;
      const isApartment = bx === -1 && bz === 1 && bi === 1;
      const isClinic = bx === 2 && bz === 1 && bi === 3;
      const isFederal = bx >= 2 && bz <= -2;
      const isLowerGrid = bx <= -2 && bz >= 2;
      const isJapanese = bx <= -2 && bz <= -2;
      const isFederalTower = bx === 3 && bz === -3 && bi === 0;
      const isSlumNews = bx === -3 && bz === 3 && bi === 0;
      const width = isFederalTower ? 46 : isFederal ? rand(34, 43) : isLowerGrid ? rand(31, 42) : isNexus ? 37 : (bx === 0 && bz === 0 ? 22 : rand(28, 36));
      const depth = isFederalTower ? 46 : isFederal ? rand(34, 43) : isLowerGrid ? rand(31, 42) : isNexus ? 37 : (bx === 0 && bz === 0 ? 22 : rand(28, 36));
      let height = isFederal ? rand(238, 330) : isLowerGrid ? rand(22, 62) : rand(38, 118);
      if (isFederalTower) height = 445;
      if (isNexus) height = 205;
      if (isMarket) height = 55;
      if (isSpindle) height = 145;
      if (isLab) height = 82;
      if (isApartment) height = 72;
      if (isClinic) height = 96;
      // Give the skyline a few taller silhouettes toward the outer districts.
      if (!isFederal && !isNexus && !isMarket && !isSpindle && random() < 0.11) height *= 1.35;
      const x = cx + ox;
      const z = cz + oz;
      const building = new THREE.Group();
      building.userData.hookableBuilding = true;
      building.position.set(x, 0, z);
      chunkRoot.add(building);

      const district = districtAt(x,z);
      architecture.queueBuilding({districtId:district.id,x,z,width,height,depth,chunkId:activeChunkKey});
      // Authored skyline geometry is instanced by district/chunk/LOD. Entrances
      // stay separate so gameplay targets remain readable at street level.
      if (isFederalTower || isNexus || isMarket || isSpindle || isLab || isApartment || isClinic) {
        addBox(building,4.2,5.6,0.35,darkGlassMat,0,2.8,-depth/2-0.22);
        addBox(building,5.2,0.25,0.5,amberGlow,0,5.9,-depth/2-0.25);
      }
      const signData = isFederalTower ? ['CIVIC RESERVE', 'FEDERAL DISTRICT / PRIVATE GOVERNANCE', '#e8d6a8']
        : isFederal ? ['FEDERAL DISTRICT', 'CIVIC RESERVE / CONTROLLED ACCESS', '#d5d0b7']
          : isJapanese ? [pick(['歌舞伎区', 'ネオン横丁', '刀剣堂', '新宿夜市']), pick(['KABUKI WARD / CORPORATE ARTS', 'NIGHT MARKET / PRIVATE SECURITY', 'KATANA HOUSE / AUTHORIZED CLIENTS', 'SHINJUKU ARCADE / OPEN 24H']), '#ff765d']
          : isNexus ? ['NEXUS', 'DATA EXCHANGE / CENTRAL TOWER', '#54f8ee']
        : isMarket ? ['KITSUNE', 'NIGHT MARKET / FOOD + ARCADE', '#ff5fa6']
          : isSpindle ? ['THE SPINDLE', 'VERTICAL TRANSIT / SKY LOUNGE', '#ffbd6e']
          : isLab ? ['HELIOS LABS', 'BIOCOMPUTE / RESEARCH ANNEX', '#7dffa8']
            : isApartment ? ['STACK 09', 'RESIDENTIAL / LONG-STAY SUITES', '#b29aff']
              : isClinic ? ['SYN//TH CLINIC', 'AUGMENTATION / TRAUMA CARE', '#ff7aa9']
                : (random() < 0.19 ? pick(signNames) : null);
      if (signData) {
        const bw = Math.min(width * 1.3, isFederalTower ? 42 : isFederal ? 32 : isNexus ? 28 : 21);
        const bh = isFederalTower ? 9 : isFederal ? 7 : isNexus ? 7 : 5.5;
        addBillboard(building, bw, bh, 0, Math.min(7.5, height * 0.12), -depth / 2 - 0.55, Math.PI, signData[0], signData[1], signData[2]);
      }
      if (isFederalTower || isSlumNews) addNewsBillboard(building, Math.min(27,width), 6.5, 0, 9, -depth/2-0.8, Math.PI, isFederalTower ? '#f0dca9' : '#ff9a70');
      for (const proxy of getCollisionProfile(district.id, variantFor(x,z))) {
        collisionBoxes.push({
          minX:x+proxy.minX*width,maxX:x+proxy.maxX*width,
          minZ:z+proxy.minZ*depth,maxZ:z+proxy.maxZ*depth,
          minY:proxy.minY*height,maxY:proxy.maxY*height,
          walkableTop:true,roofY:proxy.maxY*height,
          roofMinX:x+(proxy.roofMinX ?? proxy.minX)*width,roofMaxX:x+(proxy.roofMaxX ?? proxy.maxX)*width,
          roofMinZ:z+(proxy.roofMinZ ?? proxy.minZ)*depth,roofMaxZ:z+(proxy.roofMaxZ ?? proxy.maxZ)*depth,
          label:signData?.[0] || district.name.toUpperCase(),
        });
      }
      buildingFootprints.push({ x, z, w: width, d: depth, h: height });
      if (isFederalTower || isNexus || isMarket || isSpindle || isLab || isApartment || isClinic) {
        const type = isFederalTower ? 'federal' : isNexus ? 'corporate' : isMarket ? 'shop' : isSpindle ? 'transit' : isLab ? 'lab' : isApartment ? 'apartment' : 'clinic';
        const name = isFederalTower ? 'FEDERAL TOWER / CIVIC RESERVE' : isNexus ? 'NEXUS TOWER' : isMarket ? 'KITSUNE NIGHT MARKET' : isSpindle ? 'THE SPINDLE' : isLab ? 'HELIOS RESEARCH LAB' : isApartment ? 'STACK 09 RESIDENCES' : 'SYN//TH CLINIC';
        buildingEntries.push({ x, z, w: width, d: depth, h: height, frontX: x, frontZ: z - depth / 2 - 7.5, type, name });
      }
    });
  }
}

architecture.finalize(getChunkRoot);
const kabukiQuarter = createKabukiQuarter({world,architecture,collisionBoxes,getChunkRoot});
const firstShiftWorld = createFirstShiftWorld({world,collisionBoxes,addBillboard});
firstShiftWorld.setUnlocks(story.unlocks);
world.traverse(object => { if (object.userData.architecture) object.userData.hookableBuilding = true; });

// City road pass: build asphalt only where the street corridor is genuinely clear.
// This prevents long grid planes and lane paint from visually continuing beneath
// building podiums or terminating directly against a façade. Repeated road pieces
// are batched into instanced meshes to keep draw calls low.
function mergeRoadIntervals(intervals, minValue, maxValue) {
  const sorted = intervals.map(([a,b]) => [Math.max(minValue,a), Math.min(maxValue,b)])
    .filter(([a,b]) => b > a).sort((a,b) => a[0]-b[0]);
  const merged = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval[0] <= last[1] + 0.5) last[1] = Math.max(last[1], interval[1]);
    else merged.push(interval.slice());
  }
  return merged;
}
function clearRoadSegments(axis, orientation) {
  const intervals = [];
  for (const fp of buildingFootprints) {
    const halfAcross = orientation === 'vertical' ? fp.w / 2 : fp.d / 2;
    const halfAlong = orientation === 'vertical' ? fp.d / 2 : fp.w / 2;
    const centerAcross = orientation === 'vertical' ? fp.x : fp.z;
    const centerAlong = orientation === 'vertical' ? fp.z : fp.x;
    // Podiums and façade projections need a little more clearance than the
    // nominal building footprint. The four-metre setback leaves a visible curb.
    if (Math.abs(axis - centerAcross) <= halfAcross + 14 + 4.0) {
      intervals.push([centerAlong - halfAlong - 4.0, centerAlong + halfAlong + 4.0]);
    }
  }
  const merged = mergeRoadIntervals(intervals, -560, 560);
  const segments = [];
  let cursor = -560;
  for (const [start,end] of merged) {
    if (start - cursor > 10) segments.push([cursor,start]);
    cursor = Math.max(cursor,end);
  }
  if (560 - cursor > 10) segments.push([cursor,560]);
  return segments;
}
const roadDeckMatrices = [];
const roadGuideMatrices = [];
const roadDummy = new THREE.Object3D();
function queueRoadInstance(target, x, y, z, w, h, d) {
  roadDummy.position.set(x,y,z); roadDummy.rotation.set(0,0,0);
  roadDummy.scale.set(w,h,d); roadDummy.updateMatrix(); target.push(roadDummy.matrix.clone());
}
for (const axis of roadAxes) {
  for (const [a,b] of clearRoadSegments(axis,'vertical')) {
    const length = b-a;
    queueRoadInstance(roadDeckMatrices,axis,-0.205,(a+b)/2,28,0.035,length);
    queueRoadInstance(roadGuideMatrices,axis+10,-0.158,(a+b)/2,0.13,0.025,length);
  }
  for (const [a,b] of clearRoadSegments(axis,'horizontal')) {
    const length = b-a;
    queueRoadInstance(roadDeckMatrices,(a+b)/2,-0.205,axis,length,0.035,28);
    queueRoadInstance(roadGuideMatrices,(a+b)/2,-0.158,axis-10,length,0.025,0.13);
  }
}
const roadDeckBatch = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1), asphaltMat, roadDeckMatrices.length);
roadDeckBatch.instanceMatrix.setUsage(THREE.StaticDrawUsage);
roadDeckMatrices.forEach((matrix,i)=>roadDeckBatch.setMatrixAt(i,matrix));
roadDeckBatch.frustumCulled = true; roadDeckBatch.receiveShadow = true; world.add(roadDeckBatch);
const roadGuideBatch = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshBasicMaterial({color:0x1b666f,transparent:true,opacity:0.5}), roadGuideMatrices.length);
roadGuideBatch.instanceMatrix.setUsage(THREE.StaticDrawUsage);
roadGuideMatrices.forEach((matrix,i)=>roadGuideBatch.setMatrixAt(i,matrix));
roadGuideBatch.frustumCulled = true; world.add(roadGuideBatch);
// Discard any lane paint or crosswalk stripe whose center lies inside a building
// footprint, so road markings never appear to run through a wall.
const clippedRoadMarks = roadMarkingRecords.filter((matrix)=>{
  const pos = new THREE.Vector3().setFromMatrixPosition(matrix);
  const e=matrix.elements;
  const halfX=0.5*Math.hypot(e[0],e[1],e[2]);
  const halfZ=0.5*Math.hypot(e[8],e[9],e[10]);
  // Clip the complete paint rectangle (not just its centre) against each
  // building footprint, so long crosswalk bars cannot poke through façades.
  return !buildingFootprints.some(fp => Math.abs(pos.x-fp.x) < fp.w/2 + halfX + 0.22 && Math.abs(pos.z-fp.z) < fp.d/2 + halfZ + 0.22);
});
roadMarkings = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshBasicMaterial({color:0x84969c,transparent:true,opacity:0.44}), clippedRoadMarks.length);
roadMarkings.instanceMatrix.setUsage(THREE.StaticDrawUsage);
clippedRoadMarks.forEach((matrix,i)=>roadMarkings.setMatrixAt(i,matrix));
roadMarkings.frustumCulled = true; world.add(roadMarkings);

// Public media infrastructure is deliberately district-specific: every neighborhood gets
// its own ad language, local brands, colors and a few oversized holographic projections.
const districtAdSpecs = [
  { x: -318, z: 276, y: 17, yaw: Math.PI / 2, width: 25, height: 9, ad: { brand: 'LOWER GRID / STREETCAST 04', title: 'HOT BROTH. NO QUESTIONS.', subtitle: "BABA'S NIGHT KITCHEN  ·  25₡", ticker: 'WATER TOKEN ALERT  /  COURIER SAFEHOUSE OPEN', accent: '#ff9a70', background: '#21110f', deep: '#351b18', theme: 'food', frame: 0x34241f } },
  { x: -198, z: 135, y: 15, yaw: 0, width: 25, height: 9, ad: { brand: 'KITSUNE / AFTERHOURS MEDIA', title: 'EAT. DANCE. DISAPPEAR.', subtitle: 'LIVE SETS UNTIL SUNRISE', ticker: 'KITSUNE MARKET  /  OPEN 24 HOURS  /  CASH ACCEPTED', accent: '#ff5fa6', background: '#1a0c22', deep: '#27102f', theme: 'food', frame: 0x2b1830 } },
  { x: -330, z: -390, y: 20, yaw: Math.PI / 2, width: 24, height: 9, ad: { brand: '歌舞伎区 / KABUKI WARD', title: 'THE CITY HAS TWO FACES.', subtitle: 'KATANA HOUSE  ·  CORPORATE LICENSES', ticker: 'NEURAL KENDO LEAGUE  /  KABUKI NIGHT PARADE', accent: '#ff785f', background: '#1e0b10', deep: '#35131b', theme: 'japan', frame: 0x351d21 } },
  { x: 330, z: -318, y: 48, yaw: 0, width: 34, height: 12, ad: { brand: 'CIVIC RESERVE / FEDERAL BROADCAST', title: 'SECURITY IS A LUXURY.', subtitle: 'AURELIA PRIVATE BANK  ·  MEMBER ACCESS', ticker: 'EXECUTIVE SKYWAY  /  PRIVATE TRANSIT  /  VERIFIED CITIZENS', accent: '#e8d6a8', background: '#171b20', deep: '#28251d', theme: 'luxury', frame: 0x49483f } },
  { x: 132, z: -182, y: 26, yaw: 0, width: 28, height: 10, ad: { brand: 'GLASS QUARTER / NEXUS NETWORK', title: 'REMEMBER EVERYTHING.', subtitle: 'NEXUS CLOUD  ·  MEMORY WITHOUT LIMIT', ticker: 'IDENTITY SERVICES  /  PRIVATE ENCRYPTION  /  CLOUD STORAGE', accent: '#61efff', background: '#061c29', deep: '#092c3d', theme: 'data', frame: 0x163646 } },
  { x: 0, z: -66, y: 18, yaw: Math.PI / 2, width: 25, height: 9, ad: { brand: 'CENTRAL GRID / METRO-LOOP', title: 'THE CITY NEVER WAITS.', subtitle: 'MOVE ABOVE THE GRID  ·  EXPRESS SKYRAIL', ticker: 'TRANSIT UPDATE  /  CENTRAL INTERCHANGE  /  SERVICE RUNNING', accent: '#75fff2', background: '#071c22', deep: '#102a35', theme: 'default', frame: 0x203a42 } },
  { x: 396, z: 132, y: 18, yaw: 0, width: 23, height: 8, ad: { brand: 'EASTERN STACKS / STACKLIFE', title: 'A BETTER VIEW. A BETTER YOU.', subtitle: 'MICRO-LOFTS FROM 4,200₡ / WEEK', ticker: 'RESIDENTIAL AVAILABILITY  /  APPLY THROUGH STACKLIFE', accent: '#b49bff', background: '#171027', deep: '#24183d', theme: 'luxury', frame: 0x342a48 } },
  { x: -132, z: -132, y: 18, yaw: Math.PI, width: 23, height: 8, ad: { brand: 'OLD SIGNAL / VOID RADIO', title: 'HEAR WHAT THEY HIDE.', subtitle: '99.7 FM  ·  PIRATE BROADCAST', ticker: 'SIGNAL LEAKS  /  UNLICENSED MUSIC  /  NO ARCHIVE', accent: '#ff79b9', background: '#1b0d20', deep: '#2d1235', theme: 'default', frame: 0x3c233c } }
];
for (const spec of districtAdSpecs) addDistrictAdScreen(spec.x, spec.z, spec.y, spec.yaw, spec.ad, spec.width, spec.height);

// NEON MILE / MEDIA ROW: a full Times-Square-inspired advertising canyon, not a lone tower screen.
// It runs north/south along the x=66 arterial. Two continuous building faces are loaded with
// oversized, animated, emissive digital campaigns; overhead media portals frame both entrances.
const neonMileCampaigns = [
  { brand: 'VANTA MOBILE / THE FUTURE IN YOUR HAND', title: 'LIVE BEYOND THE SIGNAL.', subtitle: 'NEURAL DEVICES  ·  CITYWIDE 5G / 6G', ticker: 'VANTA X9 LAUNCH TONIGHT  /  TRADE IN YOUR OLD MEMORY CHIP', accent: '#61edff', background: '#061e32', deep: '#102c50', theme: 'data', frame: 0x17384c },
  { brand: 'KITSUNE AFTERHOURS / BROADCAST 88', title: 'THE NIGHT HAS NO OFF SWITCH.', subtitle: 'MUSIC  ·  FOOD  ·  PRIVATE ROOMS', ticker: 'KITSUNE ROOFTOP FESTIVAL  /  LAST TRAIN AT 05:40  /  DOORS OPEN', accent: '#ff5aaf', background: '#260c25', deep: '#4b1747', theme: 'food', frame: 0x49203d },
  { brand: 'AURELIA / PRIVATE WEALTH', title: 'YOUR VIEW. YOUR RULES.', subtitle: 'SKYLINE RESIDENCES FROM 8.2M₡', ticker: 'FEDERAL DISTRICT LIVING  /  PRIVATE ELEVATOR ACCESS  /  APPLY NOW', accent: '#f4d79a', background: '#211c18', deep: '#403222', theme: 'luxury', frame: 0x4a3d2b },
  { brand: 'SYN//TH BIOLOGICS / HUMAN PERFORMANCE', title: 'OUTLIVE THE OLD YOU.', subtitle: 'REGENERATION  ·  AUGMENTATION  ·  LONGEVITY', ticker: 'SYN//TH CLINICS OPEN ALL NIGHT  /  INSURANCE PARTNERS ACCEPTED', accent: '#86ffbf', background: '#09251e', deep: '#124434', theme: 'biotech', frame: 0x1b4939 },
  { brand: 'CITYWIRE LIVE / BREAKING CITY FEED', title: 'THE CITY NEVER LOOKS AWAY.', subtitle: 'LIVE INCIDENTS  ·  TRANSIT  ·  PUBLIC SAFETY', ticker: 'CITYWIRE: PUBLIC SERVICE  /  VERIFIED LOCAL INCIDENTS', accent: '#ffc36d', background: '#261b0c', deep: '#493018', theme: 'news', frame: 0x4b351d },
  { brand: 'KATANA HOUSE / KABUKI WARD', title: 'MAKE EVERY SECOND COUNT.', subtitle: 'CORPORATE COURIER EQUIPMENT  ·  LICENSED CARRIERS', ticker: 'KABUKI WARD NIGHT PARADE  /  KENDO FINALS THIS WEEKEND', accent: '#ff765f', background: '#2a1013', deep: '#4a1b21', theme: 'japan', frame: 0x4c2526 },
  { brand: 'METRO-LOOP / CENTRAL TRANSIT AUTHORITY', title: 'THE CITY IS YOURS TO CROSS.', subtitle: 'EXPRESS SKYRAIL  ·  90-SECOND HEADWAYS', ticker: 'CENTRAL INTERCHANGE NOW BOARDING  /  LOWER GRID SERVICE DELAYS', accent: '#69fff0', background: '#072428', deep: '#10424a', theme: 'default', frame: 0x1d4c50 },
  { brand: 'NEXUS MEMORY / PERSONAL CLOUD', title: 'NEVER FORGET A THING.', subtitle: 'MEMORY STORAGE  ·  IDENTITY BACKUP', ticker: 'NEXUS CLOUD SUBSCRIPTIONS  /  YOUR PAST, SECURELY STORED', accent: '#a58aff', background: '#17102e', deep: '#30205a', theme: 'data', frame: 0x362b59 }
];
const neonMileFacadeRows = [
  { z: -157, y: 18, width: 23.5, height: 11 },
  { z: -107, y: 27, width: 23.5, height: 11 },
  { z: -25, y: 17, width: 20.5, height: 10 },
  { z: 25, y: 28, width: 20.5, height: 10 },
  { z: 107, y: 19, width: 23.5, height: 11 },
  { z: 157, y: 29, width: 23.5, height: 11 }
];
const neonMileGlow = new THREE.MeshBasicMaterial({ color: 0xff55b7, toneMapped: false });
const neonMileCyan = new THREE.MeshBasicMaterial({ color: 0x4ceeff, toneMapped: false });
for (let i = 0; i < neonMileFacadeRows.length; i++) {
  const row = neonMileFacadeRows[i];
  const adA = neonMileCampaigns[(i * 2) % neonMileCampaigns.length];
  const adB = neonMileCampaigns[(i * 2 + 3) % neonMileCampaigns.length];
  const leftX = Math.abs(row.z) < 40 ? 36.6 : 42.2;
  const rightX = 91.0;
  const leftPanel = addDistrictAdScreen(leftX, row.z, row.y, Math.PI / 2, adA, row.width, row.height, true);
  const rightPanel = addDistrictAdScreen(rightX, row.z, row.y + (i % 2 ? 4 : 0), -Math.PI / 2, adB, row.width, row.height, true);
  // Hot perimeter strips and compact side beacons make the facades feel like one continuous display wall.
  addBox(leftPanel, row.width + 0.6, 0.18, 0.12, i % 2 ? neonMileCyan : neonMileGlow, 0, row.y + row.height * 0.53, 0.52, false, false);
  addBox(rightPanel, row.width + 0.6, 0.18, 0.12, i % 2 ? neonMileGlow : neonMileCyan, 0, row.y + row.height * 0.53, 0.52, false, false);
}
// Digital portals span the street at both ends and announce the media district from a distance.
const neonMileNorthPortal = { brand: 'NEON MILE / MEDIA ROW', title: 'WELCOME TO THE BRIGHT SIDE.', subtitle: 'CENTRAL GRID  ·  THE CITY ON DISPLAY', ticker: 'NEON MILE  /  LIVE ADVERTISING  /  OPEN ALL NIGHT', accent: '#ff59b8', background: '#210a27', deep: '#39134a', theme: 'data', frame: 0x4a2454 };
const neonMileSouthPortal = { brand: 'NEON MILE / MEDIA ROW', title: 'LOOK UP. THE CITY IS SELLING.', subtitle: 'BROADCAST DISTRICT  ·  24 HOUR MEDIA', ticker: 'LIVE CAMPAIGNS  /  PUBLIC SCREENS  /  STREETCAST NETWORK', accent: '#62f4ff', background: '#071c2a', deep: '#123f53', theme: 'default', frame: 0x205064 };
addDistrictAdScreen(66, -220, 24, 0, neonMileNorthPortal, 36, 9, false);
addDistrictAdScreen(66, 220, 24, Math.PI, neonMileSouthPortal, 36, 9, false);
// Oversized product projections hover over the plaza edges, clear of the vehicle lanes.
const neonMileHoloA = addHologramAd(48, -112, 3.4, 'diamond', 0xff59b8);
const neonMileHoloB = addHologramAd(84, 118, 3.4, 'koi', 0x59f2ff);
neonMileHoloA.scale.setScalar(1.65);
neonMileHoloB.scale.setScalar(1.65);
addHologramAd(-330, 276, 3, 'ramen', 0xffa06f);      // Lower Grid: street food projection
addHologramAd(-198, 160, 4, 'lantern', 0xff5fa6);  // Kitsune: nightlife / lantern brand
addHologramAd(-330, -350, 5, 'koi', 0xff765f);     // Kabuki: animated koi crest
addHologramAd(330, -365, 20, 'diamond', 0xe8d6a8); // Federal: luxury banking emblem
addHologramAd(132, -145, 8, 'data', 0x61efff);     // Glass: data/cloud projection
addHologramAd(0, -66, 5, 'default', 0x75fff2);     // Central: city network emblem

// Each city chunk owns its own instanced façade batches. Nearby districts render; distant
// districts are hidden as units, so their buildings and thousands of windows cost no draw calls.
const facadeGeometry = new THREE.BoxGeometry(1, 1, 1);
const facadeMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.36 });
const storefrontGlassMaterial = new THREE.MeshPhysicalMaterial({
  color: 0xffffff, roughness: 0.2, metalness: 0.35,
  clearcoat: 0.7, clearcoatRoughness: 0.12,
  transparent: true, opacity: 0.68, side: THREE.DoubleSide
});
const windowGeometry = new THREE.BoxGeometry(2.3, 1.45, 0.15);
const windowMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x637b82, emissiveIntensity: 0.62, roughness: 0.28, metalness: 0.32 });

for (const [key, root] of chunkRoots) {
  const facades = facadeBatches.get(key) || [];
  if (facades.length) {
    const mesh = new THREE.InstancedMesh(facadeGeometry, facadeMaterial, facades.length);
    mesh.name = `facade-batch-${key}`;
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    for (let i = 0; i < facades.length; i++) {
      mesh.setMatrixAt(i, facades[i].matrix);
      mesh.setColorAt(i, facades[i].color);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    root.add(mesh);
  }
  const storefronts = storefrontBatches.get(key) || [];
  if (storefronts.length) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(3.8, 4.8, 0.10), storefrontGlassMaterial, storefronts.length);
    mesh.name = `storefront-batch-${key}`;
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    for (let i = 0; i < storefronts.length; i++) {
      mesh.setMatrixAt(i, storefronts[i].matrix);
      mesh.setColorAt(i, storefronts[i].color);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    root.add(mesh);
  }
  const panes = windowBatches.get(key) || [];
  if (panes.length) {
    const mesh = new THREE.InstancedMesh(windowGeometry, windowMaterial, panes.length);
    mesh.name = `window-batch-${key}`;
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    for (let i = 0; i < panes.length; i++) {
      mesh.setMatrixAt(i, panes[i].matrix);
      mesh.setColorAt(i, panes[i].color);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    root.add(mesh);
  }
}

// KABUKI WARD: torii gates, lantern-lined alleys, a corporate armory and a compact dojo plaza.
const kabukiRoot = getChunkRoot(-330, -330);
const vermilionMat = mat(0x9b342e, 0.58, 0.22);
const lacquerMat = mat(0x242329, 0.38, 0.52);
const warmLanternMat = new THREE.MeshStandardMaterial({ color: 0xffbd76, emissive: 0xff7a36, emissiveIntensity: 2.2, roughness: 0.4 });
// Dedicated emissive trim and a single non-shadow-casting point light per gate
// make the monumental arches readable from a distance without a costly light rig.
const toriiEdgeGlow = new THREE.MeshStandardMaterial({
  color: 0xffc58b, emissive: 0xff682d, emissiveIntensity: 3.0, roughness: 0.32, metalness: 0.18
});
const toriiGoldGlow = new THREE.MeshStandardMaterial({
  color: 0xffe4a8, emissive: 0xffbd62, emissiveIntensity: 2.7, roughness: 0.28, metalness: 0.32
});
const toriiLighting = [];
function addToriiGate(x, z, yaw = 0, scale = 1) {
  // Monumental, multi-beam torii: a district-scale landmark rather than a small prop.
  const gate = new THREE.Group();
  gate.position.set(x, 0, z);
  gate.rotation.y = yaw;
  gate.scale.setScalar(scale);
  kabukiRoot.add(gate);
  const stone = mat(0x716c63, 0.88, 0.12);
  const gold = mat(0xc7a66b, 0.38, 0.72);
  const span = 42;
  const postX = 17.2;
  const postHeight = 20.5;
  for (const side of [-1, 1]) {
    addBox(gate, 4.5, 1.1, 4.5, stone, side * postX, 0.55, 0, false);
    addCylinder(gate, 1.22, 1.48, postHeight, vermilionMat, side * postX, postHeight / 2 + 1, 0, 12);
    addCylinder(gate, 1.38, 1.38, 0.72, lacquerMat, side * postX, postHeight + 0.94, 0, 12);
    addBox(gate, 4.3, 0.7, 4.3, lacquerMat, side * postX, 1.25, 0, false);
    addBox(gate, 2.7, 0.44, 2.9, gold, side * postX, 7.4, 0, false, false);
    addBox(gate, 2.7, 0.44, 2.9, gold, side * postX, 17.9, 0, false, false);
    const brace = addBox(gate, 7.2, 0.72, 1.45, lacquerMat, side * 13.5, 17.2, 0, false);
    brace.rotation.z = side * -0.16;
  }
  // Main crossbeams and upturned roof tips.
  addBox(gate, span + 9, 1.8, 4.3, lacquerMat, 0, 22.8, 0, false);
  addBox(gate, span + 13, 1.12, 4.9, vermilionMat, 0, 23.85, 0, false);
  addBox(gate, span - 3, 1.15, 3.2, vermilionMat, 0, 18.8, 0, false);
  addBox(gate, span - 10, 0.65, 2.2, lacquerMat, 0, 16.5, 0, false);
  for (const side of [-1, 1]) {
    const wing = addBox(gate, 10.5, 1.2, 4.6, vermilionMat, side * 25.1, 24.4, 0, false);
    wing.rotation.z = side * 0.15;
    const endCap = addBox(gate, 2.3, 1.5, 5.2, lacquerMat, side * 30.1, 25.15, 0, false);
    endCap.rotation.z = side * 0.15;
    addBox(gate, 1.2, 6.2, 1.0, gold, side * 17.2, 13.5, -0.2, false, false);
    addBox(gate, 2.2, 2.8, 1.9, lacquerMat, side * 12.9, 14.3, -1.15, false);
    addBox(gate, 1.72, 2.0, 1.35, warmLanternMat, side * 12.9, 14.3, -1.22, false, false);
    addBox(gate, 2.5, 0.28, 2.1, vermilionMat, side * 12.9, 15.85, -1.15, false);
  }
  // Central gilded plaque makes the main entrance legible from the approach.
  addBox(gate, 10.5, 4.0, 0.72, lacquerMat, 0, 19.2, -2.52, false);
  addBox(gate, 9.5, 3.1, 0.16, gold, 0, 19.2, -2.94, false, false);
  addBillboard(gate, 8.7, 2.35, 0, 19.25, -3.08, 0, '歌舞伎区 / KABUKI', 'CORPORATE CULTURAL QUARTER', '#f4c47e');

  // Continuous illuminated rails make the silhouette read as a lit landmark,
  // rather than relying on the small lanterns alone.
  addBox(gate, span + 10, 0.22, 0.18, toriiEdgeGlow, 0, 24.48, -2.46, false, false);
  addBox(gate, span - 2, 0.16, 0.16, toriiGoldGlow, 0, 18.12, -2.51, false, false);
  addBox(gate, span - 8, 0.12, 0.14, toriiEdgeGlow, 0, 16.52, -1.18, false, false);
  for (const side of [-1, 1]) {
    addBox(gate, 0.18, 12.8, 0.16, toriiGoldGlow, side * 15.15, 12.0, -2.18, false, false);
    addBox(gate, 0.12, 8.2, 0.14, toriiEdgeGlow, side * 19.15, 11.1, -2.18, false, false);
  }
  const archLight = new THREE.PointLight(0xff8658, 72, 58, 2);
  archLight.position.set(0, 14.5, 0);
  archLight.castShadow = false;
  gate.add(archLight);
  const phase = (x * 0.013 + z * 0.017) % (Math.PI * 2);
  toriiLighting.push({ light: archLight, phase, baseIntensity: 72 });
  return gate;
}
addToriiGate(-330, -310, 0, 1.0);
addToriiGate(-264, -330, Math.PI / 2, 0.86);
addToriiGate(-330, -448, 0, 1.22);
addToriiGate(-448, -330, Math.PI / 2, 1.05);
for (const z of [-385, -350, -315, -280, -245]) {
  for (const x of [-352, -308]) {
    const lantern = new THREE.Group(); lantern.position.set(x, 0, z); kabukiRoot.add(lantern);
    addCylinder(lantern, 0.13, 0.17, 3.2, lacquerMat, 0, 1.6, 0, 8);
    addBox(lantern, 1.45, 1.55, 1.15, lacquerMat, 0, 3.65, 0, false);
    addBox(lantern, 1.12, 1.15, 0.92, warmLanternMat, 0, 3.65, -0.03, false, false);
    addBox(lantern, 1.72, 0.18, 1.34, vermilionMat, 0, 4.55, 0, false);
  }
}
const armorySign = addBillboard(kabukiRoot, 22, 5.5, -330, 13, -365, Math.PI, '刀剣堂 / KATANA HOUSE', 'CORPORATE ARMORY  ·  LICENSED CARRIERS ONLY', '#ff785f');
const dojoSign = addBillboard(kabukiRoot, 16, 4.2, -264, 8, -280, Math.PI / 2, '剣道場 / KENDO HALL', 'TRADITIONAL FORMS  ·  NEURAL TRAINING', '#f2c47e');
const weaponKiosk = new THREE.Group(); weaponKiosk.position.set(-345, 0, -295); kabukiRoot.add(weaponKiosk);
addBox(weaponKiosk, 5.4, 3.8, 3.4, lacquerMat, 0, 1.9, 0, true);
addBox(weaponKiosk, 5.8, 0.35, 3.8, vermilionMat, 0, 4.0, 0, false);
addBox(weaponKiosk, 4.3, 1.1, 0.16, warmLanternMat, 0, 2.6, -1.77, false, false);
for (let i = 0; i < 3; i++) {
  const displayBlade = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.65, 0.12), mat(0xc7d1d5, 0.2, 0.92));
  displayBlade.position.set(-1.25 + i * 1.25, 1.9, -1.95); displayBlade.rotation.z = -0.30; weaponKiosk.add(displayBlade);
}

// Street food stalls are real interactable kiosks. Meals are instant-use health items,
// priced by neighborhood, so Lower Grid food is accessible while Federal dining is premium.
const foodStalls = [];
function addFoodStall({ x, z, name, dish, price, heal, accent, subtitle, district }) {
  const root = getChunkRoot(x, z);
  const stall = new THREE.Group(); stall.position.set(x, 0, z); root.add(stall);
  const wood = mat(district === 'FEDERAL DISTRICT' ? 0x393c3a : district === 'KABUKI WARD' ? 0x352327 : 0x4a3a30, .78, .2);
  const metal = mat(0x38434a, .48, .62);
  const glow = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.75, roughness: .32 });
  addBox(stall, 9.2, 1.05, 4.8, wood, 0, 1.2, 0, true);
  addBox(stall, 9.8, .32, 5.2, metal, 0, 1.82, 0, false);
  // Counter front panels and open serving hatch.
  addBox(stall, 9.5, 1.6, .22, wood, 0, 1.2, -2.28, false);
  addBox(stall, 9.8, .28, 5.4, glow, 0, 5.05, 0, false, false);
  addBox(stall, 10.2, .24, 5.7, wood, 0, 5.35, 0, false);
  for (const sx of [-4.45, 4.45]) addBox(stall, .22, 3.3, .22, metal, sx, 3.55, 0, false);
  addBox(stall, 9.8, .14, .18, glow, 0, 2.05, -2.4, false, false);
  addBillboard(stall, 8.5, 2.15, 0, 6.95, -2.55, 0, name, subtitle, `#${accent.toString(16).padStart(6, '0')}`);
  // Bowl / bento props on the counter give the stall a readable silhouette at street level.
  const dishMat = mat(district === 'KABUKI WARD' ? 0x9e4438 : 0x8b6344, .38, .2);
  for (let i = -1; i <= 1; i++) {
    addCylinder(stall, .62, .48, .28, dishMat, i * 2.45, 2.0, -.55, 12);
    addCylinder(stall, .5, .48, .08, glow, i * 2.45, 2.18, -.55, 12);
  }
  const menu = { x, z, name, dish, price, heal, district };
  foodStalls.push(menu);
  collisionBoxes.push({ minX: x - 4.9, maxX: x + 4.9, minZ: z - 2.65, maxZ: z + 2.65, minY: 0, maxY: 2.6, walkableTop: false, isFoodStall: true });
}
addFoodStall({ x: -310, z: 250, name: 'BABA\'S HOT BROTH', dish: 'Reclaimed protein noodle bowl', price: 30, heal: 32, accent: 0xff9a70, subtitle: 'LOWER GRID / HOT FOOD · 30₡', district: 'LOWER GRID' });
addFoodStall({ x: -195, z: 132, name: 'KITSUNE KITCHEN', dish: 'Karaage rice box with pickled ginger', price: 55, heal: 45, accent: 0xff5fa6, subtitle: 'KITSUNE MARKET / STREET FOOD · 55₡', district: 'KITSUNE MARKET' });
addFoodStall({ x: -330, z: -396, name: '赤提灯 / RED LANTERN', dish: 'Miso tonkotsu ramen', price: 80, heal: 65, accent: 0xff785f, subtitle: 'KABUKI WARD / MISO RAMEN · 80₡', district: 'KABUKI WARD' });
addFoodStall({ x: 80, z: -132, name: 'NEXUS NUTRITION', dish: 'Electrolyte nutrient tonic', price: 65, heal: 50, accent: 0x61efff, subtitle: 'GLASS QUARTER / NUTRIENT BAR · 65₡', district: 'GLASS QUARTER' });
addFoodStall({ x: 198, z: -330, name: 'CIVIC OMAKASE', dish: 'Executive recovery bento', price: 180, heal: 100, accent: 0xe8d6a8, subtitle: 'FEDERAL DISTRICT / PRIVATE DINING · 180₡', district: 'FEDERAL DISTRICT' });

// Street trees in stone planters break up the hard skyline and give pedestrians a human scale.
const treeLeafMats = [
  mat(0x435f58, 0.92, 0.02), mat(0x536b5c, 0.9, 0.02),
  mat(0x65735e, 0.9, 0.02), mat(0x3e625e, 0.9, 0.02)
];
const planterMat = mat(0x858176, 0.9, 0.08);
const trunkMat = mat(0x625448, 0.95, 0.02);
for (const block of blockCenters) {
  if(block.x===-264 && block.z===-264)continue; // Authored Lantern Court owns its furniture.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tx = block.x + sx * 46.5;
      const tz = block.z + sz * 46.5;
      addBox(world, 3.6, 0.75, 3.6, planterMat, tx, 0.32, tz, true);
      collisionBoxes.push({ minX: tx - 1.8, maxX: tx + 1.8, minZ: tz - 1.8, maxZ: tz + 1.8, minY: 0, maxY: 4.5, walkableTop: false });
      addBox(world, 3.25, 0.16, 3.25, mat(0x353d37, 0.98, 0), tx, 0.76, tz, false);
      addCylinder(world, 0.24, 0.36, 4.0, trunkMat, tx, 2.72, tz, 7);
      const leaves = pick(treeLeafMats);
      for (const [ox, oy, oz, scale] of [[0, 5.3, 0, 1.25], [-0.75, 5.0, 0.25, 0.78], [0.72, 5.15, -0.2, 0.82], [0.1, 6.2, 0.05, 0.72]]) {
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45 * scale, 1), leaves);
        crown.position.set(tx + ox, oy, tz + oz);
        crown.castShadow = true;
        crown.receiveShadow = true;
        getChunkRoot(tx, tz).add(crown);
      }
    }
  }
  // A few benches and waste bins face the main pedestrian routes.
  if (random() < 0.82) {
    const bx = block.x + rand(-16, 16);
    const bz = block.z + 46.5;
    addBox(world, 3.4, 0.32, 0.85, mat(0x8a8171, 0.78, 0.12), bx, 0.85, bz, true);
    collisionBoxes.push({ minX: bx - 1.8, maxX: bx + 1.8, minZ: bz - 0.65, maxZ: bz + 0.65, minY: 0.3, maxY: 1.2, walkableTop: false });
    for (const legX of [-1.25, 1.25]) addBox(world, 0.16, 0.82, 0.18, mat(0x4c5d62, 0.58, 0.55), bx + legX, 0.45, bz, false);
    addBox(world, 0.9, 1.45, 0.9, mat(0x59676a, 0.82, 0.28), bx + 5.0, 0.8, bz, true);
    addBox(world, 0.55, 0.12, 0.55, amberGlow, bx + 5.0, 1.55, bz, false, false);
  }
}

// Weather-worn reflective puddles catch the signs and street lamps on the road surface.
const puddleMat = new THREE.MeshPhysicalMaterial({ color: 0x334752, roughness: 0.14, metalness: 0.58, clearcoat: 0.9, clearcoatRoughness: 0.12, transparent: true, opacity: 0.58 });
for (let i = 0; i < 42; i++) {
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(rand(1.1, 3.8), 18), puddleMat);
  puddle.rotation.x = -Math.PI / 2;
  puddle.rotation.z = rand(0, Math.PI);
  const streetAxis = (Math.floor(rand(-4, 4)) + 0.5) * spacing;
  const along = rand(-cityRadius + 15, cityRadius - 15);
  const onVerticalRoad = random() < 0.5;
  const x = onVerticalRoad ? streetAxis + rand(-12, 12) : along;
  const z = onVerticalRoad ? along : streetAxis + rand(-12, 12);
  puddle.position.set(x, -0.153, z);
  puddle.scale.set(rand(0.65, 1.8), rand(0.55, 1.2), 1);
  getChunkRoot(x, z).add(puddle);
}

// Street furniture and pools of colored light.
const lampPoleMat = mat(0x34414f, 0.5, 0.7);
for (let road = -4; road <= 3; road++) {
  const axis = (road + 0.5) * spacing;
  for (let p = -3; p <= 3; p++) {
    const along = p * spacing;
    for (const side of [-1, 1]) {
      const x = axis + side * 17;
      const z = along + 53;
      const lamp = new THREE.Group();
      lamp.position.set(x, 0, z);
      getChunkRoot(x, z).add(lamp);
      addCylinder(lamp, 0.14, 0.22, 8, lampPoleMat, 0, 4, 0, 7);
      addBox(lamp, 2.4, 0.22, 0.45, trimMat, side * 0.6, 7.8, 0, false);
      addBox(lamp, 1.5, 0.18, 0.45, pick([whiteGlow, amberGlow, cyanGlow]), side * 1.2, 7.65, 0, false, false);
      if (Math.abs(road) <= 1 && Math.abs(p) <= 1 && side === 1 && (road + p) % 2 === 0) {
        const streetLight = new THREE.PointLight(0xffd6a2, 10, 32, 2);
        streetLight.position.set(side * 1.2, 7.35, 0);
        lamp.add(streetLight);
      }
    }
  }
}

// Kiosks, vending terminals and utility housings add street-level scale.
for (const block of blockCenters) {
  if(block.x===-264 && block.z===-264)continue; // Authored Lantern Court owns its furniture.
  for (let k = 0; k < 2; k++) {
    const side = k === 0 ? -1 : 1;
    const x = block.x + side * 8;
    const z = block.z - 47;
    const kiosk = new THREE.Group();
    kiosk.position.set(x, 0, z);
    getChunkRoot(x, z).add(kiosk);
    addBox(kiosk, 3.6, 5.2, 2.1, mat(0x101c2b, 0.3, 0.7), 0, 2.6, 0, true);
    addBox(kiosk, 2.8, 2.8, 0.12, pick([cyanGlow, pinkGlow]), 0, 3.1, -1.12, false, false);
    addBox(kiosk, 3.9, 0.18, 2.4, trimMat, 0, 5.3, 0, false);
  }
}

// Elevated autonomous traffic. Vehicles loop around the city on perpendicular sky lanes.
const traffic = [];
const vehicleBodyMats = [mat(0x162438, 0.26, 0.78), mat(0x24162b, 0.28, 0.7), mat(0x12292d, 0.28, 0.7)];
function makeVehicle(index) {
  const group = new THREE.Group();
  group.userData.hookableVehicle = true;
  const bodyMat = vehicleBodyMats[index % vehicleBodyMats.length];
  addBox(group, 10.5, 1.7, 4.5, bodyMat, 0, 0, 0, true);
  addBox(group, 5.4, 1.45, 3.5, darkGlassMat, -0.3, 1.0, 0, true);
  addBox(group, 10.8, 0.16, 4.8, index % 2 ? pinkGlow : cyanGlow, 0, -0.9, 0, false, false);
  for (const side of [-1, 1]) {
    addBox(group, 1.15, 0.42, 0.22, whiteGlow, 5.25, -0.2, side * 1.35, false, false);
    addBox(group, 0.8, 0.38, 0.18, pinkGlow, -5.25, -0.2, side * 1.35, false, false);
  }
  scene.add(group);
  traffic.push({ group, axis: index % 2 === 0 ? 'x' : 'z', lane: rand(-250, 250), y: rand(32, 88), speed: rand(18, 35) * (random() < .5 ? 1 : -1), phase: rand(0, 1000), fuel: 100, fuelMax: 100 });
}
for (let i = 0; i < 9; i++) makeVehicle(i);

// Aerial police interceptors sweep the city with visible moving search beams.
const policeAirPatrols = [];
const policeBeamMaterial = new THREE.MeshBasicMaterial({ color: 0x79caff, transparent: true, opacity: 0.115, depthWrite: false, side: THREE.DoubleSide });
function makeAerialPolice(index) {
  const group = new THREE.Group();
  group.userData.hookableVehicle = true;
  addBox(group, 9.4, 1.5, 4.1, mat(0xdce4e5, 0.3, 0.72), 0, 0, 0, true);
  addBox(group, 4.6, 1.25, 3.15, darkGlassMat, -0.2, 0.9, 0, true);
  addBox(group, 9.8, 0.16, 4.4, mat(0x284765, 0.24, 0.75), 0, -0.82, 0, false);
  const siren = new THREE.Group(); siren.position.set(0, 1.15, 0); group.add(siren);
  const sirenRed = new THREE.Mesh(sharedBoxGeometry(0.72,0.23,0.52), new THREE.MeshBasicMaterial({color:0xff2d4f})); sirenRed.position.x=-0.46; siren.add(sirenRed);
  const sirenBlue = new THREE.Mesh(sharedBoxGeometry(0.72,0.23,0.52), new THREE.MeshBasicMaterial({color:0x2d8cff})); sirenBlue.position.x=0.46; siren.add(sirenBlue);
  // Unit-height cone: its narrow end is the lamp emitter and its wide end
  // tracks the actual courier position in world space (never the grapple anchor).
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 28, 1, 20, 1, true), policeBeamMaterial.clone());
  beam.position.set(0, -48, 0); beam.scale.set(1, 96, 1); beam.material.opacity = 0.075;
  beam.userData.grappleIgnore = true; beam.raycast = () => {}; group.add(beam);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), new THREE.MeshBasicMaterial({color:0xa7dfff}));
  lamp.position.set(0,-0.9,0); group.add(lamp);
  scene.add(group);
  const flight = createPatrolFlight(index);
  group.position.set(flight.x,flight.y,flight.z);
  group.rotation.order='YXZ'; group.rotation.y=-flight.heading;
  policeAirPatrols.push({ group, beam, sirenRed, sirenBlue, flight, phase: index * 2.2, fuel: 100, fuelMax: 100, searchlightTarget:new THREE.Vector3(flight.x,0,flight.z) });
}
for (let i=0;i<4;i++) makeAerialPolice(i);

// AIR HIGHWAYS: a separate elevated expressway network above the street grid.
// The perimeter loop is a real 3D road deck with barriers, lane LEDs and support pylons.
const airHighwayRoot = new THREE.Group();
airHighwayRoot.name = 'citywide-air-highway-network';
world.add(airHighwayRoot);
const airRoadDeckMat = mat(0x26343e, 0.78, 0.62);
const airRoadSideMat = mat(0x354852, 0.58, 0.72);
const airRoadGlowMat = new THREE.MeshBasicMaterial({ color: 0x45cfe3, toneMapped: false });
const airRoadAmberMat = new THREE.MeshBasicMaterial({ color: 0xffc46d, toneMapped: false });
const airRoadY = 88;
const airHighwayCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-430, airRoadY, -430),
  new THREE.Vector3(430, airRoadY, -430),
  new THREE.Vector3(470, airRoadY, -390),
  new THREE.Vector3(470, airRoadY, 390),
  new THREE.Vector3(430, airRoadY, 430),
  new THREE.Vector3(-430, airRoadY, 430),
  new THREE.Vector3(-470, airRoadY, 390),
  new THREE.Vector3(-470, airRoadY, -390)
], true, 'centripetal', 0.08);
const airHighwayLength = airHighwayCurve.getLength();
function buildAirHighway(curve, width, label, supportEvery = 4) {
  // Batch each repeated road component. A long expressway is only a handful
  // of draw calls rather than one draw call per concrete segment or guardrail.
  const segmentCount = Math.max(24, Math.ceil(curve.getLength() / 18));
  const segmentLength = curve.getLength() / segmentCount;
  const deckMesh = new THREE.InstancedMesh(sharedBoxGeometry(segmentLength + 0.35, 0.92, width), airRoadDeckMat, segmentCount);
  const railMesh = new THREE.InstancedMesh(sharedBoxGeometry(segmentLength + 0.35, 1.15, 0.42), airRoadSideMat, segmentCount * 2);
  const guideMesh = new THREE.InstancedMesh(sharedBoxGeometry(segmentLength + 0.35, 0.085, 0.12), airRoadGlowMat, segmentCount * 2);
  const markerMesh = new THREE.InstancedMesh(sharedBoxGeometry(segmentLength * 0.42, 0.045, 0.12), airRoadAmberMat, segmentCount * 2);
  const supportCount = Math.ceil(segmentCount / supportEvery) * 2;
  const supportMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.78, 1.15, 1, 9), mat(0x43515a, 0.78, 0.56), supportCount);
  const dummy = new THREE.Object3D();
  let railIndex = 0, guideIndex = 0, markerIndex = 0, supportIndex = 0;
  for (let i = 0; i < segmentCount; i++) {
    const u = (i + 0.5) / segmentCount;
    const point = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const yawAngle = Math.atan2(-tangent.z, tangent.x);
    dummy.position.copy(point); dummy.rotation.set(0, yawAngle, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    deckMesh.setMatrixAt(i, dummy.matrix);
    for (const side of [-1, 1]) {
      dummy.position.copy(point);
      dummy.position.y += 0.88;
      dummy.position.x += -Math.sin(yawAngle) * side * (width * 0.5 - 0.22);
      dummy.position.z += -Math.cos(yawAngle) * side * (width * 0.5 - 0.22);
      dummy.rotation.set(0, yawAngle, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      railMesh.setMatrixAt(railIndex++, dummy.matrix);

      dummy.position.y += 0.62;
      dummy.position.x += -Math.sin(yawAngle) * side * 0.24;
      dummy.position.z += -Math.cos(yawAngle) * side * 0.24;
      dummy.updateMatrix();
      guideMesh.setMatrixAt(guideIndex++, dummy.matrix);
    }
    for (const laneZ of [-2.9, 2.9]) {
      dummy.position.copy(point);
      dummy.position.y += 0.49;
      dummy.position.x += -Math.sin(yawAngle) * laneZ;
      dummy.position.z += -Math.cos(yawAngle) * laneZ;
      dummy.rotation.set(0, yawAngle, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      markerMesh.setMatrixAt(markerIndex++, dummy.matrix);
    }
    if (i % supportEvery === 0) {
      const supportHeight = Math.max(8, point.y - 1);
      for (const side of [-1, 1]) {
        dummy.position.set(
          point.x - Math.sin(yawAngle) * side * (width * 0.37),
          point.y * 0.5,
          point.z - Math.cos(yawAngle) * side * (width * 0.37)
        );
        dummy.rotation.set(0, 0, 0); dummy.scale.set(1, supportHeight, 1); dummy.updateMatrix();
        supportMesh.setMatrixAt(supportIndex++, dummy.matrix);
      }
    }
  }
  for (const mesh of [deckMesh, railMesh, guideMesh, markerMesh, supportMesh]) {
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    mesh.frustumCulled = true;
    mesh.computeBoundingSphere();
    airHighwayRoot.add(mesh);
  }
}
// Three elevated feeder corridors approach the perimeter loop at different heights.
function buildAirFeeder(axis, fixed, height, label, color = airRoadGlowMat) {
  const start = axis === 'x' ? new THREE.Vector3(-470, height, fixed) : new THREE.Vector3(fixed, height, -470);
  const end = axis === 'x' ? new THREE.Vector3(470, height, fixed) : new THREE.Vector3(fixed, height, 470);
  const curve = new THREE.LineCurve3(start, end);
  const count = 54, len = 940 / count;
  const deckMesh = new THREE.InstancedMesh(sharedBoxGeometry(len + 0.25, 0.72, 14.5), airRoadDeckMat, count);
  const railMesh = new THREE.InstancedMesh(sharedBoxGeometry(len + 0.25, 0.88, 0.32), airRoadSideMat, count * 2);
  const ledMesh = new THREE.InstancedMesh(sharedBoxGeometry(len + 0.25, 0.08, 0.10), color, count * 2);
  const pillarMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55, 0.82, 1, 8), mat(0x46565d, 0.76, 0.52), Math.ceil(count / 5));
  const dummy = new THREE.Object3D();
  let railIndex = 0, ledIndex = 0, pillarIndex = 0;
  const yawAngle = axis === 'x' ? 0 : -Math.PI / 2;
  for (let i = 0; i < count; i++) {
    const point = curve.getPoint((i + 0.5) / count);
    dummy.position.copy(point); dummy.rotation.set(0, yawAngle, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    deckMesh.setMatrixAt(i, dummy.matrix);
    for (const side of [-1, 1]) {
      dummy.position.copy(point);
      dummy.position.y += 0.60;
      dummy.position.x += axis === 'x' ? 0 : side * 7.1;
      dummy.position.z += axis === 'x' ? side * 7.1 : 0;
      dummy.rotation.set(0, yawAngle, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      railMesh.setMatrixAt(railIndex++, dummy.matrix);
      dummy.position.y += 0.47;
      dummy.updateMatrix();
      ledMesh.setMatrixAt(ledIndex++, dummy.matrix);
    }
    if (i % 5 === 0) {
      dummy.position.set(point.x, height * 0.5, point.z);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, height - 1, 1); dummy.updateMatrix();
      pillarMesh.setMatrixAt(pillarIndex++, dummy.matrix);
    }
  }
  for (const mesh of [deckMesh, railMesh, ledMesh, pillarMesh]) {
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    mesh.frustumCulled = true;
    mesh.computeBoundingSphere();
    airHighwayRoot.add(mesh);
  }
  return curve;
}
// Multiple elevated arteries cross the city and connect at the perimeter.
// Each route owns its own live traffic stream; the city is not just a single ring.
const cityAirRoutes = [{ label: 'PERIMETER LOOP', curve: airHighwayCurve }];
cityAirRoutes.push({ label: 'LOWER NORTH FEEDER', curve: buildAirFeeder('x', -250, 72, 'lower-north-feeder') });
cityAirRoutes.push({ label: 'UPPER SOUTH FEEDER', curve: buildAirFeeder('x', 250, 78, 'upper-south-feeder', airRoadAmberMat) });
cityAirRoutes.push({ label: 'EAST FEEDER', curve: buildAirFeeder('z', 250, 96, 'east-feeder') });
cityAirRoutes.push({ label: 'MIDTOWN EAST-WEST', curve: buildAirFeeder('x', 0, 76, 'midtown-east-west', airRoadAmberMat) });
cityAirRoutes.push({ label: 'CENTRAL NORTH-SOUTH', curve: buildAirFeeder('z', 0, 84, 'central-north-south') });
cityAirRoutes.push({ label: 'NEON MILE LINK', curve: buildAirFeeder('x', -125, 91, 'neon-mile-link', airRoadAmberMat) });
cityAirRoutes.push({ label: 'FEDERAL-KABUKI LINK', curve: buildAirFeeder('z', 125, 101, 'federal-kabuki-link') });
cityAirRoutes.push({ label: 'LOWER GRID EAST-WEST', curve: buildAirFeeder('x', 135, 68, 'lower-grid-east-west') });

// Two diagonal expressways create grade-separated cross-city routes, tying
// the west industrial edge to the Federal/Kabuki side and the north skyline to
// the southern media corridor.
function buildAirConnector(points, label, glowMat = airRoadGlowMat) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal', 0.12);
  buildAirHighway(curve, 17.5, label, 4);
  return curve;
}
cityAirRoutes.push({ label: 'DIAGONAL WEST-EAST EXPRESS', curve: buildAirConnector([[-430, 104, -335], [-250, 108, -185], [0, 111, 20], [230, 114, 210], [430, 118, 350]], 'diagonal-west-east') });
cityAirRoutes.push({ label: 'DIAGONAL NORTH-SOUTH EXPRESS', curve: buildAirConnector([[-345, 110, 430], [-180, 114, 220], [30, 117, 0], [215, 121, -205], [350, 124, -430]], 'diagonal-north-south', airRoadAmberMat) });

const skyHighwayCars = [];
const skyCarMats = [mat(0x172c3b,0.24,0.84), mat(0x33202e,0.24,0.8), mat(0x243b3e,0.28,0.78), mat(0x3a3630,0.32,0.72)];
function makeAirHighwayCar(index, route = cityAirRoutes[0], routeIndex = index, routeCount = 16) {
  const group = new THREE.Group();
  group.name = `air-highway-vehicle-${index+1}`;
  group.userData.hookableVehicle = true;
  group.userData.airHighwayVehicle = true;
  group.userData.vehicleLabel = 'AIR HIGHWAY TRAFFIC';
  addBox(group, 10.8, 1.72, 4.5, skyCarMats[index % skyCarMats.length], 0, 0, 0, true, false);
  addBox(group, 5.9, 1.55, 3.62, darkGlassMat, -0.35, 1.05, 0, true, false);
  addBox(group, 10.9, 0.13, 4.75, index % 2 ? pinkGlow : cyanGlow, 0, -0.91, 0, false, false);
  for (const side of [-1,1]) {
    addBox(group, 1.0, 0.36, 0.16, whiteGlow, 5.42, -0.16, side*1.35, false, false);
    addBox(group, 0.82, 0.33, 0.16, pinkGlow, -5.42, -0.16, side*1.35, false, false);
  }
  scene.add(group);
  const routeCurve = route.curve || airHighwayCurve;
  const routeLength = routeCurve.getLength();
  const direction = routeIndex % 2 === 0 ? 1 : -1;
  const car = {
    group, routeCurve, routeLength,
    distance: routeLength * (routeIndex / Math.max(1, routeCount)),
    speed: direction * rand(19, 31),
    laneOffset: (routeIndex % 2 ? 1 : -1) * (3.0 + (Math.floor(routeIndex / 2) % 2) * 2.15),
    health: 100, maxHealth: 100, destroyed: false, lastCollisionAt: 0
  };
  skyHighwayCars.push(car);
  return car;
}
let skyCarIndex = 0;
for (let i = 0; i < 16; i++) makeAirHighwayCar(skyCarIndex++, cityAirRoutes[0], i, 16);
// Every cross-city corridor gets its own two-way traffic stream.
for (let routeIndex = 1; routeIndex < cityAirRoutes.length; routeIndex++) {
  const route = cityAirRoutes[routeIndex];
  const count = routeIndex >= cityAirRoutes.length - 2 ? 7 : 6;
  for (let i = 0; i < count; i++) makeAirHighwayCar(skyCarIndex++, route, i, count);
}
function updateAirHighwayTraffic(dt) {
  for (const car of skyHighwayCars) {
    if (car.destroyed) continue;
    const routeCurve = car.routeCurve || airHighwayCurve;
    const routeLength = car.routeLength || airHighwayLength;
    car.distance = ((car.distance + car.speed * dt) % routeLength + routeLength) % routeLength;
    const u = car.distance / routeLength;
    const p = routeCurve.getPointAt(u);
    const tangent = routeCurve.getTangentAt(u).normalize().multiplyScalar(Math.sign(car.speed) || 1);
    car.group.position.set(p.x - tangent.z * car.laneOffset, p.y + 1.15, p.z + tangent.x * car.laneOffset);
    car.group.rotation.y = Math.atan2(-tangent.z, tangent.x);
    car.group.visible = (!activeInterior || metroRiding) && Math.hypot(car.group.position.x-player.x, car.group.position.z-player.z) < activityBudget.actorRadius * 1.8;
  }
}

// Rooftop hologram beacons on the central tower and several district corners.
const beaconData = [
  { x: 2 * spacing - 25, z: -spacing - 25, y: 235, color: 0x4ef7ed },
  { x: -2 * spacing + 25, z: spacing + 25, y: 65, color: 0xff5ca6 },
  { x: -spacing + 25, z: -2 * spacing - 25, y: 155, color: 0xffc36a }
];
for (const b of beaconData) {
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 34, 8), new THREE.MeshBasicMaterial({ color: b.color, transparent: true, opacity: 0.32 }));
  beam.position.set(b.x, b.y, b.z);
  scene.add(beam);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 10), new THREE.MeshBasicMaterial({ color: b.color }));
  orb.position.set(b.x, b.y + 17, b.z);
  scene.add(orb);
}

// Rain is one dynamic line-segment buffer instead of thousands of individual meshes.
const rainCount = 720;
const rainPositions = new Float32Array(rainCount * 6);
for (let i = 0; i < rainCount; i++) {
  const x = rand(-cityRadius, cityRadius);
  const y = rand(1, 115);
  const z = rand(-cityRadius, cityRadius);
  const drop = rand(1.8, 4.2);
  const n = i * 6;
  rainPositions[n] = x; rainPositions[n + 1] = y; rainPositions[n + 2] = z;
  rainPositions[n + 3] = x - 0.22; rainPositions[n + 4] = y - drop; rainPositions[n + 5] = z;
}
const rainGeometry = new THREE.BufferGeometry();
rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
const rain = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: 0x8ccbd2, transparent: true, opacity: 0.23 }));
scene.add(rain);

// Atmospheric glow points around the skyline.
const starPositions = new Float32Array(900 * 3);
for (let i = 0; i < 900; i++) {
  starPositions[i * 3] = rand(-600, 600);
  starPositions[i * 3 + 1] = rand(80, 280);
  starPositions[i * 3 + 2] = rand(-600, 600);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x8bb8d2, size: 0.65, transparent: true, opacity: 0.24, sizeAttenuation: true })));

// -----------------------------------------------------------------------------
// LIVING CITY SYSTEMS: traffic, residents, combat agents, motorcycles and interiors.
// -----------------------------------------------------------------------------

const streetCars = [];
function makeStreetCar(index, faction = 'civilian') {
  const group = new THREE.Group();
  group.userData.hookableVehicle = true;
  group.userData.drivableVehicle = true;
  const police = faction === 'police';
  const body = police ? mat(0xd9e1e2, 0.24, 0.78) : mat([0x132637, 0x29172a, 0x1a2e2e, 0x242c42][index % 4], 0.24, 0.82);
  addBox(group, 7.2, 1.35, 3.2, body, 0, 0, 0, true);
  addBox(group, 3.8, 1.15, 2.7, darkGlassMat, -0.3, 0.88, 0, true);
  addBox(group, 7.35, 0.13, 3.28, index % 2 ? pinkGlow : cyanGlow, 0, -0.69, 0, false, false);
  if (police) {
    addBox(group, 7.28, 0.18, 0.16, mat(0x1c385e, 0.3, 0.62), 0, 0.12, 1.61, false);
    addBox(group, 7.28, 0.18, 0.16, mat(0x1c385e, 0.3, 0.62), 0, 0.12, -1.61, false);
    const lightbar = new THREE.Group(); lightbar.position.set(0, 1.52, 0); group.add(lightbar);
    const redLamp = new THREE.Mesh(sharedBoxGeometry(0.65, 0.24, 0.48), new THREE.MeshBasicMaterial({ color: 0xff243d, transparent: true })); redLamp.position.x = -0.42; lightbar.add(redLamp);
    const blueLamp = new THREE.Mesh(sharedBoxGeometry(0.65, 0.24, 0.48), new THREE.MeshBasicMaterial({ color: 0x248cff, transparent: true })); blueLamp.position.x = 0.42; lightbar.add(blueLamp);
    group.userData.lightbar = { redLamp, blueLamp };
  }
  for (const side of [-1, 1]) {
    addBox(group, 0.65, 0.27, 0.13, whiteGlow, 3.57, -0.18, side * 0.92, false, false);
    addBox(group, 0.55, 0.25, 0.13, pinkGlow, -3.57, -0.18, side * 0.92, false, false);
    for (const x of [-2.3, 2.3]) {
      const wheel = new THREE.Mesh(sharedCylinderGeometry(0.48, 0.48, 0.28, 10), trimMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(x, -0.38, side * 1.52);
      group.add(wheel);
    }
  }
  world.add(group);
  const initialSpeed = rand(11, 19) * (index % 3 === 0 ? -1 : 1);
  streetCars.push({ group, axis: index % 2 ? 'z' : 'x', lane: [-7, 7, -11, 11][index % 4], laneOffset: ((Math.floor(index / 2) % 8) - 3.5) * spacing, speed: initialSpeed, cruiseSpeed: Math.abs(initialSpeed), aiSpeed: Math.abs(initialSpeed), aiDirection: Math.sign(initialSpeed), motionCoord: null, aiState: 'CRUISE', phase: rand(0, 1600), faction, police, isDriven: false, driveSpeed: 0, heading: 0, fuel: 100, fuelMax: 100, fuelEmptyNotified: false, health: 100, maxHealth: 100, destroyed: false, lastCollisionAt: -Infinity, lastPedestrianImpactAt: -Infinity, spawnPosition: group.position.clone(), respawnAt: 0 });
}
for (let i = 0; i < 12; i++) makeStreetCar(i);
for (let i = 0; i < 6; i++) makeStreetCar(20 + i, 'police');

// Parked sidewalk cars are persistent, enterable vehicles. Dense parking clusters
// are concentrated around Kabuki Ward, Lower Grid and Federal District, with a
// lighter scattering through central blocks. Parked cars are chunk-culled with buildings.
let parkedCarSerial = 0;
function makeParkedStreetCar(x, z, heading, districtName) {
  makeStreetCar(100 + parkedCarSerial, 'parked');
  const car = streetCars[streetCars.length - 1];
  car.parked = true;
  car.locked = true;
  car.stolen = false;
  car.alarmUntil = 0;
  car.districtName = districtName;
  car.speed = 0;
  car.phase = 0;
  car.heading = heading;
  car.group.position.set(x, 0.95, z);
  car.group.rotation.y = heading;
  car.spawnPosition = car.group.position.clone();
  car.group.parent?.remove(car.group);
  getChunkRoot(x, z).add(car.group);
  const alarm = new THREE.Mesh(sharedBoxGeometry(0.42, 0.18, 0.28), new THREE.MeshBasicMaterial({ color: 0xff354f, transparent: true, opacity: 0.82 }));
  alarm.position.set(0, 1.66, 0);
  car.group.add(alarm);
  car.group.userData.alarmIndicator = alarm;
  parkedCarSerial++;
  return car;
}
for (let bz = -3; bz <= 3; bz++) {
  for (let bx = -3; bx <= 3; bx++) {
    if(bx===-2 && bz===-2)continue;
    const cx = bx * spacing;
    const cz = bz * spacing;
    const kabuki = bx <= -2 && bz <= -2;
    const slums = bx <= -2 && bz >= 2;
    const federal = bx >= 2 && bz <= -2;
    const denseParking = kabuki || slums || federal;
    const scatteredParking = ((bx * 7 + bz * 11 + 42) % 4) === 0;
    if (!denseParking && !scatteredParking) continue;
    const districtName = kabuki ? 'KABUKI WARD' : slums ? 'LOWER GRID' : federal ? 'FEDERAL DISTRICT' : 'CENTRAL GRID';
    makeParkedStreetCar(cx - 47, cz - 12, -Math.PI / 2, districtName);
    if (denseParking) makeParkedStreetCar(cx + 47, cz + 12, Math.PI / 2, districtName);
  }
}

// Rideable nitro motorcycles, parked along sidewalks and market curbs.
const bikeTireMat = mat(0x101319, 0.95, 0.04);
const bikeFrameMat = mat(0x37434d, 0.36, 0.84);
const bikeSeatMat = mat(0x121820, 0.72, 0.18);
const bikeNeonMats = [pinkGlow, cyanGlow, amberGlow];
function addBikeRod(parent, a, b, radius, material) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const delta = new THREE.Vector3().subVectors(end, start);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, delta.length(), 7), material);
  rod.position.copy(start).add(end).multiplyScalar(0.5);
  rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  parent.add(rod);
  return rod;
}
function makeMotorcycle(x, z, heading, districtName, index, moving = false) {
  const group = new THREE.Group();
  group.name = `nitro-motorcycle-${index}`;
  group.userData.hookableVehicle = true;
  group.userData.drivableVehicle = true;
  group.userData.motorcycle = true;
  const accent = bikeNeonMats[index % bikeNeonMats.length];
  const wheelGeo = sharedCylinderGeometry(0.49, 0.49, 0.19, 12);
  const wheels = [];
  for (const wx of [-1.08, 1.12]) {
    const tire = new THREE.Mesh(wheelGeo, bikeTireMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(wx, 0.50, 0);
    group.add(tire); wheels.push(tire);
    const hub = new THREE.Mesh(sharedCylinderGeometry(0.18, 0.18, 0.22, 10), trimMat);
    hub.rotation.x = Math.PI / 2; hub.position.set(wx, 0.50, 0); group.add(hub);
  }
  addBikeRod(group, [-1.08,0.50,0], [-0.12,0.77,0], 0.075, bikeFrameMat);
  addBikeRod(group, [-0.12,0.77,0], [1.12,0.50,0], 0.065, bikeFrameMat);
  addBikeRod(group, [-0.12,0.77,0], [0.27,1.08,0], 0.075, bikeFrameMat);
  addBikeRod(group, [0.27,1.08,0], [1.12,0.50,0], 0.055, bikeFrameMat);
  addBikeRod(group, [0.92,0.54,0], [1.28,1.25,0], 0.055, trimMat);
  addBikeRod(group, [1.28,1.25,0], [1.54,1.26,0], 0.045, trimMat);
  addBox(group, 0.92, 0.32, 0.58, mat([0x172a3e,0x35202f,0x263b3b,0x2d3045][index%4],0.28,0.76), 0.18, 1.10, 0, true, false);
  addBox(group, 1.05, 0.17, 0.53, bikeSeatMat, -0.60, 1.11, 0, false, false);
  addBox(group, 0.20, 0.46, 0.46, mat(0x171d25,0.45,0.54), -0.12, 0.74, 0, false, false);
  const headlamp = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), whiteGlow);
  headlamp.scale.set(0.55, 0.72, 1.0); headlamp.position.set(1.42, 1.06, 0); group.add(headlamp);
  addBox(group, 0.12, 0.16, 0.34, pinkGlow, -1.18, 1.10, 0, false, false);
  const exhaust = new THREE.Mesh(sharedCylinderGeometry(0.075,0.10,0.72,8), trimMat);
  exhaust.rotation.z = Math.PI/2; exhaust.position.set(-0.74,0.60,0.34); group.add(exhaust);
  const nitroFlame = new THREE.Group(); nitroFlame.position.set(-1.25,0.58,0.34); nitroFlame.rotation.z = Math.PI/2; nitroFlame.visible = false; group.add(nitroFlame);
  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.19,0.88,8), new THREE.MeshBasicMaterial({color:0x43cfff,transparent:true,opacity:0.84,depthWrite:false,toneMapped:false}));
  const flameCore = new THREE.Mesh(new THREE.ConeGeometry(0.105,0.62,7), new THREE.MeshBasicMaterial({color:0xffd08b,transparent:true,opacity:0.96,depthWrite:false,toneMapped:false}));
  flameOuter.rotation.z = Math.PI/2; flameCore.rotation.z = Math.PI/2; flameOuter.position.x = -0.34; flameCore.position.x = -0.28; nitroFlame.add(flameOuter, flameCore);
  group.userData.nitroFlame = nitroFlame;
  group.position.set(x, 0.0, z); group.rotation.y = heading;
  const root = getChunkRoot(x, z); root.add(group);
  const car = {
    group, axis: 'x', lane: 0, laneOffset: z, speed: moving ? rand(10,15) : 0,
    cruiseSpeed: moving ? rand(10,15) : 0, aiSpeed: moving ? 12 : 0, aiDirection: 1,
    motionCoord: moving ? x : null, aiState: 'CRUISE', phase: rand(0, 1500), faction: 'civilian',
    police: false, isDriven: false, driveSpeed: 0, heading, parked: !moving, locked: !moving,
    stolen: false, alarmUntil: 0, districtName, isMotorcycle: true, nitro: 100, nitroMax: 100,
    fuel: 100, fuelMax: 100, fuelEmptyNotified: false, nitroFlame, wheels, driveRadius: 1.18, lastBoost: false, health: 100, maxHealth: 100, destroyed: false, lastCollisionAt: -Infinity, lastPedestrianImpactAt: -Infinity, spawnPosition: group.position.clone(), respawnAt: 0
  };
  streetCars.push(car);
  return car;
}
const motorcycleSpots = [
  [-398,-360,0,'KABUKI WARD'],[-368,-430,Math.PI/2,'KABUKI WARD'],[-310,-385,Math.PI,'KABUKI WARD'],[-430,-320,0,'KABUKI WARD'],[-286,-445,Math.PI/2,'KABUKI WARD'],
  [-398,320,0,'LOWER GRID'],[-350,390,Math.PI/2,'LOWER GRID'],[-286,345,Math.PI,'LOWER GRID'],[-430,430,0,'LOWER GRID'],
  [300,-388,Math.PI,'FEDERAL DISTRICT'],[390,-430,Math.PI/2,'FEDERAL DISTRICT'],[445,-350,Math.PI,'FEDERAL DISTRICT'],
  [38,-92,0,'NEON MILE'],[92,102,Math.PI,'NEON MILE'],[20,164,0,'CENTRAL GRID'],[112,220,Math.PI/2,'CENTRAL GRID'],[-40,15,0,'CENTRAL GRID'],[180,80,Math.PI,'CENTRAL GRID']
];
motorcycleSpots.forEach((spot, i) => makeMotorcycle(spot[0], spot[1], spot[2], spot[3], i + 1, false));

// SYNFUEL service points: all player-operated cars and bikes can refill here.
const fuelStations = [];
function makeFuelStation(x, z, districtName, index) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  getChunkRoot(x, z).add(group);
  const plinth = mat(0x26343b, 0.72, 0.42);
  const pumpBody = mat(0xd6d5c9, 0.48, 0.34);
  const pumpDark = mat(0x17232c, 0.42, 0.52);
  addBox(group, 5.7, 0.32, 4.4, plinth, 0, 0.16, 0, false, false);
  addBox(group, 1.35, 2.35, 1.05, pumpBody, 0, 1.45, 0, false, false);
  addBox(group, 0.93, 0.58, 0.09, cyanGlow, 0, 1.92, -0.56, false, false);
  addBox(group, 0.72, 0.18, 0.12, pumpDark, 0, 1.34, -0.57, false, false);
  addBox(group, 1.7, 0.16, 1.25, pinkGlow, 0, 2.68, 0, false, false);
  const hose = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 6, 18, Math.PI * 1.45), trimMat);
  hose.position.set(0.68, 1.28, -0.22); hose.rotation.z = Math.PI * 0.5; group.add(hose);
  addBox(group, 0.13, 0.58, 0.13, pumpDark, 0.93, 1.35, -0.23, false, false);
  addBillboard(group, 5.4, 1.45, 0, 3.8, -0.12, 0, 'SYNFUEL', `${districtName} / REFUEL + SERVICE`, '#77f7ef');
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.06, 5, 28), new THREE.MeshBasicMaterial({ color: 0x57f7d7, transparent: true, opacity: 0.72, toneMapped: false }));
  glowRing.rotation.x = Math.PI / 2; glowRing.position.y = 0.42; group.add(glowRing);
  fuelStations.push({ x, z, districtName, group, glowRing, phase: index * 1.7 });
}
[
  [-46, 178, 'LOWER GRID'],
  [178, -46, 'FEDERAL DISTRICT'],
  [-178, -178, 'KABUKI WARD'],
  [178, 178, 'CENTRAL GRID']
].forEach((p, i) => makeFuelStation(p[0], p[1], p[2], i));
function findNearbyFuelStation(x, z, radius = 13) {
  let best = null, bestD = radius;
  for (const station of fuelStations) {
    const d = Math.hypot(station.x - x, station.z - z);
    if (d < bestD) { bestD = d; best = station; }
  }
  return best;
}

// A few autonomous bikes use the same low-cost lane traffic model.
for (let i = 0; i < 4; i++) {const bike=makeMotorcycle(-440+i*190,59,0,'CENTRAL GRID',30+i,true);bike.laneOffset=66;bike.lane=-7;bike.aiDirection=1;}

let drivenVehicle = null;
let vehicleCameraYaw = 0;
let vehicleLookYawOffset = 0;
let vehicleLookPitchOffset = 0;
let vehicleCameraMode = 'COCKPIT';
const VEHICLE_LOOK_YAW_LIMIT = 0.72; // roughly 41 degrees; no rear-facing 360-degree look
const VEHICLE_LOOK_PITCH_MIN = -0.42;
const VEHICLE_LOOK_PITCH_MAX = 0.30;
function updateVehicleCameraLabel() { const node = $('vehicle-camera-mode'); if (node) node.textContent = vehicleCameraMode === 'COCKPIT' ? 'COCKPIT VIEW' : 'CHASE VIEW'; }

function makeHuman(name, coatColor, accentColor, scale = 1) {
  const group = new THREE.Group();
  const coat = mat(coatColor, 0.62, 0.18);
  const skin = mat(0xb77f69, 0.88, 0.02);
  const pants = mat(0x111a25, 0.8, 0.12);
  const accent = mat(accentColor,.35,0,{emissive:accentColor,emissiveIntensity:1.1});
  addBox(group, 0.8, 1.2, 0.45, coat, 0, 1.55, 0, true);
  addBox(group, 0.82, 0.19, 0.48, accent, 0, 1.9, -0.245, false, false);
  const head = new THREE.Mesh(sharedSphereGeometry(0.28, 12, 10), skin);
  head.position.set(0, 2.38, 0.02);
  group.add(head);
  const hair = new THREE.Mesh(sharedSphereGeometry(0.29, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), mat(0x10131d, 0.92, 0));
  hair.position.copy(head.position);
  hair.rotation.x = -0.05;
  group.add(hair);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(sharedCylinderGeometry(0.105, 0.12, 0.9, 7), coat);
    arm.position.set(side * 0.52, 1.58, 0);
    arm.rotation.z = side * -0.12;
    group.add(arm);
    const leg = new THREE.Mesh(sharedCylinderGeometry(0.14, 0.13, 0.9, 7), pants);
    leg.position.set(side * 0.2, 0.48, 0);
    group.add(leg);
  }
  const collar = new THREE.Mesh(sharedTorusGeometry(0.28, 0.035, 5, 14), accent);
  collar.position.set(0, 2.12, 0);
  collar.rotation.x = Math.PI / 2;
  group.add(collar);
  group.scale.setScalar(scale);
  group.userData.personName = name;
  return group;
}

function attachNpcKatana(mesh) {
  if (mesh.userData.npcKatana) return mesh.userData.npcKatana;
  const rig = new THREE.Group();
  rig.name = 'kabuki-resident-katana';
  rig.position.set(0.36, 0.92, -0.19);
  rig.rotation.z = -0.82;
  const sheath = new THREE.Mesh(sharedBoxGeometry(0.075, 0.82, 0.065), mat(0x191b22, 0.48, 0.42));
  sheath.position.y = 0.30;
  const endCap = new THREE.Mesh(sharedSphereGeometry(0.045, 7, 6), mat(0x9e7544, 0.38, 0.72));
  endCap.position.y = -0.12;
  const hilt = new THREE.Mesh(sharedCylinderGeometry(0.043, 0.048, 0.27, 8), mat(0x25202a, 0.82, 0.12));
  hilt.position.y = 0.82;
  const guard = new THREE.Mesh(sharedTorusGeometry(0.075, 0.012, 5, 12), mat(0xb38b55, 0.38, 0.78));
  guard.position.y = 0.66; guard.rotation.x = Math.PI / 2;
  const blade = new THREE.Mesh(sharedBoxGeometry(0.038, 0.83, 0.018), mat(0xdde8eb,.18,.94,{emissive:0x18252a,emissiveIntensity:.18}));
  blade.position.y = 0.36;
  blade.visible = false;
  rig.add(sheath, endCap, hilt, guard, blade);
  mesh.add(rig);
  mesh.userData.npcKatana = { rig, sheath, endCap, hilt, guard, blade, drawn: false };
  return mesh.userData.npcKatana;
}
function setNpcKatanaDrawn(citizen, drawn) {
  const sword = citizen?.mesh?.userData?.npcKatana;
  if (!sword) return;
  sword.drawn = drawn;
  sword.rig.position.set(drawn ? 0.43 : 0.36, drawn ? 1.10 : 0.92, drawn ? -0.02 : -0.19);
  sword.rig.rotation.set(drawn ? -0.25 : 0, drawn ? 0.10 : 0, drawn ? -0.15 : -0.82);
  sword.sheath.visible = !drawn;
  sword.endCap.visible = !drawn;
  sword.hilt.position.y = drawn ? -0.02 : 0.82;
  sword.guard.position.y = drawn ? 0.10 : 0.66;
  sword.blade.visible = drawn;
}
const citizens = [];
function addCitizen(name, role, entry, dx, dz, coat, accent, options = {}) {
  const mesh = makeHuman(name, coat, accent, options.scale || 1);
  mesh.position.set(entry.x + dx, 0, entry.z + dz);
  world.add(mesh);
  const isKabukiResident = mesh.position.x < -170 && mesh.position.z < -170;
  const maxHealth = options.health || (options.important ? 125 : 90);
  const citizen = {
    name, role, mesh, baseX: mesh.position.x, baseZ: mesh.position.z,
    phase: rand(0, 7), range: options.range || 1.2, important: !!options.important,
    dialogue: options.dialogue || '', aiState: options.important ? 'ANCHOR' : 'WANDER',
    aiTarget: null, aiWaitUntil: 0, aiSpeed: rand(0.72, 1.25), alertUntil: 0,
    health: maxHealth, maxHealth, alive: true, respawnAt: 0, isCrowdAgent: false, ragdollUntil: 0, ragdollVx: 0, ragdollVy: 0, ragdollVz: 0, ragdollSpin: 0, ragdollDeathPending: false, lastVehicleImpactAt: -Infinity,
    faction: options.faction || (isKabukiResident ? 'kabuki' : 'civilian'),
    hasKatana: !!options.hasKatana || isKabukiResident, isHostile: false,
    aggroUntil: 0, nextAttackAt: 0, fleeUntil: 0, lastSeenPlayer: 0
  };
  if (citizen.hasKatana) attachNpcKatana(mesh);
  citizens.push(citizen);
  return citizen;
}

const marketEntry = buildingEntries.find(e => e.type === 'shop');
const labEntry = buildingEntries.find(e => e.type === 'lab');
const apartmentEntry = buildingEntries.find(e => e.type === 'apartment');
const clinicEntry = buildingEntries.find(e => e.type === 'clinic');
const nexusEntry = buildingEntries.find(e => e.type === 'corporate');
const transitEntry = buildingEntries.find(e => e.type === 'transit');
const federalEntry = buildingEntries.find(e => e.type === 'federal');

const courierContracts = buildCourierContracts({clinic:clinicEntry, federal:federalEntry, apartment:apartmentEntry, lab:labEntry, market:marketEntry});
let courierIndex = savedGame.contractIndex % courierContracts.length;
let courierStatus = savedGame.job.status;
let courierStartedAt = -savedGame.job.elapsed;
let courierLate = false;
let courierCompleted = savedGame.completed;
let parcelIntegrity = savedGame.job.integrity;
const parcelRoute = new Set(savedGame.job.route);
let parcelHeat = savedGame.job.heat;
// Dispatch and handover sit on the clear avenue, with no solid volume in the path.
for (const [position, title, subtitle] of [[DISPATCH, 'COURIER GUILD', 'E / DISPATCH + PARCEL PICKUP'], [FIRST_HANDOVER, 'PUBLIC CLINIC', 'E / MEDICAL PARCEL HANDOVER']]) {
  const kiosk = new THREE.Group(); kiosk.position.set(position.x - 2, 0, position.z);
  getChunkRoot(position.x,position.z).add(kiosk);
  addBox(kiosk, 1.6, 2.1, 1.1, concreteMat, 0, 1.05, 0);
  addBox(kiosk, 1.7, 0.16, 1.2, amberGlow, 0, 2.2, 0);
  addBillboard(kiosk, 5.8, 1.6, 0, 4.2, 0, 0, title, subtitle, '#ffc46d');
}
if (marketEntry) addCitizen('Kira', 'FIXER / KITSUNE MARKET', {x:marketEntry.frontX,z:marketEntry.frontZ}, -8, 3, 0x372034, 0xff5fa6, { important: true, range: 0.55, dialogue: 'Kira runs small jobs for people who do not want their names attached to them.' });
if (labEntry) addCitizen('Dr. Imani', 'RESEARCHER / HELIOS LABS', labEntry, 8, 3, 0x18392f, 0x75ffaf, { important: true, range: 0.35, dialogue: 'A researcher who has seen too much of the city’s private data.' });
if (apartmentEntry) addCitizen('Jun', 'RESIDENT / STACK 09', apartmentEntry, -8, 3, 0x222c46, 0xb49bff, { important: true, range: 0.55, dialogue: 'Jun has lived in Stack 09 since before the district was rezoned.' });
if (clinicEntry) addCitizen('Mara', 'MED TECH / SYN//TH', clinicEntry, 8, 3, 0x34202a, 0xff8cb3, { important: true, range: 0.25, dialogue: 'Mara keeps the clinic running through the night shift.' });
if (federalEntry) addCitizen('Marshal Voss', 'FEDERAL CIVIC SECURITY', federalEntry, 10, 4, 0x343a40, 0xe8d6a8, { important: true, range: 0.2, dialogue: 'Voss watches the public concourse. “The Federal District is private property. The sidewalks are a courtesy.”' });
if (marketEntry) addCitizen('Rook', 'COURIER GUILD / DISPATCH RUNNER', marketEntry, -12, -2, 0x383126, 0xffbd6e, { important: true, range: 0.18, dialogue: 'Rook routes parcels through the city’s informal delivery network. “Every tower has a door. Every door has a price. We know the gaps.”' });
// Background pedestrians populate the main avenues and plaza approaches.
for (let i = 0; i < 30; i++) {
  const axis = (Math.floor(rand(-4, 4)) + 0.5) * spacing;
  const side = random() < 0.5 ? -1 : 1;
  const x = axis + side * rand(15, 19);
  const z = rand(-420, 420);
  const dummyEntry = { x, z };
  addCitizen(`CITIZEN-${String(i + 1).padStart(2, '0')}`, 'CITY RESIDENT', dummyEntry, 0, 0, pick([0x202b3c, 0x292032, 0x24342f, 0x34313b]), pick([0x57e8e4, 0xff679d, 0xffc46d, 0xb59bff]), { scale: rand(0.82, 1.03), range: rand(1.5, 4.5) });
}

// A denser pedestrian crowd gathers along the Lower Grid market lanes.
for (let i = 0; i < 14; i++) {
  const x = -330 + (i % 2 ? -12 : 12) + rand(-3, 3);
  const z = 240 + i * 11 + rand(-3, 3);
  addCitizen(`LOWER-GRID-${String(i + 1).padStart(2, '0')}`, 'LOWER GRID RESIDENT', { x, z }, 0, 0, pick([0x342c28, 0x4a3730, 0x303b3d, 0x493b37]), pick([0xff9a70, 0xe9b36e, 0x75d7c9, 0xb59bff]), { scale: rand(0.86, 1.04), range: rand(2.2, 5.0) });
}

// Public safety and private security are visible city actors, distributed by district.
const weaponVendor = addCitizen('Aya Kurogane', 'KATANA SMITH / KABUKI WARD', { x: -345, z: -289 }, 0, 0, 0x33252a, 0xff9c73, { important: true, range: 0.18, dialogue: 'Aya maintains the armory for corporate couriers and private security contractors.' });
weaponVendor.weaponShop = true;
// Kabuki Ward residents carry traditional blades as part of the district's
// street culture. Their weapons stay sheathed until a threat escalates.
for (let i = 0; i < 12; i++) {
  const row = Math.floor(i / 4), col = i % 4;
  const x = -394 + col * 24 + rand(-3, 3);
  const z = -440 + row * 38 + rand(-4, 4);
  addCitizen(`KABUKI RESIDENT-${String(i + 1).padStart(2, '0')}`, 'KABUKI WARD RESIDENT / BLADE CARRY', { x, z }, 0, 0,
    pick([0x2e2630, 0x3b3029, 0x252d37, 0x423237]), pick([0xff8e72, 0xf0c46e, 0x78d7c9, 0xb59bff]),
    { scale: rand(0.9, 1.04), range: rand(2.5, 6.0), hasKatana: true, health: 105 });
}
function addSecurityPatrol(name, role, x, z, faction, route = 12) {
  const colors = faction === 'federal'
    ? { coat: 0x172532, accent: 0xe7d9a5 }
    : faction === 'corporate'
      ? { coat: 0x171820, accent: 0xff674f }
      : { coat: 0x1a2937, accent: 0x5fa9ff };
  const actor = addCitizen(name, role, { x, z }, 0, 0, colors.coat, colors.accent, { scale: rand(0.98, 1.08), range: 0.1 });
  actor.securityType = faction;
  actor.faction = faction === 'corporate' ? 'kabuki' : faction;
  actor.maxHealth = faction === 'federal' ? 165 : faction === 'corporate' ? 145 : 135;
  actor.health = actor.maxHealth;
  actor.attackDamage = faction === 'federal' ? 9 : faction === 'corporate' ? 13 : 8;
  actor.hasKatana = faction === 'corporate' || actor.faction === 'kabuki';
  if (actor.hasKatana) attachNpcKatana(actor.mesh);
  // Distinct equipment silhouettes make security readable at street distance.
  const armorColor = faction === 'federal' ? 0x59606a : faction === 'corporate' ? 0x26242b : 0x34495b;
  const armor = mat(armorColor, 0.48, 0.62);
  addBox(actor.mesh, 0.52, 0.72, 0.10, armor, 0, 1.53, -0.275, false, false);
  addBox(actor.mesh, 0.18, 0.20, 0.035, new THREE.MeshBasicMaterial({ color: colors.accent }), 0.13, 1.78, -0.34, false, false);
  addBox(actor.mesh, 0.84, 0.13, 0.52, mat(faction === 'federal' ? 0x9a8758 : faction === 'corporate' ? 0x6e282b : 0x24384a, 0.52, 0.38), 0, 1.03, 0, false, false);
  if (faction === 'corporate') {
    addBox(actor.mesh, 0.11, 0.66, 0.12, mat(0x17151b, 0.8, 0.14), -0.43, 1.08, 0.24, false, false);
    addBox(actor.mesh, 0.10, 0.35, 0.14, mat(0xa34036, 0.5, 0.52), -0.43, 1.08, 0.24, false, false);
  }
  actor.patrolPath = [
    { x: x - route, z: z - route * 0.42 },
    { x: x + route, z: z - route * 0.42 },
    { x: x + route, z: z + route * 0.42 },
    { x: x - route, z: z + route * 0.42 }
  ];
  actor.patrolSpeed = rand(0.28, 0.52);
  actor.stunUntil = 0;
  return actor;
}
// Uniformed officers patrol transit nodes and intersections throughout the city.
const policePatrolSpots = [[0,-190], [130,-60], [-130,70], [260,65], [-260,65], [130,260], [-130,-260], [390,-130], [0,390]];
policePatrolSpots.forEach(([x,z], i) => addSecurityPatrol(`OFFICER-${String(i+1).padStart(2,'0')}`, 'CITY POLICE / PATROL', x, z, 'police', 9));
// Corporate bodyguards guard armory clients, executive entrances and private alleys in Kabuki Ward.
[[-350,-330],[-310,-330],[-350,-462],[-310,-462],[-220,-330],[-176,-330]].forEach(([x,z], i) => addSecurityPatrol(`KABUKI GUARD-${String(i+1).padStart(2,'0')}`, 'CORPORATE BODYGUARD / PRIVATE DETAIL', x, z, 'corporate', 7));
// Federal agents occupy checkpoints, tower approaches and the civic reserve plaza.
[[215,-330],[315,-330],[345,-330],[445,-330],[215,-462],[315,-462],[345,-462],[445,-462]].forEach(([x,z], i) => addSecurityPatrol(`FEDERAL AGENT-${String(i+1).padStart(2,'0')}`, 'FEDERAL SECURITY / CIVIC RESERVE', x, z, 'federal', 8));

// Dense Lower Grid population. Hundreds of pedestrians are represented by a
// handful of InstancedMeshes, not hundreds of independent scene graphs. This
// keeps the market streets crowded without multiplying draw calls.
const crowdAgents = [];
let activeCrowdAgents = [];
const cityActivity=createCityActivity({signals:trafficSignals,signalState:getTrafficSignalState,blocked:createPedestrianBlocker(collisionBoxes)});
cityActivity.registerRoutes(kabukiQuarter.pedestrianRoutes);
const battleIncident = { x: 0, z: 0, until: 0 };
let lastNpcTarget = null;
let combatToastClock = 0;
const crowdRoot = new THREE.Group();
crowdRoot.name = 'lower-grid-pedestrian-crowd';
crowdRoot.visible = false;
world.add(crowdRoot);
const crowdCount = 1760;
const crowdTorsoMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.04 });
const crowdSkinMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 });
const crowdLimbMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.02 });
const crowdBagMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.08 });
const crowdTorsoGeo = new THREE.BoxGeometry(0.66, 1.12, 0.39);
const crowdHeadGeo = new THREE.SphereGeometry(0.225, 8, 7);
const crowdLimbGeo = new THREE.CylinderGeometry(0.105, 0.085, 0.88, 6);
const crowdBagGeo = new THREE.BoxGeometry(0.38, 0.62, 0.20);
function makeCrowdBatch(name, geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = name;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  crowdRoot.add(mesh);
  return mesh;
}
const crowdTorso = makeCrowdBatch('crowd-torsos', crowdTorsoGeo, crowdTorsoMaterial, crowdCount);
const crowdHeads = makeCrowdBatch('crowd-heads', crowdHeadGeo, crowdSkinMaterial, crowdCount);
const crowdLegs = makeCrowdBatch('crowd-legs', crowdLimbGeo, crowdLimbMaterial, crowdCount * 2);
const crowdArms = makeCrowdBatch('crowd-arms', crowdLimbGeo, crowdLimbMaterial, crowdCount * 2);
const crowdBags = makeCrowdBatch('crowd-courier-bags', crowdBagGeo, crowdBagMaterial, crowdCount);
const crowdKatanaSheath = makeCrowdBatch('kabuki-crowd-katana-sheaths', new THREE.BoxGeometry(0.065, 0.78, 0.065), mat(0x191b22, 0.5, 0.38), crowdCount);
const crowdKatanaGrip = makeCrowdBatch('kabuki-crowd-katana-grips', new THREE.BoxGeometry(0.075, 0.22, 0.075), mat(0x27202a, 0.82, 0.14), crowdCount);
const crowdKatanaBlade = makeCrowdBatch('kabuki-crowd-drawn-katanas', new THREE.BoxGeometry(0.038, 0.78, 0.018), new THREE.MeshStandardMaterial({ color: 0xdce8eb, metalness: 0.94, roughness: 0.19 }), crowdCount);
const crowdMeshes = [crowdTorso, crowdHeads, crowdLegs, crowdArms, crowdBags, crowdKatanaSheath, crowdKatanaGrip, crowdKatanaBlade];
const crowdDummy = new THREE.Object3D();
const crowdUp = new THREE.Vector3(0, 1, 0);
const crowdOffset = new THREE.Vector3();
const crowdCoats = [0x342c28,0x4a3730,0x303b3d,0x493b37,0x555047,0x26363b,0x453b4e,0x5b4a3a,0x38434a,0x564c52,0x26332d,0x66584b];
const crowdSkins = [0x966b59,0xb77f69,0x805a4c,0xc58d73,0x9d725e,0x6f5147,0xd1a084];
const crowdAccents = [0xe39b62,0x65d4c7,0xb69af0,0xe56c8d,0x8db8d6,0xd4c18f];
const crowdLanes = [
  {axis:'z',fixed:-267,min:-260,max:-216,count:12,spread:.65,authoredMarket:true},
  {axis:'z',fixed:-261,min:-260,max:-216,count:12,spread:.65,authoredMarket:true},
  // Lower Grid market corridors.
  { axis: 'x', fixed: 214, min: -444, max: -284, count: 150 },
  { axis: 'x', fixed: 344, min: -444, max: -284, count: 150 },
  { axis: 'z', fixed: -344, min: 220, max: 340, count: 130 },
  { axis: 'z', fixed: -314, min: 220, max: 340, count: 130 },
  // Neon Mile: tightly packed pedestrians on both long sidewalks.
  // Four close sidewalk flows create a genuinely busy media street, not sparse marker crowds.
  { axis: 'z', fixed: 44, min: -135, max: 135, count: 230, spread: 0.65 },
  { axis: 'z', fixed: 50, min: -135, max: 135, count: 230, spread: 0.65 },
  { axis: 'z', fixed: 82, min: -135, max: 135, count: 230, spread: 0.65 },
  { axis: 'z', fixed: 88, min: -135, max: 135, count: 230, spread: 0.65 },
  // Dense crosswalk flows at the two main intersections.
  { axis: 'x', fixed: -66, min: 44, max: 88, count: 40, spread: 1.0 },
  { axis: 'x', fixed: 66, min: 44, max: 88, count: 40, spread: 1.0 },
  // Kabuki Ward: dense pedestrian procession beneath the illuminated torii.
  { axis: 'z', fixed: -350, min: -466, max: -282, count: 100, spread: 1.0, armed: true },
  { axis: 'z', fixed: -340, min: -466, max: -282, count: 100, spread: 1.0, armed: true }
];
let crowdIndex = 0;
for (const lane of crowdLanes) {
  for (let i = 0; i < lane.count && crowdIndex < crowdCount; i++, crowdIndex++) {
    const jitter=lane.authoredMarket?.42:.24;
    const t = (i + rand(-jitter, jitter)) / Math.max(1, lane.count - 1);
    const along = THREE.MathUtils.lerp(lane.min, lane.max, THREE.MathUtils.clamp(t, 0, 1));
    const direction = random() < 0.5 ? -1 : 1;
    const fixed=lane.fixed+rand(-(lane.spread||.24),lane.spread||.24);
    const agent = {
      axis: lane.axis,
      fixed,
      min: lane.min + 0.5,
      max: lane.max - 0.5,
      along,
      direction,
      speed: rand(0.34, 0.95),
      phase: rand(0, Math.PI * 2),
      bob: 0,
      coat: pick(crowdCoats),
      skin: pick(crowdSkins),
      accent: pick(crowdAccents),
      hasBag: random() < 0.19,
      isCrowdAgent: true,
      renderSlot: -1,
      faction: lane.armed ? 'kabuki' : 'civilian',
      hasKatana: !!lane.armed,
      health: lane.armed ? rand(90, 120) : rand(55, 85),
      maxHealth: lane.armed ? 120 : 85,
      alive: true,
      respawnAt: 0,
      ragdollUntil: 0, ragdollHeight: 0, ragdollTilt: 0, ragdollVx: 0, ragdollVy: 0, ragdollVz: 0, ragdollSpin: 0, ragdollDeathPending: false, lastVehicleImpactAt: -Infinity,
      isHostile: false,
      aggroUntil: 0,
      nextAttackAt: 0,
      fleeUntil: 0,
      scale: rand(0.90, 1.08),
      x: lane.axis === 'x' ? along : fixed,
      z: lane.axis === 'z' ? along : fixed,
      yaw: lane.axis === 'x' ? (direction > 0 ? -Math.PI / 2 : Math.PI / 2) : (direction > 0 ? Math.PI : 0)
    };
    crowdAgents.push(agent);
    crowdTorso.setColorAt(crowdIndex, new THREE.Color(agent.coat));
    crowdHeads.setColorAt(crowdIndex, new THREE.Color(agent.skin));
    crowdBags.setColorAt(crowdIndex, new THREE.Color(agent.accent).multiplyScalar(0.65));
    for (let side = 0; side < 2; side++) {
      crowdLegs.setColorAt(crowdIndex * 2 + side, new THREE.Color(agent.coat).multiplyScalar(0.48));
      crowdArms.setColorAt(crowdIndex * 2 + side, new THREE.Color(agent.coat).multiplyScalar(0.76));
    }
  }
}
for (const mesh of [crowdTorso, crowdHeads, crowdLegs, crowdArms, crowdBags]) {
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
function writeCrowdPart(mesh, index, agent, localX, localY, localZ, swing = 0, scaleX = 1, scaleY = 1, scaleZ = 1) {
  const tilt = agent.ragdollTilt || 0;
  const tx = localX * Math.cos(tilt) - localY * Math.sin(tilt);
  const ty = localX * Math.sin(tilt) + localY * Math.cos(tilt);
  crowdOffset.set(tx, ty, localZ).applyAxisAngle(crowdUp, agent.yaw);
  // Local offsets rotate around the feet-level root; a hit can pitch the body into a fall.
  crowdDummy.position.set(agent.x + crowdOffset.x, ty + agent.bob, agent.z + crowdOffset.z);
  crowdDummy.rotation.order = 'YXZ';
  crowdDummy.rotation.set(swing + tilt, agent.yaw, agent.ragdollTilt ? Math.sin(tilt) * 0.35 : 0);
  crowdDummy.scale.set(scaleX * agent.scale, scaleY * agent.scale, scaleZ * agent.scale);
  crowdDummy.updateMatrix();
  mesh.setMatrixAt(index, crowdDummy.matrix);
}

function refreshCrowdBudget(elapsed) {
  const selected = activeInterior && !metroRiding ? [] : selectNearbyCrowd(crowdAgents, player, activityBudget, elapsed);
  const changed = selected.length !== activeCrowdAgents.length || selected.some((agent, index) => agent !== activeCrowdAgents[index]);
  for (const agent of activeCrowdAgents) agent.renderSlot = -1;
  activeCrowdAgents = selected;
  const color = new THREE.Color();
  selected.forEach((agent, slot) => {
    agent.renderSlot = slot;
    if (!changed) return;
    crowdTorso.setColorAt(slot, color.set(agent.coat));
    crowdHeads.setColorAt(slot, color.set(agent.skin));
    crowdBags.setColorAt(slot, color.set(agent.accent).multiplyScalar(0.65));
    for (let side = 0; side < 2; side++) {
      crowdLegs.setColorAt(slot * 2 + side, color.set(agent.coat).multiplyScalar(0.48));
      crowdArms.setColorAt(slot * 2 + side, color.set(agent.coat).multiplyScalar(0.76));
    }
  });
  for (const mesh of crowdMeshes) {
    mesh.count = selected.length * (mesh === crowdLegs || mesh === crowdArms ? 2 : 1);
    if (changed && mesh.instanceColor) {
      mesh.instanceColor.clearUpdateRanges();
      if (mesh.count) mesh.instanceColor.addUpdateRange(0, mesh.count * 3);
      mesh.instanceColor.needsUpdate = true;
    }
  }
  crowdRoot.visible = selected.length > 0;
  // Seed the compact slots immediately; never show the previous slot's person.
  if (changed && selected.length) updateLowerGridCrowd(0, elapsed);
}
// Ambient street-crime simulation. Muggings are staged between two existing
// instanced pedestrians, so they add city behavior and broadcast events without
// creating hundreds of additional meshes. Incidents are fictional and local to
// the running game; no external crime/news feed is queried.
const cityCrimeZones = [
  {district:'LOWER GRID',x:-360,z:285,radius:112,sector:'BLOCK 03'},
  {district:'NEON MILE',x:66,z:10,radius:126,sector:'MEDIA ROW'},
  {district:'KABUKI WARD',x:-350,z:-374,radius:105,sector:'KABUKI ALLEY 6'}
];
const cityCrimeIncidents = [];
let cityCrimeSequence = 1;
let nextAmbientCrimeAt = 17;
function snapshotCrowdLane(agent) {
  return {axis:agent.axis,fixed:agent.fixed,min:agent.min,max:agent.max,along:agent.along,direction:agent.direction};
}
function restoreCrowdLane(agent) {
  const home = agent.crimeHome;
  if (home) {
    agent.axis = home.axis; agent.fixed = home.fixed; agent.min = home.min; agent.max = home.max;
    agent.direction = home.direction || (random() < 0.5 ? -1 : 1);
    const currentAlong = home.axis === 'x' ? agent.x : agent.z;
    agent.along = THREE.MathUtils.clamp(currentAlong, home.min, home.max);
    agent.x = home.axis === 'x' ? agent.along : home.fixed;
    agent.z = home.axis === 'z' ? agent.along : home.fixed;
  }
  agent.crimeRole = null; agent.crimeIncident = null; agent.crimeHome = null;
  agent.crimeArmPose = null; agent.crimeReturnAt = 0;
  agent.isHostile = false; agent.aggroUntil = 0;
}
function createAmbientMugging(elapsed) {
  if (activeInterior || playerDead || !crowdRoot.visible) return false;
  const zones = cityCrimeZones
    .map(zone=>({...zone,d:Math.hypot(player.x-zone.x,player.z-zone.z)}))
    .filter(zone=>zone.d<245)
    .sort((a,b)=>a.d-b.d);
  if (!zones.length) return false;
  const zone = zones[Math.floor(random()*Math.min(zones.length,2))];
  const candidates = activeCrowdAgents.filter(agent => agent.alive && !agent.crimeRole && !agent.isHostile && agent.ragdollUntil <= elapsed && Math.hypot(agent.x-zone.x,agent.z-zone.z)<zone.radius);
  if (candidates.length < 2) return false;
  let mugger = null, victim = null, best = Infinity;
  // Prefer a pair already walking close together so the staging does not cause
  // a visible teleport or pull either pedestrian through a façade.
  for (let attempt=0; attempt<90; attempt++) {
    const a = candidates[Math.floor(random()*candidates.length)];
    const b = candidates[Math.floor(random()*candidates.length)];
    if (a===b || a.hasKatana && zone.district!=='KABUKI WARD') continue;
    const d = Math.hypot(a.x-b.x,a.z-b.z);
    if (d>2.1 && d<10.5 && d<best) { mugger=a; victim=b; best=d; if(d<5.5) break; }
  }
  if (!mugger || !victim) return false;
  const centerX=(mugger.x+victim.x)/2, centerZ=(mugger.z+victim.z)/2;
  if (segmentBlocked({x:mugger.x,z:mugger.z,y:1}, {x:victim.x,z:victim.z,y:1}, collisionBoxes, 0.4)) return false;
  if (collides(centerX-1.15,centerZ-1.15,0,0.4) || collides(centerX+1.15,centerZ+1.15,0,0.4)) return false;
  mugger.crimeHome=snapshotCrowdLane(mugger); victim.crimeHome=snapshotCrowdLane(victim);
  const axis = mugger.axis === victim.axis ? mugger.axis : 'x';
  const dirX = axis==='x' ? 1 : 0, dirZ = axis==='z' ? 1 : 0;
  mugger.x=centerX-dirX*1.15; mugger.z=centerZ-dirZ*1.15;
  victim.x=centerX+dirX*1.15; victim.z=centerZ+dirZ*1.15;
  mugger.axis='crime'; victim.axis='crime';
  const incident = {
    id:cityCrimeSequence++, district:zone.district, sector:zone.sector,
    x:centerX, z:centerZ, startAt:elapsed, threatEndsAt:elapsed+4.8,
    escapeEndsAt:elapsed+10.8, resolvedAt:elapsed+12.5,
    mugger, victim, state:'MUGGING', responders:[], report:null
  };
  mugger.crimeRole='mugger'; mugger.crimeIncident=incident; mugger.crimeReturnAt=incident.resolvedAt;
  victim.crimeRole='victim'; victim.crimeIncident=incident; victim.crimeReturnAt=incident.resolvedAt;
  mugger.yaw=Math.atan2(victim.x-mugger.x,victim.z-mugger.z);
  victim.yaw=Math.atan2(mugger.x-victim.x,mugger.z-victim.z);
  victim.muggedUntil=incident.resolvedAt+4;
  mugger.hasBag=true;
  victim.hasBag=false; // the mugging visibly transfers the victim's bag to the suspect
  // Assign two nearby officers to the scene. They investigate the mugging even
  // when the player has no warrant; ordinary warrant pursuit retains priority.
  const officers = citizens.filter(actor=>actor.alive && actor.securityType==='police' && Math.hypot(actor.mesh.position.x-centerX,actor.mesh.position.z-centerZ)<180)
    .sort((a,b)=>Math.hypot(a.mesh.position.x-centerX,a.mesh.position.z-centerZ)-Math.hypot(b.mesh.position.x-centerX,b.mesh.position.z-centerZ)).slice(0,2);
  for (const officer of officers) {
    officer.cityCrimeIncident=incident;
    officer.cityCrimeResponseUntil=incident.resolvedAt+18;
    incident.responders.push(officer);
  }
  incident.witnesses = [victim.name || 'VICTIM'];
  incident.dispatchStatus = officers.length ? 'DISPATCHED' : 'AWAITING UNIT';
  incident.report=recordLiveCitywireCrime({district:zone.district,headline:`MUGGING / ${zone.sector} / ${incident.dispatchStatus}`,category:'MUGGING',x:centerX,z:centerZ,eventId:`AMBIENT-${incident.id}`,state:incident.state,script:`CityWire. A resident reports a mugging near ${zone.sector} in ${zone.district}. ${officers.length ? 'Nearby officers have been dispatched.' : 'Dispatch is awaiting an available unit.'}`});
  simulationEvents.push({id:`AMBIENT-${incident.id}`,type:'MUGGING',severity:1,x:centerX,z:centerZ,createdAt:elapsed,witnesses:incident.witnesses,state:incident.state});
  if (simulationEvents.length > 40) simulationEvents.shift();
  cityCrimeIncidents.push(incident);
  setToast(`CITYWIRE ALERT  ·  MUGGING REPORTED / ${zone.district}`);
  return true;
}
function updateCityCrimeSystem(dt, elapsed) {
  for (let i=cityCrimeIncidents.length-1;i>=0;i--) {
    const incident=cityCrimeIncidents[i];
    const mugger=incident.mugger, victim=incident.victim;
    if (elapsed < incident.threatEndsAt) {
      incident.state='MUGGING';
      if (mugger?.alive && victim?.alive) {
        mugger.yaw=Math.atan2(victim.x-mugger.x,victim.z-mugger.z);
        victim.yaw=Math.atan2(mugger.x-victim.x,mugger.z-victim.z);
      }
    } else if (elapsed < incident.escapeEndsAt) {
      incident.state='SUSPECT FLEEING';
      if (mugger?.alive) {
        const dx=mugger.x-incident.x, dz=mugger.z-incident.z;
        const d=Math.max(0.001,Math.hypot(dx,dz));
        const step=4.1*dt;
        if (!collides(mugger.x+dx/d*step,mugger.z,0,0.4)) mugger.x+=dx/d*step;
        if (!collides(mugger.x,mugger.z+dz/d*step,0,0.4)) mugger.z+=dz/d*step;
        mugger.yaw=Math.atan2(-dx,-dz); mugger.crimeArmPose={left:0.72,right:-0.72};
      }
      if (victim?.alive && elapsed>incident.threatEndsAt+1.4) {
        const dx=victim.x-incident.x, dz=victim.z-incident.z;
        const d=Math.max(0.001,Math.hypot(dx,dz));
        if (!collides(victim.x+dx/d*1.65*dt,victim.z,0,0.4)) victim.x+=dx/d*1.65*dt;
        if (!collides(victim.x,victim.z+dz/d*1.65*dt,0,0.4)) victim.z+=dz/d*1.65*dt;
        victim.yaw=Math.atan2(-dx,-dz);
      }
    } else if (elapsed < incident.resolvedAt) {
      incident.state=incident.responders.length ? 'POLICE INVESTIGATING' : 'AWAITING UNIT';
    } else {
      if (mugger?.crimeIncident===incident) restoreCrowdLane(mugger);
      if (victim?.crimeIncident===incident) restoreCrowdLane(victim);
      for (const officer of incident.responders) {
        if (officer.cityCrimeIncident===incident) { officer.cityCrimeIncident=null; officer.cityCrimeResponseUntil=0; }
      }
      incident.state='CLOSED';
      cityCrimeIncidents.splice(i,1);
    }
    const event = simulationEvents.find(event => event.id === `AMBIENT-${incident.id}`);
    if (event) event.state = incident.state;
    if (incident.report && incident.report.state !== incident.state) {
      incident.report.state = incident.state;
      incident.report.headline = `MUGGING / ${incident.sector} / ${incident.state}`;
      incident.report.script = `CityWire update. The incident near ${incident.sector} in ${incident.district} is now ${incident.state.toLowerCase()}.`;
      incident.report.id = `AMBIENT-${incident.id}-${incident.state}`;
    }
  }
  if (elapsed >= nextAmbientCrimeAt) {
    const spawned=createAmbientMugging(elapsed);
    nextAmbientCrimeAt=elapsed+(spawned?rand(38,62):rand(7,13));
  }
  // Expired breaking reports fall away, leaving the daily CityWire rotation.
  while (liveCitywireReports.length && elapsed-liveCitywireReports[liveCitywireReports.length-1].createdAt > 240) liveCitywireReports.pop();
}

function updateLowerGridCrowd(dt, elapsed) {
  if (!crowdRoot.visible) return;
  activityCounters.crowd++;
  cityActivity.beginCrowd(activeCrowdAgents,elapsed,player,gameHour);
  for (let i = 0; i < activeCrowdAgents.length; i++) {
    const a = activeCrowdAgents[i];
    if (!a.alive) {
      if (elapsed >= a.respawnAt) {
        a.alive = true; a.health = a.maxHealth; a.isHostile = false; a.aggroUntil = 0; a.fleeUntil = 0;
      } else {
        const hidden = (mesh, index) => writeCrowdPart(mesh, index, a, 0, 0, 0, 0, 0, 0, 0);
        hidden(crowdTorso, i); hidden(crowdHeads, i);
        hidden(crowdLegs, i * 2); hidden(crowdLegs, i * 2 + 1);
        hidden(crowdArms, i * 2); hidden(crowdArms, i * 2 + 1); hidden(crowdBags, i);
        hidden(crowdKatanaSheath, i); hidden(crowdKatanaGrip, i); hidden(crowdKatanaBlade, i);
        continue;
      }
    }

    let walk = 0;
    let crimeArmLeft = null, crimeArmRight = null;
    const dxPlayer = player.x - a.x, dzPlayer = player.z - a.z;
    const playerDistance = Math.hypot(dxPlayer, dzPlayer);
    if (a.ragdollUntil > elapsed) {
      a.x += a.ragdollVx * dt; a.z += a.ragdollVz * dt;
      a.ragdollVy -= 22 * dt; a.ragdollHeight += a.ragdollVy * dt;
      if (a.ragdollHeight < 0) { a.ragdollHeight = 0; a.ragdollVy = Math.max(0, -a.ragdollVy * 0.22); a.ragdollVx *= 0.76; a.ragdollVz *= 0.76; }
      a.ragdollVx *= Math.exp(-0.72 * dt); a.ragdollVz *= Math.exp(-0.72 * dt);
      a.yaw += a.ragdollSpin * dt; a.ragdollSpin *= Math.exp(-1.8 * dt);
      a.ragdollTilt = THREE.MathUtils.damp(a.ragdollTilt, Math.min(1.35, 0.55 + Math.abs(a.ragdollVx + a.ragdollVz) * 0.035), 5.5, dt);
      a.bob = a.ragdollHeight;
      const fallWalk = 0;
      writeCrowdPart(crowdTorso, i, a, 0, 1.27, 0, fallWalk, 1, 1, 1);
      writeCrowdPart(crowdHeads, i, a, 0, 2.08, -0.015, fallWalk, 1, 1, 1);
      writeCrowdPart(crowdLegs, i * 2, a, -0.17, 0.50, 0, fallWalk, 1, 1, 1);
      writeCrowdPart(crowdLegs, i * 2 + 1, a, 0.17, 0.50, 0, fallWalk, 1, 1, 1);
      writeCrowdPart(crowdArms, i * 2, a, -0.42, 1.37, 0, fallWalk, 1, 1, 1);
      writeCrowdPart(crowdArms, i * 2 + 1, a, 0.42, 1.37, 0, fallWalk, 1, 1, 1);
      writeCrowdPart(crowdBags, i, a, 0, a.hasBag ? 1.34 : 0, 0.27, 0, a.hasBag ? 1 : 0, a.hasBag ? 1 : 0, a.hasBag ? 1 : 0);
      const swordVisible = a.hasKatana && a.alive;
      const bladeDrawn = swordVisible && a.isHostile && elapsed < a.aggroUntil;
      writeCrowdPart(crowdKatanaSheath, i, a, 0.43, 1.02, 0.20, 0, swordVisible && !bladeDrawn ? 1 : 0, swordVisible && !bladeDrawn ? 1 : 0, swordVisible && !bladeDrawn ? 1 : 0);
      writeCrowdPart(crowdKatanaGrip, i, a, 0.43, 1.50, 0.20, 0, swordVisible ? 1 : 0, swordVisible ? 1 : 0, swordVisible ? 1 : 0);
      writeCrowdPart(crowdKatanaBlade, i, a, bladeDrawn ? 0.48 : 0.43, bladeDrawn ? 1.46 : 1.02, bladeDrawn ? 0.26 : 0.20, bladeDrawn ? -0.22 : 0, bladeDrawn ? 1 : 0, bladeDrawn ? 1 : 0, bladeDrawn ? 1 : 0);
      continue;
    } else if (a.ragdollUntil > 0) {
      a.ragdollUntil = 0; a.ragdollTilt = 0; a.ragdollHeight = 0; a.bob = 0;
      if (a.ragdollDeathPending) { a.alive = false; a.respawnAt = elapsed + 24; a.isHostile = false; a.ragdollDeathPending = false; continue; }
    }
    if (a.crimeRole && a.crimeIncident && elapsed < a.crimeIncident.resolvedAt) {
      const incident=a.crimeIncident;
      if (a.crimeRole==='mugger') {
        const victim=incident.victim;
        if (elapsed < incident.threatEndsAt) {
          a.yaw=Math.atan2((victim?.x ?? incident.x)-a.x,(victim?.z ?? incident.z)-a.z);
          a.bob=Math.abs(Math.sin(elapsed*5.4+a.phase))*0.025;
          crimeArmLeft=-0.72; crimeArmRight=0.76;
        } else {
          a.bob=Math.abs(Math.sin(elapsed*12+a.phase))*0.07;
          walk=Math.sin(elapsed*12+a.phase)*0.85;
          crimeArmLeft=0.7; crimeArmRight=-0.7;
        }
      } else {
        if (elapsed < incident.threatEndsAt) {
          a.yaw=Math.atan2((incident.mugger?.x ?? incident.x)-a.x,(incident.mugger?.z ?? incident.z)-a.z);
          a.bob=Math.abs(Math.sin(elapsed*4+a.phase))*0.02;
          crimeArmLeft=-1.12; crimeArmRight=-1.12;
        } else {
          a.bob=Math.abs(Math.sin(elapsed*9+a.phase))*0.06;
          walk=Math.sin(elapsed*10+a.phase)*0.65;
          crimeArmLeft=-0.5; crimeArmRight=0.5;
        }
      }
    } else if (a.isHostile && elapsed < a.aggroUntil && !playerDead && !drivenVehicle && playerDistance < 34) {
      const d = Math.max(0.001, playerDistance);
      a.yaw = Math.atan2(-dxPlayer, -dzPlayer);
      if (d > 1.85) {
        const step = Math.min(d - 1.55, (a.hasKatana ? 2.8 : 2.15) * dt);
        const nx = a.x + dxPlayer / d * step, nz = a.z + dzPlayer / d * step;
        if (!collides(nx, nz, 0, 0.28)) { a.x = nx; a.z = nz; }
        a.bob = Math.abs(Math.sin(elapsed * 8.5 + a.phase)) * 0.06;
        walk = Math.sin(elapsed * 10.5 + a.phase) * 0.66;
      } else {
        if (elapsed >= a.nextAttackAt) {
          a.nextAttackAt = elapsed + (a.hasKatana ? 0.92 : 1.22);
          applyCombatPlayerDamage(a.hasKatana ? 10 : 5, a.hasKatana ? 'KABUKI WARD / KATANA' : 'HOSTILE CROWD');
        }
        a.bob = Math.abs(Math.sin(elapsed * 3 + a.phase)) * 0.018;
      }
    } else if (!a.hasKatana && a.fleeUntil > elapsed && battleIncident.until > elapsed) {
      const awayX = a.x - battleIncident.x, awayZ = a.z - battleIncident.z;
      const d = Math.max(0.001, Math.hypot(awayX, awayZ));
      if (d < 25) {
        const step = 2.25 * dt;
        a.x += awayX / d * step; a.z += awayZ / d * step;
        a.yaw = Math.atan2(-awayX, -awayZ);
        walk = Math.sin(elapsed * 11 + a.phase) * 0.72;
        a.bob = Math.abs(Math.sin(elapsed * 9 + a.phase)) * 0.075;
      } else a.fleeUntil = 0;
    } else {
      walk=cityActivity.stepPedestrian(a,dt,elapsed,player);
      if (a.aggroUntil <= elapsed) a.isHostile = false;
    }

    writeCrowdPart(crowdTorso, i, a, 0, 1.27, 0, 0, 1, 1, 1);
    writeCrowdPart(crowdHeads, i, a, 0, 2.08, -0.015, 0, 1, 1, 1);
    writeCrowdPart(crowdLegs, i * 2, a, -0.17, 0.50, 0, walk, 1, 1, 1);
    writeCrowdPart(crowdLegs, i * 2 + 1, a, 0.17, 0.50, 0, -walk, 1, 1, 1);
    writeCrowdPart(crowdArms, i * 2, a, -0.42, 1.37, 0, crimeArmLeft ?? (-walk * 0.72), 1, 1, 1);
    writeCrowdPart(crowdArms, i * 2 + 1, a, 0.42, 1.37, 0, crimeArmRight ?? (walk * 0.72), 1, 1, 1);
    writeCrowdPart(crowdBags, i, a, 0, a.hasBag ? 1.34 : 0, 0.27, 0, a.hasBag ? 1 : 0, a.hasBag ? 1 : 0, a.hasBag ? 1 : 0);
    const swordVisible = a.hasKatana && a.alive;
    const bladeDrawn = swordVisible && a.isHostile && elapsed < a.aggroUntil;
    writeCrowdPart(crowdKatanaSheath, i, a, 0.43, 1.02, 0.20, 0, swordVisible && !bladeDrawn ? 1 : 0, swordVisible && !bladeDrawn ? 1 : 0, swordVisible && !bladeDrawn ? 1 : 0);
    writeCrowdPart(crowdKatanaGrip, i, a, 0.43, 1.50, 0.20, 0, swordVisible ? 1 : 0, swordVisible ? 1 : 0, swordVisible ? 1 : 0);
    writeCrowdPart(crowdKatanaBlade, i, a, bladeDrawn ? 0.48 : 0.43, bladeDrawn ? 1.46 : 1.02, bladeDrawn ? 0.26 : 0.20, bladeDrawn ? -0.22 : 0, bladeDrawn ? 1 : 0, bladeDrawn ? 1 : 0, bladeDrawn ? 1 : 0);
  }
  for (const mesh of crowdMeshes) {
    mesh.instanceMatrix.clearUpdateRanges();
    if (mesh.count) mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
    mesh.instanceMatrix.needsUpdate = true;
  }
}
// Crowd instance transforms are seeded after player/game state initialization below.

// Enterable structures use bespoke interior sets; the city remains generated outside.
const interiorRoots = new Map();
const interiorTargets = new Map();
const interiorCollisionBoxes = new Map();
function makeInteriorConsole(parent, x, z, color = 0x54f8ee, w = 3.2) {
  const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.65, metalness: 0.25, roughness: 0.32 });
  addBox(parent, w, 1.5, 1.35, mat(0x111d2b, 0.32, 0.62), x, 0.75, z, true);
  const screen = addBox(parent, w * 0.9, 1.25, 0.12, glow, x, 2.25, z - 0.68, false, false);
  screen.material = new THREE.MeshBasicMaterial({ color: 0x123c48, transparent: true, opacity: 0.94 });
  addBox(parent, w * 0.78, 0.08, 0.1, glow, x, 1.65, z - 0.77, false, false);
  return new THREE.Vector3(x, 1.7, z - 2.5);
}
function makeInterior(type) {
  if (interiorRoots.has(type)) return;
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const targets = [];
  const colors = { federal: 0xe8d6a8, corporate: 0x54f8ee, shop: 0xff5fa6, transit: 0xffc46d, lab: 0x7dffa8, apartment: 0xb29aff, clinic: 0xff83b0 };
  const glowColor = colors[type] || 0x54f8ee;
  const glow = new THREE.MeshStandardMaterial({ color: glowColor, emissive: glowColor, emissiveIntensity: 1.8, roughness: 0.3 });
  const floor = type === 'shop' ? mat(0x211727, 0.72, 0.18) : mat(0x111a27, 0.7, 0.35);
  addBox(root, 42, 0.5, 42, floor, 0, -0.3, 0, false);
  addBox(root, 42, 9, 0.7, mat(0x111c2a, 0.7, 0.42), 0, 4.5, -21, true);
  addBox(root, 0.7, 9, 42, mat(0x111c2a, 0.7, 0.42), -21, 4.5, 0, true);
  addBox(root, 0.7, 9, 42, mat(0x111c2a, 0.7, 0.42), 21, 4.5, 0, true);
  addBox(root, 17, 9, 0.7, mat(0x111c2a, 0.7, 0.42), -12.5, 4.5, 21, true);
  addBox(root, 17, 9, 0.7, mat(0x111c2a, 0.7, 0.42), 12.5, 4.5, 21, true);
  addBox(root, 8, 2.8, 0.7, mat(0x111c2a, 0.7, 0.42), 0, 7.6, 21, true);
  addBox(root, 42, 0.25, 42, mat(0x172333, 0.52, 0.58), 0, 9.0, 0, false);
  for (let i = -2; i <= 2; i++) {
    addBox(root, 0.16, 0.12, 34, glow, i * 8, 8.72, 0, false, false);
  }
  addBillboard(root, 16, 4.5, 0, 6.4, -20.55, 0, ({ federal: 'CIVIC RESERVE / PRIVATE GOVERNANCE', corporate: 'NEXUS / PRIVATE NETWORK', shop: 'KITSUNE / OPEN ALL NIGHT', transit: 'THE SPINDLE / SKY TRANSIT', lab: 'HELIOS / COMPUTATIONAL BIOLOGY', apartment: 'STACK 09 / RESIDENTIAL', clinic: 'SYN//TH / AUGMENTATION CLINIC' })[type], 'VEILRUN / NIGHT DISPATCH', type === 'shop' ? '#ff5fa6' : type === 'lab' ? '#7dffa8' : type === 'federal' ? '#e8d6a8' : '#54f8ee');

  // Structural furnishing shared by the six bespoke spaces.
  if (type === 'lab') {
    for (const x of [-12, -5, 5, 12]) {
      const tank = addCylinder(root, 1.45, 1.45, 5.4, new THREE.MeshPhysicalMaterial({ color: 0x315969, roughness: 0.12, metalness: 0.22, transmission: 0.25, transparent: true, opacity: 0.78 }), x, 2.8, -4, 16);
      tank.material.emissive = new THREE.Color(0x0b4035);
      addCylinder(root, 1.18, 1.18, 0.3, glow, x, 0.18, -4, 16);
      addCylinder(root, 1.18, 1.18, 0.3, glow, x, 5.45, -4, 16);
      addBox(root, 0.12, 6.2, 0.12, trimMat, x + 1.8, 2.9, -4, false);
    }
    addBox(root, 15, 0.45, 4, mat(0x182b35, 0.35, 0.65), 0, 0.35, 7, true);
    const terminal = makeInteriorConsole(root, 0, 3, 0x7dffa8, 4.5);
    targets.push({ kind: 'lab-terminal', label: 'ACCESS RESEARCH SERVER', position: terminal });
    addBillboard(root, 12, 3.2, 0, 5, 12, 0, 'AUTHORIZED PERSONNEL ONLY', 'HELIOS RESEARCH / LEVEL 04', '#7dffa8');
  } else if (type === 'shop') {
    for (const x of [-14, -7, 7, 14]) {
      addBox(root, 3.8, 5.4, 2.1, mat(0x211c2e, 0.4, 0.5), x, 2.7, -8, true);
      for (let y = 1.0; y < 5.1; y += 1.25) addBox(root, 3.3, 0.1, 1.9, glow, x, y, -6.9, false, false);
    }
    addBox(root, 15, 1.2, 3.6, mat(0x271d2c, 0.36, 0.52), 0, 0.65, 4, true);
    makeInteriorConsole(root, 0, 2, 0xff5fa6, 3.2);
    const vendor = makeHuman('Aya', 0x422139, 0xff70bb, 0.96);
    vendor.position.set(-5, 0, 1);
    root.add(vendor);
    targets.push({ kind: 'vendor', label: 'TALK TO AYA', position: new THREE.Vector3(-5, 1, 3) });
    targets.push({ kind: 'shop-terminal', label: 'BROWSE NIGHT MARKET STOCK', position: new THREE.Vector3(0, 1.5, 0) });
    const dispatchBoard = makeInteriorConsole(root, -12, 4, 0xffbd6e, 3.8);
    targets.push({ kind: 'courier-board', label: 'OPEN COURIER GUILD DISPATCH', position: dispatchBoard });
    const parcelCrate = new THREE.Group();
    parcelCrate.position.set(10, 0, 8);
    root.add(parcelCrate);
    addBox(parcelCrate, 2.1, 1.6, 2.1, mat(0x8b6745, 0.82, 0.04), 0, 0.85, 0, true);
    addBox(parcelCrate, 2.2, 0.12, 2.2, amberGlow, 0, 1.7, 0, false, false);
    addBox(parcelCrate, 0.15, 1.65, 2.22, mat(0x2a3940, 0.44, 0.65), 0, 0.85, 0, false);
    targets.push({ kind: 'courier-pickup', label: 'COLLECT DISPATCH PARCEL', position: new THREE.Vector3(10, 1, 5.5) });
    addBillboard(root, 10, 2.8, -12, 6.1, 1.2, 0, 'COURIER GUILD', 'CITYWIDE DISPATCH / RIDER NETWORK', '#ffbd6e');
  } else if (type === 'apartment') {
    addBox(root, 10, 0.65, 6, mat(0x382b42, 0.75, 0.06), -9, 0.4, -7, true);
    addBox(root, 9.5, 0.28, 5.5, mat(0x9c8bb1, 0.95, 0.0), -9, 0.85, -7, false);
    addBox(root, 4, 0.55, 2.6, mat(0x211e33, 0.42, 0.34), 9, 0.35, -9, true);
    addBox(root, 7, 0.5, 3.4, mat(0x222b3d, 0.6, 0.28), 8, 0.32, 6, true);
    addBillboard(root, 11, 3.8, 0, 5.8, -20.55, 0, 'HOME IS A CONNECTION', 'STACK 09 / UNIT 0412', '#b29aff');
    targets.push({ kind: 'rest', label: 'REST UNTIL MORNING', position: new THREE.Vector3(-9, 1, -3) });
    targets.push({ kind: 'apartment-terminal', label: 'CHECK PERSONAL MESSAGES', position: new THREE.Vector3(8, 1.5, 4) });
  } else if (type === 'transit') {
    addBox(root, 12, 0.3, 12, mat(0x1a2735, 0.35, 0.8), 0, 0.1, -2, false);
    addBox(root, 8, 0.12, 8, glow, 0, 0.32, -2, false, false);
    addBox(root, 6, 7, 0.5, darkGlassMat, 0, 3.5, -11, false);
    addBillboard(root, 10, 3.2, 0, 6, -10.7, 0, 'VERTICAL TRANSIT', 'ROOF ACCESS / AUTHORIZED', '#ffc46d');
    targets.push({ kind: 'elevator', label: 'TAKE ELEVATOR TO ROOFTOP', position: new THREE.Vector3(0, 1.2, -1) });
    targets.push({ kind: 'transit-terminal', label: 'CHECK TRANSIT NETWORK', position: new THREE.Vector3(-12, 1.3, 8) });
  } else if (type === 'federal') {
    addBox(root, 25, 0.5, 18, mat(0x7e8e8d, 0.22, 0.72), 0, 0.3, -4, true);
    addBox(root, 14, 0.28, 9, mat(0xd0c4a5, 0.32, 0.42), 0, 0.72, -5, false);
    addBox(root, 16, 7.5, 0.55, darkGlassMat, 0, 4, -13, false);
    addBillboard(root, 13, 3.4, 0, 7.6, -12.6, 0, 'CIVIC RESERVE', 'PRIVATE GOVERNANCE / FEDERAL DISTRICT', '#e8d6a8');
    const registry = makeInteriorConsole(root, -7, 1, 0xe8d6a8, 4.2);
    targets.push({ kind: 'federal-registry', label: 'ACCESS CIVIC REGISTRY', position: registry });
    targets.push({ kind: 'elevator', label: 'TAKE PRIVATE LIFT TO THE SKY DECK', position: new THREE.Vector3(13, 1.2, 5) });
  } else if (type === 'corporate') {
    addBox(root, 18, 0.45, 10, mat(0x172c3a, 0.3, 0.72), 0, 0.3, -5, true);
    const terminal = makeInteriorConsole(root, 0, -7, 0x54f8ee, 5.3);
    targets.push({ kind: 'corporate-terminal', label: 'ACCESS NEXUS PUBLIC TERMINAL', position: terminal });
    addBox(root, 8, 7, 0.5, darkGlassMat, 13, 3.5, 2, false);
    targets.push({ kind: 'elevator', label: 'TAKE EXECUTIVE LIFT TO ROOFTOP', position: new THREE.Vector3(13, 1.2, 5) });
  } else if (type === 'clinic') {
    for (const x of [-12, -4, 4, 12]) {
      addBox(root, 5, 1.4, 8, mat(0x1a2d3a, 0.35, 0.58), x, 1.0, -5, true);
      addBox(root, 4.6, 0.18, 7.5, glow, x, 1.8, -5, false, false);
      addBox(root, 0.16, 3.5, 0.16, glow, x, 3.3, -5, false, false);
    }
    const terminal = makeInteriorConsole(root, 0, 7, 0xff83b0, 4.5);
    targets.push({ kind: 'clinic-terminal', label: 'ACCESS PATIENT INTAKE', position: terminal });
    targets.push({ kind: 'clinic-vendor', label: 'SPEAK WITH THE NIGHT MEDIC', position: new THREE.Vector3(10, 1, 4) });
  }

  // Physical staircase with a walkable upper landing, plus a service lift in core spaces.
  for (let i = 0; i < 10; i++) {
    addBox(root, 4.2, 0.38, 1.5, mat(0x263747, 0.55, 0.55), 15, 0.25 + i * 0.54, 9 - i * 1.25, true);
  }
  addBox(root, 8, 0.45, 12, mat(0x192a39, 0.5, 0.56), 13, 6.0, -6, true);
  addBox(root, 0.16, 2.8, 12, glow, 9, 7.55, -6, false, false);
  targets.push({ kind: 'stairs', label: 'CLIMB SERVICE STAIRS', position: new THREE.Vector3(15, 1, 8) });
  targets.push({ kind: 'stairs-down', label: 'DESCEND TO MAIN FLOOR', position: new THREE.Vector3(13, 8, -4) });
  targets.push({ kind: 'exit', label: 'EXIT TO STREET', position: new THREE.Vector3(0, 1, 17) });
  root.updateMatrixWorld(true);
  const proxies = [];
  root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.userData.collisionSolid) return;
    const b = new THREE.Box3().setFromObject(mesh);
    proxies.push({minX:b.min.x,maxX:b.max.x,minY:b.min.y,maxY:b.max.y,minZ:b.min.z,maxZ:b.max.z});
  });
  interiorCollisionBoxes.set(type, proxies);
  interiorRoots.set(type, root);
  interiorTargets.set(type, targets);
}
// A custom central-business-district landmark fills the central plaza with a true megastructure.
const octantEntry = { x: 0, z: 0, w: 24, d: 24, h: 187, frontX: 0, frontZ: -19.5, type: 'corporate', name: 'OCTANT EXCHANGE' };
const octant = new THREE.Group();
octant.position.set(0, 0, 0);
getChunkRoot(0, 0).add(octant);
addBox(octant, 26, 22, 26, mat(0x111b2a, 0.36, 0.72), 0, 11, 0, true);
addBox(octant, 24, 112, 24, mat(0x1a2b3b, 0.22, 0.8), 0, 78, 0, true);
addBox(octant, 20, 32, 20, darkGlassMat, 0, 150, 0, true);
addBox(octant, 21, 0.65, 21, cyanGlow, 0, 166.5, 0, false, false);
addBox(octant, 16, 20, 16, mat(0x0b1625, 0.18, 0.82), 0, 177, 0, true);
for (let floor = 0; floor < 24; floor++) {
  const yy = 29 + floor * 4.45;
  if (yy > 142) break;
  addBox(octant, 43.5, 0.16, 43.5, floor % 3 === 0 ? cyanGlow : trimMat, 0, yy, 0, false, false);
}
for (const sx of [-1, 1]) {
  addBox(octant, 0.32, 125, 0.32, pinkGlow, sx * 11.8, 83, -11.8, false, false);
  addBox(octant, 0.32, 125, 0.32, cyanGlow, sx * 11.8, 83, 11.8, false, false);
}
addBillboard(octant, 25, 7, 0, 35, -12.2, Math.PI, 'OCTANT EXCHANGE', 'CENTRAL BUSINESS DISTRICT / PUBLIC ACCESS', '#64f7f0');

// Landmark-scale, four-sided LED television wrapping the Octant Exchange.
// It behaves like a continuous city media network: campaigns rotate all day,
// while live tickers and scan sweeps keep the display moving between campaigns.
const cityMegaScreenAds = [
  { brand: 'AURELIA PRIVATE BANK  /  FEDERAL DISTRICT', title: 'WEALTH WITHOUT GRAVITY.', subtitle: 'PRIVATE SKYWAYS  ·  PRIVATE FUTURES', ticker: 'AURELIA / YOUR WORLD, ABOVE THE WORLD / MEMBERSHIP BY INVITATION', accent: '#e9d6a2', deep: '#28251d', theme: 'luxury' },
  { brand: 'KITSUNE AFTERHOURS  /  KABUKI + NIGHT MARKET', title: 'THE NIGHT IS YOURS.', subtitle: 'LIVE MUSIC  ·  FOOD  ·  NO CURFEW', ticker: 'KITSUNE MARKET / OPEN UNTIL SUNRISE / CASH AND CREDIT ACCEPTED', accent: '#ff5b9f', deep: '#30102c', theme: 'nightlife' },
  { brand: 'NEXUS MEMORY SYSTEMS  /  CENTRAL GRID', title: 'KEEP EVERY VERSION.', subtitle: 'MEMORY STORAGE  ·  IDENTITY CLOUD  ·  NEURAL SYNC', ticker: 'NEXUS CLOUD / ENCRYPTED MEMORY BACKUP / NEW SUBSCRIBER TRIALS', accent: '#56eeff', deep: '#092c42', theme: 'data' },
  { brand: 'SYN//TH BIOLOGICS  /  GLASS QUARTER', title: 'UPGRADE YOUR TOMORROW.', subtitle: 'REGENERATIVE AUGMENTATION  ·  LICENSED CLINICS', ticker: 'SYN//TH / BODY SYSTEMS FOR A LONGER WORKING LIFE / BOOK TODAY', accent: '#77f2bc', deep: '#0b3029', theme: 'biotech' },
  { brand: 'KATANA HOUSE  /  KABUKI WARD', title: 'PRECISION IS A TRADITION.', subtitle: 'MONOFILAMENT EDGE  ·  CORPORATE CARRY LICENSES', ticker: 'KATANA HOUSE / NEURAL KENDO LEAGUE FINALS / KABUKI WARD', accent: '#ff8064', deep: '#35151a', theme: 'japan' },
  { brand: 'CITYWIRE  /  PUBLIC INFORMATION NETWORK', title: 'THE CITY IS WATCHING.', subtitle: 'LIVE INCIDENTS  ·  TRANSIT  ·  CIVIC ALERTS', ticker: 'CITYWIRE LIVE / LOWER GRID INCIDENT UPDATE / FEDERAL GATE 4 CLOSED', accent: '#ffc66e', deep: '#2c2112', theme: 'news' },
  { brand: 'METRO-LOOP  /  CENTRAL TRANSIT AUTHORITY', title: 'SKIP THE STREET.', subtitle: 'EXPRESS SKYRAIL  ·  90-SECOND HEADWAYS', ticker: 'METRO-LOOP / CENTRAL INTERCHANGE OPEN / EXPECT DELAYS IN LOWER GRID', accent: '#68fff0', deep: '#082b30', theme: 'mobility' },
  { brand: 'HELIOS RESEARCH  /  BIOTECH CORRIDOR', title: 'LIVE LONGER. WORK BETTER.', subtitle: 'CELLULAR REPAIR  ·  PERFORMANCE MEDICINE', ticker: 'HELIOS / PRIVATE TRIAL ENROLLMENT / EMPLOYER SPONSORED PLANS AVAILABLE', accent: '#a9f28b', deep: '#19331e', theme: 'biotech' },
  { brand: 'VOID RADIO  /  OLD SIGNAL', title: 'HEAR WHAT THEY HIDE.', subtitle: 'PIRATE SIGNAL 99.7  ·  LIVE FROM BELOW', ticker: 'VOID RADIO / UNLICENSED TRANSMISSION / NO ARCHIVE / NO SPONSORS', accent: '#df83ff', deep: '#271536', theme: 'music' }
];
let cityMegaScreen = null;
function drawCityMegaScreen(display, elapsed) {
  const { ctx, canvas, texture } = display;
  const w = canvas.width, h = canvas.height;
  const campaignSlot = Math.floor(elapsed / 7.5);
  const adIndex = campaignSlot % cityMegaScreenAds.length;
  const ad = cityMegaScreenAds[adIndex];
  const phase = (elapsed % 7.5) / 7.5;
  const campaignChanged = display.lastCampaignIndex !== adIndex;
  display.lastCampaignIndex = adIndex;
  const pulse = 0.72 + 0.28 * Math.sin(elapsed * 2.4);
  const accent = ad.accent;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#050911');
  bg.addColorStop(0.56, ad.deep);
  bg.addColorStop(1, '#080b14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Broad diagonal light bands give the screen the visual mass of a giant TV wall.
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(540, 0); ctx.lineTo(170, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(w, h); ctx.lineTo(w - 500, h); ctx.closePath(); ctx.fill();
  ctx.restore();

  const glow = ctx.createRadialGradient(w * 0.77, h * 0.48, 12, w * 0.77, h * 0.48, 490);
  glow.addColorStop(0, `${accent}38`); glow.addColorStop(1, `${accent}00`);
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);

  // Fine raster rows and a thin perimeter frame evoke a high-brightness LED wall.
  ctx.fillStyle = 'rgba(255,255,255,.035)';
  for (let y = 8; y < h; y += 8) ctx.fillRect(0, y, w, 1);
  ctx.strokeStyle = `${accent}bb`; ctx.lineWidth = 5; ctx.strokeRect(16, 16, w - 32, h - 32);
  ctx.fillStyle = accent; ctx.fillRect(0, 0, 18, h);
  ctx.fillRect(18, h - 86, w - 18, 86);

  // Network masthead.
  ctx.fillStyle = '#f4fbff'; ctx.font = '700 34px Orbitron, sans-serif';
  ctx.fillText('NEON ONE', 62, 70);
  ctx.fillStyle = accent; ctx.font = '600 22px Orbitron, sans-serif';
  ctx.fillText('CITYWIDE DIGITAL  /  CENTRAL MEDIA EXCHANGE', 282, 68, 850);
  ctx.textAlign = 'right'; ctx.fillStyle = '#f4fbff'; ctx.font = '700 20px Orbitron, sans-serif';
  ctx.fillText('● LIVE 24 / 7', w - 58, 68);
  ctx.textAlign = 'left';

  // Advertisement headline and descriptive copy.
  ctx.fillStyle = accent; ctx.font = '700 25px Rajdhani, sans-serif';
  ctx.fillText(ad.brand, 72, 180, 1050);
  ctx.fillStyle = '#f7fbff'; ctx.shadowColor = accent; ctx.shadowBlur = 32;
  ctx.font = '900 112px Rajdhani, sans-serif';
  const titleSize = ad.title.length > 23 ? 88 : ad.title.length > 18 ? 100 : 112;
  ctx.font = `900 ${titleSize}px Rajdhani, sans-serif`;
  ctx.fillText(ad.title, 65, 330, 1030);
  ctx.shadowBlur = 0;
  ctx.fillStyle = accent; ctx.font = '700 34px Rajdhani, sans-serif';
  ctx.fillText(ad.subtitle, 72, 392, 1000);

  // District/product motif occupies the right-hand third of the screen.
  ctx.save(); ctx.translate(w - 300, 390); ctx.strokeStyle = accent; ctx.fillStyle = `${accent}20`; ctx.lineWidth = 12;
  if (ad.theme === 'luxury') {
    ctx.rotate(Math.PI / 4); ctx.fillRect(-138, -138, 276, 276); ctx.strokeRect(-138, -138, 276, 276);
    ctx.rotate(-Math.PI / 4); ctx.beginPath(); ctx.arc(0, 0, 184, 0, Math.PI * 2); ctx.stroke();
  } else if (ad.theme === 'japan') {
    ctx.beginPath(); ctx.arc(0, 0, 172, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 128, 0, Math.PI * 2); ctx.stroke();
    ctx.font = '700 190px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = accent; ctx.fillText('刀', 0, 0);
  } else if (ad.theme === 'news') {
    ctx.beginPath(); ctx.arc(0, 0, 160, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(-135, -105 + i * 35); ctx.lineTo(135, -105 + i * 35); ctx.stroke(); }
    ctx.font = '700 140px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = accent; ctx.fillText('LIVE', 0, 0);
  } else if (ad.theme === 'data' || ad.theme === 'biotech') {
    for (let r = 48; r <= 180; r += 44) { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); }
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + elapsed * 0.13; ctx.beginPath(); ctx.arc(Math.cos(a) * 180, Math.sin(a) * 180, 10, 0, Math.PI * 2); ctx.fill(); }
  } else if (ad.theme === 'mobility') {
    ctx.beginPath(); ctx.moveTo(-190, 80); ctx.lineTo(-65, -95); ctx.lineTo(100, -95); ctx.lineTo(195, 80); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-170, 118); ctx.lineTo(170, 118); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -95, 44, Math.PI, 0); ctx.stroke();
  } else if (ad.theme === 'food' || ad.theme === 'nightlife' || ad.theme === 'music') {
    ctx.beginPath(); ctx.arc(0, 0, 150, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 108, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + elapsed * 0.16; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 108, Math.sin(a) * 108); ctx.lineTo(Math.cos(a) * 155, Math.sin(a) * 155); ctx.stroke(); }
  }
  ctx.restore();

  // Animated ad marker and lower ticker.
  const markerX = 72 + phase * 360;
  ctx.fillStyle = `${accent}55`; ctx.fillRect(markerX, 438, 180, 4);
  ctx.fillStyle = '#061018'; ctx.fillRect(18, h - 83, w - 18, 4);
  ctx.fillStyle = '#f5fbff'; ctx.font = '700 23px Orbitron, sans-serif';
  ctx.fillText('CITY FEED', 58, h - 36);
  ctx.fillStyle = accent; ctx.font = '600 25px Rajdhani, sans-serif';
  const tickerUnit = `${ad.ticker}     ◆     `;
  const tickerWidth = Math.max(1, ctx.measureText(tickerUnit).width);
  const tickerX = 260 - ((elapsed * 150) % tickerWidth);
  const tickerRun = tickerUnit.repeat(5);
  ctx.save(); ctx.beginPath(); ctx.rect(250, h - 75, w - 280, 65); ctx.clip(); ctx.fillText(tickerRun, tickerX, h - 36); ctx.restore();

  // Horizontal scan beam, campaign-change static burst and intermittent signal tearing.
  const beamY = 88 + ((elapsed * 96) % (h - 190));
  ctx.fillStyle = `${accent}20`; ctx.fillRect(18, beamY, w - 36, 5);
  const glitchSignal = Math.sin(elapsed * 8.5 + 0.7);
  if (campaignChanged || glitchSignal > 0.965) {
    const burstY = 100 + (Math.floor(elapsed * 31) % 420);
    ctx.fillStyle = `${accent}66`; ctx.fillRect(18, burstY, w - 36, campaignChanged ? 17 : 8);
    ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(18, burstY + 3, w - 36, 2);
    if (campaignChanged) { ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(18, burstY + 20, w - 36, 22); }
  }
  ctx.fillStyle = accent; ctx.globalAlpha = pulse; ctx.fillRect(w - 28, 18, 10, h - 36); ctx.globalAlpha = 1;
  texture.needsUpdate = true;
}
function addCityMegaScreen(parent) {
  const root = new THREE.Group();
  root.position.set(0, 0, 0);
  parent.add(root);
  const width = 72, height = 38, centerY = 112;
  const housingMat = mat(0x111b26, 0.38, 0.82);
  const trussMat = mat(0x2b3c47, 0.5, 0.72);
  const accentBar = new THREE.MeshBasicMaterial({ color: 0x63f7f0, toneMapped: false });
  const lowerBar = new THREE.MeshBasicMaterial({ color: 0xff65a9, toneMapped: false });
  const canvas = document.createElement('canvas'); canvas.width = 1536; canvas.height = 768;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  const screenMat = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, toneMapped: false });
  const panels = [];
  const faces = [
    { pos: [0, centerY, -13.35], yaw: Math.PI },
    { pos: [0, centerY, 13.35], yaw: 0 },
    { pos: [13.35, centerY, 0], yaw: Math.PI / 2 },
    { pos: [-13.35, centerY, 0], yaw: -Math.PI / 2 }
  ];
  for (let i = 0; i < faces.length; i++) {
    const face = faces[i];
    const panel = new THREE.Group();
    panel.position.set(...face.pos); panel.rotation.y = face.yaw; root.add(panel);
    addBox(panel, width + 2.2, height + 2.2, 1.35, housingMat, 0, 0, 0, false, false);
    // Four high-brightness rails make the perimeter read at a distance.
    addBox(panel, width + 1.0, 0.42, 0.18, accentBar, 0, height / 2 + 0.58, 0.78, false, false);
    addBox(panel, width + 1.0, 0.34, 0.18, lowerBar, 0, -height / 2 - 0.55, 0.78, false, false);
    addBox(panel, 0.36, height - 0.2, 0.18, trussMat, -width / 2 - 0.52, 0, 0.78, false, false);
    addBox(panel, 0.36, height - 0.2, 0.18, trussMat, width / 2 + 0.52, 0, 0.78, false, false);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(width, height), screenMat);
    screen.position.set(0, 0, 0.69); panel.add(screen);
    screen.renderOrder = 2;
    // A compact back truss and brackets visually tie the oversized display to the tower.
    addBox(panel, width * 0.72, 2.2, 2.0, trussMat, 0, -height / 2 - 1.7, -1.35, false, false);
    addBox(panel, 2.0, 6.0, 2.0, trussMat, -width * 0.34, -height / 2 - 4.5, -1.35, false, false);
    addBox(panel, 2.0, 6.0, 2.0, trussMat, width * 0.34, -height / 2 - 4.5, -1.35, false, false);
    panels.push(panel);
  }
  // A slim luminous crown above the media ring makes it legible in the skyline.
  addBox(root, 28, 1.1, 28, accentBar, 0, centerY + height / 2 + 2.1, 0, false, false);
  cityMegaScreen = { ctx, canvas, texture, screenMaterial: screenMat, panels, lastUpdate: -10, lastCampaignIndex: -1, flickerPhase: rand(0, 40), width, height };
  drawCityMegaScreen(cityMegaScreen, 0);
  return root;
}
addCityMegaScreen(octant);

// A monumental suspended CITYWIRE broadcast bridges the two towers at the
// entrance to Neon Mile. Both faces show the same live presenter/news feed.
let cityNewsBridge = null;
function drawCityNewsPresenter(ctx, canvas, elapsed, story) {
  const w = canvas.width, h = canvas.height;
  const pulse = 0.5 + 0.5 * Math.sin(elapsed * 7.2);
  const blink = Math.sin(elapsed * 1.63 + 0.7) > 0.982;
  const mouthOpen = 5 + 15 * (0.5 + 0.5 * Math.sin(elapsed * 13.5));
  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#050912'); bg.addColorStop(.48, '#111b2b'); bg.addColorStop(1, '#220c25');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  // Studio grid and vertical light columns.
  ctx.save(); ctx.globalAlpha = .15; ctx.strokeStyle = '#63efff'; ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  ctx.restore();
  const leftGlow = ctx.createRadialGradient(180, 260, 5, 180, 260, 500);
  leftGlow.addColorStop(0, 'rgba(37,211,225,.18)'); leftGlow.addColorStop(1, 'rgba(37,211,225,0)');
  ctx.fillStyle = leftGlow; ctx.fillRect(0, 0, w, h);
  const presenterGlow = ctx.createRadialGradient(860, 280, 10, 860, 280, 360);
  presenterGlow.addColorStop(0, 'rgba(255,63,158,.20)'); presenterGlow.addColorStop(1, 'rgba(255,63,158,0)');
  ctx.fillStyle = presenterGlow; ctx.fillRect(520, 0, 500, h);
  // Left-side news desk and headline package.
  ctx.fillStyle = '#09121d'; ctx.fillRect(28, 28, 565, 455);
  ctx.strokeStyle = '#58f2ed'; ctx.lineWidth = 3; ctx.strokeRect(28, 28, 565, 455);
  ctx.fillStyle = '#58f2ed'; ctx.font = '700 24px Orbitron, sans-serif'; ctx.fillText('CITYWIRE  /  NIGHT DESK', 54, 72);
  ctx.fillStyle = '#ff557f'; ctx.fillRect(54, 94, 138, 30);
  ctx.fillStyle = '#fff'; ctx.font = '700 18px Orbitron, sans-serif'; ctx.fillText('● LIVE', 66, 116);
  ctx.fillStyle = '#9fb2bf'; ctx.font = '600 18px Rajdhani, sans-serif';
  ctx.fillText(`${story.district}  /  ${story.category}  /  CITY REPORT`, 54, 163, 510);
  ctx.fillStyle = '#f5fbff'; ctx.shadowColor = '#62f4ff'; ctx.shadowBlur = 15;
  ctx.font = '900 42px Rajdhani, sans-serif';
  const headlineWords = story.headline.split(' '); let lines = [], line = '';
  for (const word of headlineWords) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > 500 && line) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((lineText, i) => ctx.fillText(lineText, 54, 230 + i * 52, 510));
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#8ba4b1'; ctx.font = '600 17px Rajdhani, sans-serif';
  let weatherLabel = 'RAIN'; try { weatherLabel = gameWeather || 'RAIN'; } catch (_) { /* initial screen draw occurs before weather state initialization */ }
  ctx.fillText(`WEATHER / ${weatherLabel}   ·   TRANSIT / LIVE   ·   PUBLIC FEED`, 54, 428, 510);
  // Presenter silhouette: tailored broadcast jacket, luminous collar and neck.
  ctx.save();
  ctx.fillStyle = '#111b2a'; ctx.strokeStyle = '#4de8ed'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(635, 510); ctx.quadraticCurveTo(640, 430, 700, 394); ctx.lineTo(770, 365); ctx.lineTo(895, 365); ctx.lineTo(965, 402); ctx.quadraticCurveTo(1002, 450, 1010, 510); ctx.lineTo(1010, 565); ctx.lineTo(635, 565); ctx.closePath(); ctx.fill(); ctx.stroke();
  // Lapels and fine illuminated piping.
  ctx.fillStyle = '#263446'; ctx.beginPath(); ctx.moveTo(748, 370); ctx.lineTo(810, 480); ctx.lineTo(852, 403); ctx.lineTo(886, 370); ctx.lineTo(834, 520); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ff63b7'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(748, 375); ctx.lineTo(806, 482); ctx.lineTo(845, 408); ctx.stroke();
  ctx.fillStyle = '#62f4ff'; ctx.fillRect(835, 466, 10, 94);
  // Neck and face.
  const neck = ctx.createLinearGradient(800, 300, 850, 405); neck.addColorStop(0, '#b77e84'); neck.addColorStop(1, '#583f59');
  ctx.fillStyle = neck; ctx.fillRect(786, 330, 70, 75);
  const face = ctx.createLinearGradient(735, 130, 875, 380); face.addColorStop(0, '#edc2a7'); face.addColorStop(.52, '#b77f80'); face.addColorStop(1, '#68435e');
  ctx.fillStyle = face; ctx.beginPath(); ctx.ellipse(818, 259, 105, 142, -.035, 0, Math.PI * 2); ctx.fill();
  // Cyberpunk asymmetrical hair and temple plating.
  const hair = ctx.createLinearGradient(710, 100, 915, 300); hair.addColorStop(0, '#ff4f9a'); hair.addColorStop(.42, '#7f4cff'); hair.addColorStop(1, '#20d7df');
  ctx.fillStyle = hair; ctx.beginPath(); ctx.moveTo(714, 245); ctx.quadraticCurveTo(686, 104, 812, 91); ctx.quadraticCurveTo(925, 77, 929, 214); ctx.lineTo(888, 178); ctx.lineTo(870, 119); ctx.lineTo(818, 166); ctx.lineTo(770, 135); ctx.lineTo(750, 210); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1d2639'; ctx.beginPath(); ctx.moveTo(717, 220); ctx.quadraticCurveTo(685, 280, 735, 340); ctx.lineTo(752, 244); ctx.closePath(); ctx.fill();
  // Eyes and a luminous augmented left eye.
  ctx.fillStyle = '#382c3a'; ctx.beginPath(); ctx.ellipse(779, 256, 19, blink ? 2 : 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(858, 256, 18, blink ? 2 : 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#67ffff'; ctx.shadowColor = '#48ffff'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(779, 256, 7, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  // Transparent cybernetic visor over one brow/eye.
  ctx.strokeStyle = 'rgba(102,246,255,.92)'; ctx.lineWidth = 4; ctx.fillStyle = 'rgba(40,190,218,.18)';
  ctx.beginPath(); ctx.moveTo(745, 232); ctx.lineTo(797, 222); ctx.lineTo(808, 269); ctx.lineTo(751, 279); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#ff75b6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(747, 286); ctx.lineTo(789, 280); ctx.stroke();
  // Nose, mouth with a live speaking cycle, and ear implant.
  ctx.strokeStyle = 'rgba(71,43,53,.72)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(818, 262); ctx.lineTo(808, 300); ctx.lineTo(824, 304); ctx.stroke();
  ctx.fillStyle = '#54283e'; ctx.beginPath(); ctx.ellipse(824, 337, 25, mouthOpen, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ff9bbd'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(824, 334, 28, mouthOpen + 2, 0, Math.PI, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#46f4ef'; ctx.beginPath(); ctx.arc(919, 274, 18, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#152a3c'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(919, 274, 11, 0, Math.PI * 2); ctx.stroke();
  // Animated hand gesture beside the presenter.
  const gesture = Math.sin(elapsed * 2.1) * 12;
  ctx.strokeStyle = '#c28c92'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(950, 445); ctx.quadraticCurveTo(984, 405 + gesture, 970, 365 + gesture); ctx.stroke();
  ctx.fillStyle = '#d7a0a0'; ctx.beginPath(); ctx.arc(970, 354 + gesture, 17, 0, Math.PI * 2); ctx.fill();
  // Floating host ID and audio waveform.
  ctx.fillStyle = 'rgba(5,13,23,.86)'; ctx.fillRect(635, 520, 374, 42);
  ctx.fillStyle = '#62f4ff'; ctx.font = '700 18px Orbitron, sans-serif'; ctx.fillText('MIRA VEX  /  NIGHT ANCHOR', 652, 548);
  ctx.strokeStyle = '#ff65b6'; ctx.lineWidth = 3; ctx.beginPath();
  for (let i = 0; i < 38; i++) { const x = 624 + i * 10; const amp = 4 + Math.abs(Math.sin(elapsed * 11 + i * .42)) * 18; ctx.moveTo(x, 596 - amp); ctx.lineTo(x, 596 + amp); }
  ctx.stroke();
  ctx.restore();
  // Bottom breaking-news ticker.
  ctx.fillStyle = '#ed315a'; ctx.fillRect(0, h - 70, 230, 70);
  ctx.fillStyle = '#fff'; ctx.font = '800 24px Orbitron, sans-serif'; ctx.fillText(story.live ? 'BREAKING / LIVE' : 'PUBLIC SERVICE', 20, h - 27);
  ctx.fillStyle = '#07121d'; ctx.fillRect(230, h - 70, w - 230, 70);
  ctx.fillStyle = '#e9f7fb'; ctx.font = '700 22px Rajdhani, sans-serif';
  const ticker = `${story.ticker}     /     CITYWIRE PUBLIC FEED     /     ${story.category}     /     ${story.district}`;
  const tickerWidth = ctx.measureText(ticker).width;
  const scroll = (elapsed * 95) % Math.max(1, tickerWidth + w - 230);
  ctx.save(); ctx.beginPath(); ctx.rect(245, h - 62, w - 260, 56); ctx.clip();
  ctx.fillText(ticker, 245 - scroll, h - 27); ctx.fillText(ticker, 245 - scroll + tickerWidth + 90, h - 27); ctx.restore();
  // LED raster and periodic broadcast glitch.
  ctx.fillStyle = 'rgba(255,255,255,.055)';
  for (let y = 5; y < h; y += 6) ctx.fillRect(0, y, w, 1);
  if (Math.sin(elapsed * 9.2) > .989) { ctx.fillStyle = 'rgba(255,60,125,.24)'; ctx.fillRect(0, 160 + (Math.floor(elapsed * 7) % 5) * 24, w, 12); }
}
function addSuspendedCityNewsScreen() {
  const root = new THREE.Group();
  root.name = 'citywire-suspended-live-news-bridge';
  root.position.set(66, 0, 25);
  world.add(root);
  const width = 54, height = 28, centerY = 49;
  const frameMat = mat(0x121d29, 0.34, 0.82);
  const trussMat = mat(0x394b56, 0.42, 0.76);
  const frontCanvas = document.createElement('canvas'); frontCanvas.width = 1280; frontCanvas.height = 640;
  const backCanvas = document.createElement('canvas'); backCanvas.width = 1280; backCanvas.height = 640;
  const frontCtx = frontCanvas.getContext('2d'), backCtx = backCanvas.getContext('2d');
  const frontTexture = new THREE.CanvasTexture(frontCanvas); frontTexture.colorSpace = THREE.SRGBColorSpace; frontTexture.anisotropy = 8;
  const backTexture = new THREE.CanvasTexture(backCanvas); backTexture.colorSpace = THREE.SRGBColorSpace; backTexture.anisotropy = 8;
  const screenMaterialFront = new THREE.MeshBasicMaterial({ map: frontTexture, toneMapped: false, side: THREE.DoubleSide });
  const screenMaterialBack = new THREE.MeshBasicMaterial({ map: backTexture, toneMapped: false, side: THREE.DoubleSide });
  // Main armored housing and twin luminous broadcast rails.
  addBox(root, width + 2.3, height + 2.3, 2.0, frameMat, 0, centerY, 0, false, false);
  addBox(root, width + 1.1, .46, .24, cyanGlow, 0, centerY + height / 2 + .58, 1.08, false, false);
  addBox(root, width + 1.1, .36, .24, pinkGlow, 0, centerY - height / 2 - .52, 1.08, false, false);
  addBox(root, .36, height, .24, cyanGlow, -width / 2 - .48, centerY, 1.08, false, false);
  addBox(root, .36, height, .24, pinkGlow, width / 2 + .48, centerY, 1.08, false, false);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(width, height), screenMaterialFront);
  front.position.set(0, centerY, 1.08); root.add(front);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(width, height), screenMaterialBack);
  back.position.set(0, centerY, -1.08); back.rotation.y = Math.PI; root.add(back);
  // Structural trusses and suspension cables visibly connect the panel to both towers.
  function addBeamBetween(a, b, radius, material) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const delta = new THREE.Vector3().subVectors(end, start);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, delta.length(), 8), material);
    beam.position.copy(start).add(end).multiplyScalar(.5);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    root.add(beam);
    return beam;
  }
  for (const side of [-1, 1]) {
    const screenX = side * (width / 2 + .5);
    const towerX = side * 42;
    addBeamBetween([screenX, centerY + 8, 0], [towerX, centerY + 17, 0], .22, trussMat);
    addBeamBetween([screenX, centerY - 8, 0], [towerX, centerY - 9, 0], .18, trussMat);
    addBeamBetween([screenX, centerY, -.3], [towerX, centerY, -.3], .32, trussMat);
    addBox(root, 1.6, 19, 2.0, trussMat, towerX, centerY + 4, -.1, false, false);
    addBox(root, 2.2, 2.2, 2.5, pinkGlow, towerX, centerY + 14, 0, false, false);
    // Guy-wires to the towers' upper floors.
    addBeamBetween([towerX, centerY + 14, -.5], [towerX + side * 4, centerY + 30, -.5], .075, cyanGlow);
  }
  addBox(root, width + 1.4, 1.1, 2.5, trussMat, 0, centerY - height / 2 - 1.75, 0, false, false);
  const display = { root, frontCtx, backCtx, frontTexture, backTexture, frontCanvas, backCanvas, lastDraw: -10, lastStory: -1, width, height, centerY };
  drawSuspendedCityNews(display, 0);
  return display;
}
function drawSuspendedCityNews(display, elapsed) {
  const story = getCitywireStoryForScreen(elapsed,0);
  const {district,headline,category} = story;
  story.ticker = `${district} / ${headline} / ${category} / ${story.live ? 'LIVE POLICE RESPONSE' : 'METRO RESPONSE MONITORING'} / PUBLIC FEED`;
  for (const [ctx, canvas, texture, mirror] of [
    [display.frontCtx, display.frontCanvas, display.frontTexture, false],
    [display.backCtx, display.backCanvas, display.backTexture, true]
  ]) {
    ctx.save();
    if (mirror) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
    drawCityNewsPresenter(ctx, canvas, elapsed, story);
    ctx.restore();
    texture.needsUpdate = true;
  }
  display.lastDraw = elapsed;
  display.lastStory = story.id || story.baseIndex || -1;
}
cityNewsBridge = addSuspendedCityNewsScreen();

addBox(octant, 5.2, 5.8, 0.42, darkGlassMat, 0, 2.9, -13.3, false);
addBox(octant, 5.8, 0.22, 0.45, cyanGlow, 0, 6.0, -13.4, false, false);
addCylinder(octant, 0.35, 0.8, 22, trimMat, 0, 199, 0, 8);
addBox(octant, 2.4, 0.35, 2.4, cyanGlow, 0, 210, 0, false, false);
collisionBoxes.push({ minX: -13, maxX: 13, minZ: -13, maxZ: 13, minY: 0, maxY: 187, walkableTop: true, roofY: 187.675, roofMinX: -9.8, roofMaxX: 9.8, roofMinZ: -9.8, roofMaxZ: 9.8, label: 'OCTANT EXCHANGE' });
buildingFootprints.push(octantEntry);
buildingEntries.push(octantEntry);

// A glass pedestrian skyway runs above the central arterial, tying the CBD blocks together.
const skyway = new THREE.Group();
world.add(skyway);
addBox(skyway, 720, 4.2, 8.5, new THREE.MeshPhysicalMaterial({ color: 0x234357, roughness: 0.16, metalness: 0.58, transparent: true, opacity: 0.62 }), 0, 30, -66, false);
addBox(skyway, 720, 0.22, 0.28, cyanGlow, 0, 32.15, -70.1, false, false);
addBox(skyway, 720, 0.22, 0.28, pinkGlow, 0, 32.15, -61.9, false, false);
for (let x = -330; x <= 330; x += 66) {
  addBox(skyway, 0.55, 8, 0.55, trimMat, x, 26, -66, false);
  addBox(skyway, 1.5, 0.22, 1.5, cyanGlow, x, 21.8, -66, false, false);
}

for (const entry of buildingEntries) makeInterior(entry.type);

// HIDDEN UNDERCITY / MUNICIPAL SERVICE NETWORK
// These passages sit below the city at -18m. Surface access points are disguised
// as utility hatches inside dark alleys. The underground scene is loaded separately
// from the surface chunks so it remains inexpensive and can act as a radar blind spot.
const undercityRoot = new THREE.Group();
undercityRoot.name = 'hidden-undercity-service-network';
undercityRoot.visible = false;
scene.add(undercityRoot);
const undercityCollisionBoxes = [];
const UNDERCITY_FLOOR_Y = -18;
const undercityFloorMat = mat(0x111820, 0.98, 0.08);
const undercityWallMat = mat(0x273039, 0.92, 0.12);
const undercityCeilingMat = mat(0x101820, 0.98, 0.04);
const undercityDampMat = mat(0x172a2d, 0.74, 0.26);
const undercityRustMat = mat(0x634331, 0.88, 0.18);
const undercityAmber = new THREE.MeshStandardMaterial({ color: 0xffa15d, emissive: 0xff5b24, emissiveIntensity: 0.92, roughness: 0.42 });
const undercityCyan = new THREE.MeshStandardMaterial({ color: 0x59dfd7, emissive: 0x1b8e94, emissiveIntensity: 0.48, roughness: 0.4 });
const undercityExitGlow = new THREE.MeshBasicMaterial({ color: 0xa58dff, toneMapped: false });
function addUndercityWall(x, z, w, d, material = undercityWallMat, y = -13.25, h = 9.5) {
  addBox(undercityRoot, w, h, d, material, x, y, z, false, false);
  undercityCollisionBoxes.push({ minX:x-w/2, maxX:x+w/2, minZ:z-d/2, maxZ:z+d/2, minY:-18.5, maxY:-8.4 });
}
function addUndercityFloorCeiling(x, z, w, d) {
  addBox(undercityRoot, w, 0.7, d, undercityFloorMat, x, -18.38, z, false, false);
  addBox(undercityRoot, w, 0.62, d, undercityCeilingMat, x, -8.48, z, false, false);
  // Subtle damp floor channels and narrow maintenance strips.
  addBox(undercityRoot, Math.max(2, w-2), 0.025, 0.16, undercityDampMat, x, -18.005, z, false, false);
}
function addUndercityHorizontalHall(x0, x1, z, width = 16, openLeft = true, openRight = true) {
  const left = Math.min(x0,x1), right = Math.max(x0,x1), len = right-left, mid=(left+right)/2;
  addUndercityFloorCeiling(mid,z,len,width);
  addUndercityWall(mid,z-width/2-0.42,len,0.84);
  addUndercityWall(mid,z+width/2+0.42,len,0.84);
  if (!openLeft) addUndercityWall(left-0.42,z,0.84,width);
  if (!openRight) addUndercityWall(right+0.42,z,0.84,width);
}
function addUndercityVerticalHall(x, z0, z1, width = 16, openTop = true, openBottom = true) {
  const top = Math.min(z0,z1), bottom=Math.max(z0,z1), len=bottom-top, mid=(top+bottom)/2;
  addUndercityFloorCeiling(x,mid,width,len);
  addUndercityWall(x-width/2-0.42,mid,0.84,len);
  addUndercityWall(x+width/2+0.42,mid,0.84,len);
  if (!openTop) addUndercityWall(x,top-0.42,width,0.84);
  if (!openBottom) addUndercityWall(x,bottom+0.42,width,0.84);
}
function addUndercityRoom(cx, cz, w, d, openSide = 'west') {
  addUndercityFloorCeiling(cx,cz,w,d);
  const wallT=0.85;
  addUndercityWall(cx,cz-d/2-wallT/2,w,wallT);
  addUndercityWall(cx,cz+d/2+wallT/2,w,wallT);
  if (openSide !== 'west') addUndercityWall(cx-w/2-wallT/2,cz,wallT,d);
  if (openSide !== 'east') addUndercityWall(cx+w/2+wallT/2,cz,wallT,d);
}
// Main cross-city service arteries and two branches into concealed safe rooms.
addUndercityHorizontalHall(-88, 88, 0, 16, false, false);
// North/south corridor walls are segmented to leave real junction openings
// where the two safehouse branches meet the main artery.
addUndercityFloorCeiling(0,0,16,176);
// West side: leave a 10m doorway at z=-34 for the Drainage 6 branch.
addUndercityWall(-8.42,-64,0.84,48); addUndercityWall(-8.42,-18,0.84,20);
addUndercityWall(8.42,-48,0.84,80);
// East side: leave a 10m doorway at z=34 for the Low Signal safehouse branch.
addUndercityWall(8.42,18,0.84,20); addUndercityWall(8.42,64,0.84,48);
addUndercityWall(-8.42,48,0.84,80);
addUndercityWall(0,-88,16,0.84); addUndercityWall(0,88,16,0.84);
// East branch and safehouse; the room opens directly into the corridor.
addUndercityHorizontalHall(8, 40, 34, 12, true, true);
addUndercityRoom(56,34,34,26,'west');
// West branch and second hideout.
addUndercityHorizontalHall(-40, -8, -34, 12, true, true);
addUndercityRoom(-56,-34,34,26,'east');
// A dead-end maintenance alcove contains a cache, utility benches and a broken terminal.
addUndercityHorizontalHall(-8, 24, -58, 9, true, true);
addUndercityRoom(39,-58,30,22,'west');
// Pipe runs, cable trays, water stains, grate lights and a sparse emergency-light network.
for (let x=-72; x<=72; x+=24) {
  addBox(undercityRoot, 18, 0.28, 0.32, undercityRustMat, x, -9.18, -5.2, false, false);
  addBox(undercityRoot, 18, 0.18, 0.22, trimMat, x, -9.48, 5.35, false, false);
}
for (let z=-72; z<=72; z+=24) {
  addBox(undercityRoot, 0.3, 0.28, 18, undercityRustMat, -5.2, -9.18, z, false, false);
  addBox(undercityRoot, 0.22, 0.18, 18, trimMat, 5.35, -9.48, z, false, false);
}
const undercityLights = [];
for (const [x,z,color] of [[-68,0,0xff754d],[-34,0,0x5d9ba1],[0,0,0xffa15d],[34,0,0x5d9ba1],[68,0,0xff754d],[0,-68,0x5d9ba1],[0,68,0xff754d],[56,34,0xff754d],[-56,-34,0x698dff],[39,-58,0x8b8bba]]) {
  const fixtureMat = color === 0xff754d ? undercityAmber : undercityCyan;
  addBox(undercityRoot, 2.4, 0.12, 0.3, fixtureMat, x, -10.1, z, false, false);
  const light = new THREE.PointLight(color, color === 0xff754d ? 0.72 : 0.52, 28, 2.0);
  light.position.set(x, -11.2, z); undercityRoot.add(light); undercityLights.push({light,phase:rand(0,8)});
}
// Hideout A: a discreet courier safehouse with a cot, map table and signal jammer.
addBox(undercityRoot, 9, 0.6, 4.2, mat(0x29313a,0.82,0.12), 56,-17.55,38,false,false);
addBox(undercityRoot, 8.6, 0.3, 3.8, mat(0x484b50,0.9,0.02), 56,-17.1,38,false,false);
addBox(undercityRoot, 5.2, 0.85, 2.8, mat(0x1c252d,0.55,0.28), 50,-17.25,25,false,false);
addBillboard(undercityRoot, 13, 2.6, 56, -11.6, 21.7, 0, 'LOW SIGNAL / SAFEHOUSE 04', 'NO CAMERAS · NO QUESTIONS · NO SIGNAL', '#ff865e');
// Bright doorway frame and floor chevrons make the safehouse opening obvious from the branch.
addBox(undercityRoot,0.42,4.9,0.42,undercityAmber,39.1,-15.55,29.1,false,false);
addBox(undercityRoot,0.42,4.9,0.42,undercityAmber,39.1,-15.55,38.9,false,false);
addBox(undercityRoot,10.2,0.38,0.42,undercityAmber,39.1,-13.1,34,false,false);
addBox(undercityRoot,8.5,0.06,0.32,undercityExitGlow,42.8,-17.96,34,false,false);
const jammerCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95,1), new THREE.MeshBasicMaterial({color:0xa58dff,wireframe:true,transparent:true,opacity:0.8,toneMapped:false}));
jammerCore.position.set(63,-14.8,26); undercityRoot.add(jammerCore);
// Hideout B: a maintenance crew bolt-hole in an old drainage chamber.
addBox(undercityRoot, 8, 0.55, 3.8, mat(0x303940,0.82,0.12), -56,-17.58,-38,false,false);
addBox(undercityRoot, 7.8, 0.28, 3.5, mat(0x65503f,0.9,0.03), -56,-17.15,-38,false,false);
addBillboard(undercityRoot, 12, 2.45, -56, -11.8, -22.7, Math.PI, 'DRAINAGE 6 / NIGHT SHELTER', 'OLD CITY · OFF-GRID', '#7aabff');
addBox(undercityRoot,0.42,4.9,0.42,undercityCyan,-39.1,-15.55,-38.9,false,false);
addBox(undercityRoot,0.42,4.9,0.42,undercityCyan,-39.1,-15.55,-29.1,false,false);
addBox(undercityRoot,10.2,0.38,0.42,undercityCyan,-39.1,-13.1,-34,false,false);
addBox(undercityRoot,8.5,0.06,0.32,undercityExitGlow,-42.8,-17.96,-34,false,false);
// Cache room details.
addBox(undercityRoot, 4.5, 2.4, 2.4, mat(0x39424b,0.78,0.2), 39,-16.7,-64,false,false);
addBox(undercityRoot, 4.7, 0.16, 2.5, undercityAmber, 39,-15.38,-64,false,false);
addBillboard(undercityRoot, 8.5, 2.1, 39, -11.8, -47.7, 0, 'MAINTENANCE CACHE', 'UNCLAIMED MUNICIPAL SUPPLIES', '#ffb46e');

// Four concealed surface access hatches, camouflaged by alley clutter and service signage.
const undercityEntrances = [
  {id:'lower',name:'LOWER GRID / SERVICE HATCH',district:'LOWER GRID',x:-264,z:264,frontX:-264,frontZ:272.5,yaw:0,spawnX:0,spawnZ:68,exitX:0,exitZ:80,accent:0xff865e},
  {id:'kabuki',name:'KABUKI WARD / DRAIN ACCESS',district:'KABUKI WARD',x:-300,z:-264,frontX:-300,frontZ:-272.5,yaw:Math.PI,spawnX:-68,spawnZ:0,exitX:-80,exitZ:0,accent:0xff6b78},
  {id:'neon',name:'NEON MILE / UTILITY ACCESS',district:'NEON MILE',x:132,z:132,frontX:132,frontZ:140.5,yaw:0,spawnX:68,spawnZ:0,exitX:80,exitZ:0,accent:0x7ceee6},
  {id:'federal',name:'FEDERAL DISTRICT / STORM DRAIN',district:'FEDERAL DISTRICT',x:264,z:-264,frontX:264,frontZ:-272.5,yaw:Math.PI,spawnX:0,spawnZ:-68,exitX:0,exitZ:-80,accent:0xd7c69d}
];
for (const entrance of undercityEntrances) {
  const group = new THREE.Group(); group.position.set(entrance.x,0,entrance.z); group.name=`concealed-undercity-entry-${entrance.id}`;
  getChunkRoot(entrance.x,entrance.z).add(group);
  // A narrow, readable alley mouth fits the actual gap between the four block
  // buildings. The former oversized side props overlapped nearby façades and
  // obscured the hatch; this version keeps the 4.4m opening completely clear.
  const frameMat = mat(0x343c40,0.78,0.58);
  const blackRecess = mat(0x03070c,0.98,0.02);
  addBox(group,5.5,0.24,5.2,mat(0x181d21,0.98,0.04),0,-0.16,0,false,false);
  addBox(group,0.34,3.5,0.42,frameMat,-2.38,1.72,-1.15,false,false);
  addBox(group,0.34,3.5,0.42,frameMat,2.38,1.72,-1.15,false,false);
  addBox(group,5.1,0.34,0.48,frameMat,0,3.46,-1.15,false,false);
  addBox(group,4.25,2.55,0.12,blackRecess,0,1.56,-1.42,false,false);
  // Violet threshold strips and a recessed stairwell are visible from the alley.
  addBox(group,4.5,0.09,0.14,new THREE.MeshBasicMaterial({color:entrance.accent,toneMapped:false}),0,0.05,-1.58,false,false);
  addBox(group,4.1,0.08,3.7,mat(0x252d34,0.92,0.12),0,-0.19,1.15,false,false);
  for(let step=0;step<6;step++) {
    addBox(group,3.7,0.16,0.62,mat(0x343b3e,0.95,0.12),0,0.04-step*0.23,0.0+step*0.58,false,false);
    addBox(group,3.45,0.035,0.055,new THREE.MeshBasicMaterial({color:entrance.accent,toneMapped:false}),0,0.13-step*0.23,0.0+step*0.58,false,false);
  }
  addBox(group,4.6,0.10,0.10,new THREE.MeshBasicMaterial({color:entrance.accent,toneMapped:false}),0,3.12,-1.48,false,false);
  const districtLabel = entrance.id === 'lower' ? 'LOWER GRID / NIGHT ACCESS'
    : entrance.id === 'kabuki' ? 'KABUKI WARD / DRAIN ACCESS'
    : entrance.id === 'neon' ? 'NEON MILE / SERVICE ALLEY'
    : 'FEDERAL / STORM DRAIN';
  addBillboard(group,5.0,1.12,0,4.28,-1.58,0,districtLabel,'MUNICIPAL SERVICE 09  ·  STAFF ONLY','#a58dff');
  // Alley jambs, overhead conduit and a small steam vent frame the portal
  // without occupying the doorway or the adjacent building footprints.
  addBox(group,0.20,3.0,4.2,mat(0x202a31,0.9,0.2),-3.05,1.5,1.35,false,false);
  addBox(group,0.20,3.0,4.2,mat(0x202a31,0.9,0.2),3.05,1.5,1.35,false,false);
  addBox(group,6.15,0.16,0.20,undercityRustMat,0,3.1,2.35,false,false);
  const entryGlow = new THREE.PointLight(entrance.accent,0.72,18,2);
  entryGlow.position.set(0,3.3,-1.4); group.add(entryGlow);
  entrance.group=group;
}
const undercityExitTarget = { kind:'undercity-exit', label:'RETURN TO STREET / SERVICE LADDER', position:new THREE.Vector3(0,0,80) };
const undercityHideoutTargets = [
  {kind:'undercity-hideout',label:'HIDE IN LOW SIGNAL SAFEHOUSE',position:new THREE.Vector3(56,0,34),name:'LOW SIGNAL SAFEHOUSE'},
  {kind:'undercity-hideout',label:'TAKE COVER IN DRAINAGE SHELTER',position:new THREE.Vector3(-56,0,-34),name:'DRAINAGE 6 NIGHT SHELTER'}
];
const undercityCacheTarget = {kind:'undercity-cache',label:'SEARCH MAINTENANCE CACHE',position:new THREE.Vector3(39,0,-58)};
const undercityTargets = [undercityExitTarget, ...undercityHideoutTargets, undercityCacheTarget];
interiorRoots.set('undercity',undercityRoot);
interiorTargets.set('undercity',undercityTargets);


// METRO LOOP / CITY RAIL NETWORK
// A raised perimeter line makes the transit system readable across the skyline.
// A second, enterable underground service is accessed from four interchanges.
const metroRailRoot = new THREE.Group();
metroRailRoot.name = 'metro-loop-elevated-rail';
world.add(metroRailRoot);
const metroRailY = 27.5;
const metroLoopCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-410, metroRailY, -466),
  new THREE.Vector3(410, metroRailY, -466),
  new THREE.Vector3(466, metroRailY, -410),
  new THREE.Vector3(466, metroRailY, 410),
  new THREE.Vector3(410, metroRailY, 466),
  new THREE.Vector3(-410, metroRailY, 466),
  new THREE.Vector3(-466, metroRailY, 410),
  new THREE.Vector3(-466, metroRailY, -410)
], true, 'centripetal', 0.18);
const metroRailLength = metroLoopCurve.getLength();
function offsetMetroCurve(side) {
  const points = [];
  const count = 360;
  for (let i = 0; i <= count; i++) {
    const u = i / count;
    const p = metroLoopCurve.getPointAt(u);
    const t = metroLoopCurve.getTangentAt(u);
    const nx = t.z, nz = -t.x;
    points.push(new THREE.Vector3(p.x + nx * side * 1.45, p.y, p.z + nz * side * 1.45));
  }
  return new THREE.CatmullRomCurve3(points, true, 'centripetal', 0.12);
}
const metroRailMetal = mat(0x526873, 0.34, 0.86);
const metroRailGlow = new THREE.MeshBasicMaterial({ color: 0x46e8df, toneMapped: false });
for (const side of [-1, 1]) {
  const railCurve = offsetMetroCurve(side);
  const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 620, 0.22, 7, true), metroRailMetal);
  rail.name = `metro-running-rail-${side}`;
  metroRailRoot.add(rail);
  const neonRail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 620, 0.055, 5, true), metroRailGlow);
  neonRail.position.y = 0.22;
  metroRailRoot.add(neonRail);
}
const sleeperCount = Math.floor(metroRailLength / 5.2);
const metroSleepers = new THREE.InstancedMesh(sharedBoxGeometry(4.5, 0.22, 0.92), mat(0x3b4245, 0.92, 0.18), sleeperCount);
const sleeperDummy = new THREE.Object3D();
for (let i = 0; i < sleeperCount; i++) {
  const u = i / sleeperCount;
  const p = metroLoopCurve.getPointAt(u);
  const t = metroLoopCurve.getTangentAt(u);
  sleeperDummy.position.set(p.x, p.y - 0.48, p.z);
  sleeperDummy.rotation.set(0, Math.atan2(-t.z, t.x) + Math.PI / 2, 0);
  sleeperDummy.scale.set(1, 1, 1);
  sleeperDummy.updateMatrix();
  metroSleepers.setMatrixAt(i, sleeperDummy.matrix);
}
metroSleepers.instanceMatrix.needsUpdate = true;
metroRailRoot.add(metroSleepers);
const supportCount = 76;
const metroSupports = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.48, 0.74, metroRailY - 1, 8), mat(0x48545b, 0.72, 0.48), supportCount);
const metroSupportCaps = new THREE.InstancedMesh(sharedBoxGeometry(5.6, 0.62, 4.2), mat(0x53646a, 0.52, 0.62), supportCount);
for (let i = 0; i < supportCount; i++) {
  const u = i / supportCount;
  const p = metroLoopCurve.getPointAt(u);
  sleeperDummy.position.set(p.x, (metroRailY - 1) / 2, p.z);
  sleeperDummy.rotation.set(0, 0, 0); sleeperDummy.scale.set(1, 1, 1); sleeperDummy.updateMatrix();
  metroSupports.setMatrixAt(i, sleeperDummy.matrix);
  sleeperDummy.position.set(p.x, metroRailY - 0.85, p.z);
  sleeperDummy.scale.set(1, 1, 1); sleeperDummy.updateMatrix();
  metroSupportCaps.setMatrixAt(i, sleeperDummy.matrix);
}
metroSupports.instanceMatrix.needsUpdate = true;
metroSupportCaps.instanceMatrix.needsUpdate = true;
metroRailRoot.add(metroSupports, metroSupportCaps);

// Elevated platforms sit alongside the loop at four district interchanges.
const metroStations = [];
const metroStopDefinitions = [
  { id: 'neon', name: 'NEON MILE CENTRAL', district: 'NEON MILE / MEDIA ROW', u: 0.125, accent: 0x55fff1 },
  { id: 'federal', name: 'FEDERAL GATE', district: 'FEDERAL DISTRICT', u: 0.375, accent: 0xe7d6a2 },
  { id: 'lower', name: 'LOWER GRID TERMINAL', district: 'LOWER GRID / COOPERATIVE STACKS', u: 0.625, accent: 0xff9a70 },
  { id: 'kabuki', name: 'KABUKI / OLD SIGNAL EXCHANGE', district: 'KABUKI WARD', u: 0.875, accent: 0xff6d66 }
];
for (const def of metroStopDefinitions) {
  const trackPoint = metroLoopCurve.getPointAt(def.u);
  const tangent = metroLoopCurve.getTangentAt(def.u);
  const platformGroup = new THREE.Group();
  platformGroup.position.copy(trackPoint);
  platformGroup.rotation.y = Math.atan2(-tangent.z, tangent.x);
  metroRailRoot.add(platformGroup);
  addBox(platformGroup, 43, 0.72, 8.6, mat(0x34434d, 0.72, 0.48), 0, -0.68, 6.5, false);
  addBox(platformGroup, 42, 0.18, 0.28, new THREE.MeshBasicMaterial({ color: def.accent, toneMapped: false }), 0, -0.24, 2.35, false, false);
  addBox(platformGroup, 42, 0.22, 9.4, mat(0x283741, 0.42, 0.62), 0, 4.45, 6.5, false);
  for (const x of [-18, -9, 0, 9, 18]) {
    addBox(platformGroup, 0.35, 4.5, 0.35, trimMat, x, 1.65, 3.1, false);
    addBox(platformGroup, 0.35, 4.5, 0.35, trimMat, x, 1.65, 9.8, false);
  }
  const platformSign = addBox(platformGroup, 22, 1.1, 0.16, new THREE.MeshBasicMaterial({ color: def.accent, emissive: def.accent, emissiveIntensity: 0.9 }), 0, 3.35, 6.5, false, false);
  platformSign.material = new THREE.MeshBasicMaterial({ color: def.accent, emissive: def.accent, emissiveIntensity: 0.9, toneMapped: false });

  // Ground-level station entrance, offset inward from the elevated guideway.
  const radial = new THREE.Vector2(trackPoint.x, trackPoint.z).normalize();
  const sx = trackPoint.x - radial.x * 19;
  const sz = trackPoint.z - radial.y * 19;
  const inwardX = -radial.x, inwardZ = -radial.y;
  const yawToCenter = Math.atan2(-inwardX, -inwardZ);
  const stationGroup = new THREE.Group();
  stationGroup.position.set(sx, 0, sz);
  stationGroup.rotation.y = yawToCenter;
  stationGroup.name = `station-entrance-${def.id}`;
  world.add(stationGroup);
  addBox(stationGroup, 25, 0.65, 19, mat(0x26343e, 0.78, 0.42), 0, 0.28, 0, false);
  addBox(stationGroup, 25, 0.35, 19, mat(0x536067, 0.52, 0.42), 0, 0.78, 0, false);
  // Glass side wings and a tall open central entrance.
  const stationGlass = new THREE.MeshPhysicalMaterial({ color: 0x456976, roughness: 0.16, metalness: 0.36, transparent: true, opacity: 0.48, transmission: 0.08 });
  addBox(stationGroup, 0.55, 7.8, 11, stationGlass, -11.8, 4.6, 0.6, false);
  addBox(stationGroup, 0.55, 7.8, 11, stationGlass, 11.8, 4.6, 0.6, false);
  addBox(stationGroup, 24.4, 0.8, 13.5, mat(0x1a2732, 0.42, 0.66), 0, 8.25, 0.4, false);
  for (const x of [-10.2, -7.0, 7.0, 10.2]) {
    addBox(stationGroup, 0.52, 7.8, 0.58, mat(0x667b82, 0.38, 0.72), x, 4.0, -6.1, false);
    addBox(stationGroup, 0.65, 0.16, 0.72, new THREE.MeshBasicMaterial({ color: def.accent, toneMapped: false }), x, 7.75, -6.1, false, false);
  }
  addBox(stationGroup, 12.6, 0.22, 0.24, new THREE.MeshBasicMaterial({ color: def.accent, toneMapped: false }), 0, 7.6, -6.35, false, false);
  addBillboard(stationGroup, 16, 3.5, 0, 6.0, -6.55, 0, def.name, 'UNDERGROUND METRO / CITY LOOP', `#${new THREE.Color(def.accent).getHexString()}`);
  // Deep-lit stairwell portal visibly descends below the pavement.
  addBox(stationGroup, 8.4, 0.16, 8.8, mat(0x080e17, 0.95, 0.06), 0, 0.03, 4.1, false);
  for (let step = 0; step < 9; step++) {
    addBox(stationGroup, 6.2, 0.24, 1.25, mat(0x46545a, 0.68, 0.42), 0, -0.1 - step * 0.32, 1.1 + step * 0.88, false);
    addBox(stationGroup, 6.3, 0.08, 0.12, new THREE.MeshBasicMaterial({ color: def.accent, toneMapped: false }), 0, 0.035 - step * 0.32, 1.1 + step * 0.88, false, false);
  }
  for (const side of [-1, 1]) {
    const lamp = addBox(stationGroup, 0.22, 5.6, 0.22, new THREE.MeshBasicMaterial({ color: def.accent, toneMapped: false }), side * 13.1, 4.0, -2.2, false, false);
  }
  const frontX = sx + inwardX * 12.8;
  const frontZ = sz + inwardZ * 12.8;
  const station = {
    ...def, x: sx, z: sz, frontX, frontZ, yaw: yawToCenter,
    trackX: trackPoint.x, trackZ: trackPoint.z, platformGroup,
    entry: { x: sx, z: sz, frontX, frontZ, type: 'metro', name: `${def.name} STATION`, w: 25, d: 19, h: 9 }
  };
  metroStations.push(station);
}

for (const access of firstShiftWorld.metroEntries) {
  const parent = metroStations.find(station => station.id === access.id);
  if (!parent) continue;
  metroStations.push({...parent, id:`${access.id}-local`,name:access.name, x:access.x,z:access.z,frontX:access.frontX,frontZ:access.frontZ,
    entry:{...parent.entry,x:access.x,z:access.z,frontX:access.frontX,frontZ:access.frontZ,name:access.name}});
}

// The elevated train is a three-car local loop service. It pauses briefly at each interchange.
const metroLoopTrain = new THREE.Group();
metroLoopTrain.name = 'metro-loop-train';
const metroTrainBodyMat = mat(0x6f858d, 0.28, 0.76);
const metroTrainDarkMat = mat(0x172a35, 0.18, 0.66);
const metroTrainWindowMat = new THREE.MeshPhysicalMaterial({ color: 0x3c8294, roughness: 0.12, metalness: 0.42, emissive: 0x0a2835, emissiveIntensity: 0.72, transparent: true, opacity: 0.88 });
for (let carIndex = 0; carIndex < 3; carIndex++) {
  const car = new THREE.Group();
  car.position.x = -carIndex * 19.5;
  metroLoopTrain.add(car);
  addBox(car, 18.8, 3.45, 4.7, metroTrainBodyMat, 0, 1.95, 0, false);
  addBox(car, 16.4, 0.28, 4.55, metroTrainDarkMat, 0, 3.72, 0, false);
  addBox(car, 16.7, 0.22, 4.58, new THREE.MeshBasicMaterial({ color: 0x51fff2, toneMapped: false }), 0, 0.18, 0, false, false);
  for (const side of [-1, 1]) {
    for (let wx = -7.2; wx <= 7.2; wx += 2.4) {
      addBox(car, 1.78, 1.48, 0.12, metroTrainWindowMat, wx, 2.5, side * 2.39, false);
      if (Math.abs(wx) < 0.2) addBox(car, 0.22, 2.35, 0.16, trimMat, wx + 1.1, 1.95, side * 2.42, false);
    }
    addBox(car, 1.2, 0.42, 0.18, whiteGlow, 8.9, 1.5, side * 2.35, false, false);
  }
  addBox(car, 0.16, 2.2, 4.65, trimMat, 9.2, 2.0, 0, false);
}
addBox(metroLoopTrain, 6, 0.22, 4.9, new THREE.MeshBasicMaterial({ color: 0x57f5eb, toneMapped: false }), 29, 0.2, 0, false, false);
scene.add(metroLoopTrain);
let metroLoopDistance = 0;
let metroLoopDwell = 0;
let metroLoopStopIndex = 0;
const metroStopDistances = metroStopDefinitions.map(def => def.u * metroRailLength).sort((a,b)=>a-b);
function updateMetroLoopTrain(dt) {
  if (metroLoopDwell > 0) metroLoopDwell = Math.max(0, metroLoopDwell - dt);
  else {
    const nextStop = metroStopDistances[metroLoopStopIndex % metroStopDistances.length];
    const remaining = (nextStop - metroLoopDistance + metroRailLength) % metroRailLength;
    const advance = 31 * dt;
    if (remaining < advance + 0.35) {
      metroLoopDistance = nextStop;
      metroLoopDwell = 4.5;
      metroLoopStopIndex = (metroLoopStopIndex + 1) % metroStopDistances.length;
    } else metroLoopDistance = (metroLoopDistance + advance) % metroRailLength;
  }
  const u = (metroLoopDistance % metroRailLength) / metroRailLength;
  const p = metroLoopCurve.getPointAt(u);
  const t = metroLoopCurve.getTangentAt(u);
  metroLoopTrain.position.set(p.x, p.y + 0.15, p.z);
  metroLoopTrain.rotation.y = Math.atan2(-t.z, t.x);
}

// One reusable underground station scene is used at each of the four surface entrances.
const metroRoot = new THREE.Group();
metroRoot.name = 'underground-metro-station-interior';
metroRoot.visible = false;
scene.add(metroRoot);
const metroConcourseRoot = new THREE.Group();
const metroPlatformRoot = new THREE.Group();
const metroCabinRoot = new THREE.Group();
metroRoot.add(metroConcourseRoot, metroPlatformRoot, metroCabinRoot);
metroPlatformRoot.position.y = -12;
metroCabinRoot.position.set(0, -12, 0);
metroPlatformRoot.visible = false;
metroCabinRoot.visible = false;
const metroWallMat = mat(0x182632, 0.76, 0.34);
const metroFloorMat = mat(0x293943, 0.8, 0.25);
const metroCeilingMat = mat(0x101923, 0.72, 0.42);
const metroAccent = new THREE.MeshStandardMaterial({ color: 0x5dfff0, emissive: 0x22cfc7, emissiveIntensity: 1.9, roughness: 0.32 });
// Concourse: a broad, navigable ticket hall with gates, service booths and the platform stair.
addBox(metroConcourseRoot, 68, 0.65, 58, metroFloorMat, 0, -0.32, 0, false);
addBox(metroConcourseRoot, 68, 0.45, 58, metroCeilingMat, 0, 13.4, 0, false);
for (const x of [-34, 34]) addBox(metroConcourseRoot, 0.8, 13.5, 58, metroWallMat, x, 6.4, 0, false);
for (const z of [-29, 29]) addBox(metroConcourseRoot, 68, 13.5, 0.8, metroWallMat, 0, 6.4, z, false);
for (let x = -25; x <= 25; x += 10) {
  addBox(metroConcourseRoot, 0.38, 12.2, 0.38, mat(0x53636a, 0.5, 0.62), x, 6.0, -5, false);
  addBox(metroConcourseRoot, 0.22, 0.18, 0.22, metroAccent, x, 12.15, -5, false, false);
  addBox(metroConcourseRoot, 0.38, 12.2, 0.38, mat(0x53636a, 0.5, 0.62), x, 6.0, 15, false);
}
addBillboard(metroConcourseRoot, 25, 5.2, 0, 9.7, -27.9, 0, 'METRO LOOP / UNDERGROUND', 'FOUR DISTRICTS · ONE CONTINUOUS LINE', '#5dfff0');
addBillboard(metroConcourseRoot, 16, 3.4, -23, 7.8, -10, Math.PI / 2, 'TICKETS / TRANSIT CREDIT', 'TAP TO RIDE', '#ffc46d');
for (const x of [-22, -14, -6, 6, 14, 22]) {
  addBox(metroConcourseRoot, 5.2, 1.25, 2.0, mat(0x192c36, 0.42, 0.64), x, 0.62, 3.0, false);
  addBox(metroConcourseRoot, 4.8, 0.12, 1.8, mat(0x596d72, 0.58, 0.38), x, 1.3, 3.0, false);
}
// Ticket gates with glowing status strips.
for (let i = -2; i <= 2; i++) {
  const x = i * 4.0;
  addBox(metroConcourseRoot, 1.1, 1.2, 4.4, mat(0x111c25, 0.38, 0.72), x, 0.6, -15, false);
  addBox(metroConcourseRoot, 0.14, 0.12, 0.38, metroAccent, x, 1.28, -15, false, false);
}
// Stairwell down to the platform: the step geometry is visible in the cutaway interior.
for (let step = 0; step < 18; step++) {
  addBox(metroConcourseRoot, 9.5, 0.32, 1.35, mat(0x56636a, 0.68, 0.4), 0, -0.15 - step * 0.62, -6.0 - step * 0.93, false);
  addBox(metroConcourseRoot, 9.3, 0.07, 0.12, metroAccent, 0, 0.03 - step * 0.62, -6.55 - step * 0.93, false, false);
}

// Underground platform and the arriving three-door subway train.
addBox(metroPlatformRoot, 78, 0.72, 46, metroFloorMat, 0, -0.38, 0, false);
addBox(metroPlatformRoot, 78, 0.5, 0.8, metroWallMat, 0, 4.6, -23, false);
addBox(metroPlatformRoot, 0.7, 9.5, 46, metroWallMat, -39, 4.4, 0, false);
addBox(metroPlatformRoot, 0.7, 9.5, 46, metroWallMat, 39, 4.4, 0, false);
addBox(metroPlatformRoot, 78, 0.5, 46, metroCeilingMat, 0, 9.0, 0, false);
addBox(metroPlatformRoot, 73, 0.12, 0.35, metroAccent, 0, 0.04, 5.8, false, false);
for (let x = -34; x <= 34; x += 8.5) {
  addBox(metroPlatformRoot, 0.36, 8.2, 0.36, mat(0x455b63, 0.54, 0.5), x, 4.0, 14.5, false);
  addBox(metroPlatformRoot, 3.5, 0.12, 0.25, metroAccent, x, 8.0, 14.5, false, false);
}
addBillboard(metroPlatformRoot, 24, 4.3, 0, 7.0, -22.35, 0, 'PLATFORM 01 / CITY LOOP', 'STAND BEHIND THE SAFETY LINE', '#5dfff0');
const metroPlatformTrain = new THREE.Group();
metroPlatformTrain.position.set(-48, 1.55, -8.0);
metroPlatformRoot.add(metroPlatformTrain);
for (let carIndex = 0; carIndex < 2; carIndex++) {
  const car = new THREE.Group(); car.position.x = -carIndex * 19.0; metroPlatformTrain.add(car);
  addBox(car, 18.5, 3.5, 5.6, metroTrainBodyMat, 0, 0, 0, false);
  addBox(car, 16.8, 0.24, 5.5, metroTrainDarkMat, 0, 1.83, 0, false);
  for (const side of [-1, 1]) {
    for (let wx = -7.2; wx <= 7.2; wx += 2.4) addBox(car, 1.72, 1.4, 0.1, metroTrainWindowMat, wx, 0.25, side * 2.83, false);
    addBox(car, 1.25, 2.9, 0.16, mat(0x263943, 0.4, 0.64), 0, 0, side * 2.84, false);
    addBox(car, 0.16, 2.6, 0.2, metroAccent, 0, 0, side * 2.95, false, false);
  }
  addBox(car, 0.18, 3.1, 5.55, trimMat, 9.25, 0, 0, false);
}

// Train cabin and tunnel animation shown while the player rides between stations.
addBox(metroCabinRoot, 7.2, 0.35, 22, mat(0x26333a, 0.64, 0.42), 0, -0.15, 0, false);
addBox(metroCabinRoot, 7.2, 0.3, 22, metroCeilingMat, 0, 3.45, 0, false);
addBox(metroCabinRoot, 0.3, 0.9, 22, mat(0x172631, 0.58, 0.4), -3.55, 0.45, 0, false);
addBox(metroCabinRoot, 0.3, 0.9, 22, mat(0x172631, 0.58, 0.4), 3.55, 0.45, 0, false);
for (const side of [-1, 1]) {
  const window = new THREE.Mesh(new THREE.PlaneGeometry(17.2, 2.05), new THREE.MeshPhysicalMaterial({ color: 0x9bdff0, roughness: 0.12, metalness: 0.08, transparent: true, opacity: 0.105, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  window.rotation.y = side * Math.PI / 2;
  window.position.set(side * 3.38, 2.05, 0);
  metroCabinRoot.add(window);
  for (let z of [-7.6, -3.8, 0, 3.8, 7.6]) {
    addBox(metroCabinRoot, 0.36, 0.5, 0.42, mat(0x5c6464, 0.72, 0.35), side * 2.65, 1.0, z, false);
    addBox(metroCabinRoot, 0.52, 0.12, 1.1, mat(0x42525b, 0.78, 0.2), side * 2.95, 0.58, z, false);
  }
}
// Slim end-door frame leaves a broad forward/rear window so riders can see
// the real city beyond the carriage instead of facing an opaque bulkhead.
addBox(metroCabinRoot, 5.8, 0.18, 0.26, trimMat, 0, 3.08, -10.55, false);
addBox(metroCabinRoot, 0.18, 2.55, 0.26, trimMat, -2.78, 1.72, -10.55, false);
addBox(metroCabinRoot, 0.18, 2.55, 0.26, trimMat, 2.78, 1.72, -10.55, false);
const metroEndGlassMat = new THREE.MeshPhysicalMaterial({ color: 0x9bdff0, roughness: 0.1, metalness: 0.06, transparent: true, opacity: 0.075, side: THREE.DoubleSide, depthWrite: false });
for (const endZ of [-10.42, 10.42]) {
  const endGlass = new THREE.Mesh(new THREE.PlaneGeometry(5.35, 2.45), metroEndGlassMat);
  endGlass.position.set(0, 1.78, endZ);
  endGlass.rotation.y = endZ < 0 ? 0 : Math.PI;
  metroCabinRoot.add(endGlass);
}
addBillboard(metroCabinRoot, 4.6, 0.92, 0, 3.02, -8.9, 0, 'CITY LOOP', 'NEXT STOP / PAN TO VIEW THE CITY', '#5dfff0');
// Fine metal mullions and window rails make the panoramic glass read as train glazing.
for (const side of [-1, 1]) {
  addBox(metroCabinRoot, 0.16, 0.11, 17.35, trimMat, side * 3.43, 3.12, 0, false);
  addBox(metroCabinRoot, 0.16, 0.11, 17.35, trimMat, side * 3.43, 0.98, 0, false);
  for (const z of [-8.55, -4.28, 0, 4.28, 8.55]) {
    addBox(metroCabinRoot, 0.13, 2.16, 0.12, trimMat, side * 3.43, 2.05, z, false);
  }
}
const metroTunnelRoot = new THREE.Group();
metroCabinRoot.add(metroTunnelRoot);
for (let i = 0; i < 22; i++) {
  const z = -42 + i * 4.0;
  for (const side of [-1, 1]) {
    addBox(metroTunnelRoot, 0.18, 2.6, 1.2, new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0xff6aa9 : 0x42dfea, toneMapped: false }), side * 4.25, 1.5, z, false, false);
    addBox(metroTunnelRoot, 0.2, 6.5, 0.22, mat(0x151f28, 0.8, 0.4), side * 4.6, 2.3, z, false);
  }
}
const metroTargets = [
  { kind: 'stairs', label: 'DESCEND TO SUBWAY PLATFORM', position: new THREE.Vector3(0, 1.0, -7.0) },
  { kind: 'stairs-down', label: 'RETURN TO CONCOURSE', position: new THREE.Vector3(0, -10.0, 16.0) },
  { kind: 'metro-board', label: 'BOARD ARRIVING CITY LOOP TRAIN', position: new THREE.Vector3(0, -10.2, 4.2) },
  { kind: 'exit', label: 'EXIT TO STREET', position: new THREE.Vector3(0, 1.0, 22.0) }
];
interiorRoots.set('metro', metroRoot);
interiorTargets.set('metro', metroTargets);
let metroTrainAtPlatform = false;
let metroRiding = false;
let metroRideTimer = 0;
let metroRideDuration = 0;
let metroRideDestination = null;
let metroCurrentStation = null;
let metroRideStartU = 0;
let metroRideDeltaU = 0;
let metroLookYaw = 0;
let metroLookPitch = 0;
let metroForceDockedUntil = 0;
const metroCameraLocalPosition = new THREE.Vector3(0, 1.92, 1.1);
const metroCameraWorldPosition = new THREE.Vector3();
function updateMetroRideCamera() {
  if (!metroRiding || !metroCabinRoot.visible) return;
  metroCabinRoot.updateMatrixWorld(true);
  metroCameraWorldPosition.copy(metroCameraLocalPosition);
  metroCabinRoot.localToWorld(metroCameraWorldPosition);
  camera.position.copy(metroCameraWorldPosition);
  camera.rotation.set(metroLookPitch, metroCabinRoot.rotation.y + metroLookYaw, 0, 'YXZ');
}
function updateMetroTransit(elapsed, dt) {
  const phase = (elapsed + 4.0) % 34.0;
  let trainX = 48;
  let atPlatform = false;
  let trainVisible = false;
  if (elapsed < metroForceDockedUntil) { trainX = 0; atPlatform = true; trainVisible = true; }
  else if (phase < 8) { trainX = THREE.MathUtils.lerp(-48, 0, phase / 8); trainVisible = true; }
  else if (phase < 20) { trainX = 0; atPlatform = true; trainVisible = true; }
  else if (phase < 28) { trainX = THREE.MathUtils.lerp(0, 48, (phase - 20) / 8); trainVisible = true; }
  metroTrainAtPlatform = atPlatform;
  metroPlatformTrain.position.x = trainX;
  metroPlatformTrain.visible = trainVisible;
  if (metroRiding) {
    metroRideTimer += dt;
    const rawProgress = THREE.MathUtils.clamp(metroRideTimer / Math.max(0.01, metroRideDuration), 0, 1);
    // Smooth acceleration out of the station and braking into the destination.
    const progress = rawProgress * rawProgress * (3 - 2 * rawProgress);
    const u = (metroRideStartU + metroRideDeltaU * progress) % 1;
    const point = metroLoopCurve.getPointAt(u);
    const tangent = metroLoopCurve.getTangentAt(u);
    metroCabinRoot.position.copy(point);
    // Local -Z faces the direction of travel along the curved rail.
    metroCabinRoot.rotation.y = Math.atan2(-tangent.x, -tangent.z);
    metroTunnelRoot.visible = false;
    player.x = point.x;
    player.z = point.z;
    player.y = point.y + PLAYER_EYE_HEIGHT;
    updateMetroRideCamera();
    $('district-name').textContent = `CITY LOOP  /  ${metroRideDestination?.name || 'IN TRANSIT'}`;
    $('coordinates').textContent = `${Math.round(player.x).toString().padStart(3, '0')} / ${Math.round(player.z).toString().padStart(3, '0')}`;

    if (rawProgress >= 1) {
      metroRiding = false;
      metroCurrentStation = metroRideDestination;
      currentEntry = metroCurrentStation.entry;
      interiorLevel = 1;
      metroCabinRoot.visible = false;
      metroCabinRoot.position.set(0, -12, 0);
      metroPlatformRoot.visible = true;
      world.visible = false;
      rain.visible = false;
      traffic.forEach(car => { car.group.visible = false; });
      metroForceDockedUntil = elapsed + 9.0;
      metroPlatformTrain.position.x = 0;
      metroPlatformTrain.visible = true;
      player.x = 0; player.z = 4.2; player.y = PLAYER_EYE_HEIGHT - 12;
      player.vx = 0; player.vz = 0; verticalVelocity = 0; onGround = true;
      metroLookYaw = 0; metroLookPitch = 0;
      camera.position.set(player.x, player.y, player.z);
      camera.rotation.set(0, 0, 0, 'YXZ');
      setToast(`ARRIVED  ·  ${metroCurrentStation.name}`);
    }
  }
}


// Walkable rooftop sets. A lift in The Spindle and Nexus Tower reaches these spaces.
const rooftopTargets = [];
for (const entry of buildingEntries.filter(e => e.type === 'transit' || e.type === 'corporate' || e.type === 'federal')) {
  const y = entry.h;
  entry.roofFloor = entry.h + 0.675;
  // A real cantilevered sky deck connects the authored crown to the lift landing.
  addBox(world,entry.w-0.7,0.675,entry.d-0.7,concreteMat,entry.x,entry.h+0.3375,entry.z);
  collisionBoxes.push({minX:entry.x-entry.w/2+0.35,maxX:entry.x+entry.w/2-0.35,minZ:entry.z-entry.d/2+0.35,maxZ:entry.z+entry.d/2-0.35,minY:entry.h,maxY:entry.roofFloor,walkableTop:true,roofY:entry.roofFloor,label:entry.name});
  entry.roofX = entry.x + entry.w / 2 - 3;
  entry.roofZ = entry.z + entry.d / 2 - 3;
  const rail = mat(0x3c5966, 0.42, 0.82);
  const glow = entry.type === 'transit' ? pinkGlow : entry.type === 'federal' ? amberGlow : cyanGlow;
  for (const sign of [-1, 1]) {
    addBox(world, entry.w - 2, 0.24, 0.25, rail, entry.x, y + 0.82, entry.z + sign * (entry.d / 2 - 1.2), false);
    addBox(world, 0.25, 0.24, entry.d - 2, rail, entry.x + sign * (entry.w / 2 - 1.2), y + 0.82, entry.z, false);
    addBox(world, entry.w - 2, 0.12, 0.18, glow, entry.x, y + 1.0, entry.z + sign * (entry.d / 2 - 1.2), false, false);
    addBox(world, 0.18, 0.12, entry.d - 2, glow, entry.x + sign * (entry.w / 2 - 1.2), y + 1.0, entry.z, false, false);
  }
  for (let n = 0; n < 4; n++) {
    const ax = entry.x + (n - 1.5) * 5.2;
    const unit = addBox(world, 3.2, 2.1, 2.8, mat(0x293b47, 0.62, 0.68), ax, entry.roofFloor + 1.05, entry.z - 5, true);
    addBox(world, 3.25, 0.14, 2.9, glow, ax, entry.roofFloor + 2.15, entry.z - 5, false, false);
  }
  const beacon = new THREE.Group();
  const beaconX = entry.x - entry.w / 2 + 3;
  const beaconZ = entry.z - entry.d / 2 + 3;
  beacon.position.set(beaconX, entry.roofFloor, beaconZ);
  getChunkRoot(beaconX, beaconZ).add(beacon);
  addCylinder(beacon, 0.18, 0.18, 6, glow, 0, 3, 0, 8);
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 1), new THREE.MeshBasicMaterial({ color: entry.type === 'transit' ? 0xff6fae : 0x67fff3 }));
  orb.position.set(0, 6.5, 0);
  beacon.add(orb);
  rooftopTargets.push({ entry, position: new THREE.Vector3(beaconX, y + 2, beaconZ), label: 'SCAN ROOFTOP SIGNAL', group: beacon, orb });
}


// First-person movement and collision.
const keys = Object.create(null);
let isLocked = false;
let yaw = 0;
let pitch = 0;
let verticalVelocity = 0;
let onGround = true;
let currentDistrict = '';
let lastToastAt = 0;
const PLAYER_EYE_HEIGHT = 1.8;
const PLAYER_BODY_HEIGHT = 1.72;
const PLAYER_RADIUS = 0.72;
const WORLD_GRAVITY = 25.5;
const FALL_DAMAGE_THRESHOLD = 17.5;
const player = { x: 66, z: 66, y: PLAYER_EYE_HEIGHT, vx: 0, vz: 0, radius: PLAYER_RADIUS };
let playerHealth = 100;
let playerStamina = 100;
let staminaUiClock = 0;
let playerDead = false;
let damageFlashTimer = 0;
const respawnCheckpoint = { x: 66, z: 66, y: PLAYER_EYE_HEIGHT, yaw: 0, pitch: 0 };

// City police warrant system. Radar coverage is calculated from patrol officers,
// ground cruisers and aerial interceptors; warrants decay only after the player
// has remained outside every active police radar long enough.
const warrantSystem = {
  heat: 0, state: 'CLEAN', detected: false, radarRadius: 152, searchRadius: 210,
  lastCrimeAt: -Infinity, lastDetectedAt: -Infinity, lastKnownX: 66, lastKnownZ: 66,
  lastCrime: '', units: [], nearestRadarDistance: Infinity, clearToastShown: true
};

// Seed crowd transforms only after all state read by updateLowerGridCrowd exists.
// Calling it during crowd construction hits the temporal dead zone for `player`.
crowdRoot.visible = false;
const grappleRaycaster = new THREE.Raycaster();
grappleRaycaster.far = 118;

// Equipment is mutually exclusive: grapple OR katana. The player can never
// see both first-person rigs together, and all hand-held gear is stowed in cars.
let activeEquipmentMode = 'grapple'; // hands | grapple | katana
let pendingEquipmentMode = null;
let pendingGrappleFire = false;

// First-person grappling launcher. The forearm, bracer, spool and muzzle are
// attached to the camera, so the player sees the hardware that fires the hook.
const grappleRig = new THREE.Group();
grappleRig.position.set(0, 0, 0);
camera.add(grappleRig);
const viewMetal = new THREE.MeshStandardMaterial({ color: 0x384650, metalness: 0.88, roughness: 0.27, depthTest: false, depthWrite: false });
const viewDarkMetal = new THREE.MeshStandardMaterial({ color: 0x101820, metalness: 0.78, roughness: 0.38, depthTest: false, depthWrite: false });
const viewCloth = new THREE.MeshStandardMaterial({ color: 0x26313b, metalness: 0.12, roughness: 0.92, depthTest: false, depthWrite: false });
const viewGlove = new THREE.MeshStandardMaterial({ color: 0x11191e, metalness: 0.24, roughness: 0.76, depthTest: false, depthWrite: false });
const viewGlow = new THREE.MeshBasicMaterial({ color: 0x65fff2, depthTest: false, depthWrite: false });
function addViewPart(geometry, material, position, rotation = [0, 0, 0], parent = grappleRig) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.renderOrder = 10010;
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}
// Courier forearm and glove make the launcher feel physically attached to the body.
addViewPart(new THREE.CylinderGeometry(0.135, 0.17, 0.58, 10), viewCloth, [0.49, -0.58, -0.64], [Math.PI / 2, 0, -0.08]);
addViewPart(new THREE.BoxGeometry(0.19, 0.12, 0.22), viewGlove, [0.47, -0.45, -0.96], [-0.12, 0.08, -0.12]);
addViewPart(new THREE.BoxGeometry(0.245, 0.18, 0.43), viewDarkMetal, [0.45, -0.31, -0.82], [-0.05, 0, -0.04]);
addViewPart(new THREE.BoxGeometry(0.20, 0.045, 0.30), viewMetal, [0.45, -0.205, -0.82]);
addViewPart(new THREE.BoxGeometry(0.12, 0.07, 0.18), viewDarkMetal, [0.45, -0.17, -0.71]);
// Cable spool on the outside of the launcher; it rotates while the tether reels in.
const grappleSpool = new THREE.Group();
grappleSpool.position.set(0.295, -0.30, -0.82);
grappleRig.add(grappleSpool);
const spoolCore = new THREE.Mesh(new THREE.CylinderGeometry(0.087, 0.087, 0.09, 16), viewDarkMetal);
spoolCore.rotation.z = Math.PI / 2;
spoolCore.renderOrder = 10011; grappleSpool.add(spoolCore);
for (const x of [-0.047, 0.047]) {
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.018, 18), viewMetal);
  flange.rotation.z = Math.PI / 2; flange.position.x = x; flange.renderOrder = 10012; grappleSpool.add(flange);
}
const spoolHub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.10, 12), viewGlow);
spoolHub.rotation.z = Math.PI / 2; spoolHub.renderOrder = 10013; grappleSpool.add(spoolHub);
// Barrel points forward along the camera's -Z axis.
addViewPart(new THREE.CylinderGeometry(0.052, 0.066, 0.34, 12), viewMetal, [0.45, -0.285, -1.105], [Math.PI / 2, 0, 0]);
addViewPart(new THREE.TorusGeometry(0.074, 0.014, 7, 16), viewGlow, [0.45, -0.285, -1.285], [0, 0, 0]);
addViewPart(new THREE.BoxGeometry(0.10, 0.065, 0.17), viewDarkMetal, [0.45, -0.19, -1.015]);
const grappleMuzzle = new THREE.Object3D();
grappleMuzzle.position.set(0.45, -0.285, -1.30);
grappleRig.add(grappleMuzzle);

// The flying anchor is a small three-claw grappling head, not a dot at the hit point.
const grappleHookModel = new THREE.Group();
scene.add(grappleHookModel);
const hookMetal = new THREE.MeshStandardMaterial({ color: 0x91a5ae, metalness: 0.92, roughness: 0.22, emissive: 0x0a252b, emissiveIntensity: 0.42 });
const hookDark = new THREE.MeshStandardMaterial({ color: 0x18242b, metalness: 0.86, roughness: 0.34 });
const hookGlow = new THREE.MeshBasicMaterial({ color: 0x7bfff3 });
const hookHub = new THREE.Mesh(new THREE.SphereGeometry(0.074, 12, 10), hookDark);
grappleHookModel.add(hookHub);
const hookStem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.058, 0.28, 9), hookMetal);
hookStem.position.y = 0.10; grappleHookModel.add(hookStem);
const hookCollar = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.016, 7, 14), hookGlow);
hookCollar.rotation.x = Math.PI / 2; hookCollar.position.y = 0.015; grappleHookModel.add(hookCollar);
for (let i = 0; i < 3; i++) {
  const angle = i * (Math.PI * 2 / 3);
  const claw = new THREE.Mesh(new THREE.ConeGeometry(0.033, 0.25, 7), hookMetal);
  claw.position.set(Math.cos(angle) * 0.09, 0.12, Math.sin(angle) * 0.09);
  claw.rotation.z = Math.cos(angle) * -0.52;
  claw.rotation.x = Math.sin(angle) * 0.52;
  grappleHookModel.add(claw);
  const hinge = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 7), hookDark);
  hinge.position.set(Math.cos(angle) * 0.07, 0.02, Math.sin(angle) * 0.07);
  grappleHookModel.add(hinge);
}
grappleHookModel.visible = false;

// A small metallic strike collar stays against the surface when the hook locks.
const grappleImpactRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.145, 0.022, 8, 20),
  new THREE.MeshStandardMaterial({ color: 0x526d76, metalness: 0.91, roughness: 0.25, emissive: 0x0b3437, emissiveIntensity: 0.6 })
);
grappleImpactRing.visible = false; grappleImpactRing.frustumCulled = false; scene.add(grappleImpactRing);

// Thick, round, dynamically-deformed braided cable. A real tube mesh replaces
// the previous hairline THREE.Line, and its slight catenary sag changes with slack.
const ROPE_SEGMENTS = 18;
const ROPE_RADIAL = 7;
const ropeVertexCount = (ROPE_SEGMENTS + 1) * (ROPE_RADIAL + 1);
const grappleCablePositions = new Float32Array(ropeVertexCount * 3);
const grappleCableNormals = new Float32Array(ropeVertexCount * 3);
const grappleCableUvs = new Float32Array(ropeVertexCount * 2);
const grappleCableIndices = [];
for (let i = 0; i <= ROPE_SEGMENTS; i++) {
  for (let j = 0; j <= ROPE_RADIAL; j++) {
    const v = i * (ROPE_RADIAL + 1) + j;
    grappleCableUvs[v * 2] = i / ROPE_SEGMENTS;
    grappleCableUvs[v * 2 + 1] = j / ROPE_RADIAL;
    if (i < ROPE_SEGMENTS && j < ROPE_RADIAL) {
      const a = v, b = v + ROPE_RADIAL + 1, c = b + 1, d = v + 1;
      grappleCableIndices.push(a, b, d, b, c, d);
    }
  }
}
const grappleCableGeometry = new THREE.BufferGeometry();
grappleCableGeometry.setAttribute('position', new THREE.BufferAttribute(grappleCablePositions, 3).setUsage(THREE.DynamicDrawUsage));
grappleCableGeometry.setAttribute('normal', new THREE.BufferAttribute(grappleCableNormals, 3).setUsage(THREE.DynamicDrawUsage));
grappleCableGeometry.setAttribute('uv', new THREE.BufferAttribute(grappleCableUvs, 2));
grappleCableGeometry.setIndex(grappleCableIndices);
const cableWeaveCanvas = document.createElement('canvas');
cableWeaveCanvas.width = 128; cableWeaveCanvas.height = 32;
const cableWeaveCtx = cableWeaveCanvas.getContext('2d');
cableWeaveCtx.fillStyle = '#1a252b'; cableWeaveCtx.fillRect(0, 0, 128, 32);
for (let x = -32; x < 160; x += 9) {
  cableWeaveCtx.strokeStyle = '#64757a'; cableWeaveCtx.lineWidth = 2.2;
  cableWeaveCtx.beginPath(); cableWeaveCtx.moveTo(x, 32); cableWeaveCtx.lineTo(x + 32, 0); cableWeaveCtx.stroke();
  cableWeaveCtx.strokeStyle = '#10191e'; cableWeaveCtx.lineWidth = 1.5;
  cableWeaveCtx.beginPath(); cableWeaveCtx.moveTo(x + 4, 0); cableWeaveCtx.lineTo(x + 36, 32); cableWeaveCtx.stroke();
}
const cableWeaveTexture = new THREE.CanvasTexture(cableWeaveCanvas);
cableWeaveTexture.colorSpace = THREE.SRGBColorSpace;
cableWeaveTexture.wrapS = THREE.RepeatWrapping; cableWeaveTexture.wrapT = THREE.RepeatWrapping;
cableWeaveTexture.repeat.set(7, 1.5);
cableWeaveTexture.anisotropy = 4;
const grappleCableMaterial = new THREE.MeshStandardMaterial({ color: 0xb1bec0, map: cableWeaveTexture, bumpMap: cableWeaveTexture, bumpScale: 0.018, metalness: 0.91, roughness: 0.34, side: THREE.DoubleSide, emissive: 0x07191e, emissiveIntensity: 0.22, depthWrite: true });
const grappleCable = new THREE.Mesh(grappleCableGeometry, grappleCableMaterial);
grappleCable.frustumCulled = false; grappleCable.visible = false; grappleCable.renderOrder = 7; scene.add(grappleCable);

const grappleState = {
  active: false, phase: 'idle', anchor: new THREE.Vector3(), localAnchor: new THREE.Vector3(),
  anchorNormal: new THREE.Vector3(0, 1, 0), localAnchorNormal: new THREE.Vector3(0, 1, 0),
  movingObject: null, ropeLength: 0, targetName: '', start: new THREE.Vector3(),
  fireElapsed: 0, fireDuration: 0.19, recoil: 0, lastDistance: 0
};
const grappleScratch = {
  muzzle: new THREE.Vector3(), end: new THREE.Vector3(), control: new THREE.Vector3(),
  tangent: new THREE.Vector3(), axis: new THREE.Vector3(), normalA: new THREE.Vector3(), normalB: new THREE.Vector3(),
  center: new THREE.Vector3(), radial: new THREE.Vector3(), direction: new THREE.Vector3(),
  normalMatrix: new THREE.Matrix3(), curveDelta: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), xAxis: new THREE.Vector3(1, 0, 0)
};
const clock = new THREE.Timer();
clock.connect(document);
let gameElapsed = 0;
const tempVec = new THREE.Vector3();
const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const desired = new THREE.Vector3();

// Grapple traversal: fire a visible mechanical claw, latch to a façade/vehicle,
// then swing on a heavy round cable with length constraint and preserved momentum.
function findHookableVehicle(object) {
  let node = object;
  while (node) { if (node.userData?.hookableVehicle) return node; node = node.parent; }
  return null;
}
function findHookableBuilding(object) {
  let node = object;
  while (node) { if (node.userData?.hookableBuilding) return node; node = node.parent; }
  return null;
}
function fireGrapple() {
  if (drivenVehicle) { setToast('GRAPPLE STOWED  ·  EXIT VEHICLE TO USE'); return; }
  if (activeEquipmentMode === 'hands') {
    activeEquipmentMode = 'grapple';
    applyEquipmentVisibility();
    updateWeaponUI();
  }
  if (activeEquipmentMode === 'katana') {
    // F remains a convenience action: sheath the katana, then fire once the
    // launcher is visible. The hotbar is the explicit way to select equipment.
    pendingGrappleFire = true;
    pendingEquipmentMode = 'grapple';
    if (katanaTransitionTimer <= 0 && katanaEquipped) setKatanaDrawn(false);
    else if (katanaTransitionTimer <= 0 && !katanaEquipped) {
      activeEquipmentMode = 'grapple';
      pendingGrappleFire = false;
      pendingEquipmentMode = null;
      applyEquipmentVisibility();
      updateWeaponUI();
      updateHotbarUI();
      fireGrappleNow();
    } else {
      updateHotbarUI();
    }
    return;
  }
  fireGrappleNow();
}

function findRelayLanding(object) {
  for(let node=object;node;node=node.parent)if(node.userData?.grappleLanding)return node.userData.grappleLanding;
  return null;
}
let grapplePreview=null;
function visibleGrappleHit() {
  camera.updateMatrixWorld(true);grappleRaycaster.setFromCamera(new THREE.Vector2(0,0),camera);
  // Broad-phase uses streamed chunks; a reticle scan never traverses the city.
  const candidates=[];
  for(const [key,root] of chunkRoots) {
    if(!root.visible)continue;
    const [gx,gz]=key.split(',').map(Number);
    if(Math.hypot(gx*spacing-player.x,gz*spacing-player.z)<grappleRaycaster.far+96)candidates.push(root);
  }
  candidates.push(firstShiftWorld.root);
  for(const car of [...traffic,...streetCars,...policeAirPatrols,...skyHighwayCars]) {
    if(car.group.visible && car.group.position.distanceTo(camera.position)<grappleRaycaster.far+12)candidates.push(car.group);
  }
  const hits=grappleRaycaster.intersectObjects(candidates,true);
  const hit=hits.find(h=>{
    if(!h.object?.isMesh || h.distance<1.8 || h.distance>grappleRaycaster.far || !h.face)return false;
    for(let node=h.object;node;node=node.parent)if(!node.visible || node.userData?.grappleIgnore)return false;
    const materials=Array.isArray(h.object.material)?h.object.material:[h.object.material];
    if(materials.every(m=>m?.transparent && (m.opacity<.35 || m.depthWrite===false)))return false;
    const standingRelay=findRelayLanding(h.object);
    if(standingRelay && h.distance<9 && Math.abs(player.y-PLAYER_EYE_HEIGHT-standingRelay.y)<1.5)return false;
    return true;
  });
  if(hit) {
    const vehicle=findHookableVehicle(hit.object),building=findHookableBuilding(hit.object);
    // Vehicles remain solid occluders, but the launcher only attaches to fixed
    // architecture. A patrol or its light cannot become a moving aim-assist anchor.
    if(vehicle)return null;
    if(building&&hit.point.y>1.35)return hit;
  }
  // A small, honest cone assists only the four authored cyan relay bars. Solid
  // geometry still occludes the target; it cannot lock through a wall.
  for(const anchor of firstShiftWorld.anchors) {
    const point=anchor.getWorldPosition(new THREE.Vector3()),direction=point.clone().sub(camera.position),distance=direction.length();
    if(distance<2 || distance>grappleRaycaster.far || direction.normalize().dot(grappleRaycaster.ray.direction)<.9985)continue;
    if(segmentBlocked(camera.position,point,collisionBoxes.filter(b=>b.enabled!==false),.06))continue;
    return {object:anchor,point,distance,face:{normal:new THREE.Vector3(0,1,0)}};
  }
  return null;
}
function updateGrapplePreview() {
  if(!isLocked || activeInterior || drivenVehicle || storyLift.active || activeEquipmentMode!=='grapple' || grappleState.active) {
    grapplePreview=null;$('crosshair')?.removeAttribute('data-anchor');return;
  }
  const hit=visibleGrappleHit();
  grapplePreview=hit?{distance:Math.round(hit.distance),name:findRelayLanding(hit.object)?.name || (findHookableVehicle(hit.object)?'MOVING VEHICLE':'SOLID ANCHOR')}:null;
  const crosshair=$('crosshair');if(crosshair){crosshair.dataset.anchor=hit?'ready':'none';crosshair.style.color=hit?'#68ffe7':'';crosshair.title=hit?`${grapplePreview.name} / ${grapplePreview.distance}m / F`:'';}
  const label=$('weapon-status');if(label)label.textContent=hit?`GRAPPLE / ${grapplePreview.name} · ${grapplePreview.distance}m · F`:'GRAPPLE / AIM AT A SOLID ANCHOR · 118m';
}

function fireGrappleNow() {
  if (drivenVehicle || activeEquipmentMode !== 'grapple') return;
  if (activeInterior) { setToast('GRAPPLE DISABLED INSIDE STRUCTURES'); return; }
  if (roofMode) { roofMode = false; currentEntry = null; setToast('ROOFTOP LEAP  ·  GRAPPLE SYSTEM ARMED'); }
  if (grappleState.active) { releaseGrapple(true); return; }

  grappleRig.updateMatrixWorld(true);
  const hit=visibleGrappleHit();
  if (!hit) { setToast('NO SOLID ANCHOR  ·  AIM AT A BUILDING OR VEHICLE'); return; }

  const vehicle = findHookableVehicle(hit.object);
  hit.object.updateWorldMatrix(true, false);
  grappleState.active = true;
  grappleState.phase = 'firing';
  grappleState.anchor.copy(hit.point);
  grappleState.landing=findRelayLanding(hit.object);
  if(grappleState.landing)grappleState.anchor.set(grappleState.landing.x,grappleState.landing.y+4.6,grappleState.landing.z);
  grappleState.approach=null;
  if(grappleState.landing && player.y-PLAYER_EYE_HEIGHT<grappleState.landing.y+.5) {
    const landing=grappleState.landing,dx=player.x-landing.x,dz=player.z-landing.z,d=Math.hypot(dx,dz)||1;
    // First winch up beside the platform, then over its edge. A straight line
    // to the center would trap the courier underneath a collision-correct roof.
    for(let radius=5.2;radius<=24;radius+=1.2) {
      const x=landing.x+dx/d*radius,z=landing.z+dz/d*radius;
      if(!collides(x,z,landing.y-.7)) {grappleState.approach=new THREE.Vector3(x,landing.y+5.2,z);break;}
    }
  }
  grappleState.anchorNormal.copy(hit.face.normal);
  const surfaceMatrix = hit.object.matrixWorld.clone();
  if (hit.object.isInstancedMesh && hit.instanceId !== undefined) {
    const instanceMatrix = new THREE.Matrix4(); hit.object.getMatrixAt(hit.instanceId,instanceMatrix);
    surfaceMatrix.multiply(instanceMatrix);
  }
  grappleScratch.normalMatrix.getNormalMatrix(surfaceMatrix);
  grappleState.anchorNormal.applyMatrix3(grappleScratch.normalMatrix).normalize();
  grappleState.movingObject = vehicle;
  if (vehicle) {
    vehicle.updateWorldMatrix(true, false);
    grappleState.localAnchor.copy(vehicle.worldToLocal(hit.point.clone()));
    // Store the surface normal in the vehicle group's local frame (not the
    // child-mesh frame), because the moving anchor is updated from the group.
    grappleScratch.normalMatrix.getNormalMatrix(vehicle.matrixWorld);
    const inverseVehicleNormalMatrix = grappleScratch.normalMatrix.clone().invert();
    grappleState.localAnchorNormal.copy(grappleState.anchorNormal).applyMatrix3(inverseVehicleNormalMatrix).normalize();
  }

  grappleMuzzle.getWorldPosition(grappleState.start);
  const playerToAnchor = Math.hypot(hit.point.x - player.x, hit.point.y - player.y, hit.point.z - player.z);
  grappleState.ropeLength = Math.max(4.6, playerToAnchor * 1.025);
  grappleState.lastDistance = playerToAnchor;
  grappleState.targetName = grappleState.landing?.name || (vehicle ? 'MOVING VEHICLE' : 'BUILDING ANCHOR');
  if(story.stage===2 || story.stage===3)story.route='roof';
  grappleState.fireElapsed = 0;
  grappleState.fireDuration = THREE.MathUtils.clamp(grappleState.start.distanceTo(hit.point) / 165, 0.12, 0.34);
  grappleState.recoil = 1;
  grappleHookModel.position.copy(grappleState.start);
  grappleScratch.direction.subVectors(grappleState.anchor, grappleState.start).normalize();
  grappleHookModel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), grappleScratch.direction);
  grappleHookModel.visible = true;
  grappleImpactRing.visible = false;
  grappleCable.visible = true;
  onGround = false;
  updateGrappleLine();
  updateWeaponUI();
  setToast('GRAPPLE FIRED  ·  ANCHOR IN FLIGHT');
}

function releaseGrapple(launch = true) {
  if (!grappleState.active) return;
  const wasAttached = grappleState.phase === 'attached';
  grappleState.active = false;
  grappleState.phase = 'idle';
  grappleState.movingObject = null;
  grappleState.ropeLength = 0;
  keys.KeyR = false;
  grappleCable.visible = false;
  grappleHookModel.visible = false;
  grappleImpactRing.visible = false;
  if (launch && wasAttached) {
    // Preserve tangential momentum, then add a modest release impulse.
    player.vx += -Math.sin(yaw) * 5.8;
    player.vz += -Math.cos(yaw) * 5.8;
    verticalVelocity = Math.max(verticalVelocity, 2.4);
    onGround = false;
  }
  updateWeaponUI();
  setToast('GRAPPLE RELEASED');
}

function grapplePullPoint() {
  if(grappleState.approach && player.y-PLAYER_EYE_HEIGHT>=grappleState.landing.y+.5)grappleState.approach=null;
  return grappleState.approach || grappleState.anchor;
}
function updateGrapple(dt) {
  if (!grappleState.active) return;

  if (grappleState.movingObject) {
    if (!grappleState.movingObject.parent) {
      releaseGrapple(false);
      return;
    }
    grappleState.movingObject.updateMatrixWorld(true);
    grappleState.anchor.copy(grappleState.movingObject.localToWorld(grappleState.localAnchor.clone()));
    grappleScratch.normalMatrix.getNormalMatrix(grappleState.movingObject.matrixWorld);
    grappleState.anchorNormal.copy(grappleState.localAnchorNormal).applyMatrix3(grappleScratch.normalMatrix).normalize();
  }

  if (grappleState.phase === 'firing') {
    grappleState.fireElapsed += dt;
    const t = THREE.MathUtils.clamp(grappleState.fireElapsed / grappleState.fireDuration, 0, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    grappleHookModel.position.lerpVectors(grappleState.start, grappleState.anchor, eased);
    grappleScratch.direction.subVectors(grappleState.anchor, grappleState.start).normalize();
    grappleHookModel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), grappleScratch.direction);
    updateGrappleLine();
    if (t >= 1) {
      grappleState.phase = 'attached';
      // Start with a small amount of slack so the first solver step is stable.
      const currentDistance = Math.hypot(grappleState.anchor.x - player.x, grappleState.anchor.y - player.y, grappleState.anchor.z - player.z);
      grappleState.ropeLength = Math.max(4.6, Math.min(grappleState.ropeLength, currentDistance * 1.025));
      grappleHookModel.position.copy(grappleState.anchor).addScaledVector(grappleState.anchorNormal, 0.035);
      grappleImpactRing.position.copy(grappleState.anchor).addScaledVector(grappleState.anchorNormal, 0.025);
      grappleImpactRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), grappleState.anchorNormal);
      grappleImpactRing.visible = true;
      updateWeaponUI();
      setToast(`GRAPPLE LOCKED  ·  AUTO-REEL ENGAGED  ·  PRESS F OR SPACE TO BREAK AWAY`);
    }
    return;
  }

  if (grappleState.phase !== 'attached') return;
  // Automatic traversal winch: every successful latch starts pulling the
  // courier toward the anchor. The contracting rope plus directional
  // acceleration produces a fast, continuous zip instead of requiring R.
  const pullPoint=grapplePullPoint();
  const dx = pullPoint.x - player.x;
  const dy = pullPoint.y - player.y;
  const dz = pullPoint.z - player.z;
  const distance = Math.max(0.001, Math.hypot(dx, dy, dz));
  grappleState.lastDistance = distance;
  const pullX = dx / distance;
  const pullY = dy / distance;
  const pullZ = dz / distance;
  const minRopeLength = 2.85;
  const reelRate = distance > 24 ? 48.0 : 36.0;
  grappleState.ropeLength = Math.max(minRopeLength, Math.min(distance, grappleState.ropeLength - reelRate * dt));
  grappleSpool.rotation.x -= (reelRate / 0.11) * dt;

  // Accelerate along the tether while preserving tangential velocity, so the
  // player is drawn rapidly toward rooftops and can still steer the approach.
  const radialSpeed = player.vx * pullX + verticalVelocity * pullY + player.vz * pullZ;
  const targetPullSpeed = Math.min(58, Math.max(4, (distance-2.6)*1.8));
  if (distance < 11) { const brake=Math.exp(-3.4*dt);player.vx*=brake;player.vz*=brake;verticalVelocity*=brake; }
  const pullAcceleration = THREE.MathUtils.clamp(62 + distance * 0.20, 62, 88);
  if (radialSpeed < targetPullSpeed) {
    const impulse = Math.min(targetPullSpeed - radialSpeed, pullAcceleration * dt);
    player.vx += pullX * impulse;
    verticalVelocity += pullY * impulse;
    player.vz += pullZ * impulse;
  }
  if(grappleState.landing && Math.hypot(player.x-grappleState.landing.x,player.z-grappleState.landing.z)<2.6 && player.y-PLAYER_EYE_HEIGHT>grappleState.landing.y+.05 && distance<5.0) {
    releaseGrapple(false);player.vx*=.2;player.vz*=.2;verticalVelocity=Math.min(verticalVelocity,0);setToast('RELAY REACHED / RELEASED FOR A SOFT LANDING');
  }
  updateWeaponUI();
  updateGrappleLine();
}

function updateGrappleLine() {
  if (!grappleState.active) return;
  grappleRig.updateMatrixWorld(true);
  grappleMuzzle.getWorldPosition(grappleScratch.muzzle);
  if (grappleState.phase === 'firing') grappleScratch.end.copy(grappleHookModel.position);
  else grappleScratch.end.copy(grappleState.anchor).addScaledVector(grappleState.anchorNormal, 0.035);

  const start = grappleScratch.muzzle;
  const end = grappleScratch.end;
  const slack = grappleState.phase === 'attached' ? Math.max(0, grappleState.ropeLength - start.distanceTo(end)) : 0;
  const sag = Math.min(1.15, 0.025 + slack * 0.10 + start.distanceTo(end) * 0.0011);
  grappleScratch.control.copy(start).add(end).multiplyScalar(0.5);
  grappleScratch.control.y -= sag;
  grappleScratch.control.x += Math.sin(gameElapsed * 3.2) * Math.min(0.12, sag * 0.12);

  const positions = grappleCableGeometry.attributes.position.array;
  const normals = grappleCableGeometry.attributes.normal.array;
  for (let i = 0; i <= ROPE_SEGMENTS; i++) {
    const u = i / ROPE_SEGMENTS;
    const oneMinus = 1 - u;
    grappleScratch.center.copy(start).multiplyScalar(oneMinus * oneMinus)
      .addScaledVector(grappleScratch.control, 2 * oneMinus * u)
      .addScaledVector(end, u * u);
    grappleScratch.curveDelta.subVectors(end, grappleScratch.control);
    grappleScratch.tangent.copy(grappleScratch.control).sub(start).multiplyScalar(2 * oneMinus)
      .addScaledVector(grappleScratch.curveDelta, 2 * u).normalize();
    grappleScratch.axis.copy(Math.abs(grappleScratch.tangent.y) > 0.92 ? grappleScratch.xAxis : grappleScratch.up);
    grappleScratch.normalA.crossVectors(grappleScratch.tangent, grappleScratch.axis).normalize();
    grappleScratch.normalB.crossVectors(grappleScratch.tangent, grappleScratch.normalA).normalize();
    for (let j = 0; j <= ROPE_RADIAL; j++) {
      const angle = (j / ROPE_RADIAL) * Math.PI * 2;
      grappleScratch.radial.copy(grappleScratch.normalA).multiplyScalar(Math.cos(angle))
        .addScaledVector(grappleScratch.normalB, Math.sin(angle)).normalize();
      const index = (i * (ROPE_RADIAL + 1) + j) * 3;
      positions[index] = grappleScratch.center.x + grappleScratch.radial.x * 0.032;
      positions[index + 1] = grappleScratch.center.y + grappleScratch.radial.y * 0.032;
      positions[index + 2] = grappleScratch.center.z + grappleScratch.radial.z * 0.032;
      normals[index] = grappleScratch.radial.x;
      normals[index + 1] = grappleScratch.radial.y;
      normals[index + 2] = grappleScratch.radial.z;
    }
  }
  grappleCableGeometry.attributes.position.needsUpdate = true;
  grappleCableGeometry.attributes.normal.needsUpdate = true;
}

function constrainGrapplePosition() {
  if (!grappleState.active || grappleState.phase !== 'attached') return;

  // Solve the maximum rope length after movement/gravity integration. Multiple
  // passes keep the rope stable at high swing speeds without a springy jitter.
  const pullPoint=grapplePullPoint();
  for (let pass = 0; pass < 3; pass++) {
    const dx = player.x - pullPoint.x;
    const dy = player.y - pullPoint.y;
    const dz = player.z - pullPoint.z;
    const distance = Math.max(0.001, Math.hypot(dx, dy, dz));
    if (distance <= grappleState.ropeLength + 0.001) break;

    const nx = dx / distance, ny = dy / distance, nz = dz / distance;
    const correction = distance - grappleState.ropeLength;
    const targetX = player.x - nx * correction;
    const targetY = player.y - ny * correction;
    const targetZ = player.z - nz * correction;

    // Prefer the full correction. If a building blocks the direct line, solve
    // each axis separately and never project the capsule through solid walls.
    // Sweep the correction in short increments. A large one-frame projection
    // can tunnel through a wall or get rejected wholesale by a collider; the
    // sweep lets the player slide along the façade while the tether stays taut.
    const deltaX = targetX - player.x;
    const deltaY = targetY - player.y;
    const deltaZ = targetZ - player.z;
    const sweepSteps = Math.max(1, Math.ceil(Math.max(Math.abs(deltaX), Math.abs(deltaY), Math.abs(deltaZ)) / 0.28));
    const incX = deltaX / sweepSteps;
    const incY = deltaY / sweepSteps;
    const incZ = deltaZ / sweepSteps;
    for (let step = 0; step < sweepSteps; step++) {
      const nextY = player.y + incY;
      if (activeInterior || !collides(player.x, player.z, nextY - PLAYER_EYE_HEIGHT)) player.y = nextY;
      else verticalVelocity = Math.min(0, verticalVelocity);

      const nextX = player.x + incX;
      if (activeInterior || !collides(nextX, player.z, player.y - PLAYER_EYE_HEIGHT)) player.x = nextX;
      else player.vx = 0;

      const nextZ = player.z + incZ;
      if (activeInterior || !collides(player.x, nextZ, player.y - PLAYER_EYE_HEIGHT)) player.z = nextZ;
      else player.vz = 0;
    }

    // A rope can pull, but cannot push. Remove only velocity directed outward
    // along the tether; preserve the tangential component that creates swing.
    const radialVelocity = player.vx * nx + verticalVelocity * ny + player.vz * nz;
    if (radialVelocity > 0) {
      player.vx -= nx * radialVelocity;
      verticalVelocity -= ny * radialVelocity;
      player.vz -= nz * radialVelocity;
    }
  }
  updateGrappleLine();
}

function updateHealthUI() {
  const fill = $('health-fill');
  const value = $('health-value');
  if (fill) fill.style.width = `${Math.max(0, playerHealth)}%`;
  if (value) value.textContent = String(Math.max(0, Math.ceil(playerHealth))).padStart(3, '0');
  const panel = $('health-panel');
  if (panel) panel.classList.toggle('critical', playerHealth <= 30);
}
function updateStaminaUI() {
  const fill = $('stamina-fill');
  const value = $('stamina-value');
  if (fill) fill.style.width = `${Math.max(0, playerStamina)}%`;
  if (value) value.textContent = `${Math.round(Math.max(0, playerStamina))}%`;
  const panel = $('stamina-panel');
  if (panel) panel.classList.toggle('depleted', playerStamina <= 12);
}
function showDamageFlash() {
  const flash = $('damage-flash');
  if (!flash) return;
  flash.classList.remove('active');
  void flash.offsetWidth;
  flash.classList.add('active');
}
function updateNpcHealthUI() {
  const panel = $('npc-health-panel');
  if (!panel || !lastNpcTarget) return;
  const npc = lastNpcTarget.npc;
  if (gameElapsed > lastNpcTarget.expires) {
    panel.classList.add('hidden');
    return;
  }
  const name = npc.name || (npc.faction === 'kabuki' ? 'KABUKI WARD RESIDENT' : 'CITY PEDESTRIAN');
  const current = Math.max(0, Math.ceil(npc.health));
  const maximum = Math.max(1, npc.maxHealth || 100);
  $('npc-health-name').textContent = name.toUpperCase();
  $('npc-health-value').textContent = `${current} / ${maximum} HP`;
  $('npc-health-fill').style.width = `${Math.max(0, current / maximum * 100)}%`;
  $('npc-health-state').textContent = !npc.alive ? 'DOWN / RECOVERING' : npc.isHostile ? 'HOSTILE / ENGAGED' : npc.health < maximum ? 'WOUNDED' : 'TARGET';
  panel.classList.remove('hidden');
}
let playerCombatInvulnerableUntil = 0;
function reportCrime(crime, severity = 1) {
  const location = { x:player.x, y:player.y, z:player.z };
  const witnesses = activeInterior ? [] : citizens.filter(actor => actor.alive && canObserve({x:actor.mesh.position.x,y:1.7,z:actor.mesh.position.z}, location, collisionBoxes, actor.securityType ? 95 : 45));
  const crowdWitness = !activeInterior && activeCrowdAgents.some(actor => actor.alive && canObserve({x:actor.x,y:1.7,z:actor.z},location,collisionBoxes,35));
  const event = { id:`PLAYER-${simulationEvents.length + 1}-${Math.round(gameElapsed*100)}`, type:crime, severity, x:player.x, z:player.z, createdAt:gameElapsed, witnesses:witnesses.map(actor=>actor.name), state:witnesses.length || crowdWitness ? 'REPORTED' : 'UNREPORTED' };
  if (crowdWitness) event.witnesses.push('STREET WITNESS');
  simulationEvents.push(event); if (simulationEvents.length > 40) simulationEvents.shift();
  if (event.state === 'UNREPORTED') { setToast(`${crime}  ·  NO WITNESS REPORT`); return; }
  warrantSystem.heat = THREE.MathUtils.clamp(warrantSystem.heat + severity, 0, 5);
  warrantSystem.lastCrimeAt = gameElapsed;
  warrantSystem.lastCrime = crime;
  warrantSystem.lastKnownX = player.x; warrantSystem.lastKnownZ = player.z;
  warrantSystem.clearToastShown = false; warrantSystem.state = 'SEARCHING';
  recordLiveCitywireCrime({district:districtFor(player.x,player.z), headline:`${crime} / WITNESS REPORT RECEIVED`, category:crime, x:player.x,z:player.z,eventId:event.id,script:`CityWire. A witness has reported ${crime.toLowerCase()} in ${districtFor(player.x,player.z)}. Dispatch is investigating the last reported location.`});
  updateWarrantUI();
  setToast(`${crime} REPORTED  ·  WARRANT ${'★'.repeat(Math.ceil(warrantSystem.heat))}`);
}

function updateWarrantUI() {
  const panel = $('warrant-panel');
  if (!panel) return;
  panel.classList.toggle('hidden', warrantSystem.heat <= 0.01);
  const stars = $('warrant-stars');
  const state = $('warrant-state');
  const detail = $('warrant-detail');
  if (stars) stars.textContent = `${'★'.repeat(Math.ceil(warrantSystem.heat))}${'☆'.repeat(5-Math.ceil(warrantSystem.heat))}`;
  if (state) state.textContent = activeInterior === 'undercity' && undercityHidden ? 'HIDEOUT / SIGNAL SHIELDED' : (warrantSystem.state === 'PURSUIT' ? 'POLICE PURSUIT' : warrantSystem.state === 'DISSOLVING' ? 'WARRANT DISSOLVING' : 'LAST-SEEN SEARCH');
  if (detail) detail.textContent = activeInterior === 'undercity'
    ? 'UNDERGROUND SERVICE NETWORK  ·  POLICE RADAR BLOCKED'
    : warrantSystem.detected
      ? `VISUAL CONTACT  ·  ${Math.round(warrantSystem.nearestRadarDistance)}m TO NEAREST UNIT`
      : `OUT OF SIGHT  ·  ${warrantSystem.lastCrime || 'UNRESOLVED INCIDENT'}`;
}
function updateWarrantSystem(dt, elapsed) {
  if (warrantSystem.heat <= 0.01) {
    warrantSystem.heat = 0; warrantSystem.detected = false; warrantSystem.state = 'CLEAN'; warrantSystem.units.length = 0;
    updateWarrantUI(); return;
  }
  const units = [];
  for (const officer of citizens) if (officer.alive && officer.securityType === 'police') units.push({ type: 'OFFICER', x: officer.mesh.position.x, z: officer.mesh.position.z, actor: officer, y:1.7 });
  for (const cruiser of streetCars) if (cruiser.police && !cruiser.destroyed) units.push({ type: 'CRUISER', x: cruiser.group.position.x, z: cruiser.group.position.z, actor: cruiser, y:1.9 });
  for (const interceptor of policeAirPatrols) units.push({ type: 'AERIAL', x: interceptor.group.position.x, z: interceptor.group.position.z, actor: interceptor, y:interceptor.group.position.y });
  let nearest = Infinity;
  for (const unit of units) nearest = Math.min(nearest, Math.hypot(unit.x-player.x, unit.z-player.z));
  warrantSystem.units = units;
  warrantSystem.nearestRadarDistance = nearest;
  const detected = !activeInterior && units.some(unit => canObserve(unit, {x:player.x,y:player.y,z:player.z}, collisionBoxes, unit.type === 'AERIAL' ? warrantSystem.radarRadius * 1.3 : warrantSystem.radarRadius));
  warrantSystem.detected = detected;
  if (detected) {
    warrantSystem.lastDetectedAt = elapsed;
    warrantSystem.lastKnownX = player.x;
    warrantSystem.lastKnownZ = player.z;
    warrantSystem.state = 'PURSUIT';
  } else {
    const lastSignal = Math.max(warrantSystem.lastCrimeAt, warrantSystem.lastDetectedAt);
    if (elapsed - lastSignal > 5.5) {
      warrantSystem.state = 'DISSOLVING';
      const dissolveRate = activeInterior === 'undercity' ? (undercityHidden ? 1.05 : 0.62) : 0.34;
      warrantSystem.heat = Math.max(0, warrantSystem.heat - dissolveRate * dt);
    } else warrantSystem.state = 'SEARCHING';
  }
  if (warrantSystem.heat <= 0.01 && !warrantSystem.clearToastShown) {
    warrantSystem.heat = 0; warrantSystem.state = 'CLEAN'; warrantSystem.detected = false;
    warrantSystem.clearToastShown = true;
    setToast('WARRANT CLEARED  ·  POLICE SEARCH LOST YOUR SIGNAL');
  }
  updateWarrantUI();
}
function clearWarrantOnDeath() {
  // Death wipes the active warrant and every live search assignment. This is
  // deliberately separate from the normal off-radar decay timer.
  warrantSystem.heat = 0;
  warrantSystem.state = 'CLEAN';
  warrantSystem.detected = false;
  warrantSystem.lastCrime = '';
  warrantSystem.lastCrimeAt = -Infinity;
  warrantSystem.lastDetectedAt = -Infinity;
  warrantSystem.nearestRadarDistance = Infinity;
  warrantSystem.units.length = 0;
  warrantSystem.lastKnownX = respawnCheckpoint.x;
  warrantSystem.lastKnownZ = respawnCheckpoint.z;
  warrantSystem.clearToastShown = true;
  for (const patrol of policeAirPatrols) patrol.isPursuing = false;
  updateWarrantUI();
}

function applyCombatPlayerDamage(amount, source = 'HOSTILE NPC') {
  if (playerDead || drivenVehicle || amount <= 0 || gameElapsed < playerCombatInvulnerableUntil) return;
  if (courierStatus === 'delivery') parcelIntegrity = Math.max(0, parcelIntegrity - amount * 0.6);
  playerCombatInvulnerableUntil = gameElapsed + 0.48;
  playerHealth = Math.max(0, playerHealth - amount);
  updateHealthUI();
  showDamageFlash();
  if (gameElapsed - combatToastClock > 1.0) {
    combatToastClock = gameElapsed;
    setToast(`${source}  ·  -${Math.round(amount)} HP`);
  }
  if (playerHealth <= 0) {
    playerDead = true;
    clearWarrantOnDeath();
    releaseGrapple(false);
    document.exitPointerLock?.();
    $('death-overlay')?.classList.remove('hidden');
    $('pause-hint')?.classList.add('hidden');
  }
}
function triggerBattleAt(x, z, victim = null) {
  battleIncident.x = x; battleIncident.z = z; battleIncident.until = gameElapsed + 13;
  let securityResponders = 0;
  let kabukiResponders = 0;
  for (const citizen of citizens) {
    if (!citizen.alive || citizen === victim) continue;
    const d = Math.hypot(citizen.mesh.position.x - x, citizen.mesh.position.z - z);
    if (d > 34) continue;
    if (citizen.securityType && securityResponders < 5) {
      securityResponders++;
      citizen.isHostile = true;
      citizen.aggroUntil = Math.max(citizen.aggroUntil || 0, gameElapsed + 18);
      citizen.lastSeenPlayer = gameElapsed;
      citizen.aiState = 'ALERT';
    } else if (citizen.faction === 'kabuki' && kabukiResponders < 6) {
      kabukiResponders++;
      citizen.isHostile = true;
      citizen.aggroUntil = Math.max(citizen.aggroUntil || 0, gameElapsed + 18);
      citizen.lastSeenPlayer = gameElapsed;
      citizen.aiState = 'ALERT';
    } else if (!citizen.important && d < 22) {
      citizen.fleeUntil = Math.max(citizen.fleeUntil || 0, gameElapsed + 7.5);
      citizen.aiState = 'FLEE';
    }
  }
  let crowdResponders = 0;
  for (const agent of activeCrowdAgents) {
    if (!agent.alive || agent === victim) continue;
    const d = Math.hypot(agent.x - x, agent.z - z);
    if (d > 28) continue;
    if (agent.hasKatana && crowdResponders < 6) {
      crowdResponders++;
      agent.isHostile = true;
      agent.aggroUntil = Math.max(agent.aggroUntil || 0, gameElapsed + 16);
    } else if (!agent.hasKatana && d < 20) agent.fleeUntil = Math.max(agent.fleeUntil || 0, gameElapsed + 6.5);
  }
}
function applyNpcDamage(npc, damage, source = 'KATANA') {
  if (!npc || !npc.alive) return;
  reportCrime('ASSAULT', damage >= 75 ? 1.45 : 0.9);
  npc.health = Math.max(0, npc.health - damage);
  npc.lastHitAt = gameElapsed;
  lastNpcTarget = { npc, expires: gameElapsed + 4.5 };
  if (npc.isCrowdAgent) {
    npc.isHostile = !!npc.hasKatana;
    npc.aggroUntil = npc.hasKatana ? gameElapsed + 18 : 0;
    if (!npc.hasKatana) npc.fleeUntil = gameElapsed + 7;
    if (npc.health <= 0) { npc.alive = false; npc.respawnAt = gameElapsed + 24; npc.isHostile = false; }
  } else {
    npc.isHostile = !!(npc.hasKatana || npc.securityType);
    npc.aggroUntil = npc.isHostile ? gameElapsed + 18 : 0;
    if (!npc.isHostile) npc.fleeUntil = gameElapsed + 7;
    if (npc.mesh.userData.npcKatana) setNpcKatanaDrawn(npc, npc.isHostile);
    if (npc.health <= 0) {
      npc.alive = false; npc.respawnAt = gameElapsed + (npc.important ? 16 : 25);
      npc.mesh.visible = false;
    }
  }
  triggerBattleAt(npc.isCrowdAgent ? npc.x : npc.mesh.position.x, npc.isCrowdAgent ? npc.z : npc.mesh.position.z, npc);
  updateNpcHealthUI();
  if (npc.health <= 0) setToast(`${npc.name || 'KABUKI RESIDENT'}  ·  DOWN`);
  else if (npc.isHostile) setToast(`${npc.name || 'KABUKI RESIDENT'}  ·  HOSTILE RESPONSE`);
  else setToast(`${npc.name || 'CITIZEN'}  ·  ${Math.ceil(npc.health)} HP`);
}
function applyFallDamage(impactSpeed) {
  if (impactSpeed <= FALL_DAMAGE_THRESHOLD || playerDead) return;
  const damage = Math.min(100, Math.round((impactSpeed - FALL_DAMAGE_THRESHOLD) * 3.35));
  if (damage <= 0) return;
  if (courierStatus === 'delivery') parcelIntegrity = Math.max(0, parcelIntegrity - damage);
  damageStoryParcel(damage*.8);
  playerHealth = Math.max(0, playerHealth - damage);
  updateHealthUI();
  showDamageFlash();
  setToast(`HARD LANDING  ·  -${damage} HP`);
  if (playerHealth <= 0) {
    playerDead = true;
    clearWarrantOnDeath();
    releaseGrapple(false);
    document.exitPointerLock?.();
    $('death-overlay')?.classList.remove('hidden');
    $('pause-hint')?.classList.add('hidden');
  }
}
function respawnPlayer() {
  storyLift.active=false;firstShiftWorld.setLiftHeight(0);landingFeedback=0;
  if (story.stage===2 || story.stage===3) story.integrity=Math.max(0,story.integrity-12);
  // A respawn is an atomic return to walking; transit may not overwrite it next frame.
  metroRiding = false; metroRideDestination = null; metroRideTimer = 0;
  metroRideDuration = 0; metroLookYaw = 0; metroLookPitch = 0;
  metroCabinRoot.visible = false;
  $('metro-route-panel')?.classList.add('hidden');
  physicsClock.reset();
  clearWarrantOnDeath();
  if (courierStatus === 'delivery') parcelIntegrity = Math.max(0, parcelIntegrity - 20);
  // Manual respawn is also the escape hatch for getting unstuck. If the player
  // is driving, cleanly hand the vehicle back to the traffic simulation first.
  playerDead = false;
  if (drivenVehicle) exitVehicle();
  if (grappleState.active) releaseGrapple(false);
  for (const key of Object.keys(keys)) keys[key] = false;
  playerHealth = 100;
  playerStamina = 100;
  playerCombatInvulnerableUntil = gameElapsed + 1.0;
  $('npc-health-panel')?.classList.add('hidden');
  updateStaminaUI();
  activeInterior = null;
  currentEntry = null;
  undercityHidden = false; currentUndercityEntrance = null;
  interiorLevel = 0;
  roofMode = false;
  for (const root of interiorRoots.values()) root.visible = false;
  world.visible = true;
  rain.visible = gameWeather === 'RAIN' || gameWeather === 'STORM';
  traffic.forEach(car => { car.group.visible = true; });
  // Restore exterior traffic and patrols if respawning from a hidden interior.
  for (const car of streetCars) car.group.visible = !car.destroyed;
  for (const car of skyHighwayCars) car.group.visible = !car.destroyed;
  for (const patrol of policeAirPatrols) patrol.group.visible = true;
  player.x = respawnCheckpoint.x;
  player.z = respawnCheckpoint.z;
  player.y = respawnCheckpoint.y;
  player.vx = 0; player.vz = 0; verticalVelocity = 0;
  yaw = respawnCheckpoint.yaw; pitch = respawnCheckpoint.pitch;
  onGround = true;
  grappleState.active = false;
  grappleState.phase = 'idle';
  grappleState.movingObject = null;
  grappleCable.visible = false;
  grappleHookModel.visible = false;
  grappleImpactRing.visible = false;
  pendingGrappleFire = false;
  katanaSwingTimer = 0;
  $('death-overlay')?.classList.add('hidden');
  $('pause-hint')?.classList.add('hidden');
  if (vehicleHud) vehicleHud.classList.add('hidden');
  camera.position.set(player.x, player.y, player.z);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  applyEquipmentVisibility();
  updateWeaponUI();
  updateHealthUI();
  updateChunkStreaming(true);
  updateDistrict();
  setToast('RESPAWNED  ·  COURIER BACK ONLINE');
}
$('respawn-button')?.addEventListener('click', () => { respawnPlayer(); if (!isLocked) lockPointer(); });
function updateRespawnCheckpoint() {
  // Keep the last safe street-level spot; rooftops and mid-air positions are
  // intentionally not checkpoints so a respawn never places the player over a void.
  if (!activeInterior && onGround && player.y <= PLAYER_EYE_HEIGHT + 0.32 && !playerDead) {
    respawnCheckpoint.x = player.x;
    respawnCheckpoint.z = player.z;
    respawnCheckpoint.y = player.y;
    respawnCheckpoint.yaw = yaw;
    respawnCheckpoint.pitch = pitch;
  }
}

// Persistent game-state and interaction systems.
let activeInterior = null;
let currentEntry = null;
let undercityHidden = false;
let currentUndercityEntrance = null;
let interiorLevel = 0;
let roofMode = false;
let currentTarget = null;
let modalActionHandler = null;
let gameWeather = 'RAIN';
let missionStage = 0; // 0 not accepted, 1 retrieve data, 2 return to Kira, 3 complete
const STARTER_WALLET = 1500;
let credits = STARTER_WALLET;
let reputation = 0;
let katanaOwned = false;
let katanaEquipped = false;
let katanaCooldown = 0;
let katanaSwingTimer = 0;
let katanaTransitionTimer = 0;
let katanaTransitionDirection = 0; // +1 draw, -1 sheathe
const KATANA_TRANSITION_DURATION = 0.42;
const KATANA_SWING_DURATION = 0.28;
try { katanaOwned = localStorage.getItem('neon-katana-owned') === 'true'; } catch (_) {}
let rooftopSignalFound = false;

// First-person weapon viewmodel. These meshes are attached to the camera and
// use depthTest=false so nearby walls cannot hide the weapon inside the player.
const katanaView = new THREE.Group();
katanaView.name = 'katana-first-person-view-model';
katanaView.renderOrder = 900;
const katanaSteel = new THREE.MeshStandardMaterial({color:0xdce8ed, metalness:0.94, roughness:0.17, emissive:0x18242b, emissiveIntensity:0.24, depthTest:false, depthWrite:false});
const katanaEdgeMat = new THREE.MeshBasicMaterial({color:0xf1ffff, depthTest:false, depthWrite:false, toneMapped:false});
const katanaHamonMat = new THREE.MeshBasicMaterial({color:0x8df9f2, depthTest:false, depthWrite:false, toneMapped:false});
const katanaGrip = new THREE.MeshStandardMaterial({color:0x201d25, roughness:0.82, metalness:0.12, depthTest:false, depthWrite:false});
const katanaGuard = new THREE.MeshStandardMaterial({color:0xb58c52, roughness:0.38, metalness:0.78, depthTest:false, depthWrite:false});
const katanaGlove = new THREE.MeshStandardMaterial({color:0x171c25, roughness:0.88, metalness:0.08, depthTest:false, depthWrite:false});
const katanaSleeve = new THREE.MeshStandardMaterial({color:0x202b38, roughness:0.82, metalness:0.16, depthTest:false, depthWrite:false});
const katanaCuff = new THREE.MeshStandardMaterial({color:0x9b3d43, roughness:0.55, metalness:0.3, depthTest:false, depthWrite:false});

// Slightly curved, tapered blade rather than a rectangular bar.
const bladeShape = new THREE.Shape();
bladeShape.moveTo(-0.046, 0.02);
bladeShape.lineTo(0.046, 0.02);
bladeShape.quadraticCurveTo(0.058, 0.40, 0.047, 0.77);
bladeShape.quadraticCurveTo(0.038, 1.13, -0.012, 1.39);
bladeShape.lineTo(-0.056, 1.35);
bladeShape.quadraticCurveTo(-0.018, 1.08, -0.018, 0.75);
bladeShape.quadraticCurveTo(-0.012, 0.36, -0.046, 0.02);
const bladeGeometry = new THREE.ExtrudeGeometry(bladeShape, {depth:0.046, bevelEnabled:true, bevelSegments:2, steps:1, bevelSize:0.009, bevelThickness:0.009, curveSegments:10});
bladeGeometry.computeVertexNormals();
const katanaBlade = new THREE.Mesh(bladeGeometry, katanaSteel);
katanaBlade.position.z = -0.018;
katanaBlade.renderOrder = 901;
katanaView.add(katanaBlade);

// Bright spine line and fine cutting edge catch light during the swing.
const hamonCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.012,0.16,0.052), new THREE.Vector3(0.016,0.52,0.053),
  new THREE.Vector3(0.018,0.88,0.052), new THREE.Vector3(-0.002,1.19,0.052),
  new THREE.Vector3(-0.027,1.34,0.049)
]);
const katanaHamon = new THREE.Mesh(new THREE.TubeGeometry(hamonCurve,28,0.006,5,false),katanaHamonMat);
katanaHamon.renderOrder = 902; katanaView.add(katanaHamon);
const bladeEdgeCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-0.043,0.12,0.045), new THREE.Vector3(-0.019,0.52,0.048),
  new THREE.Vector3(-0.017,0.83,0.048), new THREE.Vector3(-0.027,1.16,0.047),
  new THREE.Vector3(-0.052,1.34,0.04)
]);
const katanaEdge = new THREE.Mesh(new THREE.TubeGeometry(bladeEdgeCurve,24,0.004,4,false),katanaEdgeMat);
katanaEdge.renderOrder = 903; katanaView.add(katanaEdge);

// Oval tsuba, wrapped grip and pommel details.
const katanaTsuba = new THREE.Mesh(new THREE.TorusGeometry(0.145,0.019,7,24),katanaGuard);
katanaTsuba.position.set(0,0.075,0.012); katanaTsuba.rotation.x=Math.PI/2; katanaTsuba.scale.set(1,0.72,1); katanaTsuba.renderOrder=904; katanaView.add(katanaTsuba);
const katanaHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.062,0.071,0.52,10),katanaGrip);
katanaHandle.position.set(0,-0.215,0.008); katanaHandle.rotation.z=-0.10; katanaHandle.renderOrder=904; katanaView.add(katanaHandle);
const katanaPommel = new THREE.Mesh(new THREE.SphereGeometry(0.074,10,8),katanaGuard);
katanaPommel.position.set(0,-0.49,0.012); katanaPommel.scale.set(0.94,0.62,0.82); katanaPommel.renderOrder=905; katanaView.add(katanaPommel);
for (let i=0;i<5;i++) {
  const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.066,0.006,4,12),katanaGuard);
  wrap.position.set(0,-0.07-i*0.075,0.012); wrap.rotation.x=Math.PI/2; wrap.renderOrder=905; katanaView.add(wrap);
}

// Visible courier sleeve, cuff and gloved hand gripping the hilt.
const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.105,0.155,0.66,9),katanaSleeve);
forearm.position.set(0.19,-0.68,0.12); forearm.rotation.z=-0.34; forearm.renderOrder=906; katanaView.add(forearm);
const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.125,0.132,0.105,10),katanaCuff);
cuff.position.set(0.105,-0.405,0.13); cuff.rotation.z=-0.34; cuff.renderOrder=907; katanaView.add(cuff);
const palm = new THREE.Mesh(new THREE.SphereGeometry(0.112,12,10),katanaGlove);
palm.position.set(0.012,-0.205,0.125); palm.scale.set(0.92,1.05,0.68); palm.renderOrder=908; katanaView.add(palm);
for (let i=0;i<4;i++) {
  const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.027,0.105,3,6),katanaGlove);
  finger.position.set(-0.058+i*0.039,-0.245,0.198); finger.rotation.z=-0.12; finger.renderOrder=909; katanaView.add(finger);
}
const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.032,0.105,3,6),katanaGlove);
thumb.position.set(0.095,-0.13,0.18); thumb.rotation.z=0.78; thumb.renderOrder=909; katanaView.add(thumb);

const katanaIdlePosition = new THREE.Vector3(0.57,-0.58,-1.17);
const katanaSheathedPosition = new THREE.Vector3(0.91,-1.42,-0.66);
const katanaIdleRotation = new THREE.Euler(0.045,-0.13,-0.62);
const katanaSheathedRotation = new THREE.Euler(1.08,-0.48,-1.04);
katanaView.position.copy(katanaSheathedPosition);
katanaView.rotation.copy(katanaSheathedRotation);
katanaView.visible=false;
camera.add(katanaView);

// Camera-space motion streaks make each attack readable even against bright ads.
const katanaSlashFx = new THREE.Group();
katanaSlashFx.name='katana-slash-afterimage';
const slashCurveA = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.91,-0.59,-1.09), new THREE.Vector3(0.76,-0.08,-1.075),
  new THREE.Vector3(0.39,0.34,-1.06), new THREE.Vector3(-0.14,0.49,-1.055),
  new THREE.Vector3(-0.68,0.25,-1.07), new THREE.Vector3(-0.89,-0.06,-1.09)
]);
const slashMatA = new THREE.MeshBasicMaterial({color:0x8dfcf4,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false,toneMapped:false});
const slashTrailA = new THREE.Mesh(new THREE.TubeGeometry(slashCurveA,42,0.026,7,false),slashMatA);
slashTrailA.renderOrder=990; katanaSlashFx.add(slashTrailA);
const slashMatB = new THREE.MeshBasicMaterial({color:0xf3ffff,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false,toneMapped:false});
const slashTrailB = new THREE.Mesh(new THREE.TubeGeometry(slashCurveA,42,0.008,5,false),slashMatB);
slashTrailB.position.z=-0.012; slashTrailB.renderOrder=991; katanaSlashFx.add(slashTrailB);
katanaSlashFx.visible=false;
camera.add(katanaSlashFx);

function updateHotbarUI() {
  const hotbar = $('equipment-hotbar');
  if (!hotbar) return;
  const selected = pendingEquipmentMode || activeEquipmentMode;
  hotbar.querySelectorAll('[data-equipment]').forEach((button) => {
    const isSelected = button.dataset.equipment === selected;
    button.classList.toggle('selected', isSelected);
    button.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    if (button.dataset.equipment === 'katana') button.classList.toggle('locked', !katanaOwned);
  });
}

function applyEquipmentVisibility() {
  const inVehicle = !!drivenVehicle;
  const showKatana = !inVehicle && activeEquipmentMode === 'katana' && katanaOwned && (katanaEquipped || katanaTransitionTimer > 0);
  const showGrapple = !inVehicle && activeEquipmentMode === 'grapple';
  katanaView.visible = showKatana;
  katanaSlashFx.visible = showKatana && katanaSwingTimer > 0;
  grappleRig.visible = showGrapple;
  if (!showGrapple) {
    grappleCable.visible = false;
    grappleHookModel.visible = false;
    grappleImpactRing.visible = false;
  }
}

function updateWeaponUI() {
  const label = $('weapon-status');
  if (label) {
    if (drivenVehicle) label.textContent = 'VEHICLE / EQUIPMENT STOWED';
    else if (activeEquipmentMode === 'hands') label.textContent = 'FREE HANDS / STOWED';
    else if (activeEquipmentMode === 'katana') label.textContent = katanaEquipped ? 'KATANA / DRAWN' : 'KATANA / SHEATHING';
    else if (grappleState.active && grappleState.phase === 'firing') label.textContent = 'GRAPPLE / FIRING';
    else if (grappleState.active && grappleState.phase === 'attached') label.textContent = `GRAPPLE / AUTO-REEL · ${Math.ceil(grappleState.lastDistance)}m`;
    else if (grappleState.active) label.textContent = 'GRAPPLE / HOOK IN FLIGHT';
    else label.textContent = 'GRAPPLE / READY';
  }
  updateHotbarUI();
}

function setKatanaDrawn(draw) {
  if (drivenVehicle) { setToast('WEAPONS STOWED  ·  EXIT VEHICLE FIRST'); return; }
  if (!katanaOwned) { setToast('UNARMED  ·  VISIT KATANA HOUSE IN KABUKI WARD'); return; }
  if (draw === katanaEquipped && katanaTransitionTimer <= 0) return;
  katanaTransitionDirection = draw ? 1 : -1;
  katanaTransitionTimer = KATANA_TRANSITION_DURATION;
  katanaSwingTimer = 0;
  katanaSlashFx.visible = false;
  grappleRig.visible = false;
  if (draw) {
    pendingEquipmentMode = null;
    pendingGrappleFire = false;
    if (grappleState.active) releaseGrapple(false);
    activeEquipmentMode = 'katana';
    katanaEquipped = true;
    katanaView.visible = true;
    katanaView.position.copy(katanaSheathedPosition);
    katanaView.rotation.copy(katanaSheathedRotation);
    setToast('MONOFILAMENT KATANA DRAWN');
  } else {
    activeEquipmentMode = 'katana';
    katanaEquipped = false;
    setToast('KATANA SHEATHING');
  }
  applyEquipmentVisibility();
  updateWeaponUI();
}

function selectEquipment(mode) {
  if (!['hands', 'grapple', 'katana'].includes(mode)) return;
  if (drivenVehicle) { setToast('EQUIPMENT STOWED  ·  EXIT VEHICLE FIRST'); return; }

  if (mode === 'katana') {
    if (!katanaOwned) { setToast('KATANA LOCKED  ·  VISIT KATANA HOUSE IN KABUKI WARD'); return; }
    if (activeEquipmentMode === 'katana' && katanaEquipped && katanaTransitionTimer <= 0) return;
    pendingEquipmentMode = null;
    pendingGrappleFire = false;
    setKatanaDrawn(true);
    updateHotbarUI();
    return;
  }

  pendingGrappleFire = false;
  if (activeEquipmentMode === 'katana' && (katanaEquipped || katanaTransitionTimer > 0)) {
    pendingEquipmentMode = mode;
    // If the blade is in the middle of drawing, reverse into the sheath now.
    setKatanaDrawn(false);
    updateHotbarUI();
    return;
  }

  pendingEquipmentMode = null;
  activeEquipmentMode = mode;
  if (mode !== 'grapple' && grappleState.active) releaseGrapple(false);
  applyEquipmentVisibility();
  updateWeaponUI();
  setToast(mode === 'hands' ? 'FREE HANDS  ·  ALL EQUIPMENT STOWED' : 'GRAPPLE LAUNCHER EQUIPPED');
}

function toggleKatana() {
  // Legacy entry point retained for old UI references; now selects hotbar slot 3.
  selectEquipment('katana');
}

applyEquipmentVisibility();
updateWeaponUI();

missionStage = savedGame.missionStage;
credits = savedGame.credits;
reputation = savedGame.reputation;
katanaOwned = savedGame.katanaOwned;
rooftopSignalFound = savedGame.rooftopSignalFound;
if (!collides(savedGame.checkpoint.x, savedGame.checkpoint.z, 0)) {
  Object.assign(respawnCheckpoint, savedGame.checkpoint);
  Object.assign(player, savedGame.checkpoint);
  yaw = savedGame.checkpoint.yaw;
  camera.position.set(player.x, player.y, player.z);
}
saveReady = true;
function snapshotGame() {
  return {
    worldSeed: savedGame.worldSeed, credits, reputation, missionStage, katanaOwned, rooftopSignalFound,
    completed: courierCompleted, contractIndex: courierIndex,
    job: { status: courierStatus, elapsed: courierStatus === 'delivery' ? gameElapsed - courierStartedAt : 0, integrity: parcelIntegrity, heat:parcelHeat, route: [...parcelRoute] },
    checkpoint: {...respawnCheckpoint}, story:{...story,unlocks:[...story.unlocks]},
  };
}
function persistGame() {
  if (!saveReady || importingSave) return false;
  return writeSave(saveStorage, snapshotGame());
}
let lastInteractionScan = 0;
let gameHour = 21.0;
let timeOffsetHours = 0;
const dayLengthSeconds = 480;
const npcTalked = new Set();

const cityModal = $('game-modal');
const missionPanel = $('mission-panel');
const interactionPrompt = $('interaction-prompt');
const objectiveText = $('mission-objective');
const missionStepText = $('mission-step');

function setToast(message) {
  const toast = $('center-toast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  toast.style.animation = 'none';
  void toast.offsetWidth;
  toast.style.animation = '';
}
function updateMissionUI() {
  const title = $('mission-title');
  const progress = $('mission-progress-fill');
  if (story.stage > 0 && story.stage < 4) {
    missionPanel.classList.remove('hidden'); title.textContent=FIRST_SHIFT.title;
    const goal=shiftGoal(story);
    objectiveText.textContent = story.stage===3 ? 'Federal Annex: street lift or the cyan rooftop relays. Deliver to Inez, 96m above the street.' : `${goal.name}. Follow the live pickup/drop-off route on the map.`;
    missionStepText.textContent=`${story.stage} / 3 · ${Math.round(story.integrity)}% FRAGILE · ${Math.ceil(Math.max(0,FIRST_SHIFT.deadline-story.elapsed))}s · ${story.route.toUpperCase()}`;
    progress.style.width=`${story.stage/3*100}%`;return;
  }
  if (missionStage === 0) {
    missionPanel.classList.add('hidden');
    return;
  }
  missionPanel.classList.remove('hidden');
  title.textContent = 'GHOST IN THE MACHINE';
  if (missionStage === 1) {
    objectiveText.textContent = 'Enter Helios Research Lab and extract the encrypted data shard.';
    missionStepText.textContent = '01 / 03  ·  ACQUIRE THE GHOST KEY';
    progress.style.width = '34%';
  } else if (missionStage === 2) {
    objectiveText.textContent = 'Return to Kira at Kitsune Night Market.';
    missionStepText.textContent = '02 / 03  ·  RETURN TO YOUR FIXER';
    progress.style.width = '68%';
  } else {
    objectiveText.textContent = 'Contract complete. The city remembers who delivers.';
    missionStepText.textContent = '03 / 03  ·  CONTRACT COMPLETE';
    progress.style.width = '100%';
  }
}
function setMissionStage(stage) {
  routeFocus='mission';
  missionStage = stage;
  updateMissionUI();
  persistGame();
  try { localStorage.setItem('neon-district-mission', String(stage)); } catch (_) { /* storage may be disabled */ }
}
function hideModal() {
  cityModal.classList.add('hidden');
  modalActionHandler = null;
  if (!isLocked && intro.classList.contains('hidden')) pauseHint.classList.remove('hidden');
}
function showModal({ type = 'NEURAL LINK', kicker = 'VEIL NETWORK', title, body, action = 'CONTINUE', onAction = null, extra = '' }) {
  document.exitPointerLock?.();
  $('modal-type').textContent = type;
  $('modal-kicker').textContent = kicker;
  $('modal-title').textContent = title;
  $('modal-body').textContent = body;
  $('modal-extra').textContent = extra;
  $('modal-action').textContent = action;
  modalActionHandler = onAction;
  cityModal.classList.remove('hidden');
  pauseHint.classList.add('hidden');
  interactionPrompt.classList.add('hidden');
}
$('modal-action').addEventListener('click', () => {
  const action = modalActionHandler;
  hideModal();
  if (action) action();
  if (!playerDead && cityModal.classList.contains('hidden') && help.classList.contains('hidden') && $('metro-route-panel').classList.contains('hidden')) lockPointer();
});
$('modal-close').addEventListener('click', hideModal);

function findStoryTarget() {
  const feet=player.y-PLAYER_EYE_HEIGHT;
  const near=(point,radius=5)=>Math.hypot(player.x-point.x,player.z-point.z)<radius && Math.abs(feet-(point.y||0))<2.2;
  if(near(FIRST_SHIFT.dispatch,4.5))return {kind:'story-board',label:story.completed?'MARA / ACCEPT ANOTHER WATER RUN':'NIGHT DISPATCH / THE LAST CLEAN LITRE'};
  if(story.stage===1 && near(FIRST_SHIFT.pickup,5.5))return {kind:'story-pickup',label:'MARA / COLLECT FRAGILE WATER METER'};
  if(story.stage===2 && near(FIRST_SHIFT.handover,4.5))return {kind:'story-handover',label:'JUN / CHOOSE WHO GETS THE EVIDENCE'};
  if(story.stage===3 && near(FIRST_SHIFT.roof,4.8))return {kind:'story-deliver',label:'INEZ / FILE THE WATER READINGS'};
  if(near(FIRST_SHIFT.lift,5.5) || near({...FIRST_SHIFT.lift,y:96},5.5))return {kind:'story-lift',label:feet>48?'PUBLIC LIFT / RETURN TO STREET':'PUBLIC LIFT / FEDERAL ROOF REGISTRY'};
  return null;
}
function addStoryChoice(label,action) {
  const button=document.createElement('button');button.type='button';button.className='metro-route-option';button.textContent=label;
  button.addEventListener('click',()=>{hideModal();action();if(cityModal.classList.contains('hidden'))lockPointer();});
  $('modal-extra').appendChild(button);
}
function useStoryTarget(target) {
  routeFocus='story';updateMinimap();
  if(target.kind==='story-board') {
    if(story.stage>0 && story.stage<4) {
      const goal=shiftGoal(story);
      showModal({type:'NIGHT DISPATCH / ACTIVE STORY',kicker:'MARA · JUN · INEZ',title:FIRST_SHIFT.title,body:`NEXT: ${goal.name}\n\nThe minimap compares clear street, metro and rooftop routes. Walking to the public lift is free. The cyan neighborhood metro entrances cost ${story.unlocks.includes('priority-transit')?10:25} credits per ride. At the Federal Annex, the public lift reaches the roof; cyan relay bars offer a faster grapple approach.\n\nFragile meter: ${Math.round(story.integrity)}%. Brake gently and avoid hard landings. Late deliveries still receive reduced payment.`,action:'RETURN TO THE ROUTE'});return;
    }
    showModal({type:'NIGHT DISPATCH / ORIGINAL FIRST SHIFT',kicker:story.completed?'MARA REMEMBERS YOUR LAST DELIVERY':'MARA / LOWER GRID WATER CO-OP',title:FIRST_SHIFT.title,body:`${story.completed?'Another night, another meter. Mara trusts you to get this one through.':'Mara has one working water meter and a block of neighbors whose taps have gone dry. The billing network says their tanks are full.'}\n\nCollect her fragile meter in Lower Grid. Jun can authenticate it in Neon Mile. Inez will accept the readings at the Federal Annex rooftop before the registry closes.\n\nChoose a public record for the neighborhood or a higher corporate payment. Walk the free street route, pay for metro, or risk the rooftop relays.\n\nCOMMUNITY ${story.communityRep} · CIVIC RESERVE ${story.corporateRep}`,action:'ACCEPT MARA’S ROUTE',onAction:()=>{Object.assign(story,{stage:1,completed:false,elapsed:0,integrity:100,route:'street',choice:'community'});persistGame();updateMissionUI();updateMinimap();setToast('MARA IS WAITING / LOWER GRID WATER CO-OP');}});return;
  }
  if(target.kind==='story-pickup') {
    const collect=(packed)=>{
      if(packed && credits<35){setToast('PACKING COSTS 35₡ · STANDARD COLLECTION IS FREE');return;}
      if(packed)credits-=35;
      story.stage=2;story.elapsed=0;story.integrity=100;
      // Packing grants a visible temporary impact buffer; it is not a reward cheat.
      story.padding=packed?24:0;
      updateStats();updateMissionUI();setToast(packed?'METER PACKED / 24 POINT IMPACT BUFFER':'FRAGILE METER ONBOARD / MEET JUN IN NEON MILE');
    };
    showModal({type:'LOWER GRID / WATER CO-OP',kicker:'MARA / RECURRING CLIENT',title:'A METER THAT STILL TELLS THE TRUTH',body:'“The taps went quiet at 19:00. Every tenant got a bill at 19:01. Jun can authenticate this before the registry closes.”\n\nDeliver in five minutes for full payment. Hard landings and crashes damage the glass meter. A late or damaged parcel is still accepted, with reduced pay. Optional foam packing absorbs the first 24 damage points.\n\nSTREET: free, steady. METRO: 25₡ each ride. GRAPPLE: fast, exposed landings.',action:'COLLECT / STANDARD CASE',onAction:()=>collect(false)});
    addStoryChoice('BUY PROTECTIVE PACKING / 35₡',()=>collect(true));return;
  }
  if(target.kind==='story-handover') {
    const choose=(choice)=>{story.choice=choice;story.stage=3;updateMissionUI();persistGame();setToast(choice==='community'?'PUBLIC EVIDENCE SEALED / FIND INEZ ON THE FEDERAL ROOF':'PRIVATE AUDIT SEALED / CIVIC RESERVE WILL PAY MORE');};
    showModal({type:'NEON MILE / EXCHANGE',kicker:'JUN / SIGNAL TECHNICIAN',title:'WHO GETS TO READ THE WATER?',body:'Jun checks the meter. “The tanks are full. Someone closed the neighborhood valve remotely.”\n\nPUBLIC RECORD: 720₡ base, stronger community reputation, and the service skybridge opens after delivery.\n\nPRIVATE AUDIT: 920₡ base, stronger Civic Reserve reputation, and future metro fares fall to 10₡. The readings stay in the company archive.\n\nInez waits on the Federal Annex roof. Follow the street line to the public lift or take the metro and cyan grapple relays. Your deadline keeps running after you leave this conversation.',action:'FILE A PUBLIC RECORD',onAction:()=>choose('community')});
    addStoryChoice('ACCEPT THE PRIVATE AUDIT / HIGHER PAY',()=>choose('corporate'));return;
  }
  if(target.kind==='story-deliver') {
    const payment=finishShift(story);if(!payment)return;
    credits+=payment.credits;reputation+=payment.late?3:7;firstShiftWorld.setUnlocks(story.unlocks);updateStats();updateMissionUI();updateMinimap();
    showModal({type:'FEDERAL ANNEX / ROOF REGISTRY',kicker:'INEZ / NIGHT REGISTRAR',title:story.choice==='community'?'THE VALVES OPEN AT DAWN':'THE AUDIT IS FILED',body:`${story.choice==='community'?'Inez posts the readings where every tenant can see them. Mara sends a short message: “I can hear the pipes again.” The neighborhood grants access to its rooftop service skybridge.':'Inez seals the audit. The Civic Reserve pays promptly; Mara gets a case number. Your corporate credential now reduces every metro fare to 10 credits.'}\n\n${payment.late?'LATE DELIVERY / REDUCED PAYMENT':'DELIVERY VERIFIED'} · ${Math.round(story.elapsed)}s\nMETER CONDITION: ${Math.round(story.integrity)}%\nPAYMENT: ${payment.credits}₡\nCOMMUNITY ${story.communityRep} · CIVIC RESERVE ${story.corporateRep}\n\nMara, Jun and Inez remain on the route. Return to Night Dispatch for another run and build trust with both factions. The public lift returns you to the street.`,action:'FINISH THE SHIFT'});return;
  }
  if(target.kind==='story-lift') {
    if(grappleState.active)releaseGrapple(false);
    const startY=player.y-PLAYER_EYE_HEIGHT>48?96:0,endY=startY?0:96;
    Object.assign(storyLift,{active:true,startY,endY,progress:0,duration:9});
    firstShiftWorld.setLiftHeight(startY);player.x=FIRST_SHIFT.lift.x;player.z=FIRST_SHIFT.lift.z;player.y=startY+PLAYER_EYE_HEIGHT;
    player.vx=0;player.vz=0;verticalVelocity=0;onGround=true;roofMode=false;currentEntry=null;
    setToast(endY?'PUBLIC LIFT / ASCENDING TO THE REGISTRY':'PUBLIC LIFT / RETURNING TO THE STREET');
  }
}
function damageStoryParcel(amount) {
  if(story.stage!==2 && story.stage!==3)return;
  const absorbed=Math.min(story.padding||0,amount);story.padding=Math.max(0,(story.padding||0)-absorbed);
  story.integrity=Math.max(0,story.integrity-(amount-absorbed));
}
function updateStoryLift(dt) {
  storyLift.progress=Math.min(1,storyLift.progress+dt/storyLift.duration);
  const t=storyLift.progress,ease=t*t*(3-2*t),y=THREE.MathUtils.lerp(storyLift.startY,storyLift.endY,ease);
  firstShiftWorld.setLiftHeight(y);player.x=FIRST_SHIFT.lift.x;player.z=FIRST_SHIFT.lift.z;player.y=y+PLAYER_EYE_HEIGHT;
  camera.position.set(player.x,player.y,player.z);camera.rotation.set(pitch,yaw,0,'YXZ');
  if(t>=1){storyLift.active=false;verticalVelocity=0;onGround=true;setToast(y?'FEDERAL ROOF / WALK NORTH TO INEZ':'STREET LEVEL / LIFT COMPLETE');}
}

function currentCourierJob() { return courierContracts[courierIndex % Math.max(1, courierContracts.length)]; }
function updateCourierUI() {
  const panel = $('courier-panel');
  if (!panel) return;
  if (courierStatus === 'idle') { panel.classList.add('hidden'); return; }
  panel.classList.remove('hidden');
  const job = currentCourierJob();
  $('courier-title').textContent = job?.title || 'COURIER ROUTE';
  const distance=routeGuidance.objective?.source==='courier'&&routeGuidance.route?formatRouteDistance(routeGuidance.route.distance):routeGuidance.objective&&routeGuidance.objective.source!=='courier'?'OTHER TASK TRACKED':'MAPPING ROUTE';
  $('courier-route').textContent = courierStatus === 'pickup' ? `PICKUP · ${distance} · FOLLOW MINIMAP` : `${job.destinationName} · ${distance} · PARCEL ${Math.round(parcelIntegrity)}%`;
  if (courierStatus === 'delivery') {
    parcelRoute.add(metroRiding ? 'metro' : activeInterior === 'undercity' ? 'undercity' : drivenVehicle ? 'vehicle' : !activeInterior && player.y > 15 ? 'rooftop' : 'street');
    parcelHeat = Math.max(parcelHeat, warrantSystem.heat);
  }
  $('courier-step').textContent = courierStatus === 'pickup' ? '01 / 02  ·  PICKUP' : '02 / 02  ·  DELIVERY';
  if (courierStatus === 'delivery') {
    const remaining = Math.max(0, job.seconds - (gameElapsed - courierStartedAt));
    courierLate = remaining <= 0;
    $('courier-timer').textContent = courierLate ? 'LATE' : `${Math.ceil(remaining)}s`;
    $('courier-timer').classList.toggle('late', courierLate);
    $('courier-fill').style.width = `${Math.max(0, Math.min(100, remaining / job.seconds * 100))}%`;
  } else { $('courier-timer').textContent = 'WAITING'; $('courier-timer').classList.remove('late'); $('courier-fill').style.width = '100%'; }
}
function completeCourierDelivery() {
  const job = currentCourierJob();
  if (!job || courierStatus !== 'delivery') return;
  const elapsed = gameElapsed - courierStartedAt;
  const { payout, onTime, routeBonus, discretion } = deliveryPayout(job, { elapsed, integrity: parcelIntegrity, route: [...parcelRoute], heat: parcelHeat });
  credits += payout; reputation += onTime ? 5 : 2; courierCompleted++;
  const integrity = Math.round(parcelIntegrity);
  courierIndex = (courierIndex + 1) % courierContracts.length;
  courierStatus = 'idle'; courierLate = false;
  try { localStorage.setItem('neon-courier-index', String(Math.max(0,courierIndex-1))); localStorage.setItem('neon-courier-completed', String(courierCompleted)); } catch (_) {}
  updateStats(); updateCourierUI(); updateMinimap();
  showModal({ type: 'COURIER GUILD / DELIVERY VERIFIED', kicker: onTime ? 'ON-TIME DELIVERY' : 'LATE / REDUCED PAY', title: 'PACKAGE RECEIVED', body: `${job.title} completed in ${Math.round(elapsed)} seconds. Parcel condition: ${integrity}%. ${onTime ? 'The recipient confirms delivery. Your rider rating improves.' : 'The deadline passed. The Guild reduces your payout.'}\n\nPAYMENT: ${payout} CREDITS\nROUTE DISCOVERY BONUS: ${routeBonus}\nDISCRETION BONUS: ${discretion}\n\n${job.title === 'FIRST LIGHT' ? 'Your next story starts at NIGHT DISPATCH, the kiosk just east at 80 / 66. Mara’s THE LAST CLEAN LITRE connects Lower Grid, Neon Mile and a Federal rooftop.' : 'Return to the amber dispatch kiosk or Kitsune Market for your next job.'}`, action: 'RETURN TO THE CITY' });
}
function acceptCourierJob() {
  routeFocus='courier';
  courierStatus = 'pickup'; parcelIntegrity = 100; parcelRoute.clear(); parcelHeat = 0;
  updateCourierUI(); persistGame(); setToast(`COURIER JOB ACCEPTED  ·  ${currentCourierJob().title}`);
}
function collectCourierParcel() {
  if (courierStatus !== 'pickup') { setToast('NO PARCEL ASSIGNED'); return; }
  routeFocus='courier';
  courierStatus = 'delivery'; courierStartedAt = gameElapsed; courierLate = false;
  parcelRoute.add('street'); updateCourierUI(); persistGame();
  setToast('PARCEL COLLECTED  ·  FOLLOW THE AMBER MARKER');
}

function getMissionDestination() {
  const goals=[];
  const storyGoal=shiftGoal(story);
  if(storyGoal)goals.push({...storyGoal,source:'story',phase:story.stage===1?'PICKUP':story.stage===2?'HANDOVER':'DROP-OFF'});
  if(courierStatus==='pickup')goals.push({...DISPATCH,name:'DISPATCH PARCEL',source:'courier',phase:'PICKUP'});
  if(courierStatus==='delivery') {const job=currentCourierJob();if(job?.destination)goals.push({x:job.destination.frontX??job.destination.x,z:job.destination.frontZ??job.destination.z,name:job.destinationName,source:'courier',phase:'DROP-OFF'});}
  if(missionStage===1&&labEntry)goals.push({x:labEntry.frontX,z:labEntry.frontZ,name:'HELIOS / RESEARCH SERVER',source:'mission',phase:'PICKUP'});
  if(missionStage===2) {const kira=citizens.find(c=>c.name==='Kira');if(kira)goals.push({x:kira.baseX,z:kira.baseZ,name:'KIRA / KITSUNE MARKET',source:'mission',phase:'DROP-OFF'});}
  return goals.find(g=>g.source===routeFocus)||goals[0]||null;
}
function updateStats() {
  persistGame();
  $('credits').textContent = String(credits);
  $('reputation').textContent = String(reputation).padStart(2, '0');
  try { localStorage.setItem('neon-district-credits', String(credits)); localStorage.setItem('neon-district-reputation', String(reputation)); } catch (_) { /* storage may be disabled */ }
}
function showKiraDialogue() {
  routeFocus='mission';updateMinimap();
  if (missionStage === 0) {
    showModal({
      type: 'FIXER CHANNEL / ENCRYPTED', kicker: 'KITSUNE NIGHT MARKET', title: 'A SMALL DATA PROBLEM',
      body: '“You look like you can read a system without asking it for permission. Helios Labs has a data shard that does not belong in their archive. Get inside, pull the Ghost Key from their research terminal, and bring it back here. Quietly.”',
      action: 'ACCEPT CONTRACT', onAction: () => {
        setMissionStage(1);
        setToast('CONTRACT ACCEPTED  ·  GHOST IN THE MACHINE');
      }
    });
  } else if (missionStage === 1) {
    showModal({ type: 'FIXER CHANNEL', kicker: 'KIRA / KITSUNE MARKET', title: 'THE GHOST KEY', body: '“Helios Research. The lab terminal is on the main floor. Pull the shard, do not browse anything else, and get back here.”', action: 'UNDERSTOOD' });
  } else if (missionStage === 2) {
    showModal({
      type: 'FIXER CHANNEL / CONTRACT VERIFIED', kicker: 'KITSUNE NIGHT MARKET', title: 'CLEAN HANDS, DIRTY DATA',
      body: 'Kira checks the shard against a private key. The checksum matches. “That is exactly what I needed. You did not see me, and I did not see you.”',
      action: 'COLLECT 750 CREDITS', onAction: () => {
        setMissionStage(3);
        credits += 750;
        reputation += 12;
        updateStats();
        setToast('CONTRACT COMPLETE  ·  +750 CREDITS  ·  +12 REP');
      }
    });
  } else {
    showModal({ type: 'FIXER CHANNEL', kicker: 'KIRA / KITSUNE MARKET', title: 'YOU HAVE A REPUTATION NOW', body: '“People are asking who moved the Helios shard. Keep your head down. Or do not. I am not your supervisor.”', action: 'DISCONNECT' });
  }
}
function talkToCitizen(citizen) {
  if (citizen.weaponShop) {
    showModal({ type: 'KABUKI WARD / CORPORATE ARMORY', kicker: 'AYA KUROGANE / LICENSED WEAPONSMITH', title: katanaOwned ? 'YOUR BLADE IS READY' : 'MONOFILAMENT KATANA', body: `A balanced mono-edge blade with a ceramic spine and carbon-fiber grip. The armory sells to corporate couriers, licensed guards and anyone who can afford the access fee. Cost: 700 credits.\n\nPress 3 or select hotbar slot 3 to draw an owned katana. Left-click or X performs a quick slash.`, action: katanaOwned ? 'EQUIP KATANA' : 'PURCHASE · 700₡', onAction: () => {
      if (!katanaOwned) {
        if (credits < 700) { setToast('INSUFFICIENT CREDITS  ·  700₡ REQUIRED'); return; }
        credits -= 700; katanaOwned = true;
        try { localStorage.setItem('neon-katana-owned','true'); } catch (_) {}
        updateStats();
      }
      setKatanaDrawn(true); setToast('MONOFILAMENT KATANA EQUIPPED');
    }});
    return;
  }
  if (citizen.name === 'Kira') {
    showKiraDialogue();
    return;
  }
  npcTalked.add(citizen.name);
  const extra = citizen.name === 'Dr. Imani'
    ? 'A clipped message flashes across her wrist display: HELIOS INTERNAL / ACCESS LOGS PURGED.'
    : citizen.name === 'Jun'
      ? 'Jun points toward the rooftops. “The old relay still broadcasts after midnight. Nobody knows who owns it.”'
      : citizen.name === 'Mara'
        ? '“We patch people up, replace what we can, and send them back into the same streets. Business is good.”'
        : citizen.dialogue || 'The pedestrian gives you a brief nod and returns to the city around them.';
  showModal({ type: 'CITIZEN / LOCAL NETWORK', kicker: citizen.role, title: citizen.name.toUpperCase(), body: `${citizen.dialogue || 'A local resident.'}\n\n${extra}`, action: 'END CONVERSATION' });
}

function enterMetroStation(station) {
  if (grappleState.active) releaseGrapple(false);
  if (drivenVehicle) exitVehicle();
  activeInterior = 'metro';
  currentEntry = station.entry;
  metroCurrentStation = station;
  roofMode = false;
  interiorLevel = 0;
  world.visible = false;
  rain.visible = false;
  traffic.forEach(car => { car.group.visible = false; });
  for (const root of interiorRoots.values()) root.visible = false;
  metroRoot.visible = true;
  metroConcourseRoot.visible = true;
  metroPlatformRoot.visible = false;
  metroCabinRoot.visible = false;
  metroRiding = false;
  metroLookYaw = 0; metroLookPitch = 0;
  metroCabinRoot.position.set(0, -12, 0);
  metroTunnelRoot.visible = true;
  player.x = 0; player.z = 18; player.y = PLAYER_EYE_HEIGHT;
  player.vx = 0; player.vz = 0; verticalVelocity = 0; onGround = true;
  yaw = Math.PI; pitch = 0;
  camera.position.set(player.x, player.y, player.z);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  $('district-name').textContent = `${station.name} / CONCOURSE`;
  setToast(`ENTERED  ·  ${station.name}`);
}
function openMetroRoutePanel() {
  const panel = $('metro-route-panel');
  const options = $('metro-route-options');
  if (!panel || !options || !metroCurrentStation) return;
  document.exitPointerLock?.();
  $('metro-route-origin').textContent = `ORIGIN  /  ${metroCurrentStation.name}`;
  options.replaceChildren();
  for (const station of metroStations) {
    if (station.id === metroCurrentStation.id || station.u === metroCurrentStation.u) continue;
    const button = document.createElement('button');
    button.className = 'metro-route-option';
    button.type = 'button';
    button.innerHTML = `<b>${station.name}</b><small>${station.district}  ·  ${story.unlocks.includes('priority-transit') ? 10 : 25}₡ / SCENIC CITY LOOP</small>`;
    if(routeGuidance.metroDestination===station.id){button.dataset.recommended='true';button.append(document.createTextNode('RECOMMENDED FOR ACTIVE ROUTE'));}
    button.addEventListener('click', () => startMetroRide(station));
    options.appendChild(button);
  }
  panel.classList.remove('hidden');
}
function startMetroRide(destination) {
  if (metroRiding || !destination || destination.id===metroCurrentStation?.id) return;
  const fare=story.unlocks.includes('priority-transit')?10:25;
  if(credits<fare){setToast(`METRO FARE ${fare}₡ · WALK THE FREE STREET ROUTE`);return;}
  credits-=fare;
  if(story.stage===2 || story.stage===3) story.route='transit';
  updateStats();
  const panel = $('metro-route-panel');
  panel?.classList.add('hidden');
  metroRideDestination = destination;
  metroRideTimer = 0;
  metroRideStartU = metroCurrentStation?.u ?? 0;
  metroRideDeltaU = (destination.u - metroRideStartU + 1) % 1;
  const routeDistance = Math.max(1, metroRideDeltaU * metroRailLength);
  metroRideDuration = THREE.MathUtils.clamp(routeDistance / 44, 18, 32);
  metroLookYaw = 0;
  metroLookPitch = -0.035;
  metroRiding = true;
  metroConcourseRoot.visible = false;
  metroPlatformRoot.visible = false;
  metroCabinRoot.visible = true;
  metroTunnelRoot.visible = false;
  // The carriage leaves the underground platform and follows the real elevated
  // perimeter rail. The streamed city remains active outside the panoramic glass.
  world.visible = true;
  rain.visible = false;
  traffic.forEach(car => { car.group.visible = true; });
  metroRailRoot.visible = true;
  const startPoint = metroLoopCurve.getPointAt(metroRideStartU);
  player.x = startPoint.x; player.z = startPoint.z; player.y = startPoint.y + PLAYER_EYE_HEIGHT;
  player.vx = 0; player.vz = 0; verticalVelocity = 0; onGround = true;
  const startTangent = metroLoopCurve.getTangentAt(metroRideStartU);
  metroCabinRoot.position.copy(startPoint);
  metroCabinRoot.rotation.y = Math.atan2(-startTangent.x, -startTangent.z);
  camera.position.set(0, 0, 0);
  updateMetroRideCamera();
  streamUpdateClock = STREAM_UPDATE_INTERVAL;
  updateActorVisibility();
  setToast(`CITY LOOP DEPARTING  ·  MOUSE TO LOOK AROUND`);
  if (!isLocked) lockPointer();
}
function boardMetroTrain() {
  if (!metroTrainAtPlatform) { setToast('METRO LOOP  ·  NEXT TRAIN ARRIVING'); return; }
  openMetroRoutePanel();
}

function enterUndercity(entrance) {
  if (!entrance) return;
  if (grappleState.active) releaseGrapple(false);
  if (drivenVehicle) exitVehicle();
  for (const root of interiorRoots.values()) root.visible = false;
  activeInterior = 'undercity';
  undercityHidden = false;
  currentUndercityEntrance = entrance;
  currentEntry = {
    type:'undercity', name:`UNDERCITY / ${entrance.district} SERVICE ROUTE`,
    x:entrance.x, z:entrance.z, frontX:entrance.frontX, frontZ:entrance.frontZ, yaw:entrance.yaw ?? 0,
    w:180, d:180, h:10
  };
  interiorLevel = 0; roofMode = false;
  world.visible = false;
  rain.visible = false;
  traffic.forEach(car => { car.group.visible = false; });
  for (const car of streetCars) car.group.visible = false;
  for (const car of skyHighwayCars) car.group.visible = false;
  for (const patrol of policeAirPatrols) patrol.group.visible = false;
  undercityRoot.visible = true;
  undercityExitTarget.position.set(entrance.exitX,0,entrance.exitZ);
  undercityExitTarget.label = `CLIMB LADDER TO ${entrance.district} ALLEY`;
  player.x = entrance.spawnX; player.z = entrance.spawnZ; player.y = UNDERCITY_FLOOR_Y + PLAYER_EYE_HEIGHT;
  player.vx = 0; player.vz = 0; verticalVelocity = 0; onGround = true;
  yaw = entrance.yaw ?? 0;
  pitch = 0;
  camera.position.set(player.x,player.y,player.z);
  camera.rotation.set(pitch,yaw,0,'YXZ');
  $('district-name').textContent = 'UNDERCITY / MUNICIPAL SERVICE NETWORK';
  updateChunkStreaming(true);
  setToast(`FOUND HIDDEN ACCESS  ·  ${entrance.district} UNDERCITY`);
}

function enterBuilding(entry) {
  if (drivenVehicle) exitVehicle();
  metroRiding = false;
  for (const root of interiorRoots.values()) root.visible = false;
  if (grappleState.active) releaseGrapple(false);
  activeInterior = entry.type;
  currentEntry = entry;
  roofMode = false;
  interiorLevel = 0;
  world.visible = false;
  rain.visible = false;
  traffic.forEach(car => { car.group.visible = false; });
  const root = interiorRoots.get(entry.type);
  if (root) root.visible = true;
  player.x = 0; player.z = 14; player.y = PLAYER_EYE_HEIGHT;
  player.vx = 0; player.vz = 0;
  verticalVelocity = 0; onGround = true;
  yaw = 0; pitch = 0;
  camera.position.set(player.x, player.y, player.z);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  $('district-name').textContent = entry.name;
  setToast(`ENTERED  ·  ${entry.name}`);
}
function exitBuilding() {
  if (grappleState.active) releaseGrapple(false);
  $('metro-route-panel')?.classList.add('hidden');
  metroRiding = false; metroRideDestination = null;
  const entry = currentEntry;
  if (activeInterior && interiorRoots.get(activeInterior)) interiorRoots.get(activeInterior).visible = false;
  activeInterior = null;
  undercityHidden = false;
  currentUndercityEntrance = null;
  interiorLevel = 0;
  world.visible = true;
  rain.visible = gameWeather === 'RAIN' || gameWeather === 'STORM';
  traffic.forEach(car => { car.group.visible = true; });
  for (const car of streetCars) car.group.visible = !car.destroyed;
  for (const car of skyHighwayCars) car.group.visible = !car.destroyed;
  for (const patrol of policeAirPatrols) patrol.group.visible = true;
  if (entry) {
    player.x = entry.frontX;
    player.z = entry.frontZ;
  }
  player.y = PLAYER_EYE_HEIGHT;
  player.vx = 0; player.vz = 0;
  verticalVelocity = 0; onGround = true;
  yaw = entry?.yaw ?? 0; pitch = 0;
  camera.position.set(player.x, player.y, player.z);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  currentEntry = null;
  updateChunkStreaming(true);
  updateDistrict();
  setToast('BACK ON THE STREET');
}
function takeElevatorToRoof() {
  if (!currentEntry || !['transit', 'corporate', 'federal'].includes(currentEntry.type)) return;
  const entry = currentEntry;
  const root = interiorRoots.get(activeInterior);
  if (root) root.visible = false;
  activeInterior = null;
  interiorLevel = 0;
  roofMode = true;
  world.visible = true;
  traffic.forEach(car => { car.group.visible = true; });
  rain.visible = gameWeather === 'RAIN' || gameWeather === 'STORM';
  player.x = entry.roofX ?? entry.x;
  player.z = entry.roofZ ?? entry.z;
  player.y = (entry.roofFloor ?? entry.h) + PLAYER_EYE_HEIGHT;
  player.vx = 0; player.vz = 0;
  verticalVelocity = 0; onGround = true;
  yaw = 0; pitch = 0;
  camera.position.set(player.x, player.y, player.z);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  setToast('ROOFTOP ACCESS GRANTED');
}
function descendFromRoof() {
  roofMode = false;
  if (currentEntry) {
    player.x = currentEntry.frontX;
    player.z = currentEntry.frontZ;
  }
  player.y = PLAYER_EYE_HEIGHT;
  player.vx = 0; player.vz = 0;
  verticalVelocity = 0; onGround = true;
  currentEntry = null;
  camera.position.set(player.x, player.y, player.z);
  updateChunkStreaming(true);
  setToast('RETURNED TO STREET LEVEL');
}
function useStairs() {
  if (!activeInterior) return;
  if (activeInterior === 'metro') {
    if (interiorLevel === 0) {
      interiorLevel = 1; metroConcourseRoot.visible = false; metroPlatformRoot.visible = true; metroCabinRoot.visible = false;
      player.x = 0; player.z = 4.2; player.y = PLAYER_EYE_HEIGHT - 12;
      setToast('UNDERGROUND PLATFORM  ·  CITY LOOP');
    } else {
      interiorLevel = 0; metroPlatformRoot.visible = false; metroConcourseRoot.visible = true; metroCabinRoot.visible = false;
      player.x = 0; player.z = 18; player.y = PLAYER_EYE_HEIGHT;
      setToast('STATION CONCOURSE');
    }
    verticalVelocity = 0; onGround = true; player.vx = 0; player.vz = 0;
    camera.position.set(player.x, player.y, player.z);
    return;
  }
  if (interiorLevel === 0) {
    interiorLevel = 1;
    player.x = 13; player.z = -4; player.y = 8.0;
    setToast('SERVICE MEZZANINE');
  } else {
    interiorLevel = 0;
    player.x = 15; player.z = 7; player.y = PLAYER_EYE_HEIGHT;
    setToast('MAIN FLOOR');
  }
  verticalVelocity = 0; onGround = true;
  camera.position.set(player.x, player.y, player.z);
}
function openFoodStall(stall) {
  const missing = Math.max(0, 100 - playerHealth);
  const actualHeal = Math.min(stall.heal, missing);
  showModal({
    type: `${stall.district} / STREET FOOD`,
    kicker: `${stall.name}  ·  CASH / TOKEN ACCEPTED`,
    title: stall.dish.toUpperCase(),
    body: `${stall.name} serves ${stall.dish.toLowerCase()}.\n\nPRICE: ${stall.price} CREDITS\nHEALTH RESTORED: UP TO ${stall.heal} HP\nCURRENT VITALS: ${Math.ceil(playerHealth)} / 100 HP\nWALLET: ${credits.toLocaleString('en-US')} CREDITS\n\n${missing <= 0 ? 'Your health is already full. Save your credits.' : `This meal can restore ${actualHeal} HP.`}`,
    action: `BUY MEAL  ·  ${stall.price}₡`,
    onAction: () => {
      if (playerHealth >= 99.5) { setToast('VITALS FULL  ·  SAVE YOUR CREDITS'); return; }
      if (credits < stall.price) { setToast('INSUFFICIENT CREDITS'); return; }
      const recovered = Math.min(stall.heal, 100 - playerHealth);
      credits -= stall.price;
      playerHealth = Math.min(100, playerHealth + stall.heal);
      updateStats(); updateHealthUI();
      setToast(`${stall.name}  ·  +${Math.round(recovered)} HP  ·  -${stall.price}₡`);
    }
  });
}

function useTarget(target) {
  if (!target) return;
  if (target.kind.startsWith('story-')) { useStoryTarget(target); return; }
  if (target.kind === 'metro-enter') { enterMetroStation(target.station); return; }
  if (target.kind === 'undercity-enter') { enterUndercity(target.entrance); return; }
  if (target.kind === 'undercity-exit') { undercityHidden = false; exitBuilding(); return; }
  if (target.kind === 'undercity-hideout') {
    undercityHidden = true;
    playerStamina = 100;
    playerHealth = Math.min(100, playerHealth + 18);
    updateHealthUI(); updateStaminaUI(); updateWarrantUI();
    setToast(`${target.name.toUpperCase()}  ·  SIGNAL SHIELDED / LAY LOW TO CLEAR WARRANT`);
    return;
  }
  if (target.kind === 'undercity-cache') {
    credits += 85; updateStats();
    target.label = 'CACHE EMPTY / ALREADY SEARCHED';
    setToast('MAINTENANCE CACHE  ·  +85 CREDITS');
    return;
  }
  if (target.kind === 'metro-board') { boardMetroTrain(); return; }
  if (target.kind === 'food-stall') { openFoodStall(target.stall); return; }
  if (target.kind === 'fuel-station') {
    const candidates = streetCars.filter(c => !c.police && !c.isDriven);
    candidates.sort((a, b) => Math.hypot(a.group.position.x - target.station.x, a.group.position.z - target.station.z) - Math.hypot(b.group.position.x - target.station.x, b.group.position.z - target.station.z));
    const nearbyCar = candidates[0];
    if (nearbyCar && Math.hypot(nearbyCar.group.position.x - target.station.x, nearbyCar.group.position.z - target.station.z) < 16) refuelVehicleAtStation(nearbyCar, target.station);
    else setToast('SYNFUEL SERVICE  ·  BRING A VEHICLE TO THE PUMP');
    return;
  }
  if (target.kind === 'vehicle-enter') { enterVehicle(target.car); return; }
  if (target.kind === 'vehicle-exit') { exitVehicle(); return; }
  if (target.kind === 'door') { enterBuilding(target.entry); return; }
  if (target.kind === 'citizen') { talkToCitizen(target.citizen); return; }
  if (target.kind === 'exit') { exitBuilding(); return; }
  if (target.kind === 'elevator') {
    showModal({ type: 'VERTICAL TRANSIT / AUTHORIZATION', kicker: currentEntry?.name || 'CITY LIFT', title: 'ROOFTOP ACCESS', body: 'The elevator will take you to the rooftop service deck. The city grid is exposed from above, and the old relay beacon is still active.', action: 'ASCEND', onAction: takeElevatorToRoof });
    return;
  }
  if (target.kind === 'stairs' || target.kind === 'stairs-down') { useStairs(); return; }
  if (target.kind === 'lab-terminal') {
    if (missionStage === 1) {
      showModal({ type: 'HELIOS INTERNAL / ROOT TERMINAL', kicker: 'RESEARCH SERVER 04', title: 'GHOST KEY FOUND', body: 'An encrypted partition is hidden beneath a routine protein-folding workload. A second pass reveals the shard Kira described. The terminal warns that this access has been logged.', action: 'EXTRACT GHOST KEY', onAction: () => {
        setMissionStage(2);
        setToast('DATA SHARD ACQUIRED  ·  RETURN TO KIRA');
      }});
    } else {
      showModal({ type: 'HELIOS INTERNAL / ROOT TERMINAL', kicker: 'RESEARCH SERVER 04', title: 'COMPUTE NODE ONLINE', body: 'A dense stream of structural predictions, simulation checkpoints and access logs scrolls across the display. A warning reads: UNAUTHORIZED EXPORTS ARE MONITORED.', action: 'DISCONNECT' });
    }
    return;
  }
  if (target.kind === 'vendor') {
    showModal({ type: 'KITSUNE NIGHT MARKET', kicker: 'AYA / SHOPKEEPER', title: 'NEED ANYTHING?', body: 'Aya keeps a small stock of street essentials. A med patch costs 40 credits. It is mostly useful as a reason to keep walking.', action: 'BUY MED PATCH · 40₡', onAction: () => {
      if (credits >= 40) { credits -= 40; updateStats(); setToast('MED PATCH ADDED TO INVENTORY'); }
      else setToast('INSUFFICIENT CREDITS');
    }});
    return;
  }
  if (target.kind === 'shop-terminal') {
    showModal({ type: 'KITSUNE MARKET / RETAIL NODE', kicker: 'LOCAL STOCK / 24-HOUR SERVICE', title: 'NIGHT MARKET DIRECTORY', body: 'Street food, black-market firmware, bootleg memory chips and synthetic music. Most vendors do not ask where their supply chain begins.', action: 'CLOSE DIRECTORY' });
    return;
  }
  if (target.kind === 'rest') {
    showModal({ type: 'STACK 09 / RESIDENTIAL', kicker: 'UNIT 0412', title: 'REST UNTIL MORNING?', body: 'The city clock will advance to 07:00. Your contract status and collected data are preserved.', action: 'SLEEP', onAction: () => { timeOffsetHours = (7 - (21 + gameElapsed * 24 / dayLengthSeconds) % 24 + 24) % 24; setToast('MORNING SHIFT  ·  07:00'); } });
    return;
  }
  if (target.kind === 'apartment-terminal') {
    showModal({ type: 'STACK 09 / PERSONAL DEVICE', kicker: 'PRIVATE MESSAGES', title: 'THREE UNREAD SIGNALS', body: '1. Building management: rent adjustment pending.\n2. Unknown sender: “The relay on the Spindle is broadcasting again.”\n3. Jun: “If you go up there, look for the green light.”', action: 'ARCHIVE MESSAGES' });
    return;
  }
  if (target.kind === 'transit-terminal') {
    showModal({ type: 'CITY TRANSIT NETWORK', kicker: 'SPINDLE SERVICE CONCOURSE', title: 'ELEVATED ROUTE STATUS', body: 'Automated traffic lanes are active. Rooftop access is restricted to maintenance personnel, but this terminal still has an old service credential.', action: 'DISCONNECT' });
    return;
  }
  if (target.kind === 'corporate-terminal') {
    showModal({ type: 'NEXUS TOWER / PUBLIC ACCESS', kicker: 'CITY DATA EXCHANGE', title: 'THE CITY IS A DATABASE', body: 'Public infrastructure telemetry, transit routing and environmental sensors are aggregated here. Most records have been anonymized. Most.', action: 'DISCONNECT' });
    return;
  }
  if (target.kind === 'clinic-terminal') {
    showModal({ type: 'SYN//TH CLINIC / TRIAGE', kicker: 'PATIENT INTAKE', title: 'AFTERHOURS TRIAGE', body: 'The clinic handles prosthetic calibration, synthetic tissue maintenance and emergency neural-interface repairs. The public queue is 43 people long.', action: 'DISCONNECT' });
    return;
  }
  if (target.kind === 'clinic-vendor') {
    showModal({ type: 'SYN//TH CLINIC', kicker: 'NIGHT MEDIC', title: 'NO QUESTIONS AFTER MIDNIGHT', body: '“If it is bleeding, sit down. If it is synthetic, do not touch the exposed contacts. If it is both, tell me before you make it worse.”', action: 'THANK YOU' });
    return;
  }
  if (target.kind === 'rooftop-elevator') { descendFromRoof(); return; }
  if (target.kind === 'federal-registry') {
    showModal({ type: 'FEDERAL CIVIC RESERVE / REGISTRY', kicker: 'PRIVATE GOVERNANCE NETWORK', title: 'PUBLIC ACCESS IS A PRIVILEGE', body: 'The registry contains land titles, water allocations and private security exemptions. A sealed notice flags an unpaid civic levy in the Lower Grid. The ledger calls it routine.', action: 'LEAVE REGISTRY' });
    return;
  }
  if (target.kind === 'courier-board') {
    routeFocus='courier';updateMinimap();
    const job = courierContracts[courierIndex % courierContracts.length];
    if (courierStatus !== 'idle') {
      showModal({ type: 'COURIER GUILD / ACTIVE ROUTE', kicker: 'RIDER NETWORK', title: job.title, body: courierStatus === 'pickup' ? 'Collect at the amber Media Row dispatch kiosk or the Kitsune parcel rack to start the delivery clock.' : `Package onboard. Deliver to ${job.destinationName}. ${job.brief}`, action: 'BACK TO DISPATCH' });
      return;
    }
    showModal({ type: 'COURIER GUILD / CONTRACT BOARD', kicker: `${courierCompleted} DELIVERIES LOGGED`, title: job.title, body: `${job.brief}\n\nROUTE: ${job.origin} → ${job.destinationName}\nDEADLINE: ${job.seconds} SECONDS\nBASE PAY: ${job.payout} CREDITS\n\nCollect at the amber Media Row kiosk or Kitsune dispatch rack. Follow the amber marker and press E at the recipient. Combining street, metro, roof or undercity routes earns a discovery bonus.`, action: 'ACCEPT DELIVERY', onAction: acceptCourierJob });
    return;
  }
  if (target.kind === 'courier-pickup') {
    if (courierStatus !== 'pickup') { setToast('NO PARCEL ASSIGNED'); return; }
    collectCourierParcel();
    return;
  }
  if (target.kind === 'courier-dropoff') {
    completeCourierDelivery();
    return;
  }
  if (target.kind === 'signal') {
    if (!rooftopSignalFound) {
      showModal({ type: 'ROOFTOP RELAY / UNKNOWN ORIGIN', kicker: 'SIGNAL TRACE', title: 'A MESSAGE FROM BELOW', body: 'A low-power beacon carries a fragmented message: “The city is not broken. It is running exactly as designed.” The packet includes a small encrypted coordinate key.', action: 'COPY SIGNAL FRAGMENT', onAction: () => {
        rooftopSignalFound = true;
        try { localStorage.setItem('neon-district-signal', 'true'); } catch (_) { /* storage may be disabled */ }
        credits += 180;
        reputation += 3;
        updateStats();
        setToast('SIGNAL FRAGMENT RECOVERED  ·  +180 CREDITS');
      }});
    } else {
      showModal({ type: 'ROOFTOP RELAY', kicker: 'SIGNAL TRACE', title: 'NO NEW PACKETS', body: 'The beacon is still transmitting, but you have already copied the available fragment.', action: 'DISCONNECT' });
    }
  }
}

function findNearestTarget() {
  let best = null;
  let bestDistance = Infinity;
  const consider = (target, x, z, maxDistance = 9) => {
    const d = Math.hypot(player.x - x, player.z - z);
    if (d < maxDistance && d < bestDistance) {
      best = target;
      bestDistance = d;
    }
  };
  if (drivenVehicle) {
    consider({ kind: 'vehicle-exit', label: 'EXIT VEHICLE' }, player.x, player.z, 7);
    return best;
  }
  if (activeInterior) {
    const targets = interiorTargets.get(activeInterior) || [];
    for (const target of targets) {
      if (target.kind === 'stairs-down' && interiorLevel === 0) continue;
      if (target.kind === 'stairs' && interiorLevel === 1) continue;
      if (target.kind === 'exit' && interiorLevel !== 0) continue;
      if (target.kind === 'metro-board' && (interiorLevel !== 1 || !metroTrainAtPlatform || metroRiding)) continue;
      consider(target, target.position.x, target.position.z, target.kind === 'exit' ? 5.5 : 5.0);
    }
    return best;
  }
  if (!activeInterior && !storyLift.active) {
    const target=findStoryTarget();if(target) return target;
  }
  if (roofMode && currentEntry) {
    consider({ kind: 'rooftop-elevator', label: 'RETURN TO STREET LEVEL' }, currentEntry.roofX ?? currentEntry.x, currentEntry.roofZ ?? currentEntry.z, 8);
    const beacon = rooftopTargets.find(r => r.entry === currentEntry);
    if (beacon) consider({ kind: 'signal', label: 'SCAN ROOFTOP SIGNAL' }, beacon.position.x, beacon.position.z, 7);
    return best;
  }
  const dispatchDistance = Math.hypot(player.x - DISPATCH.x, player.z - DISPATCH.z);
  if (dispatchDistance < 8 && player.y < 5 && courierStatus !== 'delivery') {
    return { kind: courierStatus === 'pickup' ? 'courier-pickup' : 'courier-board', label: courierStatus === 'pickup' ? 'COLLECT YOUR DISPATCH PARCEL' : 'OPEN COURIER GUILD DISPATCH' };
  }
  for (const station of metroStations) {
    consider({ kind: 'metro-enter', station, label: `ENTER SUBWAY  ·  ${station.name}` }, station.frontX, station.frontZ, 11.5);
  }
  for (const entrance of undercityEntrances) {
    consider({ kind:'undercity-enter', entrance, label:`ENTER DARK ALLEY HATCH  ·  ${entrance.district}` }, entrance.frontX, entrance.frontZ, 10.5);
  }
  for (const car of streetCars) {
    if (car.police || car.isDriven) continue;
    const label = car.isMotorcycle ? (car.parked ? 'UNLOCK / RIDE MOTORCYCLE  ·  SHIFT NITRO' : 'RIDE MOTORCYCLE  ·  SHIFT NITRO') : (car.parked ? 'FORCE ENTRY  ·  DRIVE VEHICLE' : 'ENTER DRIVER SEAT');
    consider({ kind: 'vehicle-enter', car, label }, car.group.position.x, car.group.position.z, car.parked ? 9 : 8);
  }
  if (courierStatus === 'delivery') {
    const job = currentCourierJob();
    if (job?.destination) consider({ kind: 'courier-dropoff', label: `DELIVER PACKAGE  ·  ${job.destinationName}` }, job.destination.frontX, job.destination.frontZ, 12);
  }
  for (const stall of foodStalls) {
    consider({ kind: 'food-stall', stall, label: `BUY FOOD  ·  ${stall.dish.toUpperCase()}  ·  ${stall.price}₡` }, stall.x, stall.z, 10);
  }
  for (const station of fuelStations) consider({ kind: 'fuel-station', station, label: `SYNFUEL SERVICE  ·  ${station.districtName}` }, station.x, station.z, 9);
  for (const entry of buildingEntries) {
    consider({ kind: 'door', entry, label: `ENTER ${entry.name}` }, entry.frontX, entry.frontZ, 11);
  }
  for (const citizen of citizens) {
    if (citizen.important) consider({ kind: 'citizen', citizen, label: `TALK TO ${citizen.name.toUpperCase()}` }, citizen.mesh.position.x, citizen.mesh.position.z, 7.5);
  }
  return best;
}
function updateInteraction() {
  if (!isLocked || !cityModal.classList.contains('hidden')) {
    interactionPrompt.classList.add('hidden');
    return;
  }
  currentTarget = findNearestTarget();
  if (currentTarget) {
    $('interaction-label').textContent = currentTarget.label;
    interactionPrompt.classList.remove('hidden');
  } else interactionPrompt.classList.add('hidden');
}
function interact() {
  if (cityModal.classList.contains('hidden')) useTarget(findNearestTarget());
}

const nightSkyColor = new THREE.Color(0x060a14);
const daySkyColor = new THREE.Color(0x7897ad);
const duskSkyColor = new THREE.Color(0x572d5e);
const fogWeatherColor = new THREE.Color(0x66717b);
const stormWeatherColor = new THREE.Color(0x263047);
const skyMixColor = new THREE.Color();
function updateTimeAndWeather(elapsed) {
  gameHour = (21 + elapsed * 24 / dayLengthSeconds + timeOffsetHours) % 24;
  // Torii lighting stays visible in daylight, then warms up after dusk. A subtle
  // pulse keeps the rails alive without flashing or requiring dynamic shadows.
  const darkFactor = (gameHour >= 7 && gameHour < 17) ? 0.58 : 1.0;
  for (const fixture of toriiLighting) {
    const pulse = 0.94 + 0.06 * Math.sin(elapsed * 1.25 + fixture.phase);
    fixture.light.intensity = fixture.baseIntensity * darkFactor * pulse;
  }
  const h = Math.floor(gameHour);
  const m = Math.floor((gameHour - h) * 60);
  $('city-time').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  $('weather-mode').textContent = gameWeather;
  const daylight = THREE.MathUtils.clamp((Math.sin(((gameHour - 6) / 24) * Math.PI * 2) + 0.22) / 1.2, 0, 1);
  skyMixColor.copy(nightSkyColor).lerp(daySkyColor, daylight);
  if ((gameHour > 5.2 && gameHour < 8.0) || (gameHour > 17 && gameHour < 20.2)) skyMixColor.lerp(duskSkyColor, 0.35);
  if (gameWeather === 'FOG') skyMixColor.lerp(fogWeatherColor, 0.5);
  if (gameWeather === 'STORM') skyMixColor.lerp(stormWeatherColor, 0.42);
  scene.background.copy(skyMixColor);
  scene.fog.color.copy(skyMixColor);
  scene.fog.density = gameWeather === 'FOG' ? 0.00265 : gameWeather === 'STORM' ? 0.0019 : 0.00092;
  // The old night rig crushed unlit architectural materials toward black. A softer city-bounce
  // fill keeps concrete, stone and metal readable while preserving a dark cyberpunk sky.
  hemi.intensity = 0.68 + daylight * 0.92;
  moon.intensity = 0.34 + (1 - daylight) * 0.86;
  moon.color.set(daylight > 0.45 ? 0xffdfbb : 0x8bb6d2);
  renderer.toneMappingExposure = 1.16 + daylight * 0.34;
  const wet = gameWeather === 'RAIN' || gameWeather === 'STORM';
  rain.visible = wet && !activeInterior;
  rain.material.opacity = gameWeather === 'STORM' ? 0.43 : 0.23;
}
function cycleWeather() {
  const modes = ['RAIN', 'CLEAR', 'FOG', 'STORM'];
  gameWeather = modes[(modes.indexOf(gameWeather) + 1) % modes.length];
  $('weather-mode').textContent = gameWeather;
  setToast(`WEATHER SYSTEM  ·  ${gameWeather}`);
}
function updateCitizens(dt, elapsed) {
  for (const citizen of citizens) {
    const mesh = citizen.mesh;
    if (citizen.alive && !mesh.visible && !citizen.isHostile && !citizen.cityCrimeIncident) continue;
    if (!citizen.alive) {
      if (elapsed >= citizen.respawnAt) {
        citizen.alive = true; citizen.health = citizen.maxHealth; citizen.mesh.visible = true;
        citizen.isHostile = false; citizen.aggroUntil = 0; citizen.fleeUntil = 0;
        mesh.position.set(citizen.baseX, 0, citizen.baseZ);
        if (mesh.userData.npcKatana) setNpcKatanaDrawn(citizen, false);
      } else continue;
    }

    if (citizen.ragdollUntil > elapsed) {
      mesh.position.x += citizen.ragdollVx * dt; mesh.position.z += citizen.ragdollVz * dt;
      citizen.ragdollVy -= 22 * dt; mesh.position.y += citizen.ragdollVy * dt;
      if (mesh.position.y < 0) { mesh.position.y = 0; citizen.ragdollVy = Math.max(0, -citizen.ragdollVy * 0.20); citizen.ragdollVx *= 0.72; citizen.ragdollVz *= 0.72; }
      citizen.ragdollVx *= Math.exp(-0.75 * dt); citizen.ragdollVz *= Math.exp(-0.75 * dt);
      mesh.rotation.x = THREE.MathUtils.damp(mesh.rotation.x, 0.85, 4.5, dt);
      mesh.rotation.z += citizen.ragdollSpin * dt; citizen.ragdollSpin *= Math.exp(-1.9 * dt);
      continue;
    } else if (citizen.ragdollUntil > 0) {
      citizen.ragdollUntil = 0; mesh.position.y = 0; mesh.rotation.x = 0; mesh.rotation.z = 0;
      if (citizen.ragdollDeathPending) {
        citizen.alive = false; citizen.mesh.visible = false; citizen.respawnAt = elapsed + (citizen.important ? 16 : 25);
        citizen.ragdollDeathPending = false; continue;
      }
    }
    const dxPlayer = player.x - mesh.position.x;
    const dzPlayer = player.z - mesh.position.z;
    const playerDistance = Math.hypot(dxPlayer, dzPlayer);

    // Police units actively pursue an issued warrant while the player is inside radar coverage.
    if (citizen.securityType === 'police' && warrantSystem.heat > 0 && warrantSystem.detected && !activeInterior && !playerDead && playerDistance < warrantSystem.radarRadius * 1.22) {
      citizen.isHostile = true; citizen.aggroUntil = elapsed + 1.0; citizen.lastSeenPlayer = elapsed; citizen.aiState = 'PURSUIT';
      mesh.position.y = 0; mesh.rotation.y = Math.atan2(-dxPlayer, -dzPlayer);
      if (playerDistance > 2.4) {
        const d = Math.max(0.001, playerDistance); const step = Math.min(playerDistance - 1.9, 6.2 * dt);
        const nx = mesh.position.x + dxPlayer / d * step, nz = mesh.position.z + dzPlayer / d * step;
        if (!collides(nx, nz, 0, 0.34)) { mesh.position.x = nx; mesh.position.z = nz; }
      } else if (!drivenVehicle && elapsed >= citizen.nextAttackAt) {
        citizen.nextAttackAt = elapsed + 1.05;
        applyCombatPlayerDamage(7, 'CITY POLICE / WARRANT PURSUIT');
      }
      continue;
    }

    // Officers without an active player pursuit respond to nearby NPC muggings.
    if (citizen.securityType === 'police' && citizen.cityCrimeIncident && elapsed < (citizen.cityCrimeResponseUntil || 0) && !activeInterior) {
      const incident=citizen.cityCrimeIncident;
      if (incident && elapsed < incident.resolvedAt + 7) {
        const tx=incident.x, tz=incident.z;
        const dx=tx-mesh.position.x, dz=tz-mesh.position.z;
        const d=Math.max(0.001,Math.hypot(dx,dz));
        mesh.position.y=0; mesh.rotation.y=Math.atan2(-dx,-dz);
        if (d>7.5) {
          const step=Math.min(d-6.5,4.8*dt);
          const nx=mesh.position.x+dx/d*step, nz=mesh.position.z+dz/d*step;
          if (!collides(nx,nz,0,0.34)) { mesh.position.x=nx; mesh.position.z=nz; }
          citizen.aiState='RESPOND TO MUGGING';
        } else {
          citizen.aiState='SECURE CRIME SCENE';
          citizen.alertUntil=Math.max(citizen.alertUntil||0,elapsed+0.8);
        }
        continue;
      }
      citizen.cityCrimeIncident=null;
      citizen.cityCrimeResponseUntil=0;
    }

    // Combat state machine: responders converge on the player, attack in range,
    // and search briefly after losing line of pursuit. The player is invulnerable
    // to NPC melee while inside a vehicle.
    if (citizen.isHostile && elapsed < citizen.aggroUntil && !playerDead && !drivenVehicle && !activeInterior && playerDistance < 36) {
      citizen.lastSeenPlayer = elapsed;
      citizen.aiState = 'COMBAT';
      mesh.position.y = 0;
      mesh.rotation.y = Math.atan2(-dxPlayer, -dzPlayer);
      if (citizen.mesh.userData.npcKatana) setNpcKatanaDrawn(citizen, !!citizen.hasKatana);
      if (playerDistance > 1.75) {
        const speed = citizen.hasKatana ? 2.65 : citizen.securityType ? 2.25 : 1.8;
        const d = Math.max(0.001, playerDistance);
        const step = Math.min(playerDistance - 1.52, speed * dt);
        const nx = mesh.position.x + dxPlayer / d * step;
        const nz = mesh.position.z + dzPlayer / d * step;
        if (!collides(nx, nz, 0, 0.30)) { mesh.position.x = nx; mesh.position.z = nz; }
      } else if (elapsed >= citizen.nextAttackAt) {
        citizen.nextAttackAt = elapsed + (citizen.hasKatana ? 0.88 : 1.16);
        applyCombatPlayerDamage(citizen.attackDamage || (citizen.hasKatana ? 11 : citizen.securityType ? 8 : 5), citizen.hasKatana ? 'KABUKI KATANA' : citizen.securityType ? `${citizen.securityType.toUpperCase()} SECURITY` : 'HOSTILE NPC');
      }
      continue;
    } else if (citizen.isHostile && (elapsed >= citizen.aggroUntil || playerDistance >= 36)) {
      if (elapsed - (citizen.lastSeenPlayer || 0) > 3.5) {
        citizen.isHostile = false;
        citizen.aiState = citizen.patrolPath ? 'PATROL' : citizen.important ? 'ANCHOR' : 'WANDER';
        if (mesh.userData.npcKatana) setNpcKatanaDrawn(citizen, false);
      }
    }

    // Unarmed civilians leave the area when a fight breaks out nearby.
    if (citizen.fleeUntil > elapsed && !citizen.hasKatana && !citizen.securityType && !activeInterior) {
      const awayX = mesh.position.x - battleIncident.x;
      const awayZ = mesh.position.z - battleIncident.z;
      const d = Math.max(0.001, Math.hypot(awayX, awayZ));
      if (d < 27) {
        const step = Math.min(2.5 * dt, 27 - d);
        const nx = mesh.position.x + awayX / d * step;
        const nz = mesh.position.z + awayZ / d * step;
        if (!collides(nx, nz, 0, 0.30)) { mesh.position.x = nx; mesh.position.z = nz; }
        mesh.rotation.y = Math.atan2(-awayX, -awayZ);
        mesh.position.y = Math.abs(Math.sin(elapsed * 9 + citizen.phase)) * 0.07;
        citizen.aiState = 'FLEE';
        continue;
      }
      citizen.fleeUntil = 0;
    }

    if (citizen.patrolPath) {
      if (citizen.securityType && playerDistance < 7.5 && !activeInterior && !playerDead) {
        citizen.aiState = 'OBSERVE';
        citizen.alertUntil = Math.max(citizen.alertUntil || 0, elapsed + 1.15);
      }
      if (citizen.aiState === 'OBSERVE' && elapsed < citizen.alertUntil) {
        mesh.position.y = 0;
        mesh.rotation.y = Math.atan2(-dxPlayer, -dzPlayer);
        continue;
      }
      citizen.aiState = 'PATROL';
      if (citizen.stunUntil > elapsed) { mesh.position.y = -0.2; citizen.aiState = 'STUNNED'; continue; }
      mesh.position.y = 0;
      const path = citizen.patrolPath;
      const total = path.length;
      const p = (elapsed * citizen.patrolSpeed + citizen.phase) % total;
      const segment = Math.floor(p), t = p - segment;
      const a = path[segment], b = path[(segment + 1) % total];
      mesh.position.x = THREE.MathUtils.lerp(a.x, b.x, t);
      mesh.position.z = THREE.MathUtils.lerp(a.z, b.z, t);
      mesh.rotation.y = Math.atan2(-(b.x - a.x), -(b.z - a.z));
      continue;
    }

    if (citizen.important) {
      citizen.aiState = 'ANCHOR';
      mesh.position.x = citizen.baseX + Math.sin(elapsed * 0.22 + citizen.phase) * 0.10;
      mesh.position.z = citizen.baseZ + Math.cos(elapsed * 0.19 + citizen.phase) * 0.06;
      mesh.position.y = Math.abs(Math.sin(elapsed * 2.0 + citizen.phase)) * 0.025;
      continue;
    }

    if (playerDistance < 1.15 && !activeInterior) {
      citizen.aiState = 'YIELD';
      const length = Math.max(0.001, playerDistance);
      const yieldX = mesh.position.x - dxPlayer / length * 1.25;
      const yieldZ = mesh.position.z - dzPlayer / length * 1.25;
      if (!collides(yieldX, yieldZ, 0, 0.30)) {
        mesh.position.x = THREE.MathUtils.damp(mesh.position.x, yieldX, 3.2, dt);
        mesh.position.z = THREE.MathUtils.damp(mesh.position.z, yieldZ, 3.2, dt);
      }
      mesh.rotation.y = Math.atan2(-dxPlayer, -dzPlayer);
      continue;
    }

    if (!citizen.aiTarget || Math.hypot(citizen.aiTarget.x - mesh.position.x, citizen.aiTarget.z - mesh.position.z) < 0.55 || elapsed < citizen.aiWaitUntil) {
      if (citizen.aiTarget && elapsed >= citizen.aiWaitUntil) {
        citizen.aiTarget = null; citizen.aiState = 'PAUSE'; citizen.aiWaitUntil = elapsed + rand(0.35, 1.25); mesh.position.y = 0.015; continue;
      }
      if (elapsed < citizen.aiWaitUntil) { citizen.aiState = 'PAUSE'; continue; }
      let target = null;
      for (let attempt = 0; attempt < 7 && !target; attempt++) {
        const angle = rand(0, Math.PI * 2);
        const radius = rand(Math.max(1.2, citizen.range * 0.35), Math.max(1.5, citizen.range));
        const candidate = { x: citizen.baseX + Math.cos(angle) * radius, z: citizen.baseZ + Math.sin(angle) * radius };
        if (!collides(candidate.x, candidate.z, 0, 0.30)) target = candidate;
      }
      if (!target) { citizen.aiWaitUntil = elapsed + 1.2; citizen.aiState = 'PAUSE'; continue; }
      citizen.aiTarget = target;
    }

    let dx = citizen.aiTarget.x - mesh.position.x;
    let dz = citizen.aiTarget.z - mesh.position.z;
    const distance = Math.max(0.001, Math.hypot(dx, dz));
    let avoidX = 0, avoidZ = 0;
    for (const other of citizens) {
      if (other === citizen || !other.alive || other.important || other.patrolPath) continue;
      const ox = mesh.position.x - other.mesh.position.x;
      const oz = mesh.position.z - other.mesh.position.z;
      const d2 = ox * ox + oz * oz;
      if (d2 > 0.001 && d2 < 1.15 * 1.15) { const inv = 1 / Math.sqrt(d2); avoidX += ox * inv * (1.15 - Math.sqrt(d2)); avoidZ += oz * inv * (1.15 - Math.sqrt(d2)); }
    }
    if (avoidX || avoidZ) { dx += avoidX * 0.85; dz += avoidZ * 0.85; }
    const steerLength = Math.max(0.001, Math.hypot(dx, dz));
    const step = Math.min(distance, citizen.aiSpeed * dt);
    const nx = mesh.position.x + dx / steerLength * step;
    const nz = mesh.position.z + dz / steerLength * step;
    if (!collides(nx, nz, 0, 0.30)) { mesh.position.x = nx; mesh.position.z = nz; citizen.aiState = avoidX || avoidZ ? 'AVOID' : 'WANDER'; mesh.rotation.y = Math.atan2(-dx, -dz); }
    else { citizen.aiTarget = null; citizen.aiWaitUntil = elapsed + 0.35; citizen.aiState = 'REROUTE'; }
    mesh.position.y = Math.abs(Math.sin(elapsed * 7.5 + citizen.phase)) * 0.035;
  }
}

function addAvatarLimb(parent, a, b, radius, material) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const delta = new THREE.Vector3().subVectors(end, start);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.08, delta.length(), 8), material);
  mesh.position.copy(start).add(end).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  parent.add(mesh);
  return mesh;
}
function createVehicleDriverAvatar(car) {
  const avatar = new THREE.Group();
  avatar.name = 'courier-driver-visible-in-chase-camera';
  const jacket = mat(0x123a43, 0.58, 0.32, { emissive: 0x06262a, emissiveIntensity: .35 });
  const armor = mat(0x1a2632, 0.46, 0.62);
  const pants = mat(0x121922, 0.82, 0.16);
  const helmet = mat(0x18202b, 0.26, 0.78);
  const visor = new THREE.MeshBasicMaterial({ color: 0x65f8f1, transparent: true, opacity: .88, toneMapped: false });
  const trim = new THREE.MeshBasicMaterial({ color: 0xff6aa9, toneMapped: false });
  const bike = !!car.isMotorcycle;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(bike ? .64 : .66, .86, bike ? .52 : .52), jacket);
  torso.position.set(bike ? -.42 : .34, bike ? 1.63 : 1.53, bike ? 0 : .62);
  torso.rotation.z = bike ? -.12 : -.035;
  avatar.add(torso);
  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(.78, .18, .67), armor);
  shoulder.position.set(bike ? -.36 : .38, bike ? 1.91 : 1.84, bike ? 0 : .62); avatar.add(shoulder);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.285, 14, 12), mat(0x9e7270, .85, .02));
  head.position.set(bike ? -.20 : .48, bike ? 2.30 : 2.23, bike ? 0 : .62); avatar.add(head);
  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(.325, 14, 10, 0, Math.PI * 2, 0, Math.PI * .67), helmet);
  helmetShell.position.copy(head.position); helmetShell.scale.set(1.06, .88, 1.05); avatar.add(helmetShell);
  const visorMesh = new THREE.Mesh(new THREE.BoxGeometry(.12, .16, bike ? .43 : .43), visor);
  visorMesh.position.set((bike ? -.20 : .48) + .245, (bike ? 2.30 : 2.23) + .025, bike ? 0 : .62); avatar.add(visorMesh);
  const templeLight = new THREE.Mesh(new THREE.BoxGeometry(.11,.07,.23), trim);
  templeLight.position.set((bike ? -.20 : .48) + .13, (bike ? 2.30 : 2.23) + .16, bike ? .22 : .84); avatar.add(templeLight);
  if (bike) {
    addAvatarLimb(avatar, [-.18,1.92,-.22], [1.15,1.35,-.22], .105, jacket);
    addAvatarLimb(avatar, [-.18,1.92,.22], [1.15,1.35,.22], .105, jacket);
    addAvatarLimb(avatar, [-.55,1.38,-.17], [-1.02,.62,-.28], .14, pants);
    addAvatarLimb(avatar, [-.55,1.38,.17], [-1.02,.62,.28], .14, pants);
  } else {
    addAvatarLimb(avatar, [.52,1.78,.38], [1.28,1.35,.39], .11, jacket);
    addAvatarLimb(avatar, [.52,1.78,.85], [1.28,1.35,.85], .11, jacket);
    addAvatarLimb(avatar, [.22,1.18,.45], [-.55,.72,.45], .14, pants);
    addAvatarLimb(avatar, [.22,1.18,.79], [-.55,.72,.79], .14, pants);
  }
  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(.52,.08,.025), trim);
  chestStripe.position.set(bike ? -.42 : .34, bike ? 1.67 : 1.57, bike ? -.27 : .35); avatar.add(chestStripe);
  avatar.visible = false;
  car.group.add(avatar);
  return avatar;
}
function nearestFuelStation(x, z, radius = 13) { return findNearbyFuelStation(x, z, radius); }
function refuelVehicleAtStation(car, station) {
  if (!car || !station) return false;
  const fuelMissing = Math.max(0, (car.fuelMax || 100) - (car.fuel ?? 100));
  const nitroMissing = car.isMotorcycle ? Math.max(0, (car.nitroMax || 100) - (car.nitro ?? 0)) : 0;
  const damage = Math.max(0,(car.maxHealth || 100)-(car.health ?? 100));
  if (fuelMissing < 1 && nitroMissing < 1 && damage < 1) { setToast('VEHICLE FULLY SERVICED'); return false; }
  const cost = Math.ceil(fuelMissing * .72 + nitroMissing * .38 + damage * 1.8);
  if (credits < cost) { setToast(`INSUFFICIENT CREDITS  ·  SERVICE COST ${cost}₡`); return false; }
  credits -= cost;
  car.fuel = car.fuelMax || 100;
  car.health = car.maxHealth || 100;
  car.fuelEmptyNotified = false;
  if (car.isMotorcycle) car.nitro = car.nitroMax || 100;
  updateStats();
  setToast(`${station.districtName} SERVICE  ·  REPAIRED / TANK FULL${car.isMotorcycle ? ' / NITRO RECHARGED' : ''}  ·  -${cost}₡`);
  return true;
}

function enterVehicle(car) {
  if (!car || car.destroyed || car.police || drivenVehicle || activeInterior || roofMode) return;
  if (grappleState.active) releaseGrapple(false);
  if (car.parked && !car.stolen) {
    car.stolen = true;
    car.locked = false;
    car.alarmUntil = gameElapsed + 9;
    reportCrime('VEHICLE THEFT', 1.15);
    setToast(car.isMotorcycle ? `MOTORCYCLE HOTWIRED  ·  ${car.districtName}` : `PARKING LOCK FORCED  ·  OWNER TRACE SENT  ·  ${car.districtName}`);
  }
  drivenVehicle = car; car.isDriven = true; car.driveSpeed = 0; car.heading = car.group.rotation.y;
  if (!car.spawnPosition || car.spawnPosition.lengthSq() < 1) car.spawnPosition = car.group.position.clone();
  car.health = car.health ?? 100; car.maxHealth = car.maxHealth ?? 100;
  car.fuel = car.fuel ?? 100; car.fuelMax = car.fuelMax ?? 100; car.fuelEmptyNotified = false;
  if (car.isMotorcycle) car.nitro = car.nitro ?? 100;
  if (!car.driverAvatar) car.driverAvatar=createVehicleDriverAvatar(car);
  car.driverAvatar.visible=false;
  vehicleLookYawOffset = 0; vehicleLookPitchOffset = 0; vehicleCameraMode = 'COCKPIT'; updateVehicleCameraLabel(); yaw = car.heading - Math.PI / 2; pitch = -0.02;
  katanaView.visible = false; katanaSlashFx.visible = false; grappleRig.visible = false;
  grappleCable.visible = false; grappleHookModel.visible = false; grappleImpactRing.visible = false;
  player.x = car.group.position.x; player.z = car.group.position.z; player.y = PLAYER_EYE_HEIGHT;
  player.vx = 0; player.vz = 0; verticalVelocity = 0; onGround = true;
  if (vehicleHud) vehicleHud.classList.remove('hidden');
  $('fuel-panel')?.classList.remove('hidden');
  const nitroPanel = $('nitro-panel');
  if (nitroPanel) nitroPanel.classList.toggle('hidden', !car.isMotorcycle);
  applyEquipmentVisibility(); updateWeaponUI();
  setToast(car.isMotorcycle ? 'MOTORCYCLE ACQUIRED  ·  W ACCELERATE / SHIFT NITRO / E EXIT' : 'VEHICLE ACQUIRED  ·  W ACCELERATE / S BRAKE / E EXIT');
}
function exitVehicle() {
  if (!drivenVehicle) return;
  const car = drivenVehicle;
  const exitOffset = new THREE.Vector3(0,0,car.isMotorcycle ? 2.0 : 3.2).applyAxisAngle(new THREE.Vector3(0,1,0),car.heading);
  let ex = car.group.position.x + exitOffset.x; let ez = car.group.position.z + exitOffset.z;
  if (collides(ex,ez,0)) {
    let exitPoint = null;
    for (const radius of [3.2,5,8]) {
      for (let step=0;step<16;step++) {
        const angle=step*Math.PI/8;
        const x=car.group.position.x+Math.cos(angle)*radius,z=car.group.position.z+Math.sin(angle)*radius;
        if (!collides(x,z,0)) { exitPoint={x,z}; break; }
      }
      if (exitPoint) break;
    }
    ex=exitPoint?.x ?? respawnCheckpoint.x; ez=exitPoint?.z ?? respawnCheckpoint.z;
  }
  drivenVehicle = null; car.isDriven = false;
  // Player-driven traffic becomes a parked car at its actual location. A
  // scripted lane rejoin would snap it across streets and reverse westbound cars.
  car.parked=true;car.stolen=true;car.locked=false;car.speed=0;car.aiSpeed=0;
  car.driveSpeed=0;car.aiState='PARKED';car.group.rotation.y=car.heading;
  player.x=ex; player.z=ez; player.y=PLAYER_EYE_HEIGHT; player.vx=0; player.vz=0; verticalVelocity=0; onGround=true;
  if (vehicleHud) vehicleHud.classList.add('hidden');
  $('fuel-panel')?.classList.add('hidden');
  $('nitro-panel')?.classList.add('hidden');
  if (car.driverAvatar) car.driverAvatar.visible=false;
  yaw = car.heading - Math.PI/2 + vehicleLookYawOffset; pitch=vehicleLookPitchOffset;
  if (vehicleHud) vehicleHud.classList.add('hidden');
  applyEquipmentVisibility(); updateWeaponUI();
  camera.position.set(player.x,player.y,player.z); camera.rotation.set(pitch,yaw,0,'YXZ');
  setToast('EXITED VEHICLE');
}
const vehicleExplosions = [];
function spawnVehicleExplosion(position, scale = 1) {
  const group = new THREE.Group(); group.position.copy(position); scene.add(group);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffa34d, transparent: true, opacity: 0.96, depthWrite: false, toneMapped: false });
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x303943, transparent: true, opacity: 0.55, depthWrite: false });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff6338, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), coreMat); core.scale.set(1.2, 0.9, 1.2); group.add(core);
  const smoke = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), smokeMat); smoke.position.y = 1.6; smoke.scale.set(1.5, 1.9, 1.5); group.add(smoke);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.075, 7, 36), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; group.add(ring);
  const sparks = [];
  for (let i=0;i<15;i++) {
    const spark = new THREE.Mesh(new THREE.SphereGeometry(rand(0.07,0.16),6,5), new THREE.MeshBasicMaterial({color:pick([0xffd18a,0xff693e,0x9cecff]),transparent:true,opacity:1,toneMapped:false}));
    spark.position.set(rand(-1.2,1.2),rand(-0.4,1.3),rand(-1.2,1.2)); group.add(spark);
    sparks.push({mesh:spark,vx:rand(-9,9),vy:rand(1,12),vz:rand(-9,9)});
  }
  vehicleExplosions.push({group,core,smoke,ring,sparks,age:0,duration:1.55,scale});
}
function updateVehicleExplosions(dt) {
  for (let i=vehicleExplosions.length-1;i>=0;i--) {
    const fx=vehicleExplosions[i]; fx.age+=dt; const t=THREE.MathUtils.clamp(fx.age/fx.duration,0,1);
    fx.core.scale.setScalar((0.65+t*4.6)*fx.scale); fx.core.material.opacity=1-t;
    fx.smoke.scale.setScalar((0.6+t*4.2)*fx.scale); fx.smoke.position.y=1.6+t*8; fx.smoke.material.opacity=0.6*(1-t);
    fx.ring.scale.setScalar((0.6+t*4.8)*fx.scale); fx.ring.material.opacity=0.8*(1-t);
    for (const p of fx.sparks) { p.mesh.position.x+=p.vx*dt; p.mesh.position.y+=p.vy*dt; p.mesh.position.z+=p.vz*dt; p.vy-=17*dt; p.mesh.material.opacity=1-t; }
    if (t>=1) { scene.remove(fx.group);fx.group.traverse(node=>{if(node.isMesh){node.geometry.dispose();node.material.dispose();}}); vehicleExplosions.splice(i,1); }
  }
}
function destroyVehicle(car, reason = 'CRITICAL IMPACT') {
  if (!car || car.destroyed) return;
  const wasDriven = drivenVehicle === car;
  const wreckPosition = car.group.position.clone();
  car.destroyed = true; car.isDriven = false; car.driveSpeed = 0; car.respawnAt = gameElapsed + 42;
  car.group.traverse(node => {
    if (!node.isMesh || !node.material) return;
    if (!node.userData.preWreckMaterial) node.userData.preWreckMaterial = node.material;
    if (!node.userData.wreckMaterial) {
      const m = node.material.clone();
      if (m.color) m.color.multiplyScalar(0.34);
      if (m.emissive) { m.emissive.set(0x351408); m.emissiveIntensity = 0.65; }
      m.roughness = Math.min(1, (m.roughness ?? 0.6) + 0.28);
      node.userData.wreckMaterial = m;
    }
    node.material = node.userData.wreckMaterial;
  });
  spawnVehicleExplosion(new THREE.Vector3(wreckPosition.x, wreckPosition.y + 0.6, wreckPosition.z), car.isMotorcycle ? 0.72 : 1.15);
  setToast(`${car.isMotorcycle ? 'MOTORCYCLE' : 'VEHICLE'} DESTROYED  ·  ${reason}`);
  if (wasDriven) {
    drivenVehicle = null;
    if (car.driverAvatar) car.driverAvatar.visible=false;
    vehicleHud?.classList.add('hidden'); $('fuel-panel')?.classList.add('hidden'); $('nitro-panel')?.classList.add('hidden');
    const eject = new THREE.Vector3(0,0,car.isMotorcycle?2.6:4.2).applyAxisAngle(new THREE.Vector3(0,1,0),car.heading);
    player.x = wreckPosition.x + eject.x; player.z = wreckPosition.z + eject.z; player.y = PLAYER_EYE_HEIGHT;
    player.vx = Math.cos(car.heading) * 4.5; player.vz = -Math.sin(car.heading) * 4.5; verticalVelocity = 2.0; onGround = false;
    playerHealth = Math.max(1, playerHealth - 22); updateHealthUI(); showDamageFlash();
    camera.position.set(player.x, player.y, player.z);
    applyEquipmentVisibility(); updateWeaponUI();
  }
}
function applyVehicleDamage(car, amount, reason = 'COLLISION') {
  if (!car || car.destroyed || amount <= 0) return;
  car.health = Math.max(0, (car.health ?? 100) - amount);
  if (car === drivenVehicle) {
    if (courierStatus === 'delivery') parcelIntegrity = Math.max(0,parcelIntegrity-amount*0.7);
    damageStoryParcel(amount*.7);
    const fill=$('vehicle-health-fill'), value=$('vehicle-health-value');
    if(fill) fill.style.width=`${car.health}%`; if(value) value.textContent=`${Math.ceil(car.health)}%`;
  }
  if (car.health <= 0) destroyVehicle(car, reason);
}
function closestPointOnSegment(px,pz,ax,az,bx,bz) {
  const dx=bx-ax,dz=bz-az,den=dx*dx+dz*dz;
  const t=den>1e-6?THREE.MathUtils.clamp(((px-ax)*dx+(pz-az)*dz)/den,0,1):0;
  return {x:ax+dx*t,z:az+dz*t,t};
}
function knockBackPedestrian(npc, dirX, dirZ, speed) {
  if (!npc || !npc.alive || gameElapsed - (npc.lastVehicleImpactAt ?? -Infinity) < 1.15) return false;
  npc.lastVehicleImpactAt = gameElapsed;
  const damage = THREE.MathUtils.clamp((speed - 3.5) * (npc.isCrowdAgent ? 1.6 : 1.8), 8, 92);
  npc.health = Math.max(0, (npc.health ?? 80) - damage);
  npc.isHostile = false; npc.aggroUntil = 0; npc.fleeUntil = gameElapsed + 5;
  const lateral = (random() - 0.5) * 0.48;
  npc.ragdollVx = dirX * (speed * 0.72) - dirZ * lateral;
  npc.ragdollVz = dirZ * (speed * 0.72) + dirX * lateral;
  npc.ragdollVy = THREE.MathUtils.clamp(2.8 + speed * 0.19, 4.0, 15.5);
  npc.ragdollSpin = (random() - 0.5) * 7.5;
  npc.ragdollUntil = gameElapsed + 1.45;
  npc.ragdollDeathPending = npc.health <= 0;
  if (npc.isCrowdAgent) {
    npc.ragdollHeight = npc.bob || 0; npc.ragdollTilt = 0.82;
  } else {
    npc.mesh.position.y = Math.max(0,npc.mesh.position.y);
  }
  if (npc.mesh?.userData?.npcKatana) setNpcKatanaDrawn(npc, false);
  reportCrime('VEHICULAR ASSAULT', npc.health <= 0 ? 1.5 : 0.85);
  triggerBattleAt(npc.isCrowdAgent ? npc.x : npc.mesh.position.x, npc.isCrowdAgent ? npc.z : npc.mesh.position.z, npc);
  return true;
}
function resolveVehiclePedestrianImpacts(car, oldX, oldZ, newX, newZ) {
  const speed = Math.abs(car.driveSpeed || 0);
  if (speed < 5 || activeInterior) return;
  const dx=newX-oldX,dz=newZ-oldZ,travel=Math.hypot(dx,dz);
  const dirX=travel>0.001?dx/travel:Math.cos(car.heading), dirZ=travel>0.001?dz/travel:-Math.sin(car.heading);
  const hitRadius = car.isMotorcycle ? 1.12 : 2.28;
  let hits = 0;
  for (const npc of citizens) {
    if (!npc.alive || hits >= 3) continue;
    const p=closestPointOnSegment(npc.mesh.position.x,npc.mesh.position.z,oldX,oldZ,newX,newZ);
    if (Math.hypot(npc.mesh.position.x-p.x,npc.mesh.position.z-p.z) < hitRadius) {
      if (knockBackPedestrian(npc,dirX,dirZ,speed)) hits++;
    }
  }
  for (const npc of activeCrowdAgents) {
    if (!npc.alive || hits >= 5) continue;
    const p=closestPointOnSegment(npc.x,npc.z,oldX,oldZ,newX,newZ);
    if (Math.hypot(npc.x-p.x,npc.z-p.z) < hitRadius * 0.92) {
      if (knockBackPedestrian(npc,dirX,dirZ,speed)) hits++;
    }
  }
  if (hits > 0) {
    car.lastPedestrianImpactAt = gameElapsed;
    applyVehicleDamage(car, hits * (car.isMotorcycle ? 2.2 : 1.6), 'PEDESTRIAN IMPACT');
    setToast(`IMPACT  ·  ${hits} PEDESTRIAN${hits>1?'S':''} STRUCK`);
  }
}
function checkVehicleToVehicleImpact(car, x, z) {
  if (Math.abs(car.driveSpeed || 0) < 6 || gameElapsed - (car.lastCollisionAt ?? -Infinity) < 0.65) return false;
  for (const other of streetCars) {
    if (other === car || other.destroyed || !other.group.visible) continue;
    const radius = (car.isMotorcycle ? 1.45 : 3.45) + (other.isMotorcycle ? 1.35 : 3.15);
    const d = Math.hypot(other.group.position.x-x, other.group.position.z-z);
    if (d < radius) {
      car.lastCollisionAt = other.lastCollisionAt = gameElapsed;
      const impact = Math.abs(car.driveSpeed);
      applyVehicleDamage(car, impact * 0.72, 'VEHICLE COLLISION');
      applyVehicleDamage(other, impact * (other.parked ? 0.52 : 0.30), 'VEHICLE COLLISION');
      car.driveSpeed *= -0.28;
      other.driveSpeed = (other.driveSpeed || 0) - Math.sign(car.driveSpeed || 1) * impact * 0.18;
      setToast('VEHICLE COLLISION  ·  FRAME DAMAGE');
      return true;
    }
  }
  return false;
}
function updateVehicleWreckRespawns(elapsed) {
  for (const car of streetCars) {
    if (!car.destroyed || !car.respawnAt || elapsed < car.respawnAt) continue;
    car.destroyed = false; car.health = car.maxHealth || 100; car.fuel = car.fuelMax || 100; car.nitro = car.nitroMax || 100; car.fuelEmptyNotified = false;
    car.group.traverse(node => { if (node.isMesh && node.userData.preWreckMaterial) { node.material = node.userData.preWreckMaterial; node.userData.wreckMaterial?.dispose(); delete node.userData.wreckMaterial; delete node.userData.preWreckMaterial; } });
    if (car.spawnPosition) car.group.position.copy(car.spawnPosition);
    car.group.visible = true; car.driveSpeed = 0; car.respawnAt = 0; car.motionCoord = null;
    setToast('SYNFUEL RECOVERY  ·  VEHICLE REPLACEMENT DELIVERED');
  }
}

function updateDrivenVehicle(dt) {
  if (!drivenVehicle) return;
  const car = drivenVehicle;
  const isBike = !!car.isMotorcycle;
  car.fuel = THREE.MathUtils.clamp(car.fuel ?? 100, 0, car.fuelMax || 100);
  car.nitro = THREE.MathUtils.clamp(car.nitro ?? 100, 0, car.nitroMax || 100);
  const requestedThrottle = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const hasFuel = car.fuel > 0.05;
  const throttle = hasFuel ? requestedThrottle : 0;
  const steerInput = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  car.steering=THREE.MathUtils.damp(car.steering||0,steerInput,8,dt);
  const steer=car.steering;
  const wantsNitro = isBike && hasFuel && throttle > 0 && (keys.ShiftLeft || keys.ShiftRight) && car.nitro > 0.5;
  if (isBike && wantsNitro) car.nitro = Math.max(0, car.nitro - 30 * dt);
  if (isBike && car.nitroFlame) {
    car.nitroFlame.visible = wantsNitro;
    const pulse = 0.88 + 0.12 * Math.sin(gameElapsed * 36);
    car.nitroFlame.scale.setScalar(wantsNitro ? pulse : 0.001);
  }
  const acceleration = isBike ? (wantsNitro ? 58 : 34) : 26;
  const braking=throttle && Math.sign(throttle)!==Math.sign(car.driveSpeed) && Math.abs(car.driveSpeed)>1;
  car.driveSpeed += throttle * acceleration * (braking?2.1:1) * dt;
  if (throttle === 0) car.driveSpeed *= Math.exp(-(isBike ? 0.74 : 0.9) * dt);
  if (keys.Space) car.driveSpeed *= Math.exp(isBike ? -4.0 * dt : -3.5 * dt);
  const maxSpeed = isBike ? (wantsNitro ? 66 : 46) : 38;
  car.driveSpeed = THREE.MathUtils.clamp(car.driveSpeed, -12, maxSpeed);
  // Fuel is a distance-based finite resource. Bikes consume more per meter;
  // nitro adds load and therefore increases consumption while boosting.
  const distanceTravelled = Math.abs(car.driveSpeed) * dt;
  const fuelUse = distanceTravelled * (isBike ? (wantsNitro ? 0.0135 : 0.0105) : 0.0082) + (Math.abs(car.driveSpeed) < 0.4 && throttle !== 0 ? 0.018 * dt : 0);
  car.fuel = Math.max(0, car.fuel - fuelUse);
  if (car.fuel <= 0.001 && !car.fuelEmptyNotified) {
    car.fuelEmptyNotified = true;
    setToast('FUEL DEPLETED  ·  ENGINE CUT OUT  ·  FIND A SYNFUEL STATION');
  }
  if (Math.abs(car.driveSpeed) > 0.35) car.heading -= steer * (isBike ? 1.92 : 1.45) * dt * Math.sign(car.driveSpeed) * (1-Math.min(.48,Math.abs(car.driveSpeed)/110));
  const dirX = Math.cos(car.heading), dirZ = -Math.sin(car.heading);
  const oldX = car.group.position.x, oldZ = car.group.position.z;
  const nx = THREE.MathUtils.clamp(oldX + dirX * car.driveSpeed * dt, -cityRadius + 6, cityRadius - 6);
  const nz = THREE.MathUtils.clamp(oldZ + dirZ * car.driveSpeed * dt, -cityRadius + 6, cityRadius - 6);
  const collisionRadius = isBike ? 1.28 : 3.5;
  const sweepCount=Math.max(1,Math.ceil(Math.hypot(nx-oldX,nz-oldZ)/.55));
  let barrier=false;
  for(let step=1;step<=sweepCount;step++) {
    const sx=THREE.MathUtils.lerp(oldX,nx,step/sweepCount),sz=THREE.MathUtils.lerp(oldZ,nz,step/sweepCount);
    if(collides(sx,sz,0,collisionRadius)){barrier=true;break;}
    car.group.position.x=sx;car.group.position.z=sz;
  }
  if(barrier) {
    const impactSpeed=Math.abs(car.driveSpeed);
    if(gameElapsed-(car.barrierImpactAt??-Infinity)>.35){applyVehicleDamage(car,Math.max(2,impactSpeed*(isBike?1.65:2)),'BUILDING / BARRIER IMPACT');car.barrierImpactAt=gameElapsed;setToast('VEHICLE COLLISION / BRAKE BEFORE THE TURN');}
    car.driveSpeed*=-.12;
  } else {
    checkVehicleToVehicleImpact(car,nx,nz);
    if(!car.destroyed)resolveVehiclePedestrianImpacts(car,oldX,oldZ,nx,nz);
  }
  if (car.destroyed) return;
  car.group.rotation.y = car.heading;
  car.group.rotation.z = isBike ? -steer * THREE.MathUtils.clamp(Math.abs(car.driveSpeed) / 48, 0, 1) * 0.25 : 0;
  car.motionCoord = car.axis === 'x' ? car.group.position.x : car.group.position.z;
  car.group.position.y = isBike ? 0.0 : 0.95;
  player.x = car.group.position.x; player.z = car.group.position.z; player.y = PLAYER_EYE_HEIGHT;

  if (car.driverAvatar) car.driverAvatar.visible = vehicleCameraMode === 'CHASE';
  const forwardX = Math.cos(car.heading), forwardZ = -Math.sin(car.heading);
  const desiredCameraPosition = vehicleCameraMode === 'COCKPIT'
    ? new THREE.Vector3(car.group.position.x + forwardX * (isBike ? 0.48 : 1.15), car.group.position.y + (isBike ? 1.53 : 1.32), car.group.position.z + forwardZ * (isBike ? 0.48 : 1.15))
    : new THREE.Vector3(car.group.position.x - forwardX * (isBike ? 7.0 : 10.2), car.group.position.y + (isBike ? 3.35 : 4.35), car.group.position.z - forwardZ * (isBike ? 7.0 : 10.2));
  if(vehicleCameraMode==='CHASE') {
    const focus=new THREE.Vector3(car.group.position.x,car.group.position.y+1.9,car.group.position.z);
    for(let i=1;i<=12;i++){const p=focus.clone().lerp(desiredCameraPosition,i/12);if(collides(p.x,p.z,p.y-.35,.25)){desiredCameraPosition.copy(focus).lerp(p,Math.max(0,(i-1)/i));break;}}
  }
  camera.position.lerp(desiredCameraPosition, 1 - Math.exp(-(vehicleCameraMode === 'COCKPIT' ? 18 : 7.5) * dt));
  const baseYaw = car.heading - Math.PI / 2;
  const basePitch = vehicleCameraMode === 'COCKPIT' ? (isBike ? -0.10 : -0.025) : (isBike ? -0.24 : -0.27);
  camera.rotation.set(basePitch + vehicleLookPitchOffset, baseYaw + vehicleLookYawOffset, 0, 'YXZ');
  const kmh = Math.round(Math.abs(car.driveSpeed) * 4.2);
  const speedNode = $('vehicle-speed'); if (speedNode) speedNode.textContent = String(kmh).padStart(3, '0');
  const healthFill = $('vehicle-health-fill'), healthValue = $('vehicle-health-value');
  if (healthFill) healthFill.style.width = `${Math.max(0, car.health ?? 100)}%`;
  if (healthValue) healthValue.textContent = `${Math.ceil(car.health ?? 100)}%`;
  const fuelFill = $('fuel-fill'), fuelValue = $('fuel-value');
  if (fuelFill) fuelFill.style.width = `${Math.max(0, car.fuel)}%`;
  if (fuelValue) fuelValue.textContent = `${Math.round(car.fuel)}%`;
  const fuelPanel = $('fuel-panel'); if (fuelPanel) fuelPanel.classList.toggle('empty', car.fuel <= 0.01);
  const nitroPanel = $('nitro-panel');
  if (nitroPanel) nitroPanel.classList.toggle('hidden', !isBike);
  if (isBike) {
    const fill = $('nitro-fill'), value = $('nitro-value');
    if (fill) fill.style.width = `${Math.max(0, car.nitro)}%`;
    if (value) value.textContent = `${Math.round(car.nitro)}%`;
  }
  const stationNearby = !!nearestFuelStation(car.group.position.x, car.group.position.z, 13);
  const label = $('vehicle-controls');
  if (label) {
    const stationHint = stationNearby ? 'E REFUEL' : 'E EXIT';
    label.textContent = isBike
      ? `W ACCELERATE · S BRAKE · A/D STEER · SHIFT NITRO · C VIEW · ${stationHint}`
      : `W ACCELERATE · S REVERSE / BRAKE · A/D STEER · SPACE HANDBRAKE · C VIEW · ${stationHint}`;
  }
}
const TRAFFIC_LOOP_LENGTH = 1120;
function nextTrafficSignalForCar(car, coord) {
  const row = car.laneOffset;
  const direction = car.aiDirection || Math.sign(car.speed) || 1;
  let best = null;
  for (const signal of trafficSignals) {
    if (car.axis === 'x' ? Math.abs(signal.z - row) > 0.25 : Math.abs(signal.x - row) > 0.25) continue;
    const crossing = car.axis === 'x' ? signal.x : signal.z;
    const raw = direction > 0 ? crossing - coord : coord - crossing;
    const distance = ((raw % TRAFFIC_LOOP_LENGTH) + TRAFFIC_LOOP_LENGTH) % TRAFFIC_LOOP_LENGTH;
    if (distance > 0.8 && (!best || distance < best.distance)) best = { signal, distance, state: getTrafficSignalState(signal, car.axis, gameElapsed) };
  }
  return best;
}
function updateStreetCars(dt, elapsed) {
  cityActivity.prepareTraffic(streetCars,elapsed,drivenVehicle);
  for (const car of streetCars) {
    if (car.destroyed) continue;
    if (car === drivenVehicle) {
      car.group.position.y = car.isMotorcycle ? 0.0 : 0.95;
      continue;
    }
    if(car.patrolStandby && warrantSystem.heat>0 && warrantSystem.detected && Math.hypot(player.x-car.group.position.x,player.z-car.group.position.z)<warrantSystem.radarRadius*1.28){car.parked=false;car.patrolStandby=false;}
    if (car.parked) {
      car.group.position.y = car.isMotorcycle ? 0.0 : 0.95;
      const indicator = car.group.userData.alarmIndicator;
      if (indicator) indicator.visible = car.stolen && elapsed < car.alarmUntil && Math.sin(elapsed * 13) > -0.15;
      continue;
    }

    if (car.police && warrantSystem.heat > 0 && warrantSystem.detected) {
      const dx = player.x - car.group.position.x, dz = player.z - car.group.position.z;
      const dist = Math.hypot(dx,dz);
      if (dist < warrantSystem.radarRadius * 1.28 && dist > 7) {
        car.aiState = 'WARRANT_PURSUIT';
        const desiredHeading = Math.atan2(-dz, dx);
        let angleDelta = ((desiredHeading - car.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        car.heading += THREE.MathUtils.clamp(angleDelta, -1.65*dt, 1.65*dt);
        car.driveSpeed = THREE.MathUtils.damp(car.driveSpeed || 0, 31, 2.5, dt);
        const hx=Math.cos(car.heading), hz=-Math.sin(car.heading);
        const nx=car.group.position.x+hx*car.driveSpeed*dt, nz=car.group.position.z+hz*car.driveSpeed*dt;
        if (!collides(nx,nz,0,3.2)) car.group.position.set(nx,0.95,nz);
        car.group.rotation.y=car.heading;
        if (car.group.userData.lightbar) { const flash=Math.sin(elapsed*17+car.phase)>0; car.group.userData.lightbar.redLamp.material.opacity=flash?1:0.12; car.group.userData.lightbar.blueLamp.material.opacity=flash?0.12:1; }
        continue;
      }
    }

    if(car.aiState==='WARRANT_PURSUIT'){car.parked=true;car.patrolStandby=true;car.aiState='PARKED';car.driveSpeed=0;car.aiSpeed=0;car.speed=0;continue;}
    cityActivity.stepVehicle(car,dt,elapsed);
    const vehicleBaseY = car.isMotorcycle ? 0.0 : 0.95;
    if (car.axis === 'x') car.group.position.set(car.motionCoord, vehicleBaseY, car.laneOffset + car.lane);
    else car.group.position.set(car.laneOffset + car.lane, vehicleBaseY, car.motionCoord);
    if (car.isMotorcycle && car.wheels) for (const wheel of car.wheels) wheel.rotation.z += car.speed * dt / 0.49;
    car.group.rotation.y = car.axis === 'x'
      ? (car.aiDirection > 0 ? 0 : Math.PI)
      : (car.aiDirection > 0 ? -Math.PI / 2 : Math.PI / 2);
    car.heading = car.group.rotation.y;

    if (car.police && car.group.userData.lightbar) {
      const flash = Math.sin(elapsed * 12 + car.phase) > 0;
      car.group.userData.lightbar.redLamp.material.opacity = flash ? 1 : 0.16;
      car.group.userData.lightbar.blueLamp.material.opacity = flash ? 0.16 : 1;
    }
  }
}

function aimPoliceSearchlightAtCourier(patrol, dt) {
  // Beam is a tapered unit cylinder: +Y is the narrow emitter, -Y is the
  // broad illuminated footprint. Convert the courier's current world position
  // into interceptor-local space every frame so a moving grapple anchor cannot
  // capture the spotlight direction.
  const emitter = new THREE.Vector3(0, -0.9, 0);
  const contact=patrol.flight.lastSeen;
  const desired=new THREE.Vector3(contact?.x ?? patrol.group.position.x,Math.max(.45,(contact?.y ?? 1)-.45),contact?.z ?? patrol.group.position.z);
  patrol.searchlightTarget.lerp(desired,1-Math.exp(-2.6*dt));
  const targetWorld=patrol.searchlightTarget.clone();
  patrol.group.updateMatrixWorld(true);
  const targetLocal = patrol.group.worldToLocal(targetWorld);
  const axis = new THREE.Vector3().subVectors(emitter, targetLocal);
  const length = Math.max(8, axis.length());
  patrol.beam.position.copy(emitter).add(targetLocal).multiplyScalar(0.5);
  patrol.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  patrol.beam.scale.set(1, length, 1);
  patrol.beam.material.opacity = 0.13;
}

function patrolRoofClearance(x,z,aheadX,aheadZ) {
  let top=0;
  const minX=Math.min(x,aheadX)-7,maxX=Math.max(x,aheadX)+7,minZ=Math.min(z,aheadZ)-7,maxZ=Math.max(z,aheadZ)+7;
  for(const box of collisionBoxes)if(box.enabled!==false && box.maxX>=minX && box.minX<=maxX && box.maxZ>=minZ && box.minZ<=maxZ)top=Math.max(top,box.maxY||0);
  return top;
}
function updatePoliceAirPatrols(elapsed, dt = 0.016) {
  const closest=[...policeAirPatrols].sort((a,b)=>Math.hypot(a.flight.x-player.x,a.flight.z-player.z)-Math.hypot(b.flight.x-player.x,b.flight.z-player.z)).slice(0,2);
  for(const patrol of policeAirPatrols) {
    const distance=Math.hypot(patrol.flight.x-player.x,patrol.flight.z-player.z);
    const contact=warrantSystem.heat>0 && warrantSystem.detected && !activeInterior && closest.includes(patrol) && distance<350;
    stepPatrolFlight(patrol.flight,dt,{wanted:warrantSystem.heat>0,target:contact?{x:player.x,y:player.y,z:player.z,vx:player.vx,vz:player.vz}:null,clearance:patrolRoofClearance});
    const f=patrol.flight;
    patrol.group.position.set(f.x,f.y,f.z);
    // Hull points along local +X. Pitch follows climb; roll follows lateral turn.
    patrol.group.rotation.set(f.bank,-f.heading,f.pitch,'YXZ');
    patrol.isPursuing=f.mode!=='PATROL';
    if(patrol.isPursuing)aimPoliceSearchlightAtCourier(patrol,dt);
    else {
      patrol.beam.position.set(0,-48,0);patrol.beam.quaternion.identity();patrol.beam.scale.set(1,96,1);
      patrol.beam.rotation.x=Math.sin(elapsed*.62+patrol.phase)*.22;
      patrol.beam.rotation.z=Math.cos(elapsed*.54+patrol.phase)*.2;
      patrol.beam.material.opacity=.075;
    }
    const flash=Math.sin(elapsed*9+patrol.phase)>0;
    patrol.sirenRed.material.color.setHex(flash?0xff2d4f:0x35101c);
    patrol.sirenBlue.material.color.setHex(flash?0x101f35:0x2d8cff);
  }
}


const audioRandom = seededRandom(savedGame.worldSeed ^ 0xa0d10);
let ambientMasterGain = null;
let audioVolume = preferences.volume;
let ambientAudioContext = null;
let ambientAudioEnabled = preferences.audio;
let ambientRainGain = null;
let ambientCrowdGain = null;
let ambientCrowdVoiceGain = null;
let ambientCrowdPanner = null;
let audioUpdateClock = 0;
let carEngineOscA = null, carEngineOscB = null, carEngineGain = null;
let bikeEngineOscA = null, bikeEngineOscB = null, bikeEngineGain = null;
let vehicleEnginePanner = null;
let policeSirenOscA = null, policeSirenOscB = null, policeSirenGain = null, policeSirenPanner = null;
let passingTrafficGain = null;

const citywireReporterState = {
  wasNear: false,
  lastStoryStarted: -1,
  nextSpeakAt: 0,
  currentUtterance: null,
  currentStoryIndex: -1,
  supported: typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
};
const CITYWIRE_BROADCAST_CENTER = new THREE.Vector3(66, 49, 25);
const CITYWIRE_AUDIBLE_RADIUS = 168;


function makeNoiseBuffer(context, seconds = 4) {
  // Low-passed noise works well for rainfall and distant wind.
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = last * 0.94 + (audioRandom() * 2 - 1) * 0.06;
    data[i] = last * 2.6;
  }
  return buffer;
}

function makeWhiteNoiseBuffer(context, seconds = 7) {
  // The earlier crowd layer reused heavily low-passed rain noise and then
  // band-passed it around speech frequencies, removing almost all its energy.
  // This broadband source gives the crowd filters usable mid/high frequencies.
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (audioRandom() * 2 - 1) * 0.62;
  return buffer;
}

function startAmbientAudio() {
  if (ambientAudioContext) {
    if (ambientAudioContext.state === 'suspended') ambientAudioContext.resume().catch(() => {});
    return;
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    if (audioToggle) audioToggle.textContent = 'AUDIO N/A';
    return;
  }
  try {
    ambientAudioContext = new AudioCtx();
    const ctx = ambientAudioContext;
    ambientMasterGain = ctx.createGain();
    ambientMasterGain.gain.value = audioVolume;
    ambientMasterGain.connect(ctx.destination);

    const rainSource = ctx.createBufferSource();
    rainSource.buffer = makeNoiseBuffer(ctx, 4);
    rainSource.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 1900;
    ambientRainGain = ctx.createGain();
    ambientRainGain.gain.value = 0.055;
    rainSource.connect(rainFilter).connect(ambientRainGain).connect(ambientMasterGain);
    rainSource.start();

    // A stereo crowd bus combines low crowd murmur and higher conversational
    // chatter. Its level and left/right position are driven by nearby NPC density.
    ambientCrowdPanner = ctx.createStereoPanner();
    ambientCrowdPanner.pan.value = 0;
    ambientCrowdPanner.connect(ambientMasterGain);

    const crowdBuffer = makeWhiteNoiseBuffer(ctx, 7);
    const crowdLowSource = ctx.createBufferSource();
    crowdLowSource.buffer = crowdBuffer;
    crowdLowSource.loop = true;
    const crowdLowFilter = ctx.createBiquadFilter();
    crowdLowFilter.type = 'bandpass';
    crowdLowFilter.frequency.value = 430;
    crowdLowFilter.Q.value = 0.72;
    ambientCrowdGain = ctx.createGain();
    ambientCrowdGain.gain.value = 0;
    crowdLowSource.connect(crowdLowFilter).connect(ambientCrowdGain).connect(ambientCrowdPanner);
    crowdLowSource.start(0, 0.7);

    const crowdVoiceSource = ctx.createBufferSource();
    crowdVoiceSource.buffer = crowdBuffer;
    crowdVoiceSource.loop = true;
    const crowdVoiceFilter = ctx.createBiquadFilter();
    crowdVoiceFilter.type = 'bandpass';
    crowdVoiceFilter.frequency.value = 1180;
    crowdVoiceFilter.Q.value = 1.08;
    ambientCrowdVoiceGain = ctx.createGain();
    ambientCrowdVoiceGain.gain.value = 0;
    crowdVoiceSource.connect(crowdVoiceFilter).connect(ambientCrowdVoiceGain).connect(ambientCrowdPanner);
    crowdVoiceSource.start(0, 3.1);

    // Gentle spectral movement keeps the chatter from sounding like a static loop.
    const filterLfo = ctx.createOscillator();
    const filterDepth = ctx.createGain();
    filterLfo.type = 'sine';
    filterLfo.frequency.value = 0.23;
    filterDepth.gain.value = 210;
    filterLfo.connect(filterDepth).connect(crowdVoiceFilter.frequency);
    filterLfo.start();

    // Local vehicle sound rig. These oscillators synthesize engine harmonics;
    // pitch follows RPM and the active vehicle, so no external audio files are needed.
    vehicleEnginePanner = ctx.createStereoPanner();
    vehicleEnginePanner.pan.value = 0;
    vehicleEnginePanner.connect(ambientMasterGain);

    const carFilter = ctx.createBiquadFilter();
    carFilter.type = 'lowpass'; carFilter.frequency.value = 360; carFilter.Q.value = 0.7;
    carEngineGain = ctx.createGain(); carEngineGain.gain.value = 0;
    carFilter.connect(carEngineGain).connect(vehicleEnginePanner);
    carEngineOscA = ctx.createOscillator(); carEngineOscA.type = 'sawtooth'; carEngineOscA.frequency.value = 48;
    carEngineOscB = ctx.createOscillator(); carEngineOscB.type = 'triangle'; carEngineOscB.frequency.value = 96;
    const carOscBLevel = ctx.createGain(); carOscBLevel.gain.value = 0.24;
    carEngineOscA.connect(carFilter); carEngineOscB.connect(carOscBLevel).connect(carFilter);
    carEngineOscA.start(); carEngineOscB.start();

    const bikeFilter = ctx.createBiquadFilter();
    bikeFilter.type = 'lowpass'; bikeFilter.frequency.value = 1250; bikeFilter.Q.value = 0.8;
    bikeEngineGain = ctx.createGain(); bikeEngineGain.gain.value = 0;
    bikeFilter.connect(bikeEngineGain).connect(vehicleEnginePanner);
    bikeEngineOscA = ctx.createOscillator(); bikeEngineOscA.type = 'sawtooth'; bikeEngineOscA.frequency.value = 92;
    bikeEngineOscB = ctx.createOscillator(); bikeEngineOscB.type = 'square'; bikeEngineOscB.frequency.value = 184;
    const bikeOscBLevel = ctx.createGain(); bikeOscBLevel.gain.value = 0.095;
    bikeEngineOscA.connect(bikeFilter); bikeEngineOscB.connect(bikeOscBLevel).connect(bikeFilter);
    bikeEngineOscA.start(); bikeEngineOscB.start();

    // Two alternating sine tones create a Doppler-like police wail.
    policeSirenPanner = ctx.createStereoPanner(); policeSirenPanner.pan.value = 0;
    policeSirenGain = ctx.createGain(); policeSirenGain.gain.value = 0;
    const sirenFilter = ctx.createBiquadFilter(); sirenFilter.type = 'bandpass'; sirenFilter.frequency.value = 900; sirenFilter.Q.value = 0.72;
    policeSirenOscA = ctx.createOscillator(); policeSirenOscA.type = 'sawtooth'; policeSirenOscA.frequency.value = 690;
    policeSirenOscB = ctx.createOscillator(); policeSirenOscB.type = 'sine'; policeSirenOscB.frequency.value = 860;
    const sirenMixA = ctx.createGain(); sirenMixA.gain.value = 0.16;
    const sirenMixB = ctx.createGain(); sirenMixB.gain.value = 0.26;
    policeSirenOscA.connect(sirenMixA).connect(sirenFilter);
    policeSirenOscB.connect(sirenMixB).connect(sirenFilter);
    sirenFilter.connect(policeSirenGain).connect(policeSirenPanner).connect(ambientMasterGain);
    policeSirenOscA.start(); policeSirenOscB.start();

    // Soft low traffic wash gives passing aerial/ground traffic a city presence.
    const trafficNoise = ctx.createBufferSource();
    trafficNoise.buffer = makeNoiseBuffer(ctx, 5); trafficNoise.loop = true;
    const trafficFilter = ctx.createBiquadFilter(); trafficFilter.type = 'lowpass'; trafficFilter.frequency.value = 260;
    passingTrafficGain = ctx.createGain(); passingTrafficGain.gain.value = 0;
    trafficNoise.connect(trafficFilter).connect(passingTrafficGain).connect(ambientMasterGain);
    trafficNoise.start();

    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch (error) {
    console.warn('Ambient audio unavailable', error);
    ambientAudioContext = null;
  }
}

function measureNearbyCrowd() {
  let weightedCount = 0;
  let nearestDistance = Infinity;
  let weightedX = 0;
  let weightedZ = 0;
  const radius = 78;
  const radiusSq = radius * radius;
  for (let i = 0; i < activeCrowdAgents.length; i++) {
    const agent = activeCrowdAgents[i];
    const dx = agent.x - player.x;
    const dz = agent.z - player.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= radiusSq) continue;
    const distance = Math.sqrt(d2);
    if (distance < nearestDistance) nearestDistance = distance;
    const weight = Math.pow(1 - distance / radius, 1.25);
    weightedCount += weight;
    weightedX += agent.x * weight;
    weightedZ += agent.z * weight;
  }
  // Named residents also contribute a little to the local street ambience.
  for (const citizen of citizens) {
    const pos = citizen.mesh?.position;
    if (!pos) continue;
    const dx = pos.x - player.x;
    const dz = pos.z - player.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= 34 * 34) continue;
    const distance = Math.sqrt(d2);
    const weight = 0.28 * (1 - distance / 34);
    weightedCount += weight;
    weightedX += pos.x * weight;
    weightedZ += pos.z * weight;
    nearestDistance = Math.min(nearestDistance, distance);
  }
  if (weightedCount <= 0.001) return { proximity: 0, pan: 0, nearestDistance };
  const centroidX = weightedX / weightedCount;
  const centroidZ = weightedZ / weightedCount;
  // Saturate within a true dense crowd. A lone passerby is audible but quiet.
  const proximity = THREE.MathUtils.clamp(weightedCount / 34, 0, 1);
  const dx = centroidX - player.x;
  const dz = centroidZ - player.z;
  const dist = Math.max(0.001, Math.hypot(dx, dz));
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const pan = THREE.MathUtils.clamp((dx * rightX + dz * rightZ) / dist, -0.85, 0.85);
  return { proximity, pan, nearestDistance };
}

function updateAmbientAudio(dt) {
  if (!ambientAudioContext || !ambientRainGain || !ambientCrowdGain || !ambientCrowdVoiceGain) return;
  audioUpdateClock += dt;
  if (audioUpdateClock < 0.32) return;
  audioUpdateClock = 0;

  const rainLevel = gameWeather === 'STORM' ? 0.13 : (gameWeather === 'RAIN' ? 0.075 : (gameWeather === 'FOG' ? 0.018 : 0.003));
  const crowd = measureNearbyCrowd();
  const enabled = ambientAudioEnabled && !activeInterior;
  const crowdStatus = $('crowd-audio-status');
  if (crowdStatus) {
    crowdStatus.textContent = !ambientAudioEnabled ? 'AUDIO MUTED' : (activeInterior ? 'INDOOR' : (crowd.proximity > 0.22 ? 'CROWD NEAR' : (crowd.proximity > 0.035 ? 'CROWD DISTANT' : 'CROWD QUIET')));
    crowdStatus.classList.toggle('is-near', ambientAudioEnabled && !activeInterior && crowd.proximity > 0.22);
  }
  const density = Math.pow(crowd.proximity, 0.82);
  // Stronger, clearly audible murmur at the shoulder-to-shoulder market and
  // media-street crowds; fades naturally as the player leaves pedestrians.
  const crowdBedLevel = 0.115 * density;
  const chatterLevel = 0.072 * density;
  const now = ambientAudioContext.currentTime;
  ambientRainGain.gain.setTargetAtTime(enabled ? rainLevel : 0, now, 0.38);
  ambientCrowdGain.gain.setTargetAtTime(enabled ? crowdBedLevel : 0, now, 0.28);
  ambientCrowdVoiceGain.gain.setTargetAtTime(enabled ? chatterLevel : 0, now, 0.24);
  if (ambientCrowdPanner) ambientCrowdPanner.pan.setTargetAtTime(crowd.pan, now, 0.55);
}

function toggleAmbientAudio() {
  ambientAudioEnabled = !ambientAudioEnabled;
  savePreferences({ audio: ambientAudioEnabled });
  if (!ambientAudioEnabled) { cancelCitywireSpeech(false); citywireVoicePanel.style.display = 'none'; citywireReporterState.wasNear = false; }
  if (ambientAudioEnabled && !ambientAudioContext) startAmbientAudio();
  if (ambientAudioContext?.state === 'suspended' && ambientAudioEnabled && isLocked) ambientAudioContext.resume().catch(() => {});
  if (audioToggle) audioToggle.textContent = ambientAudioEnabled ? 'AUDIO ON' : 'AUDIO OFF';
  const crowdStatus = $('crowd-audio-status');
  if (crowdStatus && !ambientAudioEnabled) { crowdStatus.textContent = 'AUDIO MUTED'; crowdStatus.classList.remove('is-near'); }
  if (ambientAudioContext) updateAmbientAudio(1);
  if (!isLocked) ambientAudioContext?.suspend().catch(() => {});
}

function chooseCitywireVoice() {
  if (!citywireReporterState.supported) return null;
  const voices = window.speechSynthesis.getVoices?.() || [];
  const english = voices.filter((voice) => /^en([_-]|$)/i.test(voice.lang || ''));
  // Prefer a clear English voice with a news-anchor cadence when the OS offers one.
  const preferred = english.find((voice) => /samantha|ava|victoria|allison|aria|zira|jenny|serena|karen/i.test(voice.name || ''));
  return preferred || english.find((voice) => /natural|enhanced|premium/i.test(voice.name || '')) || english[0] || voices[0] || null;
}

function cancelCitywireSpeech(resetStory = false) {
  if (citywireReporterState.supported && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
    try { window.speechSynthesis.cancel(); } catch (_) { /* browser speech engine may already be shutting down */ }
  }
  citywireReporterState.currentUtterance = null;
  citywireReporterState.currentStoryIndex = -1;
  if (resetStory) citywireReporterState.lastStoryStarted = -1;
}

function updateCitywireReporterAudio(elapsed) {
  const distance = Math.hypot(player.x - CITYWIRE_BROADCAST_CENTER.x, player.z - CITYWIRE_BROADCAST_CENTER.z);
  const physicallyNear = distance < CITYWIRE_AUDIBLE_RADIUS && !activeInterior && !playerDead;
  const near = physicallyNear && ambientAudioEnabled && citywireReporterState.supported;
  if (physicallyNear && ambientAudioEnabled && !citywireReporterState.supported) {
    citywireVoicePanel.style.display = 'block';
    citywireVoiceLabel.textContent = 'CITYWIRE STREETCAST';
    citywireVoiceText.textContent = 'Your browser does not provide speech synthesis. Try current Chrome or enable a system voice.';
    return;
  }
  if (!near) {
    if (citywireReporterState.wasNear) cancelCitywireSpeech(true);
    citywireReporterState.wasNear = false;
    citywireVoicePanel.style.display = 'none';
    return;
  }

  const latestLiveStory = getLatestLiveCitywireReport(elapsed);
  const story = latestLiveStory || citywireBaseStory((newsDaySeed + Math.floor(elapsed / 22)) % crimeWireStories.length);
  const storyKey = story.id || story.baseIndex;
  const {district,headline,category} = story;
  const volume = THREE.MathUtils.clamp(0.12 + 0.88 * (1 - distance / CITYWIRE_AUDIBLE_RADIUS), 0.12, 1);
  citywireVoicePanel.style.display = 'block';
  citywireVoiceLabel.textContent = `CITYWIRE STREETCAST  /  MIRA VEX  /  ${district}${story.live ? '  /  BREAKING' : ''}`;
  citywireVoiceText.textContent = headline;
  citywireVoicePanel.style.opacity = String(THREE.MathUtils.clamp(0.42 + volume * 0.58, 0.42, 1));

  if (!citywireReporterState.wasNear) {
    citywireReporterState.wasNear = true;
    citywireReporterState.lastStoryStarted = -1;
    citywireReporterState.nextSpeakAt = elapsed + 0.45;
  }

  // Speak each matching on-screen story once. We only queue a fresh report after
  // the previous sentence ends, so the anchor never talks over herself.
  if (storyKey === citywireReporterState.lastStoryStarted || elapsed < citywireReporterState.nextSpeakAt) return;
  if (window.speechSynthesis.speaking || window.speechSynthesis.pending) return;

  const utterance = new SpeechSynthesisUtterance(story.script || `CityWire update. ${headline}.`);
  const voice = chooseCitywireVoice();
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang || 'en-US';
  utterance.rate = 0.94;
  utterance.pitch = 0.88;
  utterance.volume = volume * audioVolume;
  utterance.onend = () => {
    if (citywireReporterState.currentUtterance === utterance) {
      citywireReporterState.currentUtterance = null;
      citywireReporterState.currentStoryIndex = -1;
      citywireReporterState.nextSpeakAt = gameElapsed + 0.7;
    }
  };
  utterance.onerror = () => {
    if (citywireReporterState.currentUtterance === utterance) {
      citywireReporterState.currentUtterance = null;
      citywireReporterState.currentStoryIndex = -1;
      citywireReporterState.nextSpeakAt = gameElapsed + 2.0;
    }
  };
  citywireReporterState.lastStoryStarted = storyKey;
  citywireReporterState.currentStoryIndex = storyKey;
  citywireReporterState.currentUtterance = utterance;
  try { window.speechSynthesis.speak(utterance); }
  catch (error) {
    console.warn('CITYWIRE reporter speech unavailable', error);
    citywireReporterState.currentUtterance = null;
  }
}

function updateVehicleAndPoliceAudio(dt) {
  const ctx = ambientAudioContext;
  if (!ctx || !ambientAudioEnabled) {
    if (ctx) {
      const now = ctx.currentTime;
      carEngineGain?.gain.setTargetAtTime(0, now, 0.12);
      bikeEngineGain?.gain.setTargetAtTime(0, now, 0.12);
      policeSirenGain?.gain.setTargetAtTime(0, now, 0.12);
      passingTrafficGain?.gain.setTargetAtTime(0, now, 0.25);
    }
    return;
  }
  const now = ctx.currentTime;
  const car = drivenVehicle;
  const speed = car ? Math.abs(car.driveSpeed || 0) : 0;
  const isBike = !!car?.isMotorcycle;
  const maxSpeed = isBike ? 66 : 38;
  const rpm = THREE.MathUtils.clamp(0.16 + speed / maxSpeed * 0.72 + ((keys.KeyW || keys.KeyS) ? 0.22 : 0), 0.12, 1.12);
  const throttleLevel = (keys.KeyW || keys.KeyS) ? 1 : 0.48;

  if (car && !car.destroyed && speed > 0.1) {
    if (isBike) {
      bikeEngineOscA?.frequency.setTargetAtTime(82 + rpm * 178, now, 0.055);
      bikeEngineOscB?.frequency.setTargetAtTime(164 + rpm * 356, now, 0.055);
      bikeEngineGain?.gain.setTargetAtTime((0.035 + rpm * 0.115) * throttleLevel, now, 0.085);
      carEngineGain?.gain.setTargetAtTime(0, now, 0.08);
    } else {
      carEngineOscA?.frequency.setTargetAtTime(38 + rpm * 105, now, 0.09);
      carEngineOscB?.frequency.setTargetAtTime(76 + rpm * 210, now, 0.09);
      carEngineGain?.gain.setTargetAtTime(0.035 + rpm * 0.095 * throttleLevel, now, 0.12);
      bikeEngineGain?.gain.setTargetAtTime(0, now, 0.08);
    }
  } else {
    carEngineGain?.gain.setTargetAtTime(0, now, 0.16);
    bikeEngineGain?.gain.setTargetAtTime(0, now, 0.16);
  }

  // Locate the nearest police vehicle. Sirens only rise when a live warrant
  // has triggered a response, and pan toward the actual unit position.
  let nearestPolice = Infinity, nearestX = player.x, nearestZ = player.z;
  const considerPolice = (x, z, active = true) => {
    if (!active) return;
    const d = Math.hypot(x - player.x, z - player.z);
    if (d < nearestPolice) { nearestPolice = d; nearestX = x; nearestZ = z; }
  };
  for (const unit of streetCars) if (unit.police && !unit.destroyed) considerPolice(unit.group.position.x, unit.group.position.z);
  for (const unit of policeAirPatrols) considerPolice(unit.group.position.x, unit.group.position.z, unit.isPursuing || warrantSystem.heat > 0.01);
  for (const unit of citizens) if (unit.alive && unit.securityType === 'police') considerPolice(unit.mesh.position.x, unit.mesh.position.z, warrantSystem.heat > 0.01);
  const sirenActive = warrantSystem.heat > 0.01 && nearestPolice < 235;
  const sirenLevel = sirenActive ? 0.19 * Math.pow(1 - nearestPolice / 235, 1.25) : 0;
  policeSirenGain?.gain.setTargetAtTime(sirenLevel, now, 0.18);
  if (policeSirenOscA && policeSirenOscB) {
    const wail = 0.5 + 0.5 * Math.sin(gameElapsed * 3.2);
    policeSirenOscA.frequency.setTargetAtTime(590 + wail * 330, now, 0.055);
    policeSirenOscB.frequency.setTargetAtTime(900 - wail * 310, now, 0.055);
  }
  if (policeSirenPanner && nearestPolice < Infinity) {
    const dx = nearestX - player.x, dz = nearestZ - player.z;
    const length = Math.max(0.001, Math.hypot(dx, dz));
    const pan = THREE.MathUtils.clamp((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / length, -0.9, 0.9);
    policeSirenPanner.pan.setTargetAtTime(pan, now, 0.22);
  }

  // Gentle low city-traffic rumble, stronger when moving among nearby cars.
  let nearbyCars = 0;
  const countNearbyTraffic = (vehicles) => {
    for (const vehicle of vehicles) {
      if (vehicle.destroyed) continue;
      const p = vehicle.group.position;
      const d = Math.hypot(p.x - player.x, p.z - player.z);
      if (d < 105) nearbyCars += (1 - d / 105);
    }
  };
  countNearbyTraffic(streetCars);
  countNearbyTraffic(traffic);
  countNearbyTraffic(skyHighwayCars);
  const trafficLevel = activeInterior ? 0.003 : Math.min(0.026, nearbyCars * 0.0015);
  passingTrafficGain?.gain.setTargetAtTime(trafficLevel, now, 0.65);
}

function slashKatana() {
  if (drivenVehicle) { setToast('WEAPONS STOWED  ·  EXIT VEHICLE FIRST'); return; }
  if (!katanaOwned) { setToast('NO BLADE  ·  VISIT KATANA HOUSE IN KABUKI WARD'); return; }
  if (!katanaEquipped) { setKatanaDrawn(true); return; }
  if (katanaCooldown > 0 || katanaTransitionTimer > 0 || playerDead) return;
  katanaCooldown = 0.43; katanaSwingTimer = KATANA_SWING_DURATION;
  katanaSlashFx.visible = true;
  slashMatA.opacity = 0.02; slashMatB.opacity = 0.02;
  const dir = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const targets = [];
  for (const actor of citizens) {
    if (!actor.alive) continue;
    const dx = actor.mesh.position.x - player.x, dz = actor.mesh.position.z - player.z;
    const dist = Math.hypot(dx, dz);
    const dot = (dx * dir.x + dz * dir.z) / Math.max(0.001, dist);
    if (dist < 3.9 && dot > 0.12) targets.push({ npc: actor, dist });
  }
  for (const agent of activeCrowdAgents) {
    if (!agent.alive) continue;
    const dx = agent.x - player.x, dz = agent.z - player.z;
    const dist = Math.hypot(dx, dz);
    const dot = (dx * dir.x + dz * dir.z) / Math.max(0.001, dist);
    if (dist < 3.35 && dot > 0.22) targets.push({ npc: agent, dist });
  }
  targets.sort((a, b) => a.dist - b.dist);
  const hits = targets.slice(0, 2);
  if (hits.length) {
    for (const hit of hits) applyNpcDamage(hit.npc, 42, 'KATANA');
    setToast(hits.length > 1 ? 'KATANA  ·  DOUBLE STRIKE' : `KATANA  ·  ${hits[0].npc.name || 'CITIZEN'} HIT`);
  } else setToast('KATANA SLASH');
}

function updateKatana(dt) {
  if (katanaCooldown > 0) katanaCooldown = Math.max(0, katanaCooldown - dt);
  if (drivenVehicle) {
    applyEquipmentVisibility();
    return;
  }
  if (activeEquipmentMode !== 'katana') {
    applyEquipmentVisibility();
    return;
  }
  if (katanaTransitionTimer > 0) {
    katanaTransitionTimer = Math.max(0, katanaTransitionTimer - dt);
    const p = 1 - katanaTransitionTimer / KATANA_TRANSITION_DURATION;
    const eased = p * p * (3 - 2 * p);
    const fromPosition = katanaTransitionDirection > 0 ? katanaSheathedPosition : katanaIdlePosition;
    const toPosition = katanaTransitionDirection > 0 ? katanaIdlePosition : katanaSheathedPosition;
    const fromRotation = katanaTransitionDirection > 0 ? katanaSheathedRotation : katanaIdleRotation;
    const toRotation = katanaTransitionDirection > 0 ? katanaIdleRotation : katanaSheathedRotation;
    katanaView.position.lerpVectors(fromPosition, toPosition, eased);
    katanaView.rotation.set(
      THREE.MathUtils.lerp(fromRotation.x, toRotation.x, eased),
      THREE.MathUtils.lerp(fromRotation.y, toRotation.y, eased),
      THREE.MathUtils.lerp(fromRotation.z, toRotation.z, eased)
    );
    if (katanaTransitionTimer === 0) {
      const completedDirection = katanaTransitionDirection;
      katanaTransitionDirection = 0;
      if (completedDirection < 0) {
        katanaView.visible = false;
        katanaSlashFx.visible = false;
        activeEquipmentMode = pendingEquipmentMode || 'grapple';
        pendingEquipmentMode = null;
        const shouldFire = pendingGrappleFire && activeEquipmentMode === 'grapple';
        pendingGrappleFire = false;
        applyEquipmentVisibility();
        updateWeaponUI();
        if (shouldFire) fireGrappleNow();
        return;
      }
      // If F was pressed while the blade was drawing, complete the draw and
      // then sheath it cleanly before switching to the launcher.
      if (pendingGrappleFire) {
        pendingEquipmentMode = 'grapple';
        setKatanaDrawn(false);
        return;
      }
    }
    applyEquipmentVisibility();
    return;
  }
  if (katanaSwingTimer > 0) {
    katanaSwingTimer = Math.max(0, katanaSwingTimer - dt);
    const p = 1 - katanaSwingTimer / KATANA_SWING_DURATION;
    let rx, ry, rz;
    if (p < 0.22) {
      const t = p / 0.22, e = t * t * (3 - 2 * t);
      rx = THREE.MathUtils.lerp(katanaIdleRotation.x, 0.39, e);
      ry = THREE.MathUtils.lerp(katanaIdleRotation.y, -0.43, e);
      rz = THREE.MathUtils.lerp(katanaIdleRotation.z, -1.26, e);
    } else if (p < 0.76) {
      const t = (p - 0.22) / 0.54, e = 1 - Math.pow(1 - t, 2.4);
      rx = THREE.MathUtils.lerp(0.39, -0.17, e);
      ry = THREE.MathUtils.lerp(-0.43, 0.28, e);
      rz = THREE.MathUtils.lerp(-1.26, 0.94, e);
    } else {
      const t = (p - 0.76) / 0.24, e = t * t * (3 - 2 * t);
      rx = THREE.MathUtils.lerp(-0.17, katanaIdleRotation.x, e);
      ry = THREE.MathUtils.lerp(0.28, katanaIdleRotation.y, e);
      rz = THREE.MathUtils.lerp(0.94, katanaIdleRotation.z, e);
    }
    katanaView.rotation.set(rx, ry, rz);
    katanaView.position.set(katanaIdlePosition.x, katanaIdlePosition.y + Math.sin(p * Math.PI) * 0.045, katanaIdlePosition.z);
    const slashPulse = THREE.MathUtils.clamp((p - 0.12) / 0.13, 0, 1) * THREE.MathUtils.clamp((0.83 - p) / 0.17, 0, 1);
    const trailStrength = Math.pow(Math.sin(slashPulse * Math.PI * 0.5), 0.72);
    slashMatA.opacity = 0.88 * trailStrength;
    slashMatB.opacity = 0.72 * trailStrength;
    katanaSlashFx.scale.setScalar(0.92 + 0.16 * Math.sin(Math.PI * p));
    if (katanaSwingTimer === 0) {
      katanaView.position.copy(katanaIdlePosition);
      katanaView.rotation.copy(katanaIdleRotation);
      katanaSlashFx.visible = false;
      slashMatA.opacity = 0;
      slashMatB.opacity = 0;
    }
  } else if (katanaEquipped) {
    katanaView.position.set(katanaIdlePosition.x, katanaIdlePosition.y + Math.sin(gameElapsed * 2.1) * 0.009, katanaIdlePosition.z);
    katanaView.rotation.set(katanaIdleRotation.x, katanaIdleRotation.y + Math.sin(gameElapsed * 1.6) * 0.025, katanaIdleRotation.z + Math.sin(gameElapsed * 1.9) * 0.012);
  }
  applyEquipmentVisibility();
}

function lockPointer() {
  if (document.hidden) return;
  if (!renderer.domElement.requestPointerLock) {
    setToast('MOUSE CAPTURE UNAVAILABLE · USE A DESKTOP BROWSER');
    setLocked(false);
    return;
  }
  try {
    renderer.domElement.requestPointerLock()?.catch(() => {
      setLocked(false);
      setToast('CLICK RESUME TO CAPTURE THE MOUSE');
    });
  } catch {
    setLocked(false);
    setToast('CLICK RESUME TO CAPTURE THE MOUSE');
  }
}
function setLocked(value) {
  isLocked = value;
  pauseDrawNeeded = true;
  if (value) {
    clock.reset();
    renderer.domElement.focus();
    help.classList.add('hidden');
    if (ambientAudioEnabled) startAmbientAudio();
  } else {
    ambientAudioContext?.suspend().catch(() => {});
    cancelCitywireSpeech(false);
    citywireVoicePanel.style.display = 'none';
  }
  if (value) {
    intro.classList.add('hidden');
    hud.classList.remove('hidden');
    pauseHint.classList.add('hidden');
  } else if (!intro.classList.contains('hidden')) {
    hud.classList.add('hidden');
  } else if (playerDead) {
    pauseHint.classList.add('hidden');
  } else if (cityModal && !cityModal.classList.contains('hidden')) {
    pauseHint.classList.add('hidden');
  } else {
    pauseHint.classList.remove('hidden');
  }
}
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  setLocked(locked);
  if (!locked) {
    for (const key of Object.keys(keys)) keys[key] = false;
      updateWeaponUI();
  }
});
document.addEventListener('pointerlockerror', () => {
  setLocked(false);
  setToast('MOUSE CAPTURE FAILED · CLICK RESUME TO TRY AGAIN');
});
pauseHint.addEventListener('click', lockPointer);
document.addEventListener('mousemove', (event) => {
  if (!isLocked) return;
  if (metroRiding) {
    metroLookYaw -= event.movementX * 0.00215;
    // Keep the value numerically bounded while allowing a full 360-degree pan.
    metroLookYaw = THREE.MathUtils.euclideanModulo(metroLookYaw + Math.PI, Math.PI * 2) - Math.PI;
    metroLookPitch = THREE.MathUtils.clamp(metroLookPitch - event.movementY * 0.00185, -1.12, 0.92);
    updateMetroRideCamera();
    return;
  }
  if (drivenVehicle) {
    vehicleLookYawOffset = THREE.MathUtils.clamp(vehicleLookYawOffset - event.movementX * 0.00215, -VEHICLE_LOOK_YAW_LIMIT, VEHICLE_LOOK_YAW_LIMIT);
    vehicleLookPitchOffset = THREE.MathUtils.clamp(vehicleLookPitchOffset - event.movementY * 0.00165, VEHICLE_LOOK_PITCH_MIN, VEHICLE_LOOK_PITCH_MAX);
    camera.rotation.set((vehicleCameraMode === 'COCKPIT' ? -0.025 : -0.27) + vehicleLookPitchOffset, drivenVehicle.heading - Math.PI / 2 + vehicleLookYawOffset, 0, 'YXZ');
  } else {
    yaw -= event.movementX * 0.00215;
    pitch -= event.movementY * 0.00205;
    pitch = THREE.MathUtils.clamp(pitch, -1.42, 1.42);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }
});
renderer.domElement.addEventListener('click', () => {
  if (!intro.classList.contains('hidden')) return;
  if (!isLocked && help.classList.contains('hidden')) lockPointer();
});
$('enter-button').addEventListener('click', () => {
  if (ambientAudioEnabled) startAmbientAudio();
  // Invoke the first nearby CityWire utterance directly in the user's click
  // gesture so browser speech/autoplay policies recognize the interaction.
  updateCitywireReporterAudio(gameElapsed);
  intro.classList.add('hidden');
  hud.classList.remove('hidden');
  lockPointer();
});
function toggleHelp() {
  help.classList.toggle('hidden');
  if (!help.classList.contains('hidden')) {
    setLocked(false);
    document.exitPointerLock?.();
  }
}
$('help-toggle').addEventListener('click', toggleHelp);
$('help-close').addEventListener('click', () => help.classList.add('hidden'));
audioToggle?.addEventListener('click', toggleAmbientAudio);
const volumeControl = $('audio-volume');
if (volumeControl) {
  volumeControl.value = String(Math.round(audioVolume * 100));
  if ($('audio-volume-value')) $('audio-volume-value').textContent = `${volumeControl.value}%`;
  volumeControl.addEventListener('input', () => {
    audioVolume = THREE.MathUtils.clamp(Number(volumeControl.value)/100,0,1);
    if (ambientMasterGain && ambientAudioContext) ambientMasterGain.gain.setTargetAtTime(audioVolume,ambientAudioContext.currentTime,0.05);
    if ($('audio-volume-value')) $('audio-volume-value').textContent = `${Math.round(audioVolume*100)}%`;
    savePreferences({volume:audioVolume});
    cancelCitywireSpeech(true);
  });
}
$('equipment-hotbar')?.querySelectorAll('[data-equipment]').forEach((button) => {
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    selectEquipment(button.dataset.equipment);
  });
});

installPlayerTools({getSave:snapshotGame,pause:pauseGame});

document.addEventListener('keydown', (event) => {
  if (event.target instanceof Element && event.target.closest('select, input, textarea')) return;
  if (event.target instanceof Element && event.target.closest('button') && !['Escape','KeyH','KeyR'].includes(event.code)) return;
  if (!intro.classList.contains('hidden')) return;
  if (event.code === 'Escape' && isLocked) {
    event.preventDefault();
    pauseGame();
    return;
  }
  if (event.code === 'KeyH' && !event.repeat) { toggleHelp(); return; }
  if (!help.classList.contains('hidden')) {
    if (event.code === 'Escape') help.classList.add('hidden');
    return;
  }
  if (!$('metro-route-panel').classList.contains('hidden')) {
    if (event.code === 'Escape') { $('metro-route-panel').classList.add('hidden'); if (!isLocked) lockPointer(); }
    return;
  }
  if (!cityModal.classList.contains('hidden')) {
    if (event.code === 'Escape') hideModal();
    return;
  }
  // R is the manual respawn / unstuck key. Handle it before the death guard so
  // it works both during normal play and after a fatal fall. Grappling no longer
  // uses R because the tether reels automatically after a successful latch.
  if (event.code === 'KeyR' && !event.repeat) {
    event.preventDefault();
    respawnPlayer();
    if (!isLocked) lockPointer();
    return;
  }
  if (playerDead) return;
  keys[event.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  if (event.code === 'KeyC' && !event.repeat && isLocked && drivenVehicle) {
    vehicleCameraMode = vehicleCameraMode === 'COCKPIT' ? 'CHASE' : 'COCKPIT';
    if (drivenVehicle?.driverAvatar) drivenVehicle.driverAvatar.visible = vehicleCameraMode === 'CHASE';
    vehicleLookYawOffset = 0; vehicleLookPitchOffset = 0; updateVehicleCameraLabel();
    setToast(vehicleCameraMode === 'COCKPIT' ? 'COCKPIT CAMERA' : 'CHASE CAMERA');
  }
  // E must be mutually exclusive: entering a vehicle changes drivenVehicle
  // during interact(). The old pair of independent if-statements then saw the
  // newly-set value and immediately called exitVehicle() in the same key event.
  if (event.code === 'KeyE' && !event.repeat && isLocked) {
    if (drivenVehicle) {
      const station = nearestFuelStation(drivenVehicle.group.position.x, drivenVehicle.group.position.z, 13);
      const fuelLow = (drivenVehicle.fuel ?? 100) < 99.5;
      const nitroLow = drivenVehicle.isMotorcycle && (drivenVehicle.nitro ?? 100) < 99.5;
      if (station && (fuelLow || nitroLow || (drivenVehicle.health ?? 100) < 99.5)) refuelVehicleAtStation(drivenVehicle, station);
      else exitVehicle();
    } else interact();
  }
  if (event.code === 'KeyT' && !event.repeat && isLocked) cycleWeather();
  if (event.code === 'KeyF' && !event.repeat && isLocked && !drivenVehicle) fireGrapple();
  if (['Digit1', 'Numpad1'].includes(event.code) && !event.repeat && isLocked) selectEquipment('hands');
  if (['Digit2', 'Numpad2'].includes(event.code) && !event.repeat && isLocked) selectEquipment('grapple');
  if (['Digit3', 'Numpad3'].includes(event.code) && !event.repeat && isLocked) selectEquipment('katana');
  if (event.code === 'KeyX' && !event.repeat && isLocked) slashKatana();
  if (event.code === 'Space' && grappleState.active && !event.repeat && isLocked) releaseGrapple(true);
  else if (event.code === 'Space' && onGround && isLocked && !playerDead) {
    verticalVelocity = 10.2;
    onGround = false;
  }
});
document.addEventListener('keyup', (event) => {
  keys[event.code] = false;
});
document.addEventListener('mousedown', (event) => { if(event.button===0 && isLocked && !drivenVehicle && !playerDead && activeEquipmentMode === 'katana' && katanaEquipped && cityModal.classList.contains('hidden')) slashKatana(); });
function pauseGame() {
  for (const key of Object.keys(keys)) keys[key] = false;
  setLocked(false);
  document.exitPointerLock?.();
  updateWeaponUI();
}
window.addEventListener('blur', pauseGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

function overlapsRect(x, z, minX, maxX, minZ, maxZ, radius = player.radius) {
  return x + radius > minX && x - radius < maxX && z + radius > minZ && z - radius < maxZ;
}
function undercityCollides(x, z, feetY = player.y - PLAYER_EYE_HEIGHT, collisionRadius = player.radius) {
  const headY = feetY + PLAYER_BODY_HEIGHT;
  for (const wall of undercityCollisionBoxes) {
    if (headY <= wall.minY + 0.02 || feetY >= wall.maxY - 0.045) continue;
    if (overlapsRect(x,z,wall.minX,wall.maxX,wall.minZ,wall.maxZ,collisionRadius)) return true;
  }
  return false;
}
function collides(x, z, feetY = player.y - PLAYER_EYE_HEIGHT, collisionRadius = player.radius) {
  if (activeInterior === 'undercity') return undercityCollides(x,z,feetY,collisionRadius);
  if (activeInterior) {
    if (activeInterior !== 'metro' && (Math.abs(x) + collisionRadius > 20.6 || Math.abs(z) + collisionRadius > 20.6)) return true;
    if (activeInterior === 'metro' && (Math.abs(x) + collisionRadius > (interiorLevel ? 38.5 : 31.5) || Math.abs(z) + collisionRadius > (interiorLevel ? 22.5 : 27))) return true;
    const head = feetY + PLAYER_BODY_HEIGHT;
    return (interiorCollisionBoxes.get(activeInterior) || []).some(b => head > b.minY + 0.04 && feetY < b.maxY - 0.04 && overlapsRect(x,z,b.minX,b.maxX,b.minZ,b.maxZ,collisionRadius));
  }
  const headY = feetY + PLAYER_BODY_HEIGHT;
  for (const b of collisionBoxes) {
    if(b.enabled===false)continue;
    const bottom = b.minY ?? 0;
    const top = b.maxY ?? 4.5;
    // A building is a solid 3D volume, not merely a ground-plane rectangle.
    // The capsule cannot pass through its walls at any height below the roof.
    if (headY <= bottom + 0.02 || feetY >= top - 0.045) continue;
    if (overlapsRect(x, z, b.minX, b.maxX, b.minZ, b.maxZ, b.step ? Math.min(collisionRadius,.12) : collisionRadius)) return true;
  }
  return false;
}
function tryStepUp(x,z,feet) {
  if(!onGround || activeInterior || grappleState.active)return false;
  let height=feet;
  for(const b of collisionBoxes) {
    if(!b.walkableTop || b.enabled===false)continue;
    const top=b.roofY ?? b.maxY;
    if(top<=feet+.025 || top>feet+.225)continue;
    if(overlapsRect(x,z,b.minX,b.maxX,b.minZ,b.maxZ,.12))height=Math.max(height,top);
  }
  if(height>feet && !collides(x,z,height)) {player.y=height+PLAYER_EYE_HEIGHT;verticalVelocity=0;return true;}
  return false;
}
function supportedSurfaceAt(x, z, feetY, tolerance = 0.14) {
  if (activeInterior) {
    const interiorFloor = activeInterior === 'undercity' ? UNDERCITY_FLOOR_Y : (activeInterior === 'metro' ? (interiorLevel === 1 ? -12 : 0) : (interiorLevel === 1 ? 6.2 : 0));
    return Math.abs(feetY - interiorFloor) <= tolerance ? { y: interiorFloor, collider: null } : null;
  }
  let best = null;
  if (feetY <= tolerance) best = { y: 0, collider: null };
  for (const b of collisionBoxes) {
    if (!b.walkableTop || b.enabled===false) continue;
    const top = b.roofY ?? b.maxY;
    if (Math.abs(feetY - top) > tolerance) continue;
    if (overlapsRect(x, z, b.roofMinX ?? b.minX, b.roofMaxX ?? b.maxX, b.roofMinZ ?? b.minZ, b.roofMaxZ ?? b.maxZ, 0.12)) {
      if (!best || top > best.y) best = { y: top, collider: b };
    }
  }
  return best;
}
function findLandingSurface(x, z, oldFeet, newFeet) {
  if (activeInterior) return null;
  let best = null;
  if (oldFeet >= -0.02 && newFeet <= 0.04) best = { y: 0, collider: null };
  for (const b of collisionBoxes) {
    if (!b.walkableTop || b.enabled===false) continue;
    const top = b.roofY ?? b.maxY;
    if (oldFeet >= top - 0.08 && newFeet <= top + 0.08 && overlapsRect(x, z, b.roofMinX ?? b.minX, b.roofMaxX ?? b.maxX, b.roofMinZ ?? b.minZ, b.roofMaxZ ?? b.maxZ, 0.12)) {
      if (!best || top > best.y) best = { y: top, collider: b };
    }
  }
  return best;
}
function syncRoofContext(surface) {
  const match = surface?.collider ? buildingEntries.find(entry => {
    const expected = entry.roofFloor ?? entry.h;
    return Math.abs(expected - surface.y) < 0.8 && Math.abs(player.x - entry.x) < entry.w / 2 && Math.abs(player.z - entry.z) < entry.d / 2;
  }) : null;
  if (match && ['transit', 'corporate', 'federal'].includes(match.type)) {
    roofMode = true;
    currentEntry = match;
  } else if (roofMode) {
    roofMode = false;
    currentEntry = null;
  }
}
function districtFor(x,z) { return districtAt(x,z).name.toUpperCase(); }

function updateDistrict() {
  if (activeInterior === 'undercity' && currentEntry) { $('district-name').textContent = undercityHidden ? 'UNDERCITY / HIDDEN SAFEHOUSE' : currentEntry.name; return; }
  if (activeInterior && currentEntry) { $('district-name').textContent = currentEntry.name; return; }
  if (roofMode && currentEntry) { $('district-name').textContent = `${currentEntry.name} / ROOFTOP`; return; }
  const name = districtFor(player.x, player.z);
  if (name !== currentDistrict) {
    currentDistrict = name;
    $('district-name').textContent = name;
    const toast = $('center-toast');
    toast.textContent = `ENTERED ${name}`;
    toast.classList.remove('hidden');
    // Restart CSS animation.
    void toast.offsetWidth;
    toast.style.animation = 'none';
    void toast.offsetWidth;
    toast.style.animation = '';
    lastToastAt = performance.now();
  }
}

function routeObjectiveKey(goal) {
  return `${goal.source}:${goal.phase}:${goal.x}:${goal.z}:${goal.y||0}:${courierStatus}:${missionStage}`;
}
function updateRouteGuidance() {
  const goal=getMissionDestination(),panel=$('minimap-route');
  if(!goal) {routeGuidance.route=null;routeGuidance.objective=null;routeGuidance.status='idle';routeGuidance.local=false;routeGuidance.key='';routeGuidance.field=null;routeGuidance.localField=null;panel.hidden=true;return;}
  panel.hidden=false;routeGuidance.objective=goal;
  const fare=story.unlocks.includes('priority-transit')?10:25;
  const networkKey=`${credits>=fare}:${fare}:${story.unlocks.join(',')}`;
  if(routeGuidance.networkKey!==networkKey) {
    routeGuidance.networkKey=networkKey;
    routeGuidance.network=createDeliveryNetwork({boxes:collisionBoxes,stations:metroStations,railLength:metroRailLength,canPayFare:credits>=fare,fare,radius:PLAYER_RADIUS});
    routeGuidance.key='';
  }
  const key=routeObjectiveKey(goal);
  if(routeGuidance.key!==key) {
    routeGuidance.key=key;routeGuidance.lastAt=-Infinity;
    const goals=[goal];
    if(courierStatus==='pickup'&&goal.source==='courier'&&marketEntry)goals.push({x:marketEntry.frontX,z:marketEntry.frontZ,name:'KITSUNE PARCEL RACK / ENTER MARKET',phase:'PICKUP',arrivalSeconds:6});
    routeGuidance.field=routeGuidance.network.begin(goals);routeGuidance.route=null;
  }
  if(gameElapsed-routeGuidance.lastAt<.4 && routeGuidance.context===`${activeInterior}:${interiorLevel}:${metroRiding}`)return;
  routeGuidance.lastAt=gameElapsed;routeGuidance.context=`${activeInterior}:${interiorLevel}:${metroRiding}`;
  let start={x:player.x,y:Math.max(0,player.y-PLAYER_EYE_HEIGHT),z:player.z},prefix=null;
  if(start.y<.35)start.y=0;
  if(activeInterior)start={x:metroRiding?metroRideDestination.frontX:currentEntry.frontX??currentEntry.x,y:0,z:metroRiding?metroRideDestination.frontZ:currentEntry.frontZ??currentEntry.z};
  else if(storyLift.active) {start={x:FIRST_SHIFT.lift.x,y:storyLift.endY,z:FIRST_SHIFT.lift.z};prefix='PUBLIC LIFT / STAY ABOARD';}
  else if(grappleState.active&&grappleState.landing){start={...grappleState.landing};prefix=`GRAPPLE / LAND AT ${start.name}`;}
  else if(roofMode&&currentEntry){start={x:currentEntry.frontX,y:0,z:currentEntry.frontZ};prefix='E / RETURN TO STREET LIFT';}
  const surface=routeGuidance.field.route(start,storyLift.active || !!(grappleState.active&&grappleState.landing));
  routeGuidance.local=false;routeGuidance.localFinal=false;routeGuidance.route=surface;routeGuidance.metroDestination=null;
  const addTraversal=(mode,distance,seconds,extra={})=>{
    if(!surface)return;
    surface.segments.unshift({from:{x:player.x,y:player.y-PLAYER_EYE_HEIGHT,z:player.z},to:{...start},mode,distance,seconds,...extra});
    surface.distance+=distance;surface.seconds+=seconds;surface.modes=[...new Set([mode,...surface.modes])];
  };
  if(storyLift.active)addTraversal('lift',Math.abs(storyLift.endY-firstShiftWorld.liftY),storyLift.duration*(1-storyLift.progress));
  else if(grappleState.active&&grappleState.landing){const d=Math.hypot(start.x-player.x,start.y-(player.y-PLAYER_EYE_HEIGHT),start.z-player.z);addTraversal('grapple',d,d/26);}
  let instruction=prefix;
  if(activeInterior&&!metroRiding) {
    const targets=interiorTargets.get(activeInterior)||[];
    let kind=interiorLevel?'stairs-down':'exit';
    if(activeInterior==='lab'&&missionStage===1&&goal.source==='mission'&&interiorLevel===0)kind='lab-terminal';
    if(activeInterior==='shop'&&courierStatus==='pickup'&&goal.source==='courier'&&interiorLevel===0)kind='courier-pickup';
    if(activeInterior==='undercity')kind='undercity-exit';
    const ride=surface?.segments.find(s=>s.mode==='metro');
    if(activeInterior==='metro'&&ride?.origin===metroCurrentStation?.id) {
      kind=interiorLevel?'metro-board':'stairs';routeGuidance.metroDestination=ride.destination;
    }
    const target=targets.find(t=>t.kind===kind);
    if(target) {
      const floor=activeInterior==='undercity'?UNDERCITY_FLOOR_Y:activeInterior==='metro'?(interiorLevel?-12:0):(interiorLevel?6.2:0);
      const localKey=`${activeInterior}:${interiorLevel}:${kind}`;
      if(routeGuidance.localKey!==localKey || !routeGuidance.localField) {
        routeGuidance.localKey=localKey;
        const boxes=(activeInterior==='undercity'?undercityCollisionBoxes:interiorCollisionBoxes.get(activeInterior)||[]).map(b=>({...b,minY:b.minY-floor,maxY:b.maxY-floor}));
        routeGuidance.localBounds=activeInterior==='undercity'?88:activeInterior==='metro'?40:23;
        routeGuidance.localPlanner=createRoutePlanner({boxes,bounds:routeGuidance.localBounds,cell:1,radius:PLAYER_RADIUS,speed:9});
        routeGuidance.localField=routeGuidance.localPlanner.begin({x:target.position.x,z:target.position.z,name:target.label});
      }
      routeGuidance.local=true;routeGuidance.localFinal=['lab-terminal','courier-pickup'].includes(kind);
      const local=routeGuidance.localField.route({x:player.x,z:player.z,y:0});
      routeGuidance.route=local;
      instruction=kind==='metro-board'?`${metroTrainAtPlatform?'E / BOARD':'WAIT FOR TRAIN'} → ${metroStations.find(s=>s.id===ride.destination)?.name}`:target.label;
    }
  } else if(metroRiding&&surface) {
    const t=THREE.MathUtils.clamp(metroRideTimer/metroRideDuration,0,1),progress=t*t*(3-2*t);
    addTraversal('metro',(1-progress)*metroRideDeltaU*metroRailLength,Math.max(0,metroRideDuration-metroRideTimer),{origin:metroCurrentStation.id,destination:metroRideDestination.id,startU:(metroRideStartU+metroRideDeltaU*progress)%1});
    instruction=`STAY ABOARD → ${metroRideDestination.name}`;
  }
  const route=routeGuidance.route;
  const ready=routeGuidance.local?routeGuidance.localField?.ready:routeGuidance.field.ready;
  routeGuidance.status=route?'ready':ready?'unmapped':'mapping';
  const first=route?.segments.find(s=>s.distance>.5||s.mode!=='walk');
  const transfer=route?.segments.find(s=>s.mode!=='walk');
  if(!instruction) {
    if(route&&route.distance<5)instruction=route.goal?.name?.includes('ENTER MARKET')?'E / ENTER MARKET FOR PICKUP':'E / INTERACT AT DESTINATION';
    else if(first?.mode!=='walk'&&first?.instruction)instruction=first.instruction;
    else if(transfer)instruction=`FOLLOW LINE · ${transfer.instruction}`;
    else instruction=drivenVehicle?'STREET ROUTE · PARK TO INTERACT':'FOLLOW AMBER STREET ROUTE';
  }
  if(!route)instruction=ready?'RETURN TO A MAPPED STREET OR LANDING':'CALCULATING CLEAR ROUTE';
  routeGuidance.instruction=instruction;
  $('minimap-route-phase').textContent=routeGuidance.local&&!routeGuidance.localFinal?`NEXT · ${goal.phase}`:goal.phase;
  $('minimap-route-distance').textContent=route?formatRouteDistance(route.distance):'—';
  $('minimap-route-eta').textContent=route?`~${Math.max(1,Math.ceil(route.seconds))}s · FASTEST FOOT / TRANSIT`:'MAPPING';
  $('minimap-route-next').textContent=instruction;
  const destinationName=route?.goal?.name || goal.name;
  $('minimap-route-destination').textContent=destinationName;
  $('minimap-route-destination').title=destinationName;
  $('minimap-route-next').title=destinationName;
}
function drawGuidanceRoute(ctx,w,h,scale) {
  if(!routeGuidance.route||routeGuidance.local)return;
  ctx.save();ctx.lineWidth=2.3;ctx.lineCap='round';ctx.lineJoin='round';
  for(const segment of routeGuidance.route.segments) {
    ctx.strokeStyle=segment.mode==='metro'?'#68fff0':segment.mode==='grapple'?'#c6a1ff':'#ffc36d';
    ctx.setLineDash(segment.mode==='walk'?[]:[3,2]);ctx.beginPath();
    ctx.moveTo(w/2+segment.from.x*scale,h/2+segment.from.z*scale);
    if(segment.mode==='metro') {
      const a=metroStations.find(s=>s.id===segment.origin),b=metroStations.find(s=>s.id===segment.destination);
      if(a&&b){const startU=segment.startU??a.u,delta=(b.u-startU+1)%1;for(let i=0;i<=40;i++){const p=metroLoopCurve.getPointAt((startU+delta*i/40)%1);ctx.lineTo(w/2+p.x*scale,h/2+p.z*scale);}}
    }
    ctx.lineTo(w/2+segment.to.x*scale,h/2+segment.to.z*scale);ctx.stroke();
    if(segment.mode==='lift'){ctx.fillStyle='#ffc36d';ctx.font='bold 9px sans-serif';ctx.fillText('↕',w/2+segment.to.x*scale+4,h/2+segment.to.z*scale);}
  }
  ctx.restore();
}
function drawInteriorGuidance(ctx,w,h) {
  const scale=(w-16)/(routeGuidance.localBounds*2),cx=w/2,cy=h/2;
  ctx.fillStyle='#06111a';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#678390';
  const boxes=activeInterior==='undercity'?undercityCollisionBoxes:interiorCollisionBoxes.get(activeInterior)||[];
  const floor=activeInterior==='undercity'?UNDERCITY_FLOOR_Y:activeInterior==='metro'?(interiorLevel?-12:0):(interiorLevel?6.2:0);
  for(const b of boxes)if(b.maxY>floor+.3&&b.minY<floor+1.7)ctx.fillRect(cx+b.minX*scale,cy+b.minZ*scale,(b.maxX-b.minX)*scale,(b.maxZ-b.minZ)*scale);
  if(routeGuidance.route){ctx.strokeStyle='#ffc36d';ctx.lineWidth=2;ctx.beginPath();for(const [i,s] of routeGuidance.route.segments.entries()){if(!i)ctx.moveTo(cx+s.from.x*scale,cy+s.from.z*scale);ctx.lineTo(cx+s.to.x*scale,cy+s.to.z*scale);}ctx.stroke();const goal=routeGuidance.route.goal;ctx.fillStyle='#ffc36d';ctx.beginPath();ctx.arc(cx+goal.x*scale,cy+goal.z*scale,3,0,Math.PI*2);ctx.fill();}
  ctx.save();ctx.translate(cx+player.x*scale,cy+player.z*scale);ctx.rotate(-yaw);ctx.fillStyle='#68fff0';ctx.beginPath();ctx.moveTo(0,-5);ctx.lineTo(-3,4);ctx.lineTo(3,4);ctx.closePath();ctx.fill();ctx.restore();
  ctx.fillStyle='#b5d7df';ctx.font='bold 8px sans-serif';ctx.fillText(`${activeInterior.toUpperCase()} / ${interiorLevel?'PLATFORM / UPPER':'ENTRANCE'}`,6,12);
}

function updateMinimap() {
  updateRouteGuidance();
  const canvas = $('minimap');
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(4, 12, 22, .92)';
  ctx.fillRect(0, 0, w, h);
  const scale = w / (cityRadius * 2);
  // The Federal District is shown as a distinct upper-right map zone.
  ctx.fillStyle = 'rgba(222, 203, 151, .10)';
  ctx.fillRect(w / 2 + 170 * scale, h / 2 - 520 * scale, 350 * scale, 350 * scale);
  ctx.strokeStyle = 'rgba(232,214,168,.45)'; ctx.lineWidth = 1;
  ctx.strokeRect(w / 2 + 170 * scale, h / 2 - 520 * scale, 350 * scale, 350 * scale);
  ctx.font = 'bold 8px sans-serif'; ctx.fillStyle = 'rgba(239,222,178,.82)'; ctx.fillText('FEDERAL', w / 2 + 176 * scale, h / 2 - 500 * scale + 9);
  ctx.fillStyle = 'rgba(255,158,112,.78)'; ctx.fillText('LOWER GRID', w / 2 - 500 * scale, h / 2 + 478 * scale);
  ctx.fillStyle = 'rgba(255,112,92,.14)'; ctx.fillRect(w / 2 - 520 * scale, h / 2 - 520 * scale, 350 * scale, 350 * scale);
  ctx.strokeStyle = 'rgba(255,132,104,.48)'; ctx.strokeRect(w / 2 - 520 * scale, h / 2 - 520 * scale, 350 * scale, 350 * scale);
  ctx.fillStyle = 'rgba(255,159,129,.88)'; ctx.fillText('KABUKI', w / 2 - 510 * scale, h / 2 - 500 * scale + 9);
  // Food stalls are amber-green markers, distinct from NPC contacts and security.
  for (const stall of foodStalls) {
    const fx = w / 2 + stall.x * scale, fz = h / 2 + stall.z * scale;
    if (fx > 1 && fx < w - 1 && fz > 1 && fz < h - 1) {
      ctx.fillStyle = '#8effa2'; ctx.strokeStyle = '#8effa2'; ctx.lineWidth = 1.2;
      ctx.fillRect(fx - 2.1, fz - 2.1, 4.2, 4.2);
      ctx.strokeRect(fx - 3.4, fz - 3.4, 6.8, 6.8);
    }
  }
  // Neon Mile / Media Row is highlighted as the central north-south advertising canyon.
  const neonMapX = w / 2 + 66 * scale;
  const neonMapTop = h / 2 - 238 * scale;
  const neonMapWidth = 38 * scale;
  const neonMapHeight = 476 * scale;
  ctx.fillStyle = 'rgba(255, 72, 177, .17)';
  ctx.fillRect(neonMapX - neonMapWidth / 2, neonMapTop, neonMapWidth, neonMapHeight);
  ctx.strokeStyle = 'rgba(255, 104, 196, .78)'; ctx.lineWidth = 1.15;
  ctx.strokeRect(neonMapX - neonMapWidth / 2, neonMapTop, neonMapWidth, neonMapHeight);
  ctx.save(); ctx.translate(neonMapX + 6, neonMapTop + 7); ctx.rotate(Math.PI / 2);
  ctx.fillStyle = 'rgba(255, 176, 222, .95)'; ctx.font = 'bold 7px sans-serif'; ctx.fillText('NEON MILE', 0, 0); ctx.restore();
  // Elevated air-highway perimeter loop (amber lane) above the metro rail.
  ctx.strokeStyle = 'rgba(255,190,104,.75)'; ctx.lineWidth = 1.9; ctx.setLineDash([5,3]);
  ctx.beginPath();
  const airCorners=[[-430,-430],[430,-430],[470,-390],[470,390],[430,430],[-430,430],[-470,390],[-470,-390]];
  airCorners.forEach(([rx,rz],i)=>{const mx=w/2+rx*scale,mz=h/2+rz*scale;if(i===0)ctx.moveTo(mx,mz);else ctx.lineTo(mx,mz);});
  ctx.closePath();ctx.stroke();ctx.setLineDash([]);
  // Police radar discs and last-known search location are shown only while wanted.
  if (warrantSystem.heat > 0.01) {
    for (const unit of warrantSystem.units) {
      const ux=w/2+unit.x*scale, uz=h/2+unit.z*scale;
      if (ux < -warrantSystem.radarRadius*scale || ux > w+warrantSystem.radarRadius*scale || uz < -warrantSystem.radarRadius*scale || uz > h+warrantSystem.radarRadius*scale) continue;
      ctx.beginPath(); ctx.arc(ux,uz,warrantSystem.radarRadius*scale,0,Math.PI*2);
      ctx.fillStyle='rgba(255,65,86,.045)';ctx.fill();
      ctx.strokeStyle='rgba(255,86,103,.52)';ctx.lineWidth=0.8;ctx.setLineDash([3,3]);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle=unit.type==='AERIAL'?'#b8e8ff':'#ff7384';ctx.fillRect(ux-1.8,uz-1.8,3.6,3.6);
    }
    if (!warrantSystem.detected) {
      const lx=w/2+warrantSystem.lastKnownX*scale, lz=h/2+warrantSystem.lastKnownZ*scale;
      const searchR=(warrantSystem.searchRadius + Math.min(90,Math.max(0,gameElapsed-warrantSystem.lastDetectedAt)*4))*scale;
      ctx.beginPath();ctx.arc(lx,lz,searchR,0,Math.PI*2);ctx.strokeStyle='rgba(255,184,88,.82)';ctx.lineWidth=1.35;ctx.setLineDash([4,3]);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle='#ffc46d';ctx.font='bold 7px sans-serif';ctx.fillText('LAST KNOWN',lx+5,lz-5);
    }
    ctx.fillStyle=warrantSystem.detected?'#ff4d65':'#ffc46d';ctx.font='bold 8px sans-serif';ctx.fillText(warrantSystem.detected?'WARRANT / RADAR LOCK':'WARRANT / OFF RADAR',5,h-7);
  }

  // Elevated metro ring and interchange markers.
  ctx.strokeStyle = 'rgba(75, 245, 231, .82)'; ctx.lineWidth = 1.6; ctx.setLineDash([3, 2]);
  ctx.beginPath();
  const railCorners = [[-438,-466],[438,-466],[466,-438],[466,438],[438,466],[-438,466],[-466,438],[-466,-438]];
  railCorners.forEach(([rx,rz],i)=>{ const mx=w/2+rx*scale, mz=h/2+rz*scale; if(i===0)ctx.moveTo(mx,mz);else ctx.lineTo(mx,mz); });
  ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
  for (const station of metroStations) {
    const sx = w/2 + station.x*scale, sz = h/2 + station.z*scale;
    if (sx>2&&sx<w-2&&sz>2&&sz<h-2) { ctx.fillStyle='#74fff1'; ctx.strokeStyle='#07161d'; ctx.lineWidth=1; ctx.beginPath(); ctx.arc(sx,sz,3.2,0,Math.PI*2); ctx.fill(); ctx.stroke(); ctx.fillStyle='#e6ffff'; ctx.font='bold 6px sans-serif'; ctx.fillText('M',sx-2,sz+2); }
  }
  // road network
  ctx.strokeStyle = 'rgba(117, 167, 179, .42)';
  ctx.lineWidth = 2;
  for (let i = -4; i <= 3; i++) {
    const axis = (i + .5) * spacing;
    const px = w / 2 + axis * scale;
    const pz = h / 2 + axis * scale;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, pz); ctx.lineTo(w, pz); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(71, 111, 128, .48)';
  for (const b of buildingFootprints) {
    const x = w / 2 + b.x * scale;
    const z = h / 2 + b.z * scale;
    const rw = Math.max(1.5, b.w * scale);
    const rd = Math.max(1.5, b.d * scale);
    ctx.fillRect(x - rw / 2, z - rd / 2, rw, rd);
  }
  // NPC pips: gold marks named contacts; cyan marks ambient residents.
  for (const citizen of citizens) {
    if (!citizen.alive) continue;
    const nx = w / 2 + citizen.mesh.position.x * scale;
    const nz = h / 2 + citizen.mesh.position.z * scale;
    if (nx < 1 || nx > w - 1 || nz < 1 || nz > h - 1) continue;
    ctx.beginPath(); ctx.arc(nx, nz, citizen.important ? 2.7 : 1.65, 0, Math.PI * 2);
    ctx.fillStyle = citizen.important ? '#ffc46d' : 'rgba(91,238,228,.86)';
    ctx.shadowColor = citizen.important ? '#ffc46d' : '#5beee4'; ctx.shadowBlur = citizen.important ? 5 : 2; ctx.fill(); ctx.shadowBlur = 0;
  }
  // Security markers distinguish city police, corporate bodyguards and federal agents.
  for (const actor of citizens) {
    if (!actor.alive || !actor.securityType) continue;
    const sx=w/2+actor.mesh.position.x*scale, sz=h/2+actor.mesh.position.z*scale;
    if(sx<1||sx>w-1||sz<1||sz>h-1) continue;
    ctx.fillStyle=actor.securityType==='federal'?'#e6d5a6':actor.securityType==='corporate'?'#ff6c55':'#6eabff';
    ctx.fillRect(sx-2,sz-2,4,4);
  }
  // Live NPC crime locations pulse red on the map while an incident is unfolding.
  for (const incident of cityCrimeIncidents) {
    const ix=w/2+incident.x*scale, iz=h/2+incident.z*scale;
    if(ix<3||ix>w-3||iz<3||iz>h-3) continue;
    ctx.save(); ctx.translate(ix,iz);
    const pulse=0.72+0.28*Math.sin(gameElapsed*8+incident.id);
    ctx.strokeStyle=`rgba(255,75,91,${pulse})`; ctx.lineWidth=1.3;
    ctx.beginPath(); ctx.arc(0,0,4+2*pulse,0,Math.PI*2); ctx.stroke();
    ctx.fillStyle='#ff5264'; ctx.fillRect(-1.6,-1.6,3.2,3.2);
    ctx.restore();
  }
  // Re-draw metro station markers after building footprints so stations remain visible.
  for (const station of metroStations) {
    const sx = w / 2 + station.x * scale, sz = h / 2 + station.z * scale;
    if (sx > 2 && sx < w - 2 && sz > 2 && sz < h - 2) {
      ctx.save();
      ctx.shadowColor = '#74fff1'; ctx.shadowBlur = 7;
      ctx.fillStyle = '#74fff1'; ctx.strokeStyle = '#07161d'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(sx, sz, 3.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = '#eaffff'; ctx.font = 'bold 6px sans-serif'; ctx.fillText('M', sx - 2.0, sz + 2.1);
      ctx.restore();
    }
  }
  // Discreet violet access marks point to concealed alley utility hatches.
  for (const entrance of undercityEntrances) {
    const ex=w/2+entrance.x*scale, ez=h/2+entrance.z*scale;
    if(ex>2&&ex<w-2&&ez>2&&ez<h-2){
      ctx.save();ctx.translate(ex,ez);ctx.rotate(Math.PI/4);ctx.fillStyle='rgba(169,139,255,.86)';ctx.shadowColor='#a58dff';ctx.shadowBlur=5;ctx.fillRect(-2.2,-2.2,4.4,4.4);ctx.restore();
    }
  }
  // Parked vehicles are small steel-gray ticks; the currently driven car is cyan.
  for (const car of streetCars) {
    if (!car.parked) continue;
    const sx = w / 2 + car.group.position.x * scale, sz = h / 2 + car.group.position.z * scale;
    if (sx > 1 && sx < w - 1 && sz > 1 && sz < h - 1) {
      ctx.fillStyle = car === drivenVehicle ? '#6ffff6' : car.isMotorcycle ? '#ffbf76' : 'rgba(204,220,225,.72)';
      ctx.fillRect(sx - 1.4, sz - 1.4, 2.8, 2.8);
    }
  }
  // Street and aerial patrol vehicle markers.
  for(const car of streetCars.filter(c=>c.police)) { const sx=w/2+car.group.position.x*scale, sz=h/2+car.group.position.z*scale; if(sx>1&&sx<w-1&&sz>1&&sz<h-1){ctx.fillStyle='#68aaff';ctx.fillRect(sx-1.7,sz-1.7,3.4,3.4);} }
  for(const patrol of policeAirPatrols){const sx=w/2+patrol.group.position.x*scale,sz=h/2+patrol.group.position.z*scale;if(sx>1&&sx<w-1&&sz>1&&sz<h-1){ctx.strokeStyle='#8fcfff';ctx.beginPath();ctx.arc(sx,sz,3,0,Math.PI*2);ctx.stroke();}}
  for (const car of skyHighwayCars) { if(car.destroyed) continue; const sx=w/2+car.group.position.x*scale, sz=h/2+car.group.position.z*scale; if(sx>1&&sx<w-1&&sz>1&&sz<h-1){ctx.fillStyle='#ffc46d';ctx.fillRect(sx-1.2,sz-1.2,2.4,2.4);} }
  // Dense orange/cyan pips show the shoulder-to-shoulder Lower Grid crowd.
  ctx.fillStyle = 'rgba(255, 164, 112, .82)';
  for (let i = 0; i < activeCrowdAgents.length; i += 2) {
    const agent = activeCrowdAgents[i];
    if (!agent.alive) continue;
    const nx = w / 2 + agent.x * scale;
    const nz = h / 2 + agent.z * scale;
    if (nx >= 1 && nx <= w - 1 && nz >= 1 && nz <= h - 1) ctx.fillRect(nx - 0.7, nz - 0.7, 1.4, 1.4);
  }
  drawGuidanceRoute(ctx,w,h,scale);
  const mapX = activeInterior === 'metro' && metroRiding ? player.x : (activeInterior && currentEntry ? currentEntry.x : player.x);
  const mapZ = activeInterior === 'metro' && metroRiding ? player.z : (activeInterior && currentEntry ? currentEntry.z : player.z);
  const px = w / 2 + mapX * scale;
  const pz = h / 2 + mapZ * scale;
  ctx.save();
  ctx.translate(px, pz);
  // Car movement uses dir=(cos(heading), -sin(heading)); convert that to the
  // same north-up yaw convention used on foot. Ignore free-look camera offset.
  const mapHeading = drivenVehicle ? drivenVehicle.heading - Math.PI / 2 : yaw;
  ctx.rotate(-mapHeading);
  const playerMapColor = warrantSystem.heat > 0.01 ? (warrantSystem.detected ? '#ff526d' : '#ffc46d') : '#6ffff6';
  ctx.fillStyle = playerMapColor;
  ctx.shadowColor = playerMapColor; ctx.shadowBlur = 8;
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(-4.5, 5); ctx.lineTo(0, 3); ctx.lineTo(4.5, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(88,246,240,.22)';
  ctx.beginPath(); ctx.arc(px, pz, 13, 0, Math.PI * 2); ctx.stroke();
  const destination = routeGuidance.route?.goal || getMissionDestination();
  if (destination && (story.stage>0 && story.stage<4 || missionStage !== 3 || courierStatus !== 'idle')) {
    const dx = w / 2 + destination.x * scale;
    const dz = h / 2 + destination.z * scale;
    ctx.fillStyle = courierStatus !== 'idle' ? '#ffc46d' : '#ff75ad'; ctx.shadowColor = courierStatus !== 'idle' ? '#ffc46d' : '#ff75ad'; ctx.shadowBlur = 7;
    ctx.beginPath(); ctx.arc(dx, dz, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  }
  if (activeInterior === 'undercity') {
    // Replace the surface map with a readable plan of the underground service routes.
    ctx.fillStyle='rgba(3,7,12,.97)';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#9b8bca';ctx.font='bold 9px sans-serif';ctx.fillText('UNDERCITY / SERVICE MAP',8,13);
    const cx=w/2, cy=h/2+4, uScale=0.78;
    ctx.lineCap='square';ctx.lineJoin='round';ctx.strokeStyle='rgba(93,123,135,.62)';ctx.lineWidth=12;
    ctx.beginPath();ctx.moveTo(cx-68*uScale,cy);ctx.lineTo(cx+68*uScale,cy);ctx.moveTo(cx,cy-68*uScale);ctx.lineTo(cx,cy+68*uScale);ctx.stroke();
    ctx.strokeStyle='rgba(130,164,173,.5)';ctx.lineWidth=5;
    ctx.beginPath();ctx.moveTo(cx+8*uScale,cy+34*uScale);ctx.lineTo(cx+38*uScale,cy+34*uScale);ctx.moveTo(cx-8*uScale,cy-34*uScale);ctx.lineTo(cx-38*uScale,cy-34*uScale);ctx.stroke();
    ctx.fillStyle='rgba(255,137,92,.18)';ctx.fillRect(cx+38*uScale,cy+22*uScale,32*uScale,24*uScale);
    ctx.fillStyle='rgba(121,159,255,.16)';ctx.fillRect(cx-70*uScale,cy-46*uScale,32*uScale,24*uScale);
    ctx.strokeStyle='#ff9567';ctx.lineWidth=1.2;ctx.strokeRect(cx+38*uScale,cy+22*uScale,32*uScale,24*uScale);
    ctx.strokeStyle='#789eff';ctx.strokeRect(cx-70*uScale,cy-46*uScale,32*uScale,24*uScale);
    ctx.fillStyle='#ff9567';ctx.font='bold 6px sans-serif';ctx.fillText('SAFEHOUSE',cx+40*uScale,cy+20*uScale);
    ctx.fillStyle='#9ab8ff';ctx.fillText('DRAINAGE 6',cx-68*uScale,cy-48*uScale);
    ctx.fillStyle='#a58dff';ctx.font='bold 6px sans-serif';ctx.fillText('SURFACE EXITS',5,h-8);
    ctx.fillStyle='#a58dff';for(const [ex,ez] of [[0,78],[-78,0],[78,0],[0,-78]]){ctx.beginPath();ctx.arc(cx+ex*uScale,cy+ez*uScale,2.4,0,Math.PI*2);ctx.fill();}
    const px=cx+player.x*uScale, pz=cy+player.z*uScale;
    ctx.save();ctx.translate(px,pz);ctx.rotate(-yaw);ctx.fillStyle='#75fff2';ctx.shadowColor='#75fff2';ctx.shadowBlur=7;ctx.beginPath();ctx.moveTo(0,-5);ctx.lineTo(-3,4);ctx.lineTo(3,4);ctx.closePath();ctx.fill();ctx.restore();
    if(undercityHidden){ctx.fillStyle='#ffb479';ctx.font='bold 7px sans-serif';ctx.fillText('SIGNAL MASK / ACTIVE',8,h-20);}
  }
  if(routeGuidance.local)drawInteriorGuidance(ctx,w,h);
}

function updatePlayer(dt) {
  if (playerDead) return;
  if (storyLift.active) { updateStoryLift(dt); return; }
  if (metroRiding) {
    // updateMetroTransit positions the carriage on the live city loop and
    // updateMetroRideCamera preserves the rider's independent look direction.
    return;
  }
  if (drivenVehicle) { updateDrivenVehicle(dt); updateDistrict(); return; }
  forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  right.set(Math.cos(yaw), 0, -Math.sin(yaw));
  desired.set(0, 0, 0);
  if (keys.KeyW || keys.ArrowUp) desired.add(forward);
  if (keys.KeyS || keys.ArrowDown) desired.sub(forward);
  if (keys.KeyD || keys.ArrowRight) desired.add(right);
  if (keys.KeyA || keys.ArrowLeft) desired.sub(right);
  if (desired.lengthSq() > 0) desired.normalize();

  const sprintRequested = keys.ShiftLeft || keys.ShiftRight;
  const sprinting = sprintRequested && desired.lengthSq() > 0.02 && playerStamina > 0.5 && !grappleState.active;
  if (sprinting) playerStamina = Math.max(0, playerStamina - 23 * dt);
  else playerStamina = Math.min(100, playerStamina + 17 * dt);
  staminaUiClock += dt;
  if (staminaUiClock >= 0.08) { staminaUiClock = 0; updateStaminaUI(); }
  const speed = activeInterior ? (sprinting ? 14 : 9) : (sprinting ? 25 : 16);
  const targetVX = desired.x * speed;
  const targetVZ = desired.z * speed;
  if (grappleState.active) {
    // Air steering is deliberately modest; momentum and gravity do most of the work.
    player.vx += desired.x * 10.5 * dt;
    player.vz += desired.z * 10.5 * dt;
    const airDrag = Math.exp(-0.12 * dt);
    player.vx *= airDrag;
    player.vz *= airDrag;
    updateGrapple(dt);
  } else {
    const response = onGround ? 13.5 : 3.2;
    const blend = 1 - Math.exp(-response * dt);
    player.vx = THREE.MathUtils.lerp(player.vx, targetVX, blend);
    player.vz = THREE.MathUtils.lerp(player.vz, targetVZ, blend);
  }

  // Move in short swept steps so fast grappling momentum cannot tunnel through
  // rigid building walls or narrow street-level structures.
  let moveX = player.vx * dt;
  let moveZ = player.vz * dt;
  const steps = Math.min(16, Math.max(1, Math.ceil(Math.max(Math.abs(moveX), Math.abs(moveZ)) / 0.22)));
  const stepX = moveX / steps;
  const stepZ = moveZ / steps;
  for (let i = 0; i < steps; i++) {
    let nx = THREE.MathUtils.clamp(player.x + stepX, -cityRadius + 4, cityRadius - 4);
    let nz = THREE.MathUtils.clamp(player.z + stepZ, -cityRadius + 4, cityRadius - 4);
    if (activeInterior) {
      if (activeInterior === 'undercity') {
        nx = THREE.MathUtils.clamp(nx, -94, 94);
        nz = THREE.MathUtils.clamp(nz, -94, 94);
        if (!undercityCollides(nx, player.z, player.y - PLAYER_EYE_HEIGHT)) player.x = nx; else player.vx = 0;
        if (!undercityCollides(player.x, nz, player.y - PLAYER_EYE_HEIGHT)) player.z = nz; else player.vz = 0;
      } else {
        if (activeInterior === 'metro') {
          if (interiorLevel === 0) { nx = THREE.MathUtils.clamp(nx, -30.5, 30.5); nz = THREE.MathUtils.clamp(nz, -25.5, 25.5); }
          else { nx = THREE.MathUtils.clamp(nx, -35.0, 35.0); nz = THREE.MathUtils.clamp(nz, -18.5, 18.5); }
        } else if (interiorLevel === 0) { nx = THREE.MathUtils.clamp(nx, -18.4, 18.4); nz = THREE.MathUtils.clamp(nz, -18.4, 18.4); }
        else { nx = THREE.MathUtils.clamp(nx, 9.2, 16.8); nz = THREE.MathUtils.clamp(nz, -11.2, 0.4); }
        if (!collides(nx, player.z)) player.x = nx; else player.vx = 0;
        if (!collides(player.x, nz)) player.z = nz; else player.vz = 0;
      }
      continue;
    }
    const feet = player.y - PLAYER_EYE_HEIGHT;
    if (!collides(nx, player.z, feet) || tryStepUp(nx,player.z,feet)) player.x = nx;
    else player.vx = 0;
    if (!collides(player.x, nz, player.y-PLAYER_EYE_HEIGHT) || tryStepUp(player.x,nz,player.y-PLAYER_EYE_HEIGHT)) player.z = nz;
    else player.vz = 0;
  }

  const feetBeforeGravity = player.y - PLAYER_EYE_HEIGHT;
  const support = supportedSurfaceAt(player.x, player.z, feetBeforeGravity, 0.18);
  if (onGround && !support) onGround = false;
  if (support && onGround) {
    player.y = support.y + PLAYER_EYE_HEIGHT;
    verticalVelocity = 0;
  } else {
    const oldFeet = feetBeforeGravity;
    verticalVelocity = Math.max(-105, verticalVelocity - WORLD_GRAVITY * dt);
    const impactSpeed = Math.max(0, -verticalVelocity);
    if(verticalVelocity>0) {
      const rise=verticalVelocity*dt,count=Math.max(1,Math.ceil(rise/.18));
      for(let i=0;i<count;i++) {
        const next=player.y+rise/count;
        if(collides(player.x,player.z,next-PLAYER_EYE_HEIGHT)){verticalVelocity=0;break;}
        player.y=next;
      }
    } else player.y += verticalVelocity * dt;
    if (grappleState.active) {
      const beforeTetherX = player.x;
      const beforeTetherZ = player.z;
      constrainGrapplePosition();
      // Tether projection cannot push the capsule through a building wall.
      if (!activeInterior && collides(player.x, player.z, player.y - PLAYER_EYE_HEIGHT)) {
        player.x = beforeTetherX;
        player.z = beforeTetherZ;
        player.vx *= 0.35;
        player.vz *= 0.35;
      }
    }
    const newFeet = player.y - PLAYER_EYE_HEIGHT;

    if (verticalVelocity <= 0) {
      const landing = findLandingSurface(player.x, player.z, oldFeet, newFeet);
      if (landing) {
        player.y = landing.y + PLAYER_EYE_HEIGHT;
        verticalVelocity = 0;
        onGround = true;
        landingFeedback=Math.min(.7,impactSpeed/32);
        applyFallDamage(impactSpeed);
        syncRoofContext(landing);
      }
    }

    if (!activeInterior && player.y - PLAYER_EYE_HEIGHT < -65) {
      // A safety net for a corrupted/missed collision: a fall into the world void
      // always causes fatal damage and cannot leave the player falling forever.
      player.y = -65 + PLAYER_EYE_HEIGHT;
      applyFallDamage(105);
      if (!playerDead) respawnPlayer();
    }
  }

  if (activeInterior) {
    const interiorFloor = activeInterior === 'undercity' ? UNDERCITY_FLOOR_Y : (activeInterior === 'metro' ? (interiorLevel === 1 ? -12 : 0) : (interiorLevel === 1 ? 6.2 : 0));
    if (player.y - PLAYER_EYE_HEIGHT <= interiorFloor) {
      const impactSpeed = Math.max(0, -verticalVelocity);
      player.y = interiorFloor + PLAYER_EYE_HEIGHT;
      verticalVelocity = 0;
      onGround = true;
      applyFallDamage(impactSpeed);
    }
  }

  // Keep an attached rope authoritative even while the player has briefly
  // settled on a roof or street. Re-check support after the rope correction.
  if (onGround && grappleState.active && grappleState.phase === 'attached') {
    constrainGrapplePosition();
    const feetAfterTether = player.y - PLAYER_EYE_HEIGHT;
    const supportAfterTether = supportedSurfaceAt(player.x, player.z, feetAfterTether, 0.24);
    if (!supportAfterTether || Math.abs(supportAfterTether.y - feetAfterTether) > 0.4) onGround = false;
  }

  // Losing roof support drops the player back into free fall; roof access is not
  // an invisible bounded platform.
  if (roofMode && currentEntry) {
    const withinRoof = Math.abs(player.x - currentEntry.x) <= currentEntry.w / 2 && Math.abs(player.z - currentEntry.z) <= currentEntry.d / 2;
    if (!withinRoof || player.y < (currentEntry.roofFloor ?? currentEntry.h) - 3) {
      roofMode = false;
      currentEntry = null;
    }
  }
  if (onGround && !activeInterior && player.y <= PLAYER_EYE_HEIGHT + 0.32) updateRespawnCheckpoint();

  landingFeedback*=Math.exp(-9*dt);
  camera.position.set(player.x, player.y-landingFeedback*.22, player.z);
  camera.rotation.set(pitch+landingFeedback*.025, yaw, 0, 'YXZ');
  if (grappleState.active) updateGrappleLine();
  const displayX = activeInterior ? currentEntry?.x ?? 0 : player.x;
  const displayZ = activeInterior ? currentEntry?.z ?? 0 : player.z;
  $('coordinates').textContent = `${Math.round(displayX).toString().padStart(3, '0')} / ${Math.round(displayZ).toString().padStart(3, '0')}`;
  updateDistrict();
}

function updateRain(dt) {
  if (activeInterior || !(gameWeather === 'RAIN' || gameWeather === 'STORM')) return;
  const attr = rainGeometry.attributes.position;
  for (let i = 0; i < Math.ceil(rainCount * activityBudget.rainFraction); i++) {
    const n = i * 6;
    let y = attr.array[n + 1] - 68 * dt;
    let y2 = attr.array[n + 4] - 68 * dt;
    if (y2 < 0) {
      const x = player.x + rand(-145, 145);
      const z = player.z + rand(-145, 145);
      const top = rand(45, 115);
      const drop = rand(1.8, 4.2);
      attr.array[n] = x; attr.array[n + 1] = top; attr.array[n + 2] = z;
      attr.array[n + 3] = x - .22; attr.array[n + 4] = top - drop; attr.array[n + 5] = z;
    } else {
      attr.array[n + 1] = y;
      attr.array[n + 4] = y2;
    }
  }
  attr.needsUpdate = true;
}

function updateTraffic(dt, elapsed) {
  for (const car of traffic) {
    const loopLength = cityRadius * 2 + 220;
    const t = ((elapsed * car.speed + car.phase) % loopLength + loopLength) % loopLength;
    const position = t - cityRadius - 110;
    if (car.axis === 'x') {
      car.group.position.set(position, car.y + Math.sin(elapsed * 1.7 + car.phase) * 1.2, car.lane);
      car.group.rotation.y = car.speed >= 0 ? -Math.PI / 2 : Math.PI / 2;
    } else {
      car.group.position.set(car.lane, car.y + Math.sin(elapsed * 1.4 + car.phase) * 1.1, position);
      car.group.rotation.y = car.speed >= 0 ? Math.PI : 0;
    }
  }
}

let performanceSampleFrames = 0;
let performanceSampleTime = 0;
let performanceAverageMs = 16.7;
let qualityMode = preferences.quality;
let lastQualityChange = 0;
let slowQualitySamples = 0;
let fastQualitySamples = 0;
const resolutionController = createResolutionController(qualityMode, autoQualityTier);
const renderStatus = $('render-status');
const frameStatus = $('frame-status');
const qualitySelect = $('quality-select');

function applyAdaptiveResolution(scale) {
  const boundedScale = Number.isFinite(scale) ? THREE.MathUtils.clamp(scale, MIN_RENDER_SCALE, activityBudget.scale) : activityBudget.scale;
  if (boundedScale === adaptiveResolution) return;
  adaptiveResolution = boundedScale;
  renderer.setPixelRatio(devicePixelRatio * adaptiveResolution);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
}
function applyQualityPreset(mode) {
  qualityMode = mode;
  activityBudget = budgetFor(mode, autoQualityTier);
  performanceSampleFrames = performanceSampleTime = 0;
  slowQualitySamples = fastQualitySamples = 0;
  applyAdaptiveResolution(resolutionController.reset(mode, autoQualityTier));
  const rainDrawCount = Math.ceil(rainCount * activityBudget.rainFraction);
  rainGeometry.setDrawRange(0, rainDrawCount * 2);
  updateChunkStreaming(true);
  refreshCrowdBudget(gameElapsed);
  architecture.updateLOD(player, qualityMode === 'AUTO' ? autoQualityTier : qualityMode);
  updateActorVisibility();
  refreshVisibleDisplays();
  if (renderStatus) renderStatus.textContent = `${rendererBackend}  /  ${qualityMode}`;
}
qualitySelect?.addEventListener('change', () => {
  applyQualityPreset(qualitySelect.value);
  savePreferences({ quality: qualitySelect.value });
  pauseDrawNeeded = true;
  setToast(`GRAPHICS PROFILE  ·  ${qualitySelect.value}`);
});

function updatePerformance(dt, elapsed) {
  performanceSampleFrames++;
  performanceSampleTime += dt;
  if (performanceSampleTime < 1.25) return;
  const fps = performanceSampleFrames / performanceSampleTime;
  performanceAverageMs = performanceSampleTime * 1000 / performanceSampleFrames;
  const measuredAtBaseResolution = adaptiveResolution >= activityBudget.scale - 1e-6;
  applyAdaptiveResolution(resolutionController.sample(fps));
  if (qualityMode === 'AUTO') {
    slowQualitySamples = fps < 45 ? slowQualitySamples + 1 : 0;
    // Prove sustained performance at Low's full resolution before promoting it.
    fastQualitySamples = fps > 58 && measuredAtBaseResolution && adaptiveResolution >= activityBudget.scale - 1e-6 ? fastQualitySamples + 1 : 0;
    if (autoQualityTier === 'BALANCED' && slowQualitySamples >= 2) {
      autoQualityTier = 'PERFORMANCE';
      applyQualityPreset('AUTO');
      lastQualityChange = elapsed;
      slowQualitySamples = 0;
    } else if (autoQualityTier === 'PERFORMANCE' && fastQualitySamples >= 10 && elapsed - lastQualityChange > 20) {
      autoQualityTier = 'BALANCED';
      applyQualityPreset('AUTO');
      lastQualityChange = elapsed;
      fastQualitySamples = 0;
    }
  }
  if (renderStatus) renderStatus.textContent = `${rendererBackend}  /  ${qualityMode}`;
  if (frameStatus) frameStatus.textContent = `${Math.round(fps)} FPS`;
  performanceSampleFrames = 0;
  performanceSampleTime = 0;
}
function updateChunkAndActorVisibility(dt) {
  kabukiQuarter.update(player,qualityMode==='AUTO'?autoQualityTier:qualityMode);
  streamUpdateClock += dt;
  if (streamUpdateClock >= STREAM_UPDATE_INTERVAL) {
    updateChunkStreaming();
    architecture.updateLOD(player, qualityMode === 'AUTO' ? autoQualityTier : qualityMode);
    refreshCrowdBudget(gameElapsed);
    updateActorVisibility();
    refreshVisibleDisplays();
  }
}

function updateActorVisibility() {
  const exterior = !activeInterior || metroRiding;
  const near = (object, radius) => exterior && Math.hypot(object.position.x - player.x, object.position.z - player.z) < radius;
  for (const item of traffic) item.group.visible = near(item.group, activityBudget.actorRadius * 1.8);
  for (const item of streetCars) item.group.visible = item === drivenVehicle || (!item.destroyed && near(item.group, activityBudget.actorRadius));
  for (const patrol of policeAirPatrols) patrol.group.visible = near(patrol.group, activityBudget.actorRadius * 1.8);
  for (const item of citizens) item.mesh.visible = item.alive && near(item.mesh, activityBudget.actorRadius);
}

const crowdGate = createRateGate(20);
const trafficGate = createRateGate(30, 0.3);
const citizenGate = createRateGate(20, 0.6);
const incidentGate = createRateGate(10, 0.2);
const hudGate = createRateGate(8, 0.4);
const weatherGate = createRateGate(2, 0.7);
const audioGate = createRateGate(10, 0.5);
const maintenanceGate = createRateGate(2, 0.1);

const screenJobs = [
  ...newsDisplays.map((display, index) => ({ kind: 'news', display, index, object: display.screen })),
  ...animatedAdDisplays.map(display => ({ kind: 'advert', display, object: display.screen })),
  ...(cityNewsBridge ? [{ kind: 'bridge', display: cityNewsBridge, object: cityNewsBridge.root, offsetY: cityNewsBridge.centerY }] : []),
  ...(cityMegaScreen ? [{ kind: 'landmark', display: cityMegaScreen, object: cityMegaScreen.panels[0] }] : []),
].map(job => ({ ...job, lastUpdate: -Infinity, sphere: new THREE.Sphere(new THREE.Vector3(), Math.max(job.display.width || 24, job.display.height || 12) * 0.6) }));
let visibleScreenJobs = [];
let screenCursor = 0;
const displayFrustum = new THREE.Frustum();
const displayProjection = new THREE.Matrix4();

function refreshVisibleDisplays() {
  if (activeInterior && !metroRiding) { visibleScreenJobs = []; return; }
  camera.updateMatrixWorld();
  displayProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  displayFrustum.setFromProjectionMatrix(displayProjection);
  visibleScreenJobs = screenJobs.filter(job => {
    for (let object = job.object; object; object = object.parent) if (!object.visible) return false;
    job.object.getWorldPosition(job.sphere.center);
    job.sphere.center.y += job.offsetY || 0;
    return job.sphere.center.distanceToSquared(camera.position) < (activityBudget.actorRadius * 2) ** 2 && displayFrustum.intersectsSphere(job.sphere);
  });
}

function updateNearbyDisplays(elapsed) {
  // One screen job per frame. The suspended broadcast has two texture faces.
  if (activeInterior && !metroRiding) return;
  for (let checked = 0; checked < visibleScreenJobs.length; checked++) {
    const job = visibleScreenJobs[screenCursor++ % visibleScreenJobs.length];
    if (elapsed - job.lastUpdate < activityBudget.adInterval) continue;
    const display = job.display;
    if (job.kind === 'news') {
      const story = getCitywireStoryForScreen(elapsed, job.index);
      if (display.lastStory === story.id) continue;
      drawNewsBoard(display, job.index, elapsed);
    } else if (job.kind === 'advert') {
      display.campaignIndex = Math.floor((elapsed + display.campaignPhase) / display.campaignDuration) % display.campaigns.length;
      display.ad = display.campaigns[display.campaignIndex];
      display.scanline.material.color.set(display.ad.accent);
      drawDistrictAd(display, elapsed);
    } else if (job.kind === 'bridge') drawSuspendedCityNews(display, elapsed);
    else drawCityMegaScreen(display, elapsed);
    job.lastUpdate = elapsed;
    const uploads = job.kind === 'bridge' ? 2 : 1;
    activityCounters.adTextures += uploads;
    activityCounters.maxAdUploadsPerFrame = Math.max(activityCounters.maxAdUploadsPerFrame, uploads);
    break;
  }
}

let animationFrame = 0;
let animationTicks = 0;
let physicsElapsed = 0;
let lastAnimationAt = 0;
let lastAnimationDelta = 0;
let revealTimer = 0;
let pauseDrawNeeded = true;
let lastRenderMetrics = {};
function renderFrame() {
  renderer.render(scene, camera);
  lastRenderMetrics = {
    calls: renderer.info.render.drawCalls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    gpuBytes: renderer.info.memory.total,
  };
}
function animate(timestamp) {
  animationFrame = requestAnimationFrame(animate);
  animationTicks++;
  lastAnimationAt = performance.now();
  // A RAF timestamp can precede a reset made by a click in the same frame.
  // Sampling now avoids a negative first delta being passed into train curves.
  clock.update();
  const frameDelta = Math.max(0, clock.getDelta());
  lastAnimationDelta = frameDelta;
  if (!isLocked || document.hidden || !help.classList.contains('hidden')) {
    if (pauseDrawNeeded && !document.hidden) {
      renderFrame();
      pauseDrawNeeded = false;
    }
    return;
  }
  const dt = Math.min(frameDelta, 0.1);
  const elapsed = gameElapsed + dt;
  grappleState.recoil = Math.max(0, grappleState.recoil - dt * 5.8);
  grappleRig.position.z = grappleState.recoil * 0.085;
  grappleRig.rotation.x = -grappleState.recoil * 0.055;
  grappleRig.rotation.z = grappleState.recoil * 0.018;
  gameElapsed = elapsed;
  if (isLocked && !playerDead) {
    physicsElapsed += physicsClock.advance(dt, updatePlayer);
    if(story.stage===2 || story.stage===3) story.elapsed+=dt;
  }
  if(routeGuidance.field && !routeGuidance.field.ready)routeGuidance.field.advance(2);
  if(routeGuidance.localField && !routeGuidance.localField.ready)routeGuidance.localField.advance(2);
  updateRain(dt);
  updateKatana(dt);
  updateVehicleExplosions(dt);
  // The player's camera and onboard train retain full-rate motion.
  updateMetroTransit(elapsed, dt);
  updateChunkAndActorVisibility(dt);
  const exterior = !activeInterior || metroRiding;
  const trafficDt = trafficGate.tick(dt);
  if (trafficDt && exterior) {
    activityCounters.traffic++;
    updateTraffic(trafficDt, elapsed);
    updateAirHighwayTraffic(trafficDt);
    updateStreetCars(trafficDt, elapsed);
    updatePoliceAirPatrols(elapsed, trafficDt);
    updateMetroLoopTrain(trafficDt);
    updateTrafficSignals(elapsed);
  }
  const incidentDt = incidentGate.tick(dt);
  if (incidentDt) {
    updateWarrantSystem(incidentDt, elapsed);
    updateCityCrimeSystem(incidentDt, elapsed);
  }
  const citizenDt = citizenGate.tick(dt);
  if (citizenDt && exterior) {
    activityCounters.citizens++;
    updateCitizens(citizenDt, elapsed);
  }
  const crowdDt = crowdGate.tick(dt, activityBudget.crowdHz);
  if (crowdDt && exterior) updateLowerGridCrowd(crowdDt, elapsed);
  const audioDt = audioGate.tick(dt);
  if (audioDt && ambientAudioEnabled) {
    updateAmbientAudio(audioDt);
    updateCitywireReporterAudio(elapsed);
    updateVehicleAndPoliceAudio(audioDt);
  }
  if (weatherGate.tick(dt)) updateTimeAndWeather(elapsed);
  if (maintenanceGate.tick(dt)) { updateVehicleWreckRespawns(elapsed); if (elapsed-lastAutosave>5) { persistGame(); lastAutosave=elapsed; } }
  if (hudGate.tick(dt)) {
    activityCounters.hud++;
    updateNpcHealthUI();
    if(story.stage>0 && story.stage<4)updateMissionUI();
    updateGrapplePreview();
    updateMinimap();
    if (courierStatus !== 'idle') updateCourierUI();
    updateInteraction();
  }
  updateNearbyDisplays(elapsed);
  // Decorative movement is limited to the nearby, visible scene.
  if (exterior) {
    for (const holo of hologramAds) {
      if (holo.art.getWorldPosition(tempVec).distanceToSquared(camera.position) > activityBudget.actorRadius ** 2) continue;
      holo.art.rotation.y = elapsed * (holo.theme === 'koi' ? 0.5 : 0.22) + holo.phase;
    }
  } else if (activeInterior === 'undercity') {
    for (const fixture of undercityLights) fixture.light.intensity = fixture.light.color.getHex() === 0xff754d ? 0.58 : 0.42;
  }
  updatePerformance(frameDelta, elapsed);
  renderFrame();
}

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(devicePixelRatio * adaptiveResolution);
  pauseDrawNeeded = true;
}
window.addEventListener('resize', resize);
window.addEventListener('neon-fatal', () => {
  clearTimeout(revealTimer);
  cancelAnimationFrame(animationFrame);
  pauseGame();
});
window.addEventListener('pagehide', () => {
  persistGame();
  cancelAnimationFrame(animationFrame);
  cancelCitywireSpeech(true);
  ambientAudioContext?.close().catch(() => {});
  clock.dispose();
  architecture.dispose();
  renderer.dispose();
}, { once: true });

// Reveal the title screen once the procedural scene is ready.
updateChunkStreaming(true);
updateHealthUI();
updateStaminaUI();
updateMinimap();
updateMissionUI();
updateCourierUI();
updateStats();
updateWeaponUI();
applyQualityPreset(qualityMode);
qualitySelect.value = qualityMode;
if (audioToggle) audioToggle.textContent = ambientAudioEnabled ? 'AUDIO ON' : 'AUDIO OFF';
let resourceInventoryCache=null,resourceInventoryAt=-Infinity;
function sceneResourceInventory(includeIds=false) {
  if(!includeIds && resourceInventoryCache && performance.now()-resourceInventoryAt<1000)return resourceInventoryCache;
  const geometries=new Set(),materials=new Set();
  scene.traverse(node=>{if(node.geometry)geometries.add(node.geometry.uuid);for(const material of Array.isArray(node.material)?node.material:node.material?[node.material]:[])materials.add(material.uuid);});
  const ids=[...geometries].sort();let hash=2166136261;
  for(const id of ids)for(let i=0;i<id.length;i++)hash=Math.imul(hash^id.charCodeAt(i),16777619);
  const result={sceneGeometries:geometries.size,sceneMaterials:materials.size,geometryHash:(hash>>>0).toString(16)};
  resourceInventoryCache=result;resourceInventoryAt=performance.now();
  return includeIds?{...result,geometryIds:ids}:result;
}
// Opt-in, read-only diagnostics for repeatable local runtime checks.
if (runtimeOptions.has('diagnostics')) {
  window.neonDistrictDiagnostics = () => ({
    backend: rendererBackend,
    antialiasSamples: renderer.samples,
    renderScale: adaptiveResolution,
    renderSize: { width: renderer.domElement.width, height: renderer.domElement.height },
    resourceInventory:sceneResourceInventory(),
    title: 'VEILRUN: Night Dispatch',
    architecture: {...architecture.diagnostics(), districts:Object.keys(DISTRICTS), loadedModels:architecture.diagnostics().models, fallback:false},
    saveVersion: SAVE_VERSION,
    story:{...story,unlocks:[...story.unlocks],goal:shiftGoal(story)},
    lift:{...storyLift,y:firstShiftWorld.liftY},
    grapple:{active:grappleState.active,phase:grappleState.phase,target:grappleState.targetName,distance:grappleState.lastDistance,preview:grapplePreview,anchor:{x:grappleState.anchor.x,y:grappleState.anchor.y,z:grappleState.anchor.z},moving:!!grappleState.movingObject},
    navigation:{status:routeGuidance.status,source:routeGuidance.objective?.source,phase:routeGuidance.objective?.phase,objective:routeGuidance.objective?.name,instruction:routeGuidance.instruction,local:routeGuidance.local,route:routeGuidance.route},
    airPatrols:policeAirPatrols.map(p=>({x:p.flight.x,y:p.flight.y,z:p.flight.z,heading:p.flight.heading,speed:p.flight.speed,vy:p.flight.vy,bank:p.flight.bank,mode:p.flight.mode,beamTarget:{x:p.searchlightTarget.x,y:p.searchlightTarget.y,z:p.searchlightTarget.z}})),
    worldSeed: savedGame.worldSeed,
    courier: { status:courierStatus, completed:courierCompleted, index:courierIndex, title:currentCourierJob()?.title, kind:currentCourierJob()?.kind, integrity:parcelIntegrity, elapsed:courierStatus === 'delivery' ? gameElapsed-courierStartedAt : 0, route:[...parcelRoute] },
    warrant: { state:warrantSystem.state, heat:warrantSystem.heat, detected:warrantSystem.detected },
    events: simulationEvents.map(event=>({...event, witnesses:[...event.witnesses]})),
    broadcasts: liveCitywireReports.map(report=>({id:report.id,eventId:report.eventId,state:report.state,headline:report.headline})),
    worldAudit: { inaccessibleDoors:buildingEntries.filter(entry=>collisionBoxes.some(b=>b.minY<2 && b.maxY>0 && overlapsRect(entry.frontX,entry.frontZ,b.minX,b.maxX,b.minZ,b.maxZ,0.45))).length, roadBuildingOverlaps:buildingFootprints.filter(b=>roadAxes.some(axis=>Math.abs(axis-b.x)<b.w/2+6 || Math.abs(axis-b.z)<b.d/2+6)).length },
    elapsed: gameElapsed,
    simulation:{animationTicks,physicsElapsed,lastFrameDelta:lastAnimationDelta,frameAgeMs:performance.now()-lastAnimationAt,hidden:document.hidden,helpVisible:!help.classList.contains('hidden'),playerDead},
    paused: !isLocked,
    position: { x: player.x, y: player.y, z: player.z },
    motion:{onGround,vx:player.vx,vz:player.vz,verticalVelocity,keys:Object.keys(keys).filter(key=>keys[key])},
    health: playerHealth,
    credits,
    missionStage,
    equipment: activeEquipmentMode,
    interior: activeInterior,
    inVehicle: !!drivenVehicle,
    driverAvatars:streetCars.filter(car=>car.driverAvatar).length,
    vehicle: drivenVehicle ? {health:drivenVehicle.health,fuel:drivenVehicle.fuel,camera:vehicleCameraMode,avatarVisible:!!drivenVehicle.driverAvatar?.visible,speed:drivenVehicle.driveSpeed} : null,
    metroRiding,
    quality: qualityMode,
    frameMs: performanceAverageMs,
    ...lastRenderMetrics,
    buildings: buildingFootprints.length,
    crowd: crowdAgents.length,
    activeCrowd: activeCrowdAgents.length,
    crowdBudget: activityBudget.crowd,
    effectiveQuality: qualityMode === 'AUTO' ? autoQualityTier : qualityMode,
    visibleScreens: visibleScreenJobs.length,
    activity: { ...activityCounters },
    cityActivity:cityActivity.diagnostics(),
    kabuki:kabukiQuarter.diagnostics(),
    metro:{station:metroCurrentStation?.id,level:interiorLevel,trainDocked:metroTrainAtPlatform},
  });
}
// Explicitly opt-in local acceptance harness. Never created on normal game URLs.
if (runtimeOptions.get('test') === '1') {
  window.veilrunTest = Object.freeze({
    resourceInventory() {return sceneResourceInventory(true);},
    lookAt(point) {
      const dx=point.x-player.x,dz=point.z-player.z,dy=(point.y??player.y)-player.y;
      yaw=Math.atan2(-dx,-dz);pitch=Math.atan2(dy,Math.hypot(dx,dz));
      camera.rotation.set(pitch,yaw,0,'YXZ');pauseDrawNeeded=true;
    },
    teleport(position) {
      for (const field of ['x','y','z']) if (Number.isFinite(position[field])) player[field] = position[field];
      yaw = Number.isFinite(position.yaw) ? position.yaw : 0;
      pitch = Number.isFinite(position.pitch) ? position.pitch : 0;
      player.vx=0; player.vz=0; verticalVelocity=0; onGround=true; physicsClock.reset();
      camera.position.set(player.x,player.y,player.z); camera.rotation.set(pitch,yaw,0,'YXZ');
      updateChunkStreaming(true); architecture.updateLOD(player,qualityMode==='AUTO'?autoQualityTier:qualityMode); kabukiQuarter.update(player,qualityMode==='AUTO'?autoQualityTier:qualityMode); refreshCrowdBudget(gameElapsed); updateActorVisibility();
      updateInteraction(); pauseDrawNeeded=true;
    },
    stagePatrolSearchlight() {
      const patrol=policeAirPatrols[0];
      Object.assign(patrol.flight,{x:player.x,y:player.y+58,z:player.z-16,speed:0,vy:0,heading:0,lastSeen:{x:player.x,y:player.y,z:player.z},mode:'ORBIT'});
      patrol.group.position.set(patrol.flight.x,patrol.flight.y,patrol.flight.z);patrol.group.rotation.set(0,0,0);patrol.group.visible=true;
      patrol.searchlightTarget.set(player.x,Math.max(.45,player.y-.45),player.z);aimPoliceSearchlightAtCourier(patrol,.1);
      patrol.group.updateMatrixWorld(true);camera.updateMatrixWorld(true);grappleRaycaster.setFromCamera(new THREE.Vector2(0,0),camera);
      const oldBeamHits=[];THREE.Mesh.prototype.raycast.call(patrol.beam,grappleRaycaster,oldBeamHits);
      const hit=visibleGrappleHit();updateGrapplePreview();
      warrantSystem.heat=1;warrantSystem.detected=true;warrantSystem.lastCrimeAt=gameElapsed;warrantSystem.lastDetectedAt=gameElapsed;
      return {oldBeamIntersections:oldBeamHits.filter(h=>h.distance>1.8).length,selected:findRelayLanding(hit?.object)?.name || null,vehicle:!!findHookableVehicle(hit?.object)};
    },
    enterInterior(type) { const entry=buildingEntries.find(entry=>entry.type===type); if (!entry) throw new Error('Unknown interior'); enterBuilding(entry); },
    enterMetro(index=0) { const station=metroStations[index]; if (!station) throw new Error('Unknown station'); enterMetroStation(station); },
    boardMetro(index=1) { if (activeInterior!=='metro') throw new Error('Enter a station first'); const station=metroStations[index]; if(!station) throw new Error('Unknown station'); startMetroRide(station); },
    enterUndercity(index=0) { enterUndercity(undercityEntrances[index]); },
    stageIncident() { return createAmbientMugging(gameElapsed); },
    placeServiceVehicle(index=0) {
      const car=streetCars.find(car=>car.parked&&!car.police&&!car.destroyed);
      const station=fuelStations[index];
      if(!car||!station) throw new Error('Missing service fixture');
      let placement=null;
      for (const radius of [6,8,10]) {
        for(let i=0;i<16;i++) {
          const x=station.x+Math.cos(i*Math.PI/8)*radius,z=station.z+Math.sin(i*Math.PI/8)*radius;
          if (!collides(x,z,0,3.5)) { placement={x,z}; break; }
        }
        if(placement) break;
      }
      if(!placement) throw new Error('No clear service fixture location');
      car.group.position.set(placement.x,car.group.position.y,placement.z);
      car.health=40; car.fuel=25;
      return {x:car.group.position.x,z:car.group.position.z};
    },
    collisionAt(x,z,feetY=0) { return collides(x,z,feetY); },
    sight(from,to,range=90) { return canObserve(from,to,collisionBoxes,range); },
    respawn: respawnPlayer,
    fixtures() { return { firstShift:firstShiftWorld.fixtures(),metroWaypoints:{concourse:[{x:0,z:18},{x:0,z:-7}],platform:[{x:0,z:4.2}],returnStairs:[{x:0,z:16}],exit:[{x:0,z:22}]},kabuki:kabukiQuarter.fixtures?.() || {spawn:kabukiQuarter.spawn,paths:kabukiQuarter.paths}, vehicles:streetCars.map((car,index)=>({index,x:car.group.position.x,z:car.group.position.z,parked:!!car.parked,police:car.police,motorcycle:!!car.isMotorcycle})), undercity:undercityEntrances.map(entrance=>({...entrance})), dispatch:{...DISPATCH}, handover:{...FIRST_HANDOVER}, doors:buildingEntries.map(entry=>({...entry})), contracts:courierContracts.map(job=>({...job,destination:{...job.destination}})), collisionBoxes:collisionBoxes.map(box=>({...box})), stations:metroStations.map(station=>({id:station.id,name:station.name,frontX:station.frontX,frontZ:station.frontZ})), interiors:Object.fromEntries([...interiorCollisionBoxes].map(([name,boxes])=>[name,boxes.map(box=>({...box}))])) }; },
  });
}
revealTimer = setTimeout(() => {
  loading.classList.add('hidden');
  intro.classList.remove('hidden');
  $('help-toggle').classList.remove('hidden');
  if (renderStatus) renderStatus.textContent = `${rendererBackend}  /  ${qualityMode}`;
  if (frameStatus) frameStatus.textContent = 'GPU LOCAL';
  window.dispatchEvent(new Event('neon-ready'));
}, 650);
animate(performance.now());
