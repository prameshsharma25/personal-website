// Slab intersection in world coordinates, used for police sight and street paths.
export function segmentBlocked(from, to, boxes, padding = 0) {
  return boxes.some(box => {
    if (box.enabled === false) return false;
    let enter = 0.001, leave = 0.999;
    for (const axis of ['X', 'Y', 'Z']) {
      const key = axis.toLowerCase();
      const min = (box[`min${axis}`] ?? 0) - padding;
      const max = (box[`max${axis}`] ?? 4.5) + padding;
      const start = from[key] ?? 1.7;
      const delta = (to[key] ?? 1.7) - start;
      if (Math.abs(delta) < 1e-9) {
        if (start < min || start > max) return false;
      } else {
        const a = (min - start) / delta, b = (max - start) / delta;
        enter = Math.max(enter, Math.min(a, b));
        leave = Math.min(leave, Math.max(a, b));
        if (enter > leave) return false;
      }
    }
    return true;
  });
}

export function canObserve(observer, target, boxes, range = 90) {
  const distance = Math.hypot(observer.x - target.x, (observer.y ?? 1.7) - (target.y ?? 1.7), observer.z - target.z);
  return distance <= range && !segmentBlocked(observer, target, boxes);
}
