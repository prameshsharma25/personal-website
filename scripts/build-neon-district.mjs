import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, '..');
const source = resolve(root, 'neon-district-app');
const destination = resolve(root, 'public/games/neon-district');
await mkdir(destination, { recursive: true });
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
if (!entry) throw new Error('Neon District entry bundle was not emitted.');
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
  'Neon District ready: local Three.js 0.188.0, fonts, and game runtime.'
);
