// Five illustrated mouth poses. This is an approximate text-driven performance,
// with optional OS word-boundary timing; it is not an audio/phoneme recognizer.
export function mouthForLetter(letter) {
  if (!letter || /[\s.,!?;:—/bmp]/i.test(letter)) return 0;
  if (/[ouqw]/i.test(letter)) return 3;
  if (/[fv]/i.test(letter)) return 4;
  if (/[aehr]/i.test(letter)) return 2;
  return 1;
}

export function createBroadcastPerformance() {
  let storyId = null, storyAt = 0, beats = [], duration = 0;
  let speech = 'idle', speechAt = 0, boundaryOffset = 0;
  let speechRate = 1;
  return {
    setStory(story, time) {
      const id = story.id ?? story.headline;
      if (id === storyId) return false;
      storyId = id; storyAt = time; speech = 'idle'; duration = 0;
      beats = String(story.script || story.headline).slice(0, 600).split('').map((letter, index) => {
        const at = duration;
        duration += /[.!?;:]/.test(letter) ? .28 : /[\s,/]/.test(letter) ? .085 : .064;
        return { at, index, mouth: mouthForLetter(letter) };
      });
      return true;
    },
    queueSpeech() { speech = 'queued'; },
    startSpeech(time, rate = 1) { speech = 'speaking'; speechAt = time; boundaryOffset = 0; speechRate = Number.isFinite(rate) ? Math.max(.5, Math.min(2, rate)) : 1; },
    boundary(index, time) {
      if (speech !== 'speaking' || !Number.isFinite(index)) return;
      const beat = beats[Math.max(0, Math.min(beats.length - 1, Math.floor(index)))];
      if (beat) { boundaryOffset = beat.at; speechAt = time; }
    },
    endSpeech() { speech = 'finished'; },
    sample(time, audioLinked = false) {
      const age = Math.max(0, time - storyAt);
      const cursor = audioLinked
        ? speech === 'speaking' ? Math.max(0, time - speechAt) * speechRate + boundaryOffset : -1
        : age % (duration + 3.5) - .6;
      let mouth = 0;
      if (cursor >= 0 && cursor < duration) {
        // The script is short and the animation runs at 12 Hz, not per vertex.
        let low = 0, high = beats.length;
        while (low < high) { const mid = (low + high) >>> 1; if (beats[mid].at <= cursor) low = mid + 1; else high = mid; }
        mouth = beats[Math.max(0, low - 1)]?.mouth || 0;
      }
      const blinkTime = age % 7.3;
      const eyes = blinkTime > 2.7 && blinkTime < 2.87 || blinkTime > 6.1 && blinkTime < 6.25 ? 1 : 0;
      return { mouth, eyes, tilt: Math.sin(age * .47) * .003, breath: Math.sin(age * 1.1) * .035 };
    },
    diagnostics() { return { storyId, speech, duration, poses: 10 }; },
  };
}

export function fitNewsHeadline(text, measure, width, maxLines = 4) {
  const words = String(text).replace(/\s*\/\s*/g, ' / ').trim().split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && measure(candidate) > width) { lines.push(line); line = word; }
    else line = candidate;
  }
  if (line) lines.push(line);
  const result = lines.slice(0, maxLines);
  if (lines.length > maxLines && result.length) result[result.length - 1] += '…';
  return result.map(line => {
    if (measure(line) <= width) return line;
    while (line.length && measure(`${line.replace(/…$/, '')}…`) > width) line = line.replace(/…$/, '').slice(0, -1);
    return `${line}…`;
  });
}
