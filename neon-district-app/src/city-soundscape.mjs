// Environmental effects driven by actual city objects. These filtered noise
// layers reuse the game's crowd buffer; they contain no music or recorded loop.
const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
export const CITY_AUDIO_VOICES = 7;
const profiles = {
  lower: [1.2, 0.6, 1.1],
  kabuki: [0.8, 0.7, 1.3],
  neon: [0.8, 1.4, 1.1],
  federal: [0.6, 0.5, 0.65],
  glass: [0.9, 0.8, 0.8],
  central: [1, 0.9, 1],
  signal: [1.35, 1.15, 0.8],
  residential: [0.8, 0.5, 0.9],
};

export function spatialSound(listener, point, radius) {
  const dx = point.x - listener.x,
    dz = point.z - listener.z;
  const distance = Math.hypot(dx, (point.y ?? 1.8) - (listener.y ?? 1.8), dz);
  return {
    distance,
    gain: Math.max(0, 1 - distance / radius) ** 2,
    pan: clamp(
      (dx * Math.cos(listener.yaw || 0) - dz * Math.sin(listener.yaw || 0)) /
        Math.max(1, Math.hypot(dx, dz)),
      -0.85,
      0.85
    ),
  };
}

export function citySoundMix({
  listener,
  district = 'central',
  interior = null,
  riding = false,
  metro = {},
  time = 0,
  emitters = [],
  vehicles = [],
  focus = false,
  enabled = true,
  volume = 0.65,
}) {
  const profile = profiles[district] || profiles.central;
  const local = ['vent', 'electric', 'steam'].map((kind, index) => {
    let best = {
      id: null,
      gain: 0,
      pan: 0,
      frequency: [240, 1700, 900][index],
    };
    if (!interior)
      for (const e of emitters) {
        if (e.kind !== kind) continue;
        const p = spatialSound(listener, e, [68, 42, 26][index]);
        const gain = p.gain * profile[index] * [0.13, 0.034, 0.065][index];
        if (gain > best.gain) best = { ...best, id: e.id, gain, pan: p.pan };
      }
    return best;
  });
  let room = 'street',
    cutoff = 6000,
    rail = { id: null, gain: 0, pan: 0, frequency: 430 };
  if (interior) {
    room = interior;
    cutoff = interior === 'metro' ? 2200 : 1400;
    local[0] = {
      id: 'indoor-vent',
      gain: interior === 'undercity' ? 0.085 : 0.024,
      pan: -0.18,
      frequency: 180,
    };
    if (interior === 'bathhouse')
      local[2] = {
        id: 'bathhouse-water',
        gain: 0.035,
        pan: 0.3,
        frequency: 720,
      };
    if (interior === 'undercity')
      local[2] = {
        id: 'service-pipes',
        gain: 0.019 * (0.7 + 0.3 * Math.sin(time * 0.19)),
        pan: 0.35,
        frequency: 580,
      };
    if (interior === 'metro') {
      const moving = metro.state === 'ARRIVING' || metro.state === 'DEPARTING';
      const p = spatialSound(
        listener,
        { x: metro.x || 0, y: -10, z: -31 },
        100
      );
      rail = {
        id: 'metro-train',
        gain: riding
          ? 0.14
          : (moving ? 0.22 : metro.visible ? 0.025 : 0) * p.gain,
        pan: riding ? 0 : p.pan,
        frequency: moving || riding ? 680 : 280,
      };
      if (!riding && /^DOORS/.test(metro.state || '')) {
        local[2] = {
          id: 'metro-door-air',
          gain: 0.055 * p.gain,
          pan: p.pan,
          frequency: 1400,
        };
      }
    }
  }
  // Only the three most audible moving vehicles receive voices. Height matters:
  // traffic far above the street must not sound like it is beside the courier.
  const passing = !interior
    ? vehicles
        .filter((v) => !v.destroyed && Math.abs(v.speed) > 1)
        .map((v) => {
          const p = spatialSound(listener, v, v.aerial ? 145 : 85);
          return {
            id: v.id,
            gain: 0.16 * p.gain * clamp(Math.abs(v.speed) / 30, 0.12, 1),
            pan: p.pan,
            frequency:
              (v.aerial ? 480 : 180) + clamp(Math.abs(v.speed), 0, 65) * 12,
          };
        })
        .filter((v) => v.gain > 0.001)
        .sort((a, b) => b.gain - a.gain)
        .slice(0, 3)
    : [];
  const gain = enabled ? clamp(volume) * (focus ? 0.34 : 1) : 0;
  return {
    room,
    cutoff,
    gain,
    ducked: focus,
    crowdScale: profile[2],
    layers: [...local, rail],
    passing,
  };
}

export function createCitySoundscape(context, destination, noiseBuffer) {
  const bus = context.createGain(),
    roomFilter = context.createBiquadFilter();
  bus.gain.value = 0;
  roomFilter.type = 'lowpass';
  roomFilter.frequency.value = 6000;
  bus.connect(roomFilter).connect(destination);
  const channels = Array.from({ length: CITY_AUDIO_VOICES }, (_, i) => {
    const source = context.createBufferSource(),
      filter = context.createBiquadFilter();
    const gain = context.createGain(),
      pan = context.createStereoPanner();
    source.buffer = noiseBuffer;
    source.loop = true;
    filter.type = i === 0 ? 'lowpass' : 'bandpass';
    filter.Q.value = 0.55;
    filter.frequency.value = 300;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(pan).connect(bus);
    source.start(0, (i * 0.83) % noiseBuffer.duration);
    return { source, filter, gain, pan, id: null };
  });
  let disposed = false,
    updates = 0,
    last = {
      room: 'street',
      gain: 0,
      cutoff: 6000,
      ducked: false,
      layers: [],
      passing: [],
    };
  const smooth = (param, value, seconds = 0.3) => {
    param.cancelScheduledValues(context.currentTime);
    param.setTargetAtTime(value, context.currentTime, seconds);
  };
  function silence() {
    if (disposed) return;
    for (const channel of channels) {
      channel.gain.gain.cancelScheduledValues(context.currentTime);
      channel.gain.gain.setValueAtTime(0, context.currentTime);
      channel.id = null;
    }
    bus.gain.cancelScheduledValues(context.currentTime);
    bus.gain.setValueAtTime(0, context.currentTime);
    last = { ...last, gain: 0, passing: [], layers: [] };
  }
  return {
    update(state) {
      if (disposed) return;
      const mix = citySoundMix(state);
      smooth(bus.gain, mix.gain, mix.ducked ? 0.08 : 0.65);
      smooth(roomFilter.frequency, mix.cutoff, 0.6);
      // Preserve a passing vehicle's stereo channel as the ranking changes.
      const pool = channels.slice(4),
        assigned = new Map();
      for (const voice of pool)
        if (mix.passing.some((p) => p.id === voice.id))
          assigned.set(voice.id, voice);
      for (const p of mix.passing)
        if (!assigned.has(p.id))
          assigned.set(
            p.id,
            pool.find((v) => ![...assigned.values()].includes(v))
          );
      for (let i = 0; i < channels.length; i++) {
        const channel = channels[i];
        const layer =
          i < 4
            ? mix.layers[i]
            : mix.passing.find((p) => assigned.get(p.id) === channel);
        smooth(channel.gain.gain, layer?.gain || 0, layer ? 0.24 : 0.15);
        smooth(channel.pan.pan, layer?.pan || 0, 0.3);
        if (layer) smooth(channel.filter.frequency, layer.frequency, 0.35);
        channel.id = layer?.id || null;
      }
      last = mix;
      updates++;
      return mix;
    },
    silence,
    diagnostics: () => ({
      ...last,
      updates,
      sourceCount: disposed ? 0 : channels.length,
      bufferCount: 1,
      disposed,
    }),
    dispose() {
      if (disposed) return;
      silence();
      disposed = true;
      for (const c of channels) {
        c.source.stop();
        c.source.disconnect();
        c.filter.disconnect();
        c.gain.disconnect();
        c.pan.disconnect();
      }
      bus.disconnect();
      roomFilter.disconnect();
    },
  };
}
