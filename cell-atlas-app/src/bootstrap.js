import { mountCellAtlas } from './main.js';

const root = document.getElementById('app');
if (!root) throw new Error('Cell atlas app root was not found.');
mountCellAtlas(root);
