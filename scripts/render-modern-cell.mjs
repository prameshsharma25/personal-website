// Render the modern-cell fallback from the live journey's anatomy and camera.
// CHROME_PATH=/path/to/chrome node scripts/render-modern-cell.mjs
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bundle = await build({
  entryPoints: [path.join(root, 'lib/life-scene.js')],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'Biology',
});
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 1000 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  await page.setContent(
    '<html><body style="margin:0"><div id="cell" style="width:1200px;height:1000px"></div><style>canvas{display:block;width:100%;height:100%}</style></body></html>'
  );
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const uri = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        window.study = Biology.mountLifeScene(
          document.getElementById('cell'),
          'journey',
          () => reject(new Error('Could not render the modern cell')),
          () =>
            resolve(
              document.querySelector('canvas').toDataURL('image/webp', 0.94)
            )
        );
        window.study.update({ chapter: 5, running: false });
      })
  );
  const bytes = Buffer.from(uri.split(',')[1], 'base64');
  await writeFile(path.join(root, 'public/images/biology/modern.webp'), bytes);
  await page.evaluate(() => window.study.dispose());
  console.log(`Rendered modern cell: ${bytes.length} bytes.`);
} finally {
  await browser.close();
}
