// Original procedural combat sounds: short noise transients and damped, inharmonic
// steel modes. These are sound effects, not recordings or musical notes.
export function synthesizeMeleeCue(kind, variant = 0, sampleRate = 44100) {
  const baton = kind.startsWith('baton-');
  if (baton) kind = kind.slice(6);
  const metal = ['clash', 'parry', 'block', 'guard-break', 'world'].includes(
    kind
  );
  const duration =
    (baton ? 0.64 : 1) *
    (kind === 'swing'
      ? 0.31
      : kind === 'hit'
        ? 0.28
        : kind === 'parry'
          ? 0.72
          : metal
            ? 0.88
            : 0.15);
  const samples = new Float32Array(Math.ceil(duration * sampleRate));
  let seed = (0x634ef21 + variant * 173) | 0,
    low = 0,
    high = 0,
    peak = 0;
  const modes =
    kind === 'parry'
      ? [1387, 2371, 3919, 6083, 8473]
      : kind === 'block'
        ? [743, 1289, 2237, 3623, 5711]
        : [961, 1667, 2861, 4523, 6971];
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const noise = (seed >>> 0) / 2147483648 - 1;
    low += 0.11 * (noise - low);
    high += 0.64 * (noise - high);
    let value = 0;
    if (kind === 'swing') {
      const envelope = Math.sin((Math.PI * t) / duration) ** 2.3;
      value = (high - low) * envelope * 0.8 + low * envelope * 0.5;
    } else if (kind === 'hit') {
      value =
        low * Math.exp(-t * 27) * 1.6 +
        Math.sin(t * 487) * Math.exp(-t * 39) * 0.25;
    } else if (metal) {
      const damping =
        (baton ? 2.8 : 1) *
        (kind === 'block' ? 1.65 : kind === 'parry' ? 1.2 : 1);
      value =
        (noise - low) * Math.exp(-t * 145) * 0.56 +
        low * Math.exp(-t * 31) * 0.23;
      for (let mode = 0; mode < modes.length; mode++) {
        const frequency =
          modes[mode] * (baton ? 0.62 : 1) * (1 + variant * 0.013);
        value +=
          Math.sin(
            2 * Math.PI * frequency * t + 0.16 * noise * Math.exp(-t * 50)
          ) *
          Math.exp(-t * (11 + mode * 6) * damping) *
          (0.23 / (1 + mode * 0.6));
      }
      // The brief sliding scrape makes a parry distinct from a rigid stop.
      if (kind === 'parry' && !baton)
        value +=
          (high - low) *
          Math.sin(Math.PI * Math.min(1, t / 0.16)) ** 2 *
          Math.exp(-t * 18) *
          0.35;
    }
    const edge = Math.min(1, t / 0.0015, (duration - t) / 0.014);
    samples[i] = value * edge;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  const level = kind === 'swing' ? 0.4 : kind === 'hit' ? 0.52 : 0.66;
  if (peak > 0)
    for (let i = 0; i < samples.length; i++) samples[i] *= level / peak;
  return { samples, sampleRate, duration };
}
export function createMeleeAudio() {
  let context = null,
    buffers = new Map(),
    voices = new Set(),
    serial = 0;
  const counters = { played: 0, dropped: 0, peakVoices: 0 };
  function stop() {
    for (const voice of [...voices]) {
      try {
        voice.source.stop();
      } catch {}
      voice.cleanup();
    }
  }
  /**
   * @param {string} kind
   * @param {{ctx?: any, destination?: any, listener?: {x: number, y?: number, z: number, yaw: number}, point?: {x: number, y: number, z: number}, volume?: number}} options
   */
  function play(kind, { ctx, destination, listener, point, volume = 1 } = {}) {
    if (
      !ctx ||
      ctx.state !== 'running' ||
      !destination ||
      !listener ||
      !point ||
      volume <= 0
    )
      return false;
    if (context !== ctx) {
      stop();
      context = ctx;
      buffers = new Map();
    }
    if (voices.size >= 10) {
      counters.dropped++;
      return false;
    }
    const distance = Math.hypot(
      point.x - listener.x,
      point.y - (listener.y ?? 1.8),
      point.z - listener.z
    );
    if (distance > 26) return false;
    const variant = serial++ % 3,
      key = `${kind}:${variant}`;
    if (!buffers.has(key)) {
      const cue = synthesizeMeleeCue(kind, variant, ctx.sampleRate),
        buffer = ctx.createBuffer(1, cue.samples.length, ctx.sampleRate);
      buffer.copyToChannel(cue.samples, 0);
      buffers.set(key, buffer);
    }
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      pan = ctx.createStereoPanner();
    source.buffer = buffers.get(key);
    source.playbackRate.value = 0.98 + (serial % 5) * 0.01;
    gain.gain.value =
      ((kind.endsWith('swing') ? 0.25 : 0.48) * volume) / (1 + distance * 0.13);
    const dx = point.x - listener.x,
      dz = point.z - listener.z;
    pan.pan.value = Math.max(
      -0.85,
      Math.min(
        0.85,
        (dx * Math.cos(listener.yaw) - dz * Math.sin(listener.yaw)) /
          Math.max(1, Math.hypot(dx, dz))
      )
    );
    source.connect(gain);
    gain.connect(pan);
    pan.connect(destination);
    const voice = {
      source,
      cleanup() {
        source.disconnect();
        gain.disconnect();
        pan.disconnect();
        voices.delete(voice);
      },
    };
    voices.add(voice);
    source.onended = voice.cleanup;
    source.start();
    counters.played++;
    counters.peakVoices = Math.max(counters.peakVoices, voices.size);
    return true;
  }
  return {
    play,
    stop,
    diagnostics: () => ({
      ...counters,
      activeVoices: voices.size,
      cachedCues: buffers.size,
    }),
  };
}
