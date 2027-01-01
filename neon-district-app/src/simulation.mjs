// The world owns its random stream; audio and browser code cannot change its seed.
export function seededRandom(seed = 731204) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Bounded fixed steps prevent tunneling and keep physics stable across render rates.
export function createSimulationClock(step = 1 / 60, maxSteps = 6) {
  let pending = 0;
  return {
    advance(delta, update) {
      pending = Math.min(pending + Math.max(0, delta), step * maxSteps);
      let count = 0;
      while (pending + 1e-9 >= step && count < maxSteps) {
        update(step);
        pending -= step;
        count++;
      }
      return count * step;
    },
    reset() { pending = 0; },
  };
}
