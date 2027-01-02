// Real time drives the presentation; scaled time drives the collapsing body and
// nearby city. Keeping these clocks separate prevents an endless slowed timer.
export const FLATLINE = Object.freeze({
  duration: 4.2,
  revealAt: 1.15,
  freezeAt: 3.6,
});
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

export function flatlineWorldTime(realTime) {
  const t = clamp(realTime, 0, FLATLINE.duration),
    tail = clamp(t - 2.8, 0, 0.8);
  return (
    0.22 * Math.max(0, Math.min(t, 2.8) - 0.12) +
    0.22 * (tail - (tail * tail) / 1.6)
  );
}
export function flatlineFrame(realTime, reducedMotion = false) {
  const t = reducedMotion
    ? FLATLINE.duration
    : clamp(realTime, 0, FLATLINE.duration);
  const worldTime = flatlineWorldTime(t);
  return {
    elapsed: t,
    worldTime,
    done: t >= FLATLINE.duration,
    phase:
      t < 0.12
        ? 'impact'
        : t < 2.8
          ? 'collapse'
          : t < FLATLINE.duration
            ? 'settle'
            : 'hold',
    timeScale:
      t < 0.12 || t >= 3.6 ? 0 : t < 2.8 ? 0.22 : (0.22 * (3.6 - t)) / 0.8,
    collapse: smooth((worldTime - 0.018) / 0.62),
    reveal: smooth((t - FLATLINE.revealAt) / 0.7),
    desaturate: 0.2 + smooth(t / 2.7) * 0.7,
    cameraProgress: reducedMotion ? 1 : smooth(t / 3.6),
    reducedMotion,
  };
}
export function createFlatlineClock() {
  let elapsed = 0,
    active = false,
    reduced = false;
  return {
    start(reducedMotion = false) {
      elapsed = reducedMotion ? FLATLINE.duration : 0;
      active = true;
      reduced = reducedMotion;
      return flatlineFrame(elapsed, reduced);
    },
    advance(delta, paused = false) {
      const before = flatlineWorldTime(elapsed);
      if (active && !paused && Number.isFinite(delta))
        elapsed = Math.min(FLATLINE.duration, elapsed + clamp(delta, 0, 0.1));
      return {
        ...flatlineFrame(elapsed, reduced),
        worldDelta: active && !paused ? flatlineWorldTime(elapsed) - before : 0,
      };
    },
    reset() {
      elapsed = 0;
      active = false;
      reduced = false;
    },
    snapshot: () => ({ active, ...flatlineFrame(elapsed, reduced) }),
  };
}

// Clip the camera boom against solid volumes, including an inflated near-plane
// margin. A wall behind the subject must never obscure the death itself.
export function clipFlatlineCamera(target, desired, boxes, margin = 0.22) {
  const delta = {
    x: desired.x - target.x,
    y: desired.y - target.y,
    z: desired.z - target.z,
  };
  let limit = 1;
  for (const b of boxes) {
    if (b.enabled === false) continue;
    let enter = 0,
      exit = 1;
    for (const [axis, lo, hi] of [
      ['x', 'minX', 'maxX'],
      ['y', 'minY', 'maxY'],
      ['z', 'minZ', 'maxZ'],
    ]) {
      const min = (b[lo] ?? 0) - margin,
        max = (b[hi] ?? 5) + margin,
        d = delta[axis];
      if (Math.abs(d) < 1e-8) {
        if (target[axis] < min || target[axis] > max) {
          enter = 2;
          break;
        }
      } else {
        const a = (min - target[axis]) / d,
          c = (max - target[axis]) / d;
        enter = Math.max(enter, Math.min(a, c));
        exit = Math.min(exit, Math.max(a, c));
      }
    }
    if (enter <= exit && exit >= 0 && enter < limit)
      limit = Math.max(0, enter - 0.015);
  }
  return {
    x: target.x + delta.x * limit,
    y: target.y + delta.y * limit,
    z: target.z + delta.z * limit,
    fraction: limit,
  };
}

export function chooseFlatlineCamera(target, heading, boxes, compact = false) {
  let best = null;
  for (const turn of [0.7, -0.7, 1.6, -1.6, 2.5, -2.5, 0, Math.PI]) {
    const angle = heading + turn,
      radius = compact ? 2.9 : 3.7;
    const desired = {
      x: target.x + Math.sin(angle) * radius,
      y: target.y + (compact ? 1.8 : 3.1),
      z: target.z + Math.cos(angle) * radius,
    };
    const position = clipFlatlineCamera(target, desired, boxes);
    const score = Math.hypot(
      position.x - target.x,
      position.y - target.y,
      position.z - target.z
    );
    if (!best || score > best.score + 0.2) best = { position, score, angle };
    if (position.fraction > 0.98) break;
  }
  if (best.score < 1.6) {
    const position = clipFlatlineCamera(
      target,
      { x: target.x + 0.1, y: target.y + 4, z: target.z + 0.1 },
      boxes
    );
    if (position.y - target.y > best.score)
      best = { position, score: position.y - target.y, angle: heading };
  }
  return best;
}
