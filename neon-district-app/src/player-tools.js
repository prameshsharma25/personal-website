import {
  ACTIONS,
  CONTROL_KEY,
  DEFAULT_BINDINGS,
  normalizeBindings,
  remapBinding,
  canonicalKey,
  displayKey,
} from './controls.mjs';
import { parseSaveFile, serializeSave, writeSave } from './save.mjs';

export function installPlayerTools({ getSave, pause }) {
  let bindings;
  try {
    bindings = normalizeBindings(JSON.parse(localStorage.getItem(CONTROL_KEY)));
  } catch {
    bindings = { ...DEFAULT_BINDINGS };
  }
  const panel = document.createElement('details');
  panel.id = 'player-tools';
  panel.innerHTML =
    '<summary>Controls &amp; save files</summary><p>Choose an action, then press a new key. Occupied keys swap. Esc always pauses.</p><div id="binding-grid"></div><button id="reset-controls" type="button">Restore default controls</button><div class="save-actions"><button id="export-save" type="button">Download save</button><label class="import-save-label" for="import-save">Choose save file<input id="import-save" type="file" accept=".json,application/json"></label><button id="confirm-import" type="button" hidden>Load this save</button></div><p id="player-tools-status" role="status" aria-live="polite"></p><small>Loading a file replaces this browser’s progress. Download a backup first.</small>';
  document.getElementById('pause-settings').append(panel);
  const status = panel.querySelector('#player-tools-status');
  const buttons = new Map();
  let capturing = null;
  let pending = null;
  const originalHints = new Map();
  const refresh = () => {
    for (const [action, button] of buttons)
      button.textContent =
        capturing === action ? 'Press a key…' : displayKey(bindings[action]);
    for (const element of document.querySelectorAll('kbd')) {
      if (!originalHints.has(element))
        originalHints.set(element, element.textContent.trim());
      const original = originalHints.get(element);
      element.textContent = original
        .split(/(\s+|\/)/)
        .map((token) => {
          const action = ACTIONS.find(
            ([code]) => displayKey(code).toUpperCase() === token.toUpperCase()
          );
          return action ? displayKey(bindings[action[0]]) : token;
        })
        .join('');
    }
  };
  for (const [action, label] of ACTIONS) {
    const row = document.createElement('label');
    const text = document.createElement('span');
    text.textContent = label;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.action = action;
    button.setAttribute('aria-label', `Remap ${label}`);
    button.addEventListener('click', () => {
      pause();
      capturing = action;
      status.textContent = `Press a key for ${label}. Esc cancels.`;
      refresh();
    });
    row.append(text, button);
    panel.querySelector('#binding-grid').append(row);
    buttons.set(action, button);
  }
  const saveBindings = () => {
    try {
      localStorage.setItem(CONTROL_KEY, JSON.stringify(bindings));
    } catch {
      status.textContent =
        'Controls changed for this session; browser storage is unavailable.';
    }
    refresh();
  };
  document.addEventListener(
    'keydown',
    (event) => {
      if (capturing) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.code === 'Escape') {
          capturing = null;
          status.textContent = 'Remapping canceled.';
          refresh();
          return;
        }
        try {
          bindings = remapBinding(bindings, capturing, event.code);
          capturing = null;
          status.textContent = 'Controls updated.';
          saveBindings();
        } catch (error) {
          status.textContent = error.message;
        }
        return;
      }
      if (
        event.target instanceof Element &&
        event.target.closest('input,select,textarea,button') &&
        !event.target.closest('#death-overlay') &&
        !(
          event.target.closest('#city-navigation, #navigation-toggle') &&
          !event.target.closest('input,select,textarea')
        )
      )
        return;
      // Navigation's hotkey still works on its buttons, while arrows/Space
      // retain their native menu behavior even when mapped to movement.
      if (
        event.target instanceof Element &&
        event.target.closest('#city-navigation, #navigation-toggle') &&
        canonicalKey(bindings, event.code) !== 'KeyM' &&
        event.code !== 'KeyM'
      )
        return;
      const code = canonicalKey(bindings, event.code);
      if (code === null) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (code !== event.code)
        Object.defineProperty(event, 'code', { value: code });
    },
    true
  );
  document.addEventListener(
    'keyup',
    (event) => {
      const code = canonicalKey(bindings, event.code);
      if (code === null) {
        event.stopImmediatePropagation();
        return;
      }
      if (code !== event.code)
        Object.defineProperty(event, 'code', { value: code });
    },
    true
  );
  panel.querySelector('#reset-controls').addEventListener('click', () => {
    bindings = { ...DEFAULT_BINDINGS };
    capturing = null;
    status.textContent = 'Default controls restored.';
    saveBindings();
  });
  panel.querySelector('#export-save').addEventListener('click', () => {
    try {
      const url = URL.createObjectURL(
        new Blob([serializeSave(getSave())], { type: 'application/json' })
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = 'veilrun-save.json';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent =
        'Save downloaded. Keep it to restore progress or move to another browser.';
    } catch {
      status.textContent =
        'The save could not be downloaded. Your progress has not changed.';
    }
  });
  panel
    .querySelector('#import-save')
    .addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      pending = null;
      panel.querySelector('#confirm-import').hidden = true;
      if (!file) return;
      try {
        if (file.size > 131072)
          throw new Error('Choose a save smaller than 128 KB.');
        pending = parseSaveFile(await file.text());
        status.textContent = `Ready to load: ${pending.credits} credits, ${pending.completed} deliveries. Your current progress has not changed.`;
        panel.querySelector('#confirm-import').hidden = false;
      } catch (error) {
        status.textContent = error.message;
      }
      event.target.value = '';
    });
  panel.querySelector('#confirm-import').addEventListener('click', () => {
    if (!pending) return;
    try {
      if (!writeSave(localStorage, pending))
        throw new Error(
          'Browser storage is unavailable. Your current save has not changed.'
        );
      // Suppress the old session's pagehide autosave before loading imported state.
      window.dispatchEvent(new Event('veilrun-import-save'));
      location.reload();
    } catch (error) {
      status.textContent = error.message;
    }
  });
  refresh();
  return { getBindings: () => ({ ...bindings }) };
}
