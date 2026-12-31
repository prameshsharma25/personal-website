// Reproduce the anatomy poster using the same geometry as the About page.
// CHROME_PATH=/path/to/chrome node scripts/render-molecular-scale.mjs
// For the adjacent protein: node scripts/render-project-structures.mjs pyruvateKinase
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bundle = await build({
  entryPoints: [path.join(root, 'lib/molecular-scale-scene.js')],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'ScaleStudy',
});
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1000, height: 700 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
  });
  await page.setContent(
    '<html><body style="margin:0;background:transparent"><div id="anatomy" style="position:relative;width:600px;height:430px"></div><style>canvas{width:100%;height:100%;display:block}</style></body></html>'
  );
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const uri = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        window.study = ScaleStudy.mountScaleAnatomy(
          document.getElementById('anatomy'),
          () =>
            resolve(
              document.querySelector('canvas').toDataURL('image/webp', 0.94)
            ),
          () => reject(new Error('Could not render the anatomy poster'))
        );
      })
  );
  const output = path.join(root, 'public/images/biology/cell-to-person.webp');
  await mkdir(path.dirname(output), { recursive: true });
  const bytes = Buffer.from(uri.split(',')[1], 'base64');
  await writeFile(output, bytes);
  await page.evaluate(() => window.study.dispose());
  console.log(`Rendered anatomy poster: ${bytes.length} bytes.`);
} finally {
  await browser.close();
}
