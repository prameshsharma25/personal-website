// Budgets control simulation and rendering together, not just pixel density.
export const QUALITY_BUDGETS = Object.freeze({
  PERFORMANCE: Object.freeze({
    scale: 0.72,
    crowd: 100,
    crowdRadius: 110,
    crowdStride: 8,
    crowdHz: 15,
    actorRadius: 135,
    streamRadius: 245,
    adInterval: 1,
    rainFraction: 0.35,
  }),
  BALANCED: Object.freeze({
    scale: 0.88,
    crowd: 220,
    crowdRadius: 155,
    crowdStride: 4,
    crowdHz: 20,
    actorRadius: 185,
    streamRadius: 295,
    adInterval: 0.5,
    rainFraction: 0.65,
  }),
  QUALITY: Object.freeze({
    scale: 1,
    crowd: 400,
    crowdRadius: 210,
    crowdStride: 2,
    crowdHz: 30,
    actorRadius: 240,
    streamRadius: 345,
    adInterval: 0.25,
    rainFraction: 1,
  }),
});

export function budgetFor(mode, autoTier = 'BALANCED') {
  return (
    QUALITY_BUDGETS[mode === 'AUTO' ? autoTier : mode] ||
    QUALITY_BUDGETS.BALANCED
  );
}

export const MIN_RENDER_SCALE = 0.36;

// Each sample represents one completed performance window, not one frame.
export function createResolutionController(mode = 'AUTO', autoTier = 'BALANCED') {
  let baseScale, scale, low, slowSamples, fastSamples;
  const controller = {
    reset(nextMode, nextAutoTier = 'BALANCED') {
      low = (nextMode === 'AUTO' ? nextAutoTier : nextMode) === 'PERFORMANCE';
      baseScale = budgetFor(nextMode, nextAutoTier).scale;
      scale = baseScale;
      slowSamples = fastSamples = 0;
      return scale;
    },
    sample(fps) {
      if (!low || !Number.isFinite(fps) || fps < 0) {
        slowSamples = fastSamples = 0;
        return scale;
      }
      slowSamples = fps < 24 ? slowSamples + 1 : 0;
      fastSamples = fps > 50 ? fastSamples + 1 : 0;
      if (slowSamples >= 2) {
        scale = Math.max(MIN_RENDER_SCALE, Math.min(baseScale, scale * Math.sqrt(fps / 30)));
        slowSamples = fastSamples = 0;
      } else if (fastSamples >= 4) {
        scale = Math.min(baseScale, scale + 0.04);
        fastSamples = 0;
      }
      return scale;
    },
  };
  controller.reset(mode, autoTier);
  return controller;
}

// Run at most once per frame, passing all accumulated simulation time through.
// Different initial phases keep periodic jobs from all starting together.
export function createRateGate(hz, phase = 0) {
  let pending = 0;
  let first = true;
  return {
    tick(dt, rate = hz) {
      pending += Math.max(0, dt);
      if (pending + 1e-9 < (first ? 1 + phase : 1) / rate) return 0;
      const elapsed = pending;
      pending = 0;
      first = false;
      return elapsed;
    },
  };
}

export function selectNearbyCrowd(agents, player, budget, elapsed) {
  const radiusSquared = budget.crowdRadius ** 2;
  return agents
    .map((agent, index) => {
      const distance = (agent.x - player.x) ** 2 + (agent.z - player.z) ** 2;
      const involved =
        !!agent.crimeRole ||
        (agent.isHostile && agent.aggroUntil > elapsed) ||
        agent.ragdollUntil > elapsed;
      const close = distance < 18 ** 2;
      // Keep nearby people and participants; thin out ordinary background lanes.
      const eligible =
        (distance < radiusSquared &&
          (close || index % budget.crowdStride === 0)) ||
        (involved && distance < radiusSquared * 4);
      const priority = involved ? -2 : close ? -1 : 0;
      return {
        agent,
        eligible,
        priority,
        distance: distance * (agent.renderSlot >= 0 ? 0.8 : 1),
      };
    })
    .filter((item) => item.eligible)
    .sort((a, b) => a.priority - b.priority || a.distance - b.distance)
    .slice(0, budget.crowd)
    .map((item) => item.agent);
}
