// Regenerate both fallback images from the same scenes used on the homepage.
// CHROME_PATH=/path/to/chrome node scripts/render-protocell-studies.mjs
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
  for (const [chapter, name] of [
    [2, 'protocell'],
    [3, 'chemistry'],
  ]) {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 1000 },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    });
    await page.setContent(
      '<html><body style="margin:0"><div id="study" style="width:1200px;height:1000px"></div><style>canvas{display:block;width:100%;height:100%}</style></body></html>'
    );
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const uri = await page.evaluate(
      (chapter) =>
        new Promise((resolve, reject) => {
          window.study = Biology.mountLifeScene(
            document.getElementById('study'),
            'journey',
            () => reject(new Error('Could not render the protocell study')),
            () =>
              resolve(
                document.querySelector('canvas').toDataURL('image/webp', 0.94)
              )
          );
          window.study.update({ chapter, running: false });
        }),
      chapter
    );
    const bytes = Buffer.from(uri.split(',')[1], 'base64');
    await writeFile(
      path.join(root, `public/images/biology/${name}.webp`),
      bytes
    );
    await page.evaluate(() => window.study.dispose());
    await page.close();
    console.log(`Rendered ${name}: ${bytes.length} bytes.`);
  }
} finally {
  await browser.close();
}
