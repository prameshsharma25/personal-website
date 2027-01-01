export const SAVE_KEY = 'veilrun-save-v2';
export const SAVE_VERSION = 2;
const bounded = (value, min, max, fallback) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;
const integer = (value, min, max, fallback) => Math.floor(bounded(value, min, max, fallback));
export function normalizeSave(raw = {}) {
  const job = raw.job || {};
  const position = raw.checkpoint || {};
  return {
    version: SAVE_VERSION,
    worldSeed: integer(raw.worldSeed, 1, 4294967295, 731204),
    credits: integer(raw.credits, 0, 99999999, 1500),
    reputation: integer(raw.reputation, 0, 999999, 0),
    missionStage: integer(raw.missionStage, 0, 3, 0),
    katanaOwned: raw.katanaOwned === true,
    rooftopSignalFound: raw.rooftopSignalFound === true,
    completed: integer(raw.completed, 0, 999999, 0),
    contractIndex: integer(raw.contractIndex, 0, 5, 0),
    job: { status: ['pickup', 'delivery'].includes(job.status) ? job.status : 'idle', elapsed: bounded(job.elapsed, 0, 86400, 0), integrity: bounded(job.integrity, 0, 100, 100), heat: bounded(job.heat,0,5,0), route: ['street', 'metro', 'rooftop', 'undercity', 'vehicle'].filter(mode => Array.isArray(job.route) && job.route.includes(mode)) },
    checkpoint: { x: bounded(position.x, -510, 510, 66), y: 1.8, z: bounded(position.z, -510, 510, 66), yaw: bounded(position.yaw, -1000, 1000, 0), pitch: 0 },
  };
}
export function readSave(storage) {
  try {
    const text = storage.getItem(SAVE_KEY);
    if (text) {
      const parsed = JSON.parse(text);
      if (parsed && parsed.version === SAVE_VERSION) return normalizeSave(parsed);
    }
  } catch (_) { /* Invalid JSON and denied storage fall back to the legacy save. */ }
  const legacy = (key, fallback) => { try { const v = storage.getItem(key); return v === null ? fallback : v; } catch (_) { return fallback; } };
  const completed = integer(legacy('neon-courier-completed', 0), 0, 999999, 0);
  return normalizeSave({
    credits: legacy('neon-district-credits', 1500), reputation: legacy('neon-district-reputation', 0), missionStage: legacy('neon-district-mission', 0),
    katanaOwned: legacy('neon-katana-owned', 'false') === 'true', rooftopSignalFound: legacy('neon-district-signal', 'false') === 'true',
    completed, contractIndex: completed ? integer(legacy('neon-courier-index', 0), 0, 2, 0) + 1 : 0,
  });
}
export function writeSave(storage, state) {
  try { storage.setItem(SAVE_KEY, JSON.stringify(normalizeSave(state))); return true; } catch (_) { return false; }
}
