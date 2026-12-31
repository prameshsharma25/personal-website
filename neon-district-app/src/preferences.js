const key = 'neon-district-settings-v1';
const qualityModes = ['AUTO', 'PERFORMANCE', 'BALANCED', 'QUALITY'];

export function readPreferences() {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return {
      quality: qualityModes.includes(value?.quality) ? value.quality : 'AUTO',
      audio: typeof value?.audio === 'boolean' ? value.audio : true,
    };
  } catch {
    return { quality: 'AUTO', audio: true };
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
