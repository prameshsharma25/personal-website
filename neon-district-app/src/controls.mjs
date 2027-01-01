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
  ['KeyQ', 'Guard / timed parry'],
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
  // Adding guard must not erase controls saved by earlier builds, including
  // players who already assigned Q to movement or another action.
  if (raw.KeyQ === undefined) {
    const legacy = ACTIONS.filter(([action]) => action !== 'KeyQ');
    const values = legacy.map(([action]) => raw[action]);
    if (
      values.every((code) => typeof code === 'string' && allowedKey(code)) &&
      new Set(values).size === values.length
    ) {
      const guardKey = [
        'KeyQ',
        'KeyV',
        'KeyB',
        'KeyZ',
        'KeyG',
        ...Array.from(
          { length: 26 },
          (_, i) => `Key${String.fromCharCode(65 + i)}`
        ),
      ].find((code) => !values.includes(code));
      return {
        ...Object.fromEntries(legacy.map(([action]) => [action, raw[action]])),
        KeyQ: guardKey,
      };
    }
  }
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
