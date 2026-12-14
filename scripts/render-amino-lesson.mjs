// Reproduce lesson stills from deposited coordinates using the same renderer as the page.
// CHROME_PATH=/path/to/chrome node scripts/render-amino-lesson.mjs
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bundle = await build({
  entryPoints: [path.join(root, 'lib/amino-acids.ts')],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'AminoLesson',
});
const pdb = await readFile(
  path.join(root, 'public/tools/protein-annotations/1LYZ.pdb'),
  'utf8'
);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
try {
  const page = await browser.newPage({ viewport: { width: 600, height: 520 } });
  await page.setContent(
    '<html><body style="margin:0;background:transparent"><div id="model" style="position:relative;width:600px;height:520px"></div></body></html>'
  );
  await page.addScriptTag({
    path: path.join(root, 'public/vendor/3dmol/3Dmol-3.0.0.min.js'),
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const images = await page.evaluate((pdb) => {
    const host = document.getElementById('model');
    const viewer = window.$3Dmol.createViewer(host, {
      backgroundAlpha: 0,
      antialias: true,
      cartoonQuality: 8,
      disableFog: true,
      nomouse: true,
    });
    viewer.setProjection('orthographic');
    viewer.addModel(AminoLesson.lysozymeProtein(pdb), 'pdb', { keepH: false });
    const initial = viewer.getView();
    const images = [];
    const views = [
      ...['chain', 'function', 'site'].map((scene) => ({
        scene,
        selected: 'serine',
      })),
      ...AminoLesson.aminoAcids.map((amino) => ({
        scene: 'sidechain',
        selected: amino.key,
      })),
    ];
    for (const { scene, selected } of views) {
      viewer.setView(initial);
      AminoLesson.styleAminoModel(viewer, scene, selected);
      AminoLesson.frameAminoModel(viewer, scene, selected, 600, 520);
      viewer.render();
      images.push({
        name: AminoLesson.aminoPoster(scene, selected).split('/').pop(),
        uri: host.querySelector('canvas').toDataURL('image/webp', 0.95),
      });
    }
    viewer.destroy();
    return images;
  }, pdb);
  const destination = path.join(root, 'public/images/biology');
  await mkdir(destination, { recursive: true });
  for (const image of images)
    await writeFile(
      path.join(destination, image.name),
      Buffer.from(image.uri.split(',')[1], 'base64')
    );
  console.log(`Rendered ${images.length} molecular views from 1LYZ.`);
} finally {
  await browser.close();
}
