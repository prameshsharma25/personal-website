import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(resolve(process.cwd(), 'package.json'));
const { chromium } = require('@playwright/test');
if (!process.argv[2])
  throw new Error('Provide the directory containing batch.json.');
const base = resolve(process.argv[2]);
const engineRoot = resolve('public/tools/amyloid-device/v1');
const allowed = new Set(['engine.json', 'package.zip', 'analysis.py']);
const server = createServer(async (req, res) => {
  try {
    const name = new URL(req.url, 'http://localhost').pathname;
    if (name === '/') {
      res.setHeader('Content-Type', 'text/html');
      res.end('<!doctype html><title>Prediction Compatibility Check</title>');
      return;
    }
    const file =
      name === '/worker.mjs'
        ? fileURLToPath(new URL('./analyze-worker.mjs', import.meta.url))
        : name.startsWith('/engine/') && allowed.has(name.slice(8))
          ? resolve(engineRoot, name.slice(8))
          : null;
    if (!file) throw new Error('Not allowed');
    res.setHeader(
      'Content-Type',
      {
        '.mjs': 'text/javascript',
        '.json': 'application/json',
        '.py': 'text/plain',
      }[extname(file)] || 'application/octet-stream'
    );
    res.end(await readFile(file));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const report = { results: [], networkWrites: [] };
const batch = JSON.parse(await readFile(resolve(base, 'batch.json'), 'utf8'));
if (!batch.complete) throw new Error('Finish the prediction batch first.');
const inputs = await Promise.all(
  batch.records.map(async (record) => ({
    id: record.id,
    pdb: await readFile(
      resolve(base, record.engine, record.id + '.pdb'),
      'utf8'
    ),
  }))
);
let browser;
const save = () =>
  writeFile(
    resolve(base, 'pipeline-compatibility.json'),
    JSON.stringify(report, null, 2)
  );
const timer = setTimeout(() => void browser?.close(), 15 * 60 * 1000);
try {
  browser = await chromium.launch({
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
  });
  const page = await browser.newPage();
  page.on('request', (r) => {
    if (r.method() !== 'GET')
      report.networkWrites.push({ method: r.method(), url: r.url() });
  });
  await page.exposeFunction('reportAnalysis', async (data) => {
    if (data.kind === 'result') {
      report.results.push(data.record);
      console.log(data.record.id, JSON.stringify(data.record.result));
    }
    if (data.kind === 'metadata') report.engine = data.engine;
    if (data.kind === 'log') console.log(data.message);
    if (data.kind === 'error') report.error = data.message;
    if (data.kind === 'done') report.complete = true;
    await save();
  });
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(
    (inputs) =>
      new Promise((resolve, reject) => {
        const worker = new Worker('/worker.mjs', { type: 'module' });
        worker.onmessage = async ({ data }) => {
          await window.reportAnalysis(data);
          if (data.kind === 'done') {
            worker.terminate();
            resolve();
          }
          if (data.kind === 'error') {
            worker.terminate();
            reject(new Error(data.message));
          }
        };
        worker.onerror = (e) => {
          worker.terminate();
          reject(new Error(e.message));
        };
        worker.postMessage(inputs);
      }),
    inputs
  );
} catch (e) {
  report.error = String(e.stack);
  console.error(e);
  process.exitCode = 1;
} finally {
  clearTimeout(timer);
  await browser?.close();
  await new Promise((r) => server.close(r));
  await save();
}
