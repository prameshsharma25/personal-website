type PreviewStep = 'anatomy' | 'navigation' | 'function';

const views: Record<PreviewStep, { yaw: number; pitch: number }> = {
  anatomy: { yaw: -0.1, pitch: 0.025 },
  navigation: { yaw: 0.14, pitch: -0.025 },
  function: { yaw: -0.16, pitch: 0.045 },
};

/** Keep the cell's illustrated interior facing the reader at every point in time. */
export function cellAtlasPreviewPose(
  step: PreviewStep,
  seconds: number,
  reducedMotion = false
) {
  const view = views[step];
  const time = reducedMotion ? 0 : seconds;
  return {
    yaw: view.yaw + Math.sin(time * 0.23) * 0.055,
    pitch: view.pitch + Math.sin(time * 0.19) * 0.012,
    roll: 0.008,
  };
}
