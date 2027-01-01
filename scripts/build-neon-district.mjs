import { build } from 'esbuild';
import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, '..');
const source = resolve(root, 'neon-district-app');
const destination = resolve(root, 'public/games/neon-district');
await mkdir(destination, { recursive: true });
// Serve optimized exports only; editable Blender sources stay in the repository.
await mkdir(resolve(destination, 'assets'), { recursive: true });
await cp(
  resolve(source, 'assets/models'),
  resolve(destination, 'assets/models'),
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
  .replace('./src/bootstrap.js', `./runtime/${entryName}`);
await writeFile(resolve(destination, 'index.html'), html);
await copyFile(
  resolve(source, 'src/style.css'),
  resolve(destination, 'style.css')
);
const threeRoot = resolve(dirname(require.resolve('three-neon')), '..');
await copyFile(
  resolve(threeRoot, 'LICENSE'),
  resolve(destination, 'THREE-LICENSE.txt')
);
console.log(
  'VEILRUN ready: local WebGPU engine, Blender architecture, fonts, and game runtime.'
);
