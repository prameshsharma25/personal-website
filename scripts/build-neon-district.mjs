import { build } from 'esbuild';
import {
  copyFile,
  cp,
  mkdir,
  readFile,
  writeFile,
  readdir,
  rm,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, '..');
const source = resolve(root, 'neon-district-app');
const destination = resolve(root, 'public/games/neon-district');
await mkdir(destination, { recursive: true });
// Serve optimized exports only; editable Blender sources stay in the repository.
await mkdir(resolve(destination, 'assets'), { recursive: true });
// Keep only exported models present in the source kit after a version upgrade.
// Retain content-hashed runtime bundles so an already-open page can finish loading.
const currentModels = new Set(await readdir(resolve(source, 'assets/models')));
for (const name of await readdir(resolve(destination, 'assets/models')).catch(
  () => []
)) {
  if (name.endsWith('.glb') && !currentModels.has(name)) {
    await rm(resolve(destination, 'assets/models', name));
  }
}
await cp(
  resolve(source, 'assets/models'),
  resolve(destination, 'assets/models'),
  { recursive: true }
);
await cp(
  resolve(source, 'assets/advertising'),
  resolve(destination, 'assets/advertising'),
  { recursive: true }
);
await copyFile(
  resolve(source, 'assets/manifest.json'),
  resolve(destination, 'assets/manifest.json')
);
await copyFile(
  resolve(source, 'assets/LICENSE.txt'),
  resolve(destination, 'assets/LICENSE.txt')
);
const result = await build({
  entryPoints: [resolve(source, 'src/bootstrap.js')],
  outdir: resolve(destination, 'runtime'),
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: process.env.NEON_PROFILE !== '1',
  entryNames: '[name]-[hash]',
  chunkNames: '[name]-[hash]',
  alias: { three: 'three-neon' },
  metafile: true,
  legalComments: 'eof',
});
const entry = Object.entries(result.metafile.outputs).find(([, info]) =>
  info.entryPoint?.endsWith('/bootstrap.js')
);
if (!entry) throw new Error('VEILRUN entry bundle was not emitted.');
const entryName = entry[0].split('/').pop();
const html = (await readFile(resolve(source, 'index.html'), 'utf8'))
  .replace('./src/style.css', './style.css')
  .replace('./src/dispatch.css', './dispatch.css')
  .replace('./src/vehicle-instruments.css', './vehicle-instruments.css')
  .replace('./src/navigation-panel.css', './navigation-panel.css')
  .replace('./src/bootstrap.js', `./runtime/${entryName}`);
await writeFile(resolve(destination, 'index.html'), html);
await copyFile(
  resolve(source, 'src/style.css'),
  resolve(destination, 'style.css')
);
await copyFile(
  resolve(source, 'src/dispatch.css'),
  resolve(destination, 'dispatch.css')
);
await copyFile(
  resolve(source, 'src/vehicle-instruments.css'),
  resolve(destination, 'vehicle-instruments.css')
);
await copyFile(
  resolve(source, 'src/navigation-panel.css'),
  resolve(destination, 'navigation-panel.css')
);
const threeRoot = resolve(dirname(require.resolve('three-neon')), '..');
await copyFile(
  resolve(threeRoot, 'LICENSE'),
  resolve(destination, 'THREE-LICENSE.txt')
);
console.log(
  'VEILRUN ready: local WebGPU engine, Blender architecture, fonts, and game runtime.'
);
