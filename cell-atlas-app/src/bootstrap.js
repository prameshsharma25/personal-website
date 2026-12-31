import { mountCellAtlas } from './main.js';

const root = document.getElementById('app');
if (!root) throw new Error('Cell atlas app root was not found.');
try {
  mountCellAtlas(root);
} catch {
  const message = document.createElement('section');
  message.className = 'atlasUnavailable';
  message.setAttribute('role', 'status');
  message.innerHTML = '<h1>The 3D cell viewer couldn’t start</h1><p>This viewer needs WebGL. Try enabling hardware acceleration or using another browser.</p><a href="/resources">Explore biology lessons →</a>';
  root.replaceChildren(message);
}
