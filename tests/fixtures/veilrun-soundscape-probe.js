import { createCitySoundscape } from '../../neon-district-app/src/city-soundscape.mjs';

window.soundscapeProbe = async (state, exportAudio = false) => {
  const context = new OfflineAudioContext(2, 48000 * 3, 48000);
  const noise = context.createBuffer(1, 48000 * 7, 48000),
    data = noise.getChannelData(0);
  let seed = 7581,
    sources = 0;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    data[i] = ((seed >>> 0) / 2147483648 - 1) * 0.62;
  }
  const createSource = context.createBufferSource.bind(context);
  context.createBufferSource = () => {
    sources++;
    return createSource();
  };
  const soundscape = createCitySoundscape(context, context.destination, noise);
  for (let i = 0; i < 600; i++) soundscape.update(state);
  const diagnostics = soundscape.diagnostics(),
    buffer = await context.startRendering();
  const left = buffer.getChannelData(0),
    right = buffer.getChannelData(1);
  let l = 0,
    r = 0,
    peak = 0;
  for (let i = 48000; i < left.length; i++) {
    l += left[i] ** 2;
    r += right[i] ** 2;
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  const result = {
    leftRms: Math.sqrt(l / (left.length - 48000)),
    rightRms: Math.sqrt(r / (left.length - 48000)),
    peak,
    sources,
    diagnostics,
  };
  if (exportAudio) {
    const out = new ArrayBuffer(44 + left.length * 4),
      view = new DataView(out);
    const str = (offset, value) =>
      [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
    str(0, 'RIFF');
    view.setUint32(4, out.byteLength - 8, true);
    str(8, 'WAVE');
    str(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 2, true);
    view.setUint32(24, 48000, true);
    view.setUint32(28, 192000, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    str(36, 'data');
    view.setUint32(40, left.length * 4, true);
    for (let i = 0; i < left.length; i++) {
      view.setInt16(
        44 + i * 4,
        Math.max(-1, Math.min(1, left[i])) * 32767,
        true
      );
      view.setInt16(
        46 + i * 4,
        Math.max(-1, Math.min(1, right[i])) * 32767,
        true
      );
    }
    const bytes = new Uint8Array(out);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192)
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    result.wav = btoa(binary);
  }
  soundscape.dispose();
  soundscape.dispose();
  return { ...result, disposed: soundscape.diagnostics().disposed };
};
