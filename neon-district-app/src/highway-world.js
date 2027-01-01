import * as THREE from 'three/webgpu';
import { createHighwayTraffic, sampleHighway } from './highway-network.mjs';

// Static geometry is batched by material and 144 m sector. The network adds
// no dynamic light, shadow map, animated texture or per-frame road allocation.
export function createHighwayWorld({ network, world, collisionBoxes, roadAxes, buildingEntries }) {
  const root = new THREE.Group(); root.name = 'district-expressway-network';
  root.userData.hookableBuilding = true; world.add(root);
  const materials = {
    asphalt: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, metalness: .18 }),
    structure: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: .2 }),
    markings: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  const palette = Object.fromEntries(Object.entries({ asphalt:0x202b32, concrete:0x596268, steel:0x293e48, white:0xc2cbc6, amber:0xd8a452, cyan:0x42b8c7 }).map(([key,hex])=>[key,new THREE.Color(hex).toArray()]));
  const batches = new Map(), chunks = new Map(), supports = [], signs = [];
  const v = (p, lateral, height = 0) => [p.x - p.tz * lateral, p.y + height, p.z + p.tx * lateral];
  function batch(material, x, z) {
    const group = material === 'asphalt' ? 'asphalt' : ['concrete','steel'].includes(material) ? 'structure' : 'markings';
    const sector = `${Math.floor(x / 144)},${Math.floor(z / 144)}`, key = `${sector}:${group}`;
    if (!batches.has(key)) batches.set(key, { sector, material:group, positions: [], colors: [] });
    return batches.get(key);
  }
  function quad(material, a, b, c, d) {
    const out = batch(material, (a[0] + c[0]) / 2, (a[2] + c[2]) / 2);
    out.positions.push(...a, ...d, ...b, ...b, ...d, ...c);
    for(let i=0;i<6;i++)out.colors.push(...palette[material]);
  }
  function strip(material, a, b, left, right, height) { quad(material, v(a, left, height), v(b, left, height), v(b, right, height), v(a, right, height)); }
  function beam(material, a, b, left, right, low, high) {
    strip(material, a, b, left, right, high);
    quad(material, v(a, left, low), v(b, left, low), v(b, left, high), v(a, left, high));
    quad(material, v(a, right, high), v(b, right, high), v(b, right, low), v(a, right, low));
    quad(material, v(a, right, low), v(b, right, low), v(b, left, low), v(a, left, low));
  }
  function box(material, p, width, height, depth, yaw = 0) {
    const tx = Math.cos(yaw), tz = -Math.sin(yaw);
    const a = { x: p.x - tx * width / 2, y: p.y - height / 2, z: p.z - tz * width / 2, tx, tz };
    const b = { ...a, x: p.x + tx * width / 2, z: p.z + tz * width / 2 };
    beam(material, a, b, -depth / 2, depth / 2, 0, height);
    quad(material, v(a, -depth / 2), v(a, -depth / 2, height), v(a, depth / 2, height), v(a, depth / 2));
    quad(material, v(b, depth / 2), v(b, depth / 2, height), v(b, -depth / 2, height), v(b, -depth / 2));
  }
  function opening(p, lateral, road) {
    const [x, y, z] = v(p, lateral);
    return network.surfaces.covered(x, y, z, road.id);
  }
  for (const road of network.roads) {
    const count = Math.ceil(road.path.length / 4), half = road.width / 2;
    const accent = road.kind === 'ramp' ? 'amber' : road.id === 'spine' ? 'amber' : 'cyan';
    for (let i = 0; i < count; i++) {
      const s0 = road.path.length * i / count, s1 = road.path.length * (i + 1) / count;
      const a = sampleHighway(road.path, s0), b = sampleHighway(road.path, s1), mid = sampleHighway(road.path, (s0 + s1) / 2);
      strip('asphalt', a, b, -half, half, 0);
      beam('concrete', a, b, -half, half, -1.45, -.06);
      // Box girders and recessed shoulders give the viaduct a structural section.
      beam('steel', a, b, -half * .64, half * .64, -2.25, -1.46);
      for (const side of [-1, 1]) {
        const rail = side * (half - .2), edge = side * (half - .85);
        if (!opening(mid, rail, road)) {
          strip('concrete', a, b, side * (half - .7), side * (half - .4), .012);
          beam('concrete', a, b, rail - .18, rail + .18, 0, 1.1);
          if (i % 6 === 0) strip(accent, a, b, rail - .19, rail + .19, 1.11);
          if (road.id === 'ring' && mid.x < -300 && mid.z < -200) {
            beam('steel', a, b, rail - .14, rail + .14, 1.1, 2.1);
          }
        }
        if (!opening(mid, edge, road)) strip('white', a, b, edge - .07, edge + .07, .026);
        else if (i % 3 === 0) strip('white', a, b, edge - .07, edge + .07, .026);
      }
      if (road.kind !== 'ramp') {
        beam('concrete', a, b, -.4, .4, 0, .8);
        for (const side of [-1, 1]) {
          strip('amber', a, b, side * .52 - .065, side * .52 + .065, .026);
          if (road.id === 'ring' && i % 3 === 0) strip('white', a, b, side * 4.5 - .07, side * 4.5 + .07, .028);
        }
      }
      // Expansion joints across the deck, below the paint to avoid z-fighting.
      if (i % 9 === 0) {
        const end = sampleHighway(road.path, Math.min(road.path.length, s0 + .16));
        strip('steel', a, end, -half + .55, half - .55, .014);
      }
    }
    // Direction arrows are actual lane markings, with a single vertex batch.
    const offsets = road.id === 'ring' ? [-6.3, -2.7, 2.7, 6.3] : road.kind === 'ramp' ? [0] : [-2.4, 2.4];
    for (let s = 45; s < road.path.length - 30; s += 112) for (const lateral of offsets) {
      const direction = road.kind === 'ramp' || lateral > 0 ? 1 : -1;
      const a = sampleHighway(road.path, s - direction * 2), b = sampleHighway(road.path, s + direction * 1);
      strip('white', a, b, lateral - .13, lateral + .13, .033);
      const tip = v(sampleHighway(road.path, s + direction * 3), lateral, .033);
      const left = v(b, lateral - .8, .033), right = v(b, lateral + .8, .033);
      const out = batch('white', a.x, a.z); out.positions.push(...(direction > 0 ? [right, tip, left] : [left, tip, right]).flat());
      for(let i=0;i<3;i++)out.colors.push(...palette.white);
    }
    // Portals straddle surface lanes. Do not plant a column inside a tower,
    // a cross street, the metro corridor, or another elevated carriageway.
    for (let s = 24; s < road.path.length - 16; s += 58) {
      const p = sampleHighway(road.path, s), yaw = Math.atan2(-p.tz, p.tx);
      const portal = road.id !== 'ring', spread = portal ? half + 2.6 : 0;
      const clearColumn = c => {
        if (roadAxes.some(axis => Math.abs(c.x - axis) < 8.5 || Math.abs(c.z - axis) < 8.5)) return false;
        if ((Math.abs(c.x) > 453 && Math.abs(c.x) < 475) || (Math.abs(c.z) > 453 && Math.abs(c.z) < 475)) return false;
        if (collisionBoxes.some(b => b.enabled !== false && b.minY < p.y && b.maxY > 0 && c.x + 2.3 > b.minX && c.x - 2.3 < b.maxX && c.z + 2.3 > b.minZ && c.z - 2.3 < b.maxZ)) return false;
        if (buildingEntries.some(entry=>Math.hypot(entry.frontX-c.x,entry.frontZ-c.z)<6)) return false;
        if (network.surfaces.query(c.x, c.z, 1.2).some(hit => hit.road.id !== road.id && hit.y < p.y - 3)) return false;
        return true;
      };
      const clearCap = columns => {
        const left=Math.min(-half,...columns.map(c=>c.lateral-1)),right=Math.max(half,...columns.map(c=>c.lateral+1));
        for(let lateral=left;lateral<=right;lateral+=1.5) {
          const x=p.x-p.tz*lateral,z=p.z+p.tx*lateral;
          if(collisionBoxes.some(b=>!b.highwayPier&&b.enabled!==false&&b.minY<p.y-2.2&&b.maxY>p.y-3.4&&x+1.3>b.minX&&x-1.3<b.maxX&&z+1.3>b.minZ&&z-1.3<b.maxZ))return false;
          if(network.surfaces.query(x,z,1.3).some(hit=>hit.road.id!==road.id&&hit.y+4.7>p.y-3.4&&hit.y-2.25<p.y-2.2))return false;
        }
        return true;
      };
      const options = portal ? [[-spread,spread],[-14,14],[-20,20],[0],[-12],[12],[-20],[20],[-28],[28]] : [[0]];
      const columns = options.map(offsets=>offsets.map(lateral=>({x:p.x-p.tz*lateral,z:p.z+p.tx*lateral,lateral}))).find(candidate=>candidate.every(clearColumn)&&clearCap(candidate));
      if (!columns) continue;
      for (const c of columns) {
        box('concrete', { x: c.x, y: (p.y - 2.8) / 2, z: c.z }, 1.8, p.y - 2.8, 1.8, yaw);
        box('concrete', { x: c.x, y: .45, z: c.z }, 3.2, .9, 3.2, yaw);
        collisionBoxes.push({ minX: c.x - 1.3, maxX: c.x + 1.3, minZ: c.z - 1.3, maxZ: c.z + 1.3, minY: 0, maxY: p.y - 2.7, walkableTop: false, highwayPier: true });
        collisionBoxes.push({ minX: c.x - 2.3, maxX: c.x + 2.3, minZ: c.z - 2.3, maxZ: c.z + 2.3, minY: 0, maxY: .9, walkableTop: true, roofY: .9, highwayPier: true });
      }
      const capLeft = Math.min(-half+.5,...columns.map(c=>c.lateral-1)), capRight = Math.max(half-.5,...columns.map(c=>c.lateral+1));
      const capMiddle=(capLeft+capRight)/2;
      box('steel', { x: p.x-p.tz*capMiddle, y: p.y - 2.8, z: p.z+p.tx*capMiddle }, 2.4, 1.2, capRight-capLeft, yaw);
      supports.push({ road: road.id, x: p.x, y: p.y, z: p.z, columns: columns.length });
    }
  }
  // One immutable sign atlas for the entire network; no per-sign canvas updates.
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 1024;
  const ctx = canvas.getContext('2d'), signSpecs = [
    ['ring-cw', 'west-in', 'E2  NEON MILE', 'WEST INTERCHANGE', 'EXIT 01  /  50'],
    ['ring-cw', 'north-in', 'N3  SOUTH STACKS', 'FEDERAL INTERCHANGE', 'EXIT 02  /  50'],
    ['ring-ccw', 'east-in', 'E2  NEON MILE', 'EAST INTERCHANGE', 'EXIT 03  /  50'],
    ['ring-ccw', 'south-in', 'N3  FEDERAL', 'LOWER GRID INTERCHANGE', 'EXIT 04  /  50'],
    ['east', 'east-out', 'R1  DISTRICT ORBITAL', 'EASTERN STACKS', 'MERGE  /  50'],
    ['west', 'west-out', 'R1  KABUKI', 'WESTERN DISTRICTS', 'MERGE  /  50'],
    ['north', 'north-out', 'R1  KABUKI', 'NORTHERN DISTRICTS', 'MERGE  /  50'],
    ['south', 'south-out', 'R1  LOWER GRID', 'SOUTHERN DISTRICTS', 'MERGE  /  50'],
  ];
  ctx.fillStyle = '#092b30'; ctx.fillRect(0, 0, 1024, 1024);
  signSpecs.forEach((spec, i) => {
    const y = i * 128;
    ctx.strokeStyle = '#9dd3cc'; ctx.lineWidth = 3; ctx.strokeRect(6, y + 6, 1012, 116);
    ctx.fillStyle = '#e3f3eb'; ctx.font = 'bold 34px sans-serif'; ctx.fillText(spec[2], 30, y + 47);
    ctx.fillStyle = '#91c6c2'; ctx.font = '19px sans-serif'; ctx.fillText(spec[3], 32, y + 78);
    ctx.fillStyle = '#efbc64'; ctx.font = 'bold 21px sans-serif'; ctx.fillText(spec[4], 32, y + 107);
    ctx.font = 'bold 62px sans-serif'; ctx.fillText(i < 4 ? '↗' : '↓', 888, y + 86);
  });
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const signMat = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, side: THREE.DoubleSide });
  signSpecs.forEach(([laneId, rampId], index) => {
    const ramp = network.byId.get(rampId), lane = network.lanes.find(l => l.id === laneId);
    const incoming = network.edges.find(e => e.to === ramp.from && e.kind !== 'ramp');
    if (!incoming) return;
    const p = sampleHighway(incoming.path, Math.max(4, incoming.path.length - 65));
    const yaw = Math.atan2(-p.tz, p.tx), width = lane.road.id === 'ring' ? 8.3 : 5.5;
    const geom = new THREE.PlaneGeometry(width, 2.35), uv = geom.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (index + 1 - uv.getY(i)) / 8);
    const panel = new THREE.Mesh(geom, signMat); panel.position.set(p.x, p.y + 7.1, p.z); panel.rotation.y = yaw - Math.PI / 2;
    root.add(panel); signs.push({ road: rampId, x: p.x, y: p.y + 7.1, z: p.z, label: signSpecs[index][2] });
    // A cantilever over the approach lane, with the pole on its shoulder.
    const side = width / 2 + .7;
    box('steel', { x: p.x - p.tz * side, y: p.y + 4.1, z: p.z + p.tx * side }, .26, 8.2, .26, yaw);
    box('steel', { x: p.x, y: p.y + 8.2, z: p.z }, .28, .3, width + 1.8, yaw);
  });
  for (const data of batches.values()) {
    if (!chunks.has(data.sector)) {
      const group = new THREE.Group(); group.name = `highway-sector-${data.sector}`;
      root.add(group); chunks.set(data.sector, group);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3)); geometry.computeVertexNormals(); geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, materials[data.material]); mesh.matrixAutoUpdate = false; chunks.get(data.sector).add(mesh);
  }
  const simulation = createHighwayTraffic(network, 64), cars = [];
  const bodyGeometry = new THREE.BoxGeometry(4.7, .85, 1.95), cabinGeometry = new THREE.BoxGeometry(2.5, .75, 1.7);
  const lampGeometry = new THREE.BoxGeometry(.08, .18, 1.45), wheelGeometry = new THREE.CylinderGeometry(.36, .36, .24, 8);
  const paint = [0x28404b, 0x5a394c, 0x394d43, 0x65594b].map(color => new THREE.MeshStandardMaterial({ color, roughness: .47, metalness: .5 }));
  const glass = new THREE.MeshStandardMaterial({ color: 0x0c202b, roughness: .28, metalness: .7 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x13191e, roughness: .95 });
  const dimBrake = new THREE.MeshBasicMaterial({ color: 0x641c20 }), brightBrake = new THREE.MeshBasicMaterial({ color: 0xff5143, toneMapped: false });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xc3e3de, toneMapped: false });
  for (const motion of simulation.cars) {
    const group = new THREE.Group(); group.name = `expressway-vehicle-${motion.id}`;
    group.userData.hookableVehicle = true; group.userData.airHighwayVehicle = true; group.userData.vehicleLabel = 'EXPRESSWAY TRAFFIC';
    group.rotation.order = 'YZX';
    const body = new THREE.Mesh(bodyGeometry, paint[motion.id % paint.length]); body.position.y = .83; body.scale.x = motion.length / 4.7; group.add(body);
    const cabin = new THREE.Mesh(cabinGeometry, glass); cabin.position.set(-.3, 1.55, 0); cabin.scale.x = motion.length > 5 ? 1.6 : 1; group.add(cabin);
    const headlights = new THREE.Mesh(lampGeometry, lamp); headlights.position.set(motion.length / 2 + .01, .85, 0); group.add(headlights);
    const brakes = new THREE.Mesh(lampGeometry, dimBrake); brakes.position.set(-motion.length / 2 - .01, .85, 0); group.add(brakes);
    const wheels = new THREE.InstancedMesh(wheelGeometry, tire, 4), dummy = new THREE.Object3D();
    let i = 0;
    for (const x of [-motion.length * .31, motion.length * .31]) for (const z of [-.96, .96]) {
      dummy.position.set(x, .36, z); dummy.rotation.x = Math.PI / 2; dummy.updateMatrix(); wheels.setMatrixAt(i++, dummy.matrix);
    }
    group.add(wheels); world.add(group);
    const p = motion.position;
    group.position.set(p.x, p.y + .025, p.z); group.rotation.set(0, Math.atan2(-p.tz, p.tx), Math.atan(p.grade), 'YZX');
    cars.push({ group, motion, brakes, health: 100, maxHealth: 100, destroyed: false, speed: motion.speed });
  }
  function update(dt, player, radius, visible = true) {
    for (const car of cars) car.motion.destroyed = car.destroyed;
    simulation.step(dt);
    for (const car of cars) {
      const p = car.motion.position; car.speed = car.motion.speed;
      car.group.position.set(p.x, p.y + .025, p.z);
      car.group.rotation.set(0, Math.atan2(-p.tz, p.tx), Math.atan(p.grade), 'YZX');
      car.group.visible = visible && !car.destroyed && Math.hypot(p.x - player.x, p.z - player.z) < radius;
      car.brakes.material = car.motion.braking || car.motion.yielding ? brightBrake : dimBrake;
    }
  }
  const mapPaths = network.roads.map(road => {
    const count = Math.ceil(road.path.length / 16);
    return { id: road.id, ramp: road.kind === 'ramp', points: Array.from({ length: count + 1 }, (_, i) => sampleHighway(road.path, road.path.length * i / count)) };
  });
  return {
    root, cars, update, mapPaths, supports, signs,
    grappleCandidates(player, range) { return [...chunks].filter(([key]) => { const [x, z] = key.split(',').map(Number); return Math.hypot((x + .5) * 144 - player.x, (z + .5) * 144 - player.z) < range + 103; }).map(([, group]) => group); },
    diagnostics() { return { roads: network.roads.length, ramps: network.roads.filter(r => r.kind === 'ramp').length, lanes: network.lanes.length, edges: network.edges.length, supports: supports.length, signs: signs.length, staticBatches: batches.size, traffic: cars.length, ...simulation.stats, cars: cars.map(c => ({ id: c.motion.id, edge: c.motion.edge, s: c.motion.s, speed: c.motion.speed, braking: c.motion.braking, yielding: c.motion.yielding, transitions: c.motion.transitions, ...c.motion.position })) }; },
  };
}
