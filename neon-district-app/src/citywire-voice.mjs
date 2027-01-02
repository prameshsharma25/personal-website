export const ANNOUNCER_DELIVERY = Object.freeze({ rate: 0.91, pitch: 1 });
export const ANNOUNCER_PREVIEW =
  'Your attention, please. A Citywire service announcement. The next train is now approaching Neon Mile. Please stand behind the platform line. Thank you.';

export function announcerVoiceKey(voice) {
  return `${voice.voiceURI || voice.name}|${voice.lang || ''}`;
}

const novelty =
  /zarvox|trinoids|whisper|cellos|bells|bahh|boing|bubbles|bad news|good news|hysterical|organ|deranged|jester|superstar|wobble/i;
function voiceScore(voice) {
  const name = voice.name || '';
  if (novelty.test(name)) return -1000;
  return (
    (/natural|neural/i.test(name)
      ? 150
      : /enhanced|premium/i.test(name)
        ? 100
        : 0) +
    (/samantha|ava|victoria|allison|aria|zira|jenny|serena|karen|moira|susan|sonia/i.test(
      name
    )
      ? 25
      : 0) +
    (/^en[-_]GB/i.test(voice.lang)
      ? 8
      : /^en[-_]US/i.test(voice.lang)
        ? 6
        : 0) +
    (voice.default ? 2 : 0)
  );
}

export function englishAnnouncementVoices(voices) {
  const unique = new Map();
  for (const voice of voices || [])
    if (/^en([_-]|$)/i.test(voice.lang || ''))
      unique.set(announcerVoiceKey(voice), voice);
  return [...unique.values()].sort(
    (a, b) =>
      voiceScore(b) - voiceScore(a) ||
      String(a.name).localeCompare(String(b.name))
  );
}

export function selectAnnouncementVoice(voices, preference = '') {
  const english = englishAnnouncementVoices(voices);
  return (
    english.find((voice) => announcerVoiceKey(voice) === preference) ||
    english.find((voice) => voiceScore(voice) >= 0) ||
    null
  );
}

// Speak complete announcement sentences rather than on-screen separators and
// block capitals. Keep the report's facts; only the delivery wording changes.
export function announcementScript(story) {
  const sentence = String(story.script || story.headline || '')
    .replace(
      /^\s*city\s*wire(?:\s+(?:public service|update|live))?[.,:]?\s*/i,
      ''
    )
    .replace(/\s*[/|]\s*/g, '. ')
    .replace(/\s*[·•]\s*/g, ', ')
    .replace(/&/g, ' and ')
    .replace(/\b[A-Z][A-Z'-]{2,}\b/g, (word) =>
      ['NPC', 'ID', 'AI', 'FM', 'AM'].includes(word)
        ? word
        : word[0] + word.slice(1).toLowerCase()
    )
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?])/g, '$1')
    .replace(/(?:\.\s*){2,}/g, '. ')
    .trim();
  const body = sentence
    ? sentence[0].toUpperCase() + sentence.slice(1)
    : 'Further information will follow.';
  return `Your attention, please. ${story.live ? 'A Citywire update.' : 'A Citywire public information announcement.'} ${body}${/[.!?]$/.test(body) ? '' : '.'}`;
}
