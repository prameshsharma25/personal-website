export const CONTROL_KEY = 'veilrun-controls-v1';
export const ACTIONS = Object.freeze([
  ['KeyW', 'Forward'],
  ['KeyS', 'Backward'],
  ['KeyA', 'Left'],
  ['KeyD', 'Right'],
  ['ShiftLeft', 'Sprint / boost'],
  ['Space', 'Jump / release'],
  ['KeyE', 'Interact'],
  ['KeyF', 'Grapple'],
  ['KeyC', 'Vehicle camera'],
  ['KeyR', 'Recover'],
  ['KeyH', 'Guide'],
  ['Digit1', 'Hands'],
  ['Digit2', 'Grapple equipment'],
  ['Digit3', 'Katana'],
  ['KeyX', 'Attack'],
  ['KeyT', 'Weather'],
]);
export const DEFAULT_BINDINGS = Object.freeze(
  Object.fromEntries(ACTIONS.map(([code]) => [code, code]))
);
export function displayKey(code) {
  return code
    .replace(/^Key|^Digit/, '')
    .replace('ShiftLeft', 'Shift')
    .replace('ShiftRight', 'Right Shift')
    .replace('Arrow', '')
    .replace('Space', 'Space');
}
export function allowedKey(code) {
  return /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|ShiftLeft|ShiftRight)$/.test(
    code
  );
}
export function normalizeBindings(raw) {
  const result = { ...DEFAULT_BINDINGS };
  if (!raw || typeof raw !== 'object') return result;
  const entries = ACTIONS.map(([action]) => [action, raw[action]]);
  if (
    entries.every(([, code]) => typeof code === 'string' && allowedKey(code)) &&
    new Set(entries.map(([, code]) => code)).size === entries.length
  )
    return Object.fromEntries(entries);
  return result;
}
export function remapBinding(bindings, action, physical) {
  if (!(action in DEFAULT_BINDINGS) || !allowedKey(physical))
    throw new Error(
      'Choose a letter, number, arrow, Space or Shift. Esc stays reserved for pause.'
    );
  const result = { ...bindings };
  const existing = Object.keys(result).find((key) => result[key] === physical);
  if (existing) result[existing] = result[action];
  result[action] = physical;
  return result;
}
export function canonicalKey(bindings, physical) {
  const match = Object.keys(bindings).find((key) => bindings[key] === physical);
  if (match) return match;
  return physical in DEFAULT_BINDINGS ? null : physical;
}
