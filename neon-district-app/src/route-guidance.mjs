// Collision-aware, time-weighted routing. Fields are built cooperatively so a
// new objective cannot monopolize a rendering frame. Distance is path length,
// including actual transit/vertical links, rather than a line through towers.
const distance = (a, b) =>
  Math.hypot(a.x - b.x, (a.y || 0) - (b.y || 0), a.z - b.z);
class Heap {
  items = [];
  push(id, cost) {
    const a = this.items;
    let i = a.length;
    a.push([id, cost]);
    while (i) {
      const p = (i - 1) >> 1;
      if (a[p][1] <= cost) break;
      a[i] = a[p];
      i = p;
    }
    a[i] = [id, cost];
  }
  pop() {
    const a = this.items,
      first = a[0],
      last = a.pop();
    if (a.length) {
      let i = 0;
      while (i * 2 + 1 < a.length) {
        let c = i * 2 + 1;
        if (c + 1 < a.length && a[c + 1][1] < a[c][1]) c++;
        if (a[c][1] >= last[1]) break;
        a[i] = a[c];
        i = c;
      }
      a[i] = last;
    }
    return first;
  }
}
export function formatRouteDistance(metres) {
  return metres >= 1000
    ? `${(metres / 1000).toFixed(1)} km`
    : `${Math.max(0, Math.round(metres))} m`;
}
export function createRoutePlanner({
  boxes = [],
  bounds = 528,
  cell = 4,
  radius = 0.72,
  speed = 16,
  nodes = [],
  links = [],
} = {}) {
  const size = Math.floor((bounds * 2) / cell) + 1,
    count = size * size,
    blocked = new Uint8Array(count);
  const obstacles = boxes.filter((b) => b.enabled !== false);
  const point = (id) =>
    id < count
      ? {
          x: (id % size) * cell - bounds,
          y: 0,
          z: Math.floor(id / size) * cell - bounds,
        }
      : nodes[id - count];
  function clear(a, b) {
    if (Math.abs((a.y || 0) - (b.y || 0)) > 0.35) return false;
    const feet = a.y || 0;
    for (const box of obstacles) {
      if ((box.maxY ?? 4.5) <= feet + 0.3 || (box.minY ?? 0) >= feet + 1.7)
        continue;
      let lo = 0,
        hi = 1;
      for (const axis of ['X', 'Z']) {
        const key = axis.toLowerCase(),
          delta = b[key] - a[key],
          min = box[`min${axis}`] - radius,
          max = box[`max${axis}`] + radius;
        if (Math.abs(delta) < 1e-8) {
          if (a[key] < min || a[key] > max) {
            lo = 2;
            break;
          }
        } else {
          const p = (min - a[key]) / delta,
            q = (max - a[key]) / delta;
          lo = Math.max(lo, Math.min(p, q));
          hi = Math.min(hi, Math.max(p, q));
        }
      }
      if (lo <= hi) return false;
    }
    // Do not suggest walking between rooftops across empty air.
    if (feet > 2)
      for (
        let t = 0;
        t <= 1;
        t += 1 / Math.max(1, Math.ceil(distance(a, b) / 2))
      ) {
        const x = a.x + (b.x - a.x) * t,
          z = a.z + (b.z - a.z) * t;
        if (
          !obstacles.some(
            (o) =>
              o.walkableTop !== false &&
              Math.abs((o.roofY ?? o.maxY) - feet) < 0.4 &&
              x >= o.minX &&
              x <= o.maxX &&
              z >= o.minZ &&
              z <= o.maxZ
          )
        )
          return false;
      }
    return true;
  }
  // Cover whole cells, including thin fences between their centres.
  for (const b of obstacles) {
    if ((b.maxY ?? 4.5) <= 0.3 || (b.minY ?? 0) >= 1.7) continue;
    const x0 = Math.max(
        0,
        Math.ceil((b.minX - radius - cell / 2 + bounds) / cell)
      ),
      x1 = Math.min(
        size - 1,
        Math.floor((b.maxX + radius + cell / 2 + bounds) / cell)
      );
    const z0 = Math.max(
        0,
        Math.ceil((b.minZ - radius - cell / 2 + bounds) / cell)
      ),
      z1 = Math.min(
        size - 1,
        Math.floor((b.maxZ + radius + cell / 2 + bounds) / cell)
      );
    if (x0 > x1 || z0 > z1) continue;
    for (let z = z0; z <= z1; z++)
      blocked.fill(1, z * size + x0, z * size + x1 + 1);
  }
  function attachments(p) {
    const choices = [];
    if ((p.y || 0) < 2) {
      const gx = Math.round((p.x + bounds) / cell),
        gz = Math.round((p.z + bounds) / cell);
      for (let dz = -4; dz <= 4; dz++)
        for (let dx = -4; dx <= 4; dx++) {
          const x = gx + dx,
            z = gz + dz;
          if (x < 0 || z < 0 || x >= size || z >= size) continue;
          const id = z * size + x;
          if (blocked[id]) continue;
          const q = point(id);
          if (clear(p, q)) choices.push({ id, distance: distance(p, q) });
        }
    }
    nodes.forEach((q, i) => {
      if (distance(p, q) < 28 && clear(p, q))
        choices.push({ id: count + i, distance: distance(p, q) });
    });
    return choices;
  }
  const incoming = new Map();
  const edge = (from, to, data) => {
    if (!incoming.has(to)) incoming.set(to, []);
    incoming.get(to).push({ ...data, from, to });
  };
  nodes.forEach((p, i) => {
    for (const a of attachments(p)) {
      if (a.id === count + i) continue;
      const data = {
        mode: 'walk',
        distance: a.distance,
        seconds: a.distance / speed,
      };
      edge(count + i, a.id, data);
      edge(a.id, count + i, data);
    }
  });
  for (const link of links) {
    const from = count + link.from,
      to = count + link.to;
    const data = {
      ...link,
      distance: link.distance ?? distance(point(from), point(to)),
    };
    edge(from, to, data);
    if (link.bidirectional) edge(to, from, data);
  }
  function begin(goal) {
    const goals = Array.isArray(goal) ? goal : [goal],
      ends = new Map();
    const total = count + nodes.length,
      costs = new Float64Array(total).fill(Infinity),
      next = new Int32Array(total).fill(-2),
      steps = new Map(),
      heap = new Heap();
    for (const destination of goals)
      for (const a of attachments(destination)) {
        const cost = a.distance / speed + (destination.arrivalSeconds || 0);
        if (cost >= costs[a.id]) continue;
        costs[a.id] = cost;
        next[a.id] = -1;
        ends.set(a.id, destination);
        heap.push(a.id, cost);
      }
    const relax = (from, to, seconds, link) => {
      const cost = costs[to] + seconds;
      if (cost >= costs[from]) return;
      costs[from] = cost;
      next[from] = to;
      if (link) steps.set(from, link);
      else steps.delete(from);
      heap.push(from, cost);
    };
    const field = {
      goal,
      ready: false,
      reachable: false,
      expanded: 0,
      advance(budgetMs = 5) {
        const until = performance.now() + budgetMs;
        let batch = 0;
        while (heap.items.length) {
          const [id, cost] = heap.pop();
          if (cost !== costs[id]) continue;
          field.expanded++;
          if (id < count) {
            const x = id % size,
              z = Math.floor(id / size);
            for (let dz = -1; dz <= 1; dz++)
              for (let dx = -1; dx <= 1; dx++) {
                if (
                  (!dx && !dz) ||
                  x + dx < 0 ||
                  x + dx >= size ||
                  z + dz < 0 ||
                  z + dz >= size
                )
                  continue;
                const from = id + dz * size + dx;
                if (
                  blocked[from] ||
                  (dx && dz && (blocked[id + dx] || blocked[id + dz * size]))
                )
                  continue;
                relax(from, id, (cell * (dx && dz ? Math.SQRT2 : 1)) / speed);
              }
          }
          for (const e of incoming.get(id) || [])
            relax(e.from, id, e.seconds, e);
          if (++batch % 64 === 0 && performance.now() >= until) return false;
        }
        field.ready = true;
        field.reachable = field.expanded > 0;
        return true;
      },
      route(start, arrivingViaTransfer = false) {
        if (!field.ready) return null;
        let best = null;
        const starts = attachments(start);
        // A moving lift supplies its own floor at arrival. Only an exact authored
        // transfer node can seed a future arrival; ordinary walking still requires
        // continuous support and collision clearance.
        if (arrivingViaTransfer)
          nodes.forEach((p, i) => {
            if (distance(p, start) < 0.01)
              starts.push({ id: count + i, distance: 0 });
          });
        for (const a of starts) {
          const seconds = a.distance / speed + costs[a.id];
          if (Number.isFinite(seconds) && (!best || seconds < best.seconds))
            best = { ...a, seconds };
        }
        for (const destination of goals)
          if (clear(start, destination)) {
            const d = distance(start, destination),
              seconds = d / speed + (destination.arrivalSeconds || 0);
            if (!best || seconds < best.seconds)
              best = { direct: destination, distance: d, seconds };
          }
        if (!best) return null;
        if (best.direct)
          return {
            goal: best.direct,
            segments: [
              {
                from: { ...start },
                to: { ...best.direct },
                mode: 'walk',
                distance: best.distance,
                seconds: best.seconds,
              },
            ],
            distance: best.distance,
            seconds: best.seconds,
            modes: ['walk'],
            expanded: field.expanded,
          };
        let id = best.id,
          end = null;
        const segments = [];
        const add = (from, to, mode = 'walk', extra = {}) => {
          const d = distance(from, to);
          if (d < 0.01 && mode === 'walk') return;
          segments.push({
            from: { ...from },
            to: { ...to },
            mode,
            distance: d,
            seconds: d / speed,
            ...extra,
          });
        };
        add(start, point(id));
        for (let guard = 0; guard < total; guard++) {
          const n = next[id];
          if (n === -1) {
            end = ends.get(id);
            add(point(id), end);
            break;
          }
          if (n < 0) return null;
          const e = steps.get(id);
          const { from: unusedFrom, to: unusedTo, ...data } = e || {};
          add(point(id), point(n), e?.mode || 'walk', data);
          id = n;
        }
        // Simplify only collinear walk segments; never erase a transfer or cut a corner.
        const compact = [];
        for (const s of segments) {
          const previous = compact.at(-1),
            a = previous?.from,
            b = s.from,
            c = s.to;
          if (
            previous?.mode === 'walk' &&
            s.mode === 'walk' &&
            Math.abs((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x)) <
              0.001 &&
            Math.abs((a.y || 0) - (c.y || 0)) < 0.01
          ) {
            previous.to = s.to;
            previous.distance += s.distance;
            previous.seconds += s.seconds;
          } else compact.push({ ...s });
        }
        return {
          goal: end,
          segments: compact,
          distance: segments.reduce((n, s) => n + s.distance, 0),
          seconds: best.seconds,
          modes: [...new Set(segments.map((s) => s.mode))],
          expanded: field.expanded,
        };
      },
    };
    return field;
  }
  return { begin, clear, cell, count };
}
