// Feet-space queries shared by grapple planning and traversal regression tests.
// Rendering LOD never changes these solid volumes.
export function bodyOverlaps(box, point, radius = 0.72, height = 1.72) {
  return (
    box.enabled !== false &&
    point.y + height > (box.minY ?? 0) + 0.02 &&
    point.y < box.maxY - 0.045 &&
    point.x + radius > box.minX &&
    point.x - radius < box.maxX &&
    point.z + radius > box.minZ &&
    point.z - radius < box.maxZ
  );
}

export function clearBodyPath(from, to, boxes, radius = 0.72, height = 1.72) {
  for (const b of boxes) {
    if (b.enabled === false) continue;
    let enter = 0,
      exit = 1;
    for (const [axis, lo, hi] of [
      ['x', b.minX - radius, b.maxX + radius],
      ['y', (b.minY ?? 0) - height + 0.02, b.maxY - 0.045],
      ['z', b.minZ - radius, b.maxZ + radius],
    ]) {
      const delta = to[axis] - from[axis];
      if (Math.abs(delta) < 1e-8) {
        if (from[axis] <= lo || from[axis] >= hi) {
          enter = 2;
          break;
        }
      } else {
        const a = (lo - from[axis]) / delta,
          c = (hi - from[axis]) / delta;
        enter = Math.max(enter, Math.min(a, c));
        exit = Math.min(exit, Math.max(a, c));
      }
    }
    if (enter < exit && enter < 1 && exit > 0) return false;
  }
  return true;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const bounds = (b) => ({
  minX: b.roofMinX ?? b.minX,
  maxX: b.roofMaxX ?? b.maxX,
  minZ: b.roofMinZ ?? b.minZ,
  maxZ: b.roofMaxZ ?? b.maxZ,
});

export function planBuildingLanding({
  hit,
  player,
  boxes,
  radius = 0.72,
  height = 1.72,
}) {
  // A wall hit can mantle a nearby lip, not transport the courier up an entire
  // skyscraper. The route must fit the full body and end on an exposed deck.
  const candidates = boxes
    .filter(
      (b) =>
        b.enabled !== false &&
        b.walkableTop &&
        !b.step &&
        (b.roofY ?? b.maxY) >= hit.y - 2 &&
        (b.roofY ?? b.maxY) <= hit.y + 14 &&
        hit.x >= b.minX - 2 &&
        hit.x <= b.maxX + 2 &&
        hit.z >= b.minZ - 2 &&
        hit.z <= b.maxZ + 2
    )
    .sort(
      (a, b) =>
        Math.abs((a.roofY ?? a.maxY) - hit.y) -
        Math.abs((b.roofY ?? b.maxY) - hit.y)
    );
  const inset = radius + 0.95;
  for (const box of candidates) {
    const b = bounds(box),
      y = box.roofY ?? box.maxY;
    if (b.maxX - b.minX < inset * 2 || b.maxZ - b.minZ < inset * 2) continue;
    const sides = [
      { axis: 'x', edge: b.minX, sign: -1 },
      { axis: 'x', edge: b.maxX, sign: 1 },
      { axis: 'z', edge: b.minZ, sign: -1 },
      { axis: 'z', edge: b.maxZ, sign: 1 },
    ].sort(
      (a, b) =>
        Math.abs(player[a.axis] - a.edge) - Math.abs(player[b.axis] - b.edge)
    );
    // Try the hit's nearest safe patch and a few nearby offsets; a rooftop
    // plant room, a higher tier or a parapet must never become a landing point.
    for (const side of sides)
      for (const offset of [0, -3, 3, -6, 6]) {
        const cross = side.axis === 'x' ? 'z' : 'x';
        const landing = {
          x: clamp(hit.x, b.minX + inset, b.maxX - inset),
          y,
          z: clamp(hit.z, b.minZ + inset, b.maxZ - inset),
        };
        landing[side.axis] = side.edge - side.sign * inset;
        landing[cross] = clamp(
          landing[cross] + offset,
          b[cross === 'x' ? 'minX' : 'minZ'] + inset,
          b[cross === 'x' ? 'maxX' : 'maxZ'] - inset
        );
        if (boxes.some((other) => bodyOverlaps(other, landing, radius, height)))
          continue;
        const over = { ...landing, y: y + 2.1 };
        // Start outside the widest collision face, including the roof coping.
        const approach = {
          ...over,
          [side.axis]: side.edge + side.sign * (radius + 1.05),
        };
        if (
          !clearBodyPath(player, approach, boxes, radius, height) ||
          !clearBodyPath(approach, over, boxes, radius, height) ||
          !clearBodyPath(over, landing, boxes, radius, height)
        )
          continue;
        return {
          ...landing,
          name: 'ROOFTOP / ' + (box.label || 'SERVICE TERRACE'),
          kind: 'roof',
          clearance: 2.1,
          approach,
          box,
        };
      }
    // A player already above the deck can land directly without circling it.
    const landing = {
      x: clamp(hit.x, b.minX + inset, b.maxX - inset),
      y,
      z: clamp(hit.z, b.minZ + inset, b.maxZ - inset),
    };
    if (
      player.y >= y + 2.1 &&
      clearBodyPath(
        player,
        { ...landing, y: y + 2.1 },
        boxes,
        radius,
        height
      ) &&
      clearBodyPath({ ...landing, y: y + 2.1 }, landing, boxes, radius, height)
    ) {
      return {
        ...landing,
        name: 'ROOFTOP / ' + (box.label || 'SERVICE TERRACE'),
        kind: 'roof',
        clearance: 2.1,
        approach: null,
        box,
      };
    }
  }
  return null;
}

export function solidSurfaceAt(boxes, x, z, oldFeet, newFeet, radius = 0.12) {
  let best = null;
  for (const b of boxes) {
    if (b.enabled === false) continue;
    // Even a non-walkable roof/beam is solid when falling onto it. Falling
    // through an unsupported strip of a conservative hull buried the player.
    const y = b.roofY ?? b.maxY;
    if (
      oldFeet < y - 0.08 ||
      newFeet > y + 0.08 ||
      x + radius <= b.minX ||
      x - radius >= b.maxX ||
      z + radius <= b.minZ ||
      z - radius >= b.maxZ
    )
      continue;
    if (!best || y > best.y) best = { y, collider: b };
  }
  return best;
}
