// Run from the repo root: node experiments/amyloid-gpu/run.mjs
// Real browser GPU only. No production changes, secrets, or private structures.
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { createHash } from 'node:crypto';
import os from 'node:os';

const root = process.cwd();
const output = resolve(process.env.BENCHMARK_OUTPUT || '.local/amyloid-gpu-benchmark.json');
const settings = {
  repeats: Number(process.env.BENCHMARK_REPEATS || 3),
  kernelRepeats: 3,
  fixtures: [
    { id: '2beg-predicted', path: 'tools/amyloid-example/2beg.pdb' },
    { id: '6qjh-predicted', path: 'tools/amyloid-example/6qjh.pdb' },
    { id: '2LMN-deposited', path: 'structures/amyloid/2LMN-model1.pdb' },
  ],
};
if (!Number.isInteger(settings.repeats) || settings.repeats < 1 || settings.repeats > 10) throw new Error('Invalid repeats');
const hashes = {};
for (const name of ['profile.py', 'surface.mjs', 'surface.wgsl', 'worker.mjs', 'run.mjs']) {
  hashes[name] = createHash('sha256').update(await readFile(resolve(root, 'experiments/amyloid-gpu', name))).digest('hex');
}
for (const fixture of settings.fixtures) {
  fixture.sha256 = createHash('sha256').update(await readFile(resolve(root, 'public', fixture.path))).digest('hex');
}
const report = { date: new Date().toISOString(), hardware: { cpu: os.cpus()[0].model, logicalCores: os.cpus().length, ramGiB: os.totalmem() / 1024 ** 3 }, settings, hashes, trials: [], validations: [] };
await mkdir(resolve(output, '..'), { recursive: true });
const save = () => writeFile(output, JSON.stringify(report, null, 2) + '\n');
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/') {
      response.setHeader('Content-Type', 'text/html');
      response.end('<!doctype html><title>Amyloid GPU Benchmark</title><p>Isolated benchmark</p>');
      return;
    }
    if (!pathname.startsWith('/experiments/amyloid-gpu/') && !pathname.startsWith('/public/tools/amyloid-device/v1/') && !settings.fixtures.some(f => pathname === `/public/${f.path}`)) throw new Error('Not allowed');
    const file = resolve(root, `.${pathname}`);
    if (!file.startsWith(root + sep)) throw new Error('Invalid path');
    response.setHeader('Content-Type', { '.mjs': 'text/javascript', '.json': 'application/json', '.py': 'text/plain', '.wgsl': 'text/plain' }[extname(file)] || 'application/octet-stream');
    response.end(await readFile(file));
  } catch { response.statusCode = 404; response.end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
let writeQueue = Promise.resolve();
const watchdog = setTimeout(() => { console.error('Benchmark exceeded 15 minutes'); void browser?.close(); }, 15 * 60 * 1000);
try {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  const page = await browser.newPage();
  await page.exposeFunction('reportBenchmark', data => {
    if (data.kind === 'metadata') report.metadata = data.metadata;
    if (data.kind === 'trial') { report.trials.push(data.trial); console.log(`${data.trial.fixture.id} trial ${data.trial.trial + 1}: ${(data.trial.profile.total_ms / 1000).toFixed(2)}s, surface ${(data.trial.profile.stages.surface_ms / 1000).toFixed(2)}s`); }
    if (data.kind === 'log') console.log(data.message);
    if (data.kind === 'validation') report.validations.push(data.validation);
    if (data.kind === 'error') { report.error = data.message; console.error(data.message); }
    if (data.kind === 'done') report.complete = true;
    writeQueue = writeQueue.then(save);
    return writeQueue;
  });
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(async settings => {
    await new Promise((resolve, reject) => {
      const worker = new Worker('/experiments/amyloid-gpu/worker.mjs', { type: 'module' });
      worker.onmessage = async ({ data }) => {
        await window.reportBenchmark(data);
        if (data.kind === 'done') { worker.terminate(); resolve(); }
        if (data.kind === 'error') { worker.terminate(); reject(new Error(data.message)); }
      };
      worker.onerror = error => { worker.terminate(); reject(new Error(error.message)); };
      worker.postMessage(settings);
    });
  }, settings);
} catch (error) { report.error = String(error); process.exitCode = 1; }
finally { clearTimeout(watchdog); await browser?.close(); await new Promise(resolve => server.close(resolve)); await writeQueue; await save(); console.log(`Results: ${output}`); }
