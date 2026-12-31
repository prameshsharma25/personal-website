// Render the header's biconcave blood cell as a small, transparent local asset.
// CHROME_PATH=/path/to/chrome node scripts/render-blood-cell-mark.mjs
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bundle = await build({
  stdin: {
    contents: `
      import * as THREE from 'three';
      import { createRedBloodCellGeometry } from './lib/red-blood-cell.js';
      export function renderMark() {
        const renderer = new THREE.WebGLRenderer({alpha:true,antialias:true});
        renderer.setSize(256,256);
        renderer.setPixelRatio(2);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        const scene = new THREE.Scene();
        const camera = new THREE.OrthographicCamera(-1.16,1.16,1.16,-1.16,0.1,20);
        camera.position.set(0,0,8);
        const geometry = createRedBloodCellGeometry();
        const material = new THREE.MeshPhysicalMaterial({
          color:'#367ba2',roughness:.4,metalness:0,clearcoat:.3,side:THREE.DoubleSide
        });
        const cell = new THREE.Mesh(geometry,material);
        cell.rotation.set(.6,-.4,-.3);
        scene.add(cell);
        scene.add(new THREE.HemisphereLight('#fff8ed','#3e6581',2.1));
        const key = new THREE.DirectionalLight('#ffffff',3.3);
        key.position.set(-4,7,8);
        scene.add(key);
        const fill = new THREE.DirectionalLight('#b9e0f0',1.5);
        fill.position.set(5,-1,4);
        scene.add(fill);
        renderer.render(scene,camera);
        const image = renderer.domElement.toDataURL('image/webp',.96);
        geometry.dispose();material.dispose();renderer.dispose();renderer.forceContextLoss();
        return image;
      }
    `,
    resolveDir: root,
  },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'BloodCell',
});
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
try {
  const page = await browser.newPage();
  await page.setContent('<html><body></body></html>');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const uri = await page.evaluate(() => BloodCell.renderMark());
  const bytes = Buffer.from(uri.split(',')[1], 'base64');
  const output = path.join(root, 'public/images/brand/blood-cell-mark.webp');
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, bytes);
  console.log(`Rendered blood-cell mark: ${bytes.length} bytes.`);
} finally {
  await browser.close();
}
