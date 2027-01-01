// Keep the recovery UI independent of the graphics engine and its module load.
const loading = document.getElementById('loading-screen');
let failed = false;

// Transient notices should not occupy the aiming area for the rest of a shift.
const toast = document.getElementById('center-toast');
let toastTimer;
const toastObserver = new MutationObserver(() => {
  if (!toast || toast.classList.contains('hidden')) return;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('hidden'), 4500);
});
if (toast)
  toastObserver.observe(toast, {
    childList: true,
    attributes: true,
    attributeFilter: ['class'],
  });
window.addEventListener(
  'pagehide',
  () => {
    toastObserver.disconnect();
    clearTimeout(toastTimer);
  },
  { once: true }
);

// The first-delivery card goes away when a job starts, without interrupting play.
const onboarding = document.getElementById('dispatch-onboarding');
document.getElementById('dismiss-onboarding')?.addEventListener('click', () => {
  onboarding?.classList.add('hidden');
});
const courierPanel = document.getElementById('courier-panel');
const onboardingObserver = new MutationObserver(() => {
  if (courierPanel && !courierPanel.classList.contains('hidden')) {
    onboarding?.classList.add('hidden');
    onboardingObserver.disconnect();
  }
});
if (courierPanel)
  onboardingObserver.observe(courierPanel, {
    attributes: true,
    attributeFilter: ['class'],
  });
window.addEventListener('pagehide', () => onboardingObserver.disconnect(), {
  once: true,
});

const guide = document.getElementById('help');
const guideClose = document.getElementById('help-close');
const guideObserver = new MutationObserver(() => {
  if (guide && !guide.classList.contains('hidden')) guideClose?.focus();
});
if (guide)
  guideObserver.observe(guide, {
    attributes: true,
    attributeFilter: ['class'],
  });
document.addEventListener(
  'keydown',
  (event) => {
    if (!guide || guide.classList.contains('hidden')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      guideClose?.click();
      document.getElementById('pause-hint')?.focus();
    } else if (event.key === 'Tab') {
      // The guide currently has one focusable action: close and return to play.
      event.preventDefault();
      guideClose?.focus();
    }
  },
  true
);
window.addEventListener('pagehide', () => guideObserver.disconnect(), {
  once: true,
});

function notifyHost(type) {
  if (window.parent !== window) {
    window.parent.postMessage(
      { source: 'neon-district', type },
      window.location.origin
    );
  }
}

// The host frame gets its space back while the player controls the camera.
// Pointer capture is also released by the browser on Escape, blur or a guide.
function notifyCapture() {
  notifyHost(document.pointerLockElement ? 'playing' : 'paused');
}
document.addEventListener('pointerlockchange', notifyCapture);
window.addEventListener(
  'pagehide',
  () => document.removeEventListener('pointerlockchange', notifyCapture),
  { once: true }
);

function showFailure(error) {
  if (failed) return;
  failed = true;
  window.dispatchEvent(new Event('neon-fatal'));
  console.error('VEILRUN could not run.', error);
  document.exitPointerLock?.();
  document.getElementById('intro').classList.add('hidden');
  loading.classList.remove('hidden');
  loading.classList.add('load-failed');
  loading.setAttribute('role', 'alert');
  loading.querySelector('p').textContent = 'THE CITY COULD NOT START';
  loading.querySelector('small').textContent =
    'Try again with graphics acceleration enabled, or use WebGL compatibility mode.';
  document.getElementById('load-recovery').classList.remove('hidden');
  notifyHost('error');
}

document
  .getElementById('retry-load')
  .addEventListener('click', () => location.reload());
document.getElementById('retry-webgl').addEventListener('click', () => {
  const url = new URL(location.href);
  url.searchParams.set('renderer', 'webgl');
  location.replace(url.href);
});
window.addEventListener('error', (event) =>
  showFailure(event.error || event.message)
);
window.addEventListener('unhandledrejection', (event) =>
  showFailure(event.reason)
);
window.addEventListener('neon-ready', () => notifyHost('ready'), {
  once: true,
});

try {
  await document.fonts.ready;
  await import('./main.js');
} catch (error) {
  showFailure(error);
}
