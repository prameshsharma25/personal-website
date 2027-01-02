const key = 'neon-district-settings-v1';
const qualityModes = ['AUTO', 'PERFORMANCE', 'BALANCED', 'QUALITY'];

export function readPreferences() {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return {
      quality: qualityModes.includes(value?.quality) ? value.quality : 'AUTO',
      audio: typeof value?.audio === 'boolean' ? value.audio : true,
      volume: Number.isFinite(value?.volume) ? Math.max(0,Math.min(1,value.volume)) : 0.7,
      ambience: Number.isFinite(value?.ambience) ? Math.max(0,Math.min(1,value.ambience)) : 0.65,
      announcerVoice: typeof value?.announcerVoice === 'string' && value.announcerVoice.length <= 240 ? value.announcerVoice : '',
    };
  } catch {
    return { quality: 'AUTO', audio: true, volume:0.7, ambience:0.65, announcerVoice:'' };
  }
}

export function savePreferences(patch) {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ ...readPreferences(), ...patch })
    );
  } catch {
    // Private browsing or full storage must never prevent play.
  }
}
