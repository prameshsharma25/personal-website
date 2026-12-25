import { build } from 'esbuild';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const outputDirectory = path.resolve('public/cell-atlas');
const assetsDirectory = path.join(outputDirectory, 'assets');

await rm(outputDirectory, { recursive: true, force: true });
await mkdir(assetsDirectory, { recursive: true });

await build({
  entryPoints: ['cell-atlas-app/src/bootstrap.js'],
  outfile: path.join(assetsDirectory, 'cell-atlas.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2020',
  legalComments: 'none',
});

await build({
  entryPoints: ['cell-atlas-app/src/site.css'],
  outfile: path.join(assetsDirectory, 'cell-atlas.css'),
  bundle: true,
  minify: true,
});

const html = await readFile('cell-atlas-app/index.html', 'utf8');
if (
  !html.includes('<div id="app">') ||
  !html.includes('<script type="module" src="/src/main.js"></script>')
) {
  throw new Error('Cell Atlas HTML is missing its app root or entry script.');
}
const builtHtml = html
  .replace('<div id="app">', '<div id="app" class="atlasApp">')
  .replace(
    '</head>',
    '    <link rel="stylesheet" href="/cell-atlas/assets/cell-atlas.css" />\n  </head>'
  )
  .replace(
    '<script type="module" src="/src/main.js"></script>',
    '<script type="module" src="/cell-atlas/assets/cell-atlas.js"></script>'
  );

await writeFile(path.join(outputDirectory, 'index.html'), builtHtml);
