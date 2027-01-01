// Distances are metres and speeds are metres/second. The same surveyed paths
// drive the road meshes, map, traffic and capsule collision surfaces.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const smooth = t => t * t * (3 - 2 * t);

export function highwayPath(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i - 1], points[i]));
  return { points, lengths, length: lengths.at(-1) };
}
export function sampleHighway(path, s) {
  s = clamp(s, 0, path.length);
  let low = 0, high = path.points.length - 1;
  while (low + 1 < high) { const mid = (low + high) >> 1; if (path.lengths[mid] <= s) low = mid; else high = mid; }
  const a = path.points[low], b = path.points[high];
  const span = path.lengths[high] - path.lengths[low], t = span ? (s - path.lengths[low]) / span : 0;
  const flat = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t), tx: (b.x - a.x) / flat, tz: (b.z - a.z) / flat, grade: (b.y - a.y) / flat };
}
function straight(a, b) {
  const count = Math.ceil(distance(a, b) / 2);
  return Array.from({ length: count + 1 }, (_, i) => ({ x: mix(a.x, b.x, i / count), y: mix(a.y, b.y, i / count), z: mix(a.z, b.z, i / count) }));
}
function bend(a, b, ta, tb, reach = .56) {
  const horizontal = Math.hypot(b.x - a.x, b.z - a.z);
  const handle = horizontal * reach, count = Math.ceil(horizontal / 1.3);
  const p = { x: a.x + ta[0] * handle, z: a.z + ta[1] * handle };
  const q = { x: b.x - tb[0] * handle, z: b.z - tb[1] * handle };
  const result = Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count, u = 1 - t;
    return { x: u ** 3 * a.x + 3 * u * u * t * p.x + 3 * u * t * t * q.x + t ** 3 * b.x, y: 0, z: u ** 3 * a.z + 3 * u * u * t * p.z + 3 * u * t * t * q.z + t ** 3 * b.z };
  });
  // Vertical easing is in travelled distance, independent of Bézier handles.
  const flatPath = highwayPath(result);
  result.forEach((point, i) => { point.y = mix(a.y, b.y, smooth(flatPath.lengths[i] / flatPath.length)); });
  return result;
}
function ring() {
  const points = [], extent = 486, r = 72, c = extent - r;
  const append = list => points.push(...(points.length ? list.slice(1) : list));
  append(straight({ x: -c, y: 64, z: -extent }, { x: c, y: 64, z: -extent }));
  for (let side = 0; side < 4; side++) {
    const cx = side < 2 ? c : -c, cz = side === 0 || side === 3 ? -c : c;
    const angle = -Math.PI / 2 + side * Math.PI / 2;
    append(Array.from({ length: 61 }, (_, i) => ({ x: cx + r * Math.cos(angle + i * Math.PI / 120), y: 64, z: cz + r * Math.sin(angle + i * Math.PI / 120) })));
    if (side === 0) append(straight(points.at(-1), { x: extent, y: 64, z: c }));
    if (side === 1) append(straight(points.at(-1), { x: -c, y: 64, z: extent }));
    if (side === 2) append(straight(points.at(-1), { x: -extent, y: 64, z: -c }));
  }
  return highwayPath(points);
}
function offset(path, lateral, reverse = false) {
  const points = path.points.map((p, i) => {
    const before = path.points[Math.max(0, i - 1)], after = path.points[Math.min(path.points.length - 1, i + 1)];
    const length = Math.hypot(after.x - before.x, after.z - before.z) || 1;
    return { x: p.x - (after.z - before.z) / length * lateral, y: p.y, z: p.z + (after.x - before.x) / length * lateral };
  });
  // The ring's duplicate first/last point must have exactly the same normal.
  if (distance(path.points[0], path.points.at(-1)) < .001) points[points.length - 1] = { ...points[0] };
  return highwayPath(reverse ? points.reverse() : points);
}
function locate(path, point) {
  let best = Infinity, s = 0;
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1], b = path.points[i];
    const dx = b.x - a.x, dz = b.z - a.z, squared = dx * dx + dz * dz;
    const t = clamp(((point.x - a.x) * dx + (point.z - a.z) * dz) / (squared || 1), 0, 1);
    const d = Math.hypot(point.x - mix(a.x, b.x, t), point.z - mix(a.z, b.z, t));
    if (d < best) { best = d; s = mix(path.lengths[i - 1], path.lengths[i], t); }
  }
  return s;
}
function slice(path, from, to) {
  const points = [sampleHighway(path, from)];
  for (let i = 0; i < path.points.length; i++) if (path.lengths[i] > from && path.lengths[i] < to) points.push(path.points[i]);
  points.push(sampleHighway(path, to));
  return highwayPath(points);
}

export function createHighwayNetwork() {
  const roads = [], edges = [], nodes = new Map();
  const addRoad = (id, label, path, width, kind) => { const road = { id, label, path, width, kind }; roads.push(road); return road; };
  const orbital = addRoad('ring', 'R1 / DISTRICT ORBITAL', ring(), 22.4, 'motorway');
  const cross = addRoad('crosstown', 'E2 / NEON MILE EXPRESS', highwayPath(straight({ x: -300, y: 70, z: -66 }, { x: 300, y: 70, z: -66 })), 13.2, 'expressway');
  const spine = addRoad('spine', 'N3 / FEDERAL SPINE', highwayPath(straight({ x: 198, y: 82, z: -246 }, { x: 198, y: 82, z: 246 })), 13.2, 'expressway');
  const lanes = [
    { id: 'ring-cw', road: orbital, path: offset(orbital.path, 6.3) },
    { id: 'ring-ccw', road: orbital, path: offset(orbital.path, -6.3, true) },
    { id: 'ring-cw-fast', road: orbital, path: offset(orbital.path, 2.7) },
    { id: 'ring-ccw-fast', road: orbital, path: offset(orbital.path, -2.7, true) },
    { id: 'east', road: cross, path: offset(cross.path, 2.4) },
    { id: 'west', road: cross, path: offset(cross.path, -2.4, true) },
    { id: 'south', road: spine, path: offset(spine.path, 2.4) },
    { id: 'north', road: spine, path: offset(spine.path, -2.4, true) },
  ];
  const laneById = Object.fromEntries(lanes.map(l => [l.id, l]));
  const at = (lane, point) => sampleHighway(laneById[lane].path, locate(laneById[lane].path, point));
  const start = lane => sampleHighway(laneById[lane].path, 0);
  const end = lane => sampleHighway(laneById[lane].path, laneById[lane].path.length);
  const rampDefs = [
    ['west-in', 'KABUKI / NEON MILE', 'ring-cw', 'east', at('ring-cw', { x: -480, z: 114 }), start('east'), null],
    ['east-out', 'NEON MILE / ORBITAL', 'east', 'ring-cw', end('east'), at('ring-cw', { x: 480, z: 114 }), null],
    ['east-in', 'FEDERAL / NEON MILE', 'ring-ccw', 'west', at('ring-ccw', { x: 492, z: 396 }), start('west'), { x: 510, y: 78, z: 114, tx: 0, tz: -1 }],
    ['west-out', 'NEON MILE / KABUKI', 'west', 'ring-ccw', end('west'), at('ring-ccw', { x: -492, z: 396 }), { x: -510, y: 78, z: 114, tx: 0, tz: 1 }],
    ['north-in', 'FEDERAL / SOUTH STACKS', 'ring-cw', 'south', at('ring-cw', { x: -114, z: -480 }), start('south'), null],
    ['south-out', 'LOWER GRID / ORBITAL', 'south', 'ring-cw', end('south'), at('ring-cw', { x: -114, z: 480 }), null],
    ['south-in', 'LOWER GRID / FEDERAL', 'ring-ccw', 'north', at('ring-ccw', { x: -396, z: 492 }), start('north'), { x: -114, y: 78, z: 510, tx: 1, tz: 0 }],
    ['north-out', 'FEDERAL / KABUKI', 'north', 'ring-ccw', end('north'), at('ring-ccw', { x: -396, z: -492 }), { x: -114, y: 78, z: -510, tx: -1, tz: 0 }],
  ];
  for (const lane of lanes) lane.cuts = [{ s: 0, id: `${lane.id}:0` }];
  function junction(laneId, point) {
    const lane = laneById[laneId], s = locate(lane.path, point);
    const found = lane.cuts.find(c => Math.abs(c.s - s) < .05);
    if (found) return found.id;
    const id = `${laneId}:${lane.cuts.length}`;
    lane.cuts.push({ s, id }); return id;
  }
  function edge(id, from, to, path, kind, roadId, limit = 25) {
    const value = { id, from, to, path, kind, roadId, limit, next: [] };
    edges.push(value);
    if (!nodes.has(from)) nodes.set(from, { id: from, position: sampleHighway(path, 0), outgoing: [], incoming: [] });
    if (!nodes.has(to)) nodes.set(to, { id: to, position: sampleHighway(path, path.length), outgoing: [], incoming: [] });
    nodes.get(from).outgoing.push(id); nodes.get(to).incoming.push(id);
    return value;
  }
  const primarySurfaces = createHighwaySurfaces(roads);
  for (const [id, label, fromLane, toLane, a, b, via] of rampDefs) {
    let points;
    if (via) {
      // First gain/lose height beside the motorway; the flat acceleration
      // lane only converges after the flyover has returned to deck level.
      const entry = id.endsWith('-in'), horizontal = id.startsWith('east') || id.startsWith('west');
      const sign = horizontal ? Math.sign(via.x) : Math.sign(via.z);
      const high = horizontal ? {x:sign*510,y:78,z:30} : {x:-30,y:78,z:sign*510};
      const low = horizontal ? {x:sign*510,y:64,z:300} : {x:-300,y:64,z:sign*510};
      const tangent = horizontal ? [0,entry?-1:1] : [entry?1:-1,0];
      const chain = entry ? [a,low,high,b] : [a,high,low,b];
      points=[];
      for(let i=0;i<chain.length-1;i++) {
        const part=bend(chain[i],chain[i+1],i===0?[a.tx,a.tz]:tangent,i===chain.length-2?[b.tx,b.tz]:tangent,.4);
        points.push(...(i?part.slice(1):part));
      }
    } else {
      points=bend(a,b,[a.tx,a.tz],[b.tx,b.tz],.35);
      const flat=highwayPath(points), fromRoad=laneById[fromLane].road.id, toRoad=laneById[toLane].road.id;
      let first=0,last=points.length-1;
      const overlap=(p,roadId)=>primarySurfaces.query(p.x,p.z,4).some(hit=>hit.road.id===roadId);
      while(first<last && overlap(points[first],fromRoad))first++;
      while(last>first && overlap(points[last],toRoad))last--;
      const begin=flat.lengths[first],span=flat.lengths[last]-begin;
      points.forEach((p,i)=>{p.y=mix(a.y,b.y,smooth(clamp((flat.lengths[i]-begin)/span,0,1)));});
    }
    const road = addRoad(id, label, highwayPath(points), 6.6, 'ramp');
    edge(id, junction(fromLane, a), junction(toLane, b), road.path, 'ramp', id, 13.9);
  }
  for (const lane of lanes) {
    const closed = lane.road === orbital;
    if (!closed) junction(lane.id, sampleHighway(lane.path, lane.path.length));
    lane.cuts.sort((a, b) => a.s - b.s);
    for (let i = 0; i < lane.cuts.length; i++) {
      const a = lane.cuts[i], b = lane.cuts[i + 1];
      if (!b && !closed) break;
      const to = b || lane.cuts[0];
      edge(`${lane.id}-${i}`, a.id, to.id, slice(lane.path, a.s, b ? b.s : lane.path.length), lane.road.kind, lane.road.id, closed ? 25 : 22.2);
    }
  }
  const byId = new Map(edges.map(e => [e.id, e]));
  for (const e of edges) e.next = [...nodes.get(e.to).outgoing];
  const network = { roads, edges, nodes, byId, lanes };
  network.surfaces = createHighwaySurfaces(roads);
  return network;
}

// A spatial hash keeps surface/collision queries local instead of scanning
// kilometres of deck during every swept character movement step.
export function createHighwaySurfaces(roads) {
  const cells = new Map(), segments = [], size = 24;
  for (const road of roads) {
    for (let i = 1; i < road.path.points.length; i++) {
      const a = road.path.points[i - 1], b = road.path.points[i], dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
      if (length < .001) continue;
      const s = { a, b, dx, dz, length, road, index: segments.length };
      segments.push(s);
      const r = road.width / 2 + 8;
      for (let x = Math.floor((Math.min(a.x, b.x) - r) / size); x <= Math.floor((Math.max(a.x, b.x) + r) / size); x++) {
        for (let z = Math.floor((Math.min(a.z, b.z) - r) / size); z <= Math.floor((Math.max(a.z, b.z) + r) / size); z++) {
          const key = `${x},${z}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(s);
        }
      }
    }
  }
  function query(x, z, radius = 0) {
    const result = [];
    for (const s of cells.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) || []) {
      const along = ((x - s.a.x) * s.dx + (z - s.a.z) * s.dz) / s.length;
      if (along < -radius - .04 || along > s.length + radius + .04) continue;
      const lateral = ((z - s.a.z) * s.dx - (x - s.a.x) * s.dz) / s.length;
      if (Math.abs(lateral) > s.road.width / 2 + radius) continue;
      result.push({ y: mix(s.a.y, s.b.y, clamp(along / s.length, 0, 1)), lateral, segment: s, road: s.road });
    }
    return result;
  }
  const covered = (x, y, z, roadId, margin = 0) => query(x, z).some(hit => hit.road.id !== roadId && Math.abs(hit.y - y) < .6 && Math.abs(hit.lateral) < hit.road.width / 2 - margin);
  const surface = (x, z, feet, tolerance = .2) => query(x, z).filter(h => Math.abs(h.y - feet) <= tolerance).sort((a, b) => b.y - a.y)[0] || null;
  const landing = (x, z, oldFeet, feet) => query(x, z).filter(h => oldFeet >= h.y - .08 && feet <= h.y + .08).sort((a, b) => b.y - a.y)[0] || null;
  // Rails share their opening mask with rendering. In particular, a merge
  // cannot have a hidden collision wall across its acceleration lane.
  function collides(x, z, feet, radius, bodyHeight = 1.72) {
    for (const hit of query(x, z, radius)) {
      if (feet + bodyHeight > hit.y - 2.25 && feet < hit.y - .08) return true;
      if (feet >= hit.y + 1.2 || feet + bodyHeight <= hit.y) continue;
      const s = hit.segment, half = hit.road.width / 2 - .2;
      if (Math.abs(Math.abs(hit.lateral) - half) < radius + .2) {
        const sign = Math.sign(hit.lateral), shift = sign * half - hit.lateral;
        const rx = x - s.dz / s.length * shift, rz = z + s.dx / s.length * shift;
        if (!covered(rx, hit.y, rz, hit.road.id)) return true;
      }
      if (hit.road.kind !== 'ramp' && Math.abs(hit.lateral) < radius + .45 && feet < hit.y + .85) return true;
    }
    return false;
  }
  return { query, covered, surface, landing, collides, segments };
}

export function highwayBuildingHeight(network, x, z, width, depth, height) {
  // Reserve the motorway's right of way before the district kits are placed.
  // Low podiums can remain beneath ramps; towers cannot pierce their decks.
  let cap = height;
  for (let dx = -width / 2 - 3; dx <= width / 2 + 5; dx += 4) {
    for (let dz = -depth / 2 - 3; dz <= depth / 2 + 5; dz += 4) {
      for (const hit of network.surfaces.query(x + dx, z + dz, 2)) cap = Math.min(cap, hit.y - 12);
    }
  }
  return Math.max(12, cap);
}

export function highwaySpeedLimit(edge, s) {
  const a = sampleHighway(edge.path, Math.max(0, s - 7)), b = sampleHighway(edge.path, Math.min(edge.path.length, s + 19));
  const angle = Math.acos(clamp(a.tx * b.tx + a.tz * b.tz, -1, 1));
  const radius = angle > .002 ? 26 / angle : Infinity;
  return Math.min(edge.limit, Math.sqrt(2.6 * radius));
}

export function createHighwayTraffic(network, count = 64) {
  let seed = 0x4e495445;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const cars = [], stats = { transitions: 0, rampEntries: 0, mergeYields: 0, maxStep: 0 };
  const choose = edge => {
    const choices = edge.next.map(id => network.byId.get(id));
    const ramp = choices.find(e => e.kind === 'ramp');
    return (ramp && random() < .42 ? ramp : choices.find(e => e.kind !== 'ramp') || choices[0]).id;
  };
  // Even spacing is measured over each physical lane, not over edge IDs, so a
  // newly subdivided interchange cannot spawn two cars on top of one another.
  const starts = network.edges.filter(e => e.kind !== 'ramp');
  const total = starts.reduce((n, e) => n + e.path.length, 0);
  for (let i = 0; i < count; i++) {
    let s = (i + .35) / count * total, edge = starts[0];
    for (const candidate of starts) { edge = candidate; if (s < edge.path.length) break; s -= edge.path.length; }
    const car = { id: i, edge: edge.id, s, next: choose(edge), speed: 0, cruise: .84 + random() * .16, length: i % 9 === 0 ? 6.8 : 4.7, destroyed: false, braking: false, yielding: false, transitions: 0, position: sampleHighway(edge.path, s) };
    car.speed = highwaySpeedLimit(edge, s) * car.cruise; cars.push(car);
  }
  function step(dt) {
    // Substeps bound acceleration and merge admission even when a distant-city
    // update is throttled by the quality budget.
    const steps = Math.max(1, Math.ceil(dt / .05)), h = dt / steps;
    for (let tick = 0; tick < steps; tick++) {
      const active = cars.filter(c => !c.destroyed);
      const bins = new Map();
      for (const car of active) { if (!bins.has(car.edge)) bins.set(car.edge, []); bins.get(car.edge).push(car); }
      for (const list of bins.values()) list.sort((a, b) => a.s - b.s);
      const updates = [];
      for (const car of active) {
        const edge = network.byId.get(car.edge), next = network.byId.get(car.next), remaining = edge.path.length - car.s;
        let gap = Infinity, leaderSpeed = 0;
        const leaders = [...(bins.get(car.edge) || []).filter(c => c.s > car.s), ...(bins.get(car.next) || []).filter(c => car.next !== car.edge || c.s < car.s)];
        for (const other of leaders) {
          if (other === car) continue;
          const d = (other.edge === car.edge && other.s > car.s ? other.s - car.s : remaining + other.s) - (car.length + other.length) / 2;
          if (d < gap) { gap = d; leaderSpeed = other.speed; }
        }
        // Shared pavement at forks/merges also needs headway before the cars
        // have entered the same graph edge. Grade-separated decks are ignored.
        for (const other of active) {
          if (other === car || other.edge === car.edge || Math.abs(other.position.y - car.position.y) > 2.5) continue;
          const otherEdge = network.byId.get(other.edge);
          if (otherEdge.to === edge.to && otherEdge.path.length - other.s >= remaining) continue;
          const dx = other.position.x - car.position.x, dz = other.position.z - car.position.z;
          const along = dx * car.position.tx + dz * car.position.tz;
          const side = Math.abs(dz * car.position.tx - dx * car.position.tz);
          if (along > 0 && along < 60 && side < 2.3 && car.position.tx * other.position.tx + car.position.tz * other.position.tz > .65) {
            const d = along - (car.length + other.length) / 2;
            if (d < gap) { gap = d; leaderSpeed = other.speed; }
          }
        }
        car.yielding = false;
        if (edge.kind === 'ramp' && next.kind !== 'ramp' && remaining < 150) {
          // Reserve a gap BEFORE the lanes converge. A car already committed
          // to the acceleration lane must finish its merge, not stop across
          // the mainline and create a circular yielding deadlock.
          const mergeStart = 75;
          if (remaining <= mergeStart) car.mergeCommitted = true;
          const incoming = network.nodes.get(edge.to).incoming.filter(id => id !== edge.id);
          const ownArrival = (remaining - mergeStart) / Math.max(4, car.speed);
          for (const id of incoming) {
            const incomingEdge = network.byId.get(id);
            const conflict = (bins.get(id) || []).some(other => {
              const arrival = (incomingEdge.path.length - other.s - mergeStart) / Math.max(4, other.speed);
              return arrival > ownArrival - 2.2 && arrival < ownArrival + 3.5;
            });
            if (!car.mergeCommitted && conflict) {
              gap = Math.min(gap, remaining - mergeStart); leaderSpeed = 0; car.yielding = true; break;
            }
          }
        }
        let target = highwaySpeedLimit(edge, car.s) * car.cruise;
        if (remaining < 65) target = Math.min(target, Math.sqrt((highwaySpeedLimit(next, 0) * car.cruise) ** 2 + 2 * 2.4 * Math.max(0, remaining - 8)));
        if (Number.isFinite(gap)) target = Math.min(target, Math.max(0, (gap - 3) / 1.15), Math.sqrt(Math.max(0, leaderSpeed ** 2 + 2 * 4 * (gap - 3))));
        const speed = Math.max(0, car.speed + clamp(target - car.speed, -6 * h, 2.2 * h));
        let travel = (car.speed + speed) * .5 * h;
        // The physical gap is authoritative if a wreck appears suddenly.
        if (Number.isFinite(gap)) travel = Math.min(travel, Math.max(0, gap - 1.4));
        updates.push({ car, edge, speed, travel, braking: speed < car.speed - .02 });
      }
      const admitted = new Map();
      // Deterministic mainline priority; all decisions used the same snapshot.
      updates.sort((a, b) => Number(a.edge.kind === 'ramp') - Number(b.edge.kind === 'ramp') || a.car.id - b.car.id);
      for (const update of updates) {
        const { car, edge } = update, previous = car.position;
        car.speed = update.speed; car.braking = update.braking;
        if (car.yielding) stats.mergeYields++;
        let s = car.s + update.travel;
        if (s >= edge.path.length) {
          const next = network.byId.get(car.next);
          const first = (bins.get(next.id) || []).find(c => c !== car);
          const minimum = car.length / 2 + (first?.length || 4.7) / 2 + 3;
          if ((first && first.s < minimum) || admitted.has(next.id)) {
            s = Math.min(car.s + update.travel, edge.path.length - .01); car.speed = 0; car.braking = true; car.yielding = true;
          } else {
            s -= edge.path.length; car.edge = next.id; car.next = choose(next); car.mergeCommitted = false; car.transitions++; stats.transitions++;
            if (next.kind === 'ramp') stats.rampEntries++;
            admitted.set(next.id, car.id);
          }
        }
        car.s = s; car.position = sampleHighway(network.byId.get(car.edge).path, s);
        stats.maxStep = Math.max(stats.maxStep, distance(previous, car.position));
      }
    }
  }
  return { cars, step, stats };
}
