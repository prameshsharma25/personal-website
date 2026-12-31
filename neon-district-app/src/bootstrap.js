// Keep the recovery UI independent of the graphics engine and its module load.
const loading = document.getElementById('loading-screen');
let failed = false;

function notifyHost(type) {
  if (window.parent !== window) {
    window.parent.postMessage(
      { source: 'neon-district', type },
      window.location.origin
    );
  }
}

function showFailure(error) {
  if (failed) return;
  failed = true;
  window.dispatchEvent(new Event('neon-fatal'));
  console.error('Neon District could not run.', error);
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
