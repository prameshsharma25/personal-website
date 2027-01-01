import { createRoutePlanner } from './route-guidance.mjs';
import { FIRST_SHIFT } from './first-shift.mjs';
export function createDeliveryNetwork({
  boxes,
  stations,
  railLength,
  canPayFare = true,
  fare = 25,
  radius = 0.72,
} = {}) {
  const nodes = [],
    links = [];
  const node = (p) => nodes.push({ ...p, y: p.y || 0 }) - 1;
  const walk = (from, to) =>
    links.push({
      from,
      to,
      mode: 'walk',
      seconds:
        Math.hypot(
          nodes[from].x - nodes[to].x,
          nodes[from].y - nodes[to].y,
          nodes[from].z - nodes[to].z
        ) / 16,
      bidirectional: true,
    });
  const bottom = node({ ...FIRST_SHIFT.lift, name: 'Public roof lift' }),
    top = node({ ...FIRST_SHIFT.lift, y: 96, name: 'Roof lift exit' });
  links.push({
    from: bottom,
    to: top,
    mode: 'lift',
    seconds: 11,
    bidirectional: true,
    instruction: 'E · Public roof lift',
  });
  let previous = top;
  for (const p of FIRST_SHIFT.streetPaths.landing.slice(1)) {
    const id = node(p);
    walk(previous, id);
    previous = id;
  }
  previous = node({ ...FIRST_SHIFT.grappleStart, name: 'Relay launch' });
  FIRST_SHIFT.grappleLandings.forEach((p) => {
    const id = node(p);
    links.push({
      from: previous,
      to: id,
      mode: 'grapple',
      seconds:
        Math.hypot(
          p.x - nodes[previous].x,
          p.y - nodes[previous].y,
          p.z - nodes[previous].z
        ) /
          26 +
        1.4,
      instruction: `F · ${p.name}`,
    });
    previous = id;
  });
  for (const p of FIRST_SHIFT.streetPaths.grappleExit.slice(1)) {
    const id = node(p);
    walk(previous, id);
    previous = id;
  }
  const stationNodes = stations.map((s) =>
    node({ x: s.frontX, z: s.frontZ, name: s.name, station: s.id })
  );
  if (canPayFare)
    for (let i = 0; i < stations.length; i++)
      for (let j = 0; j < stations.length; j++) {
        if (i === j || stations[i].u === stations[j].u) continue;
        const railDistance =
          ((stations[j].u - stations[i].u + 1) % 1) * railLength;
        // Includes concourse/stairs, normal train wait and street exit. The displayed
        // ETA is an estimate; an exact arrival depends on the live docking cycle.
        links.push({
          from: stationNodes[i],
          to: stationNodes[j],
          mode: 'metro',
          seconds: Math.max(18, Math.min(32, railDistance / 44)) + 16,
          distance: railDistance,
          instruction: `Metro → ${stations[j].name} · ${fare}₡`,
          origin: stations[i].id,
          destination: stations[j].id,
          fare,
        });
      }
  return createRoutePlanner({ boxes, nodes, links, radius });
}
