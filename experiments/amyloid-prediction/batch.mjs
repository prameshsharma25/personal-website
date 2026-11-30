// Real production worker, stock Chrome hardware GPU, 25 seeds per engine.
// Run from the website root. No application environment or credentials used.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import {
  EXAMPLE,
  SETTINGS,
} from '../../public/tools/amyloid-prediction/v1/protocol.mjs';
const require = createRequire(resolve('package.json'));
const { chromium } = require('@playwright/test');
const output = resolve(
  process.env.PREDICTION_OUTPUT || '.local/amyloid-prediction-batch-20261129'
);
await mkdir(output, { recursive: true });
const root = resolve('public');
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/') {
      res.setHeader('Content-Type', 'text/html');
      res.end('<!doctype html><title>Amyloid GPU Batch Test</title>');
      return;
    }
    const file = resolve(root, '.' + pathname);
    if (!file.startsWith(root + '/tools/amyloid-prediction/v1/'))
      throw new Error('Forbidden');
    res.setHeader(
      'Content-Type',
      {
        '.mjs': 'text/javascript',
        '.json': 'application/json',
        '.txt': 'text/plain',
      }[extname(file)] || 'application/octet-stream'
    );
    res.end(await readFile(file));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(8719, '127.0.0.1', r));
const report = {
  config: {
    sequence: EXAMPLE.sequence,
    copies: EXAMPLE.copies,
    samples: Number(process.env.SAMPLES || 25),
    seed: 0,
    engines: (process.env.PREDICTION_ENGINES || 'colabfold,boltz2').split(','),
  },
  settings: SETTINGS,
  example: EXAMPLE,
  runtime: JSON.parse(
    await readFile(
      resolve(root, 'tools/amyloid-prediction/v1/runtime.json'),
      'utf8'
    )
  ),
  startedAt: new Date().toISOString(),
  records: [],
  networkWrites: [],
  errors: [],
};
const save = () =>
  writeFile(resolve(output, 'batch.json'), JSON.stringify(report, null, 2));
let browser;
try {
  browser = await chromium.launchPersistentContext(
    process.env.PREDICTION_PROFILE ||
      '/private/tmp/amyloid-prediction-batch-profile',
    {
      executablePath:
        process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      headless: true,
    }
  );
  const page = await browser.newPage();
  page.on('request', (request) => {
    if (request.method() !== 'GET')
      report.networkWrites.push({
        method: request.method(),
        url: request.url(),
      });
  });
  page.on('pageerror', (error) => report.errors.push(String(error)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text().slice(0, 500));
  });
  await page.exposeFunction('recordSample', async (record) => {
    await mkdir(resolve(output, record.engine), { recursive: true });
    await writeFile(
      resolve(output, record.engine, record.id + '.pdb'),
      record.pdb
    );
    await writeFile(
      resolve(output, record.engine, record.id + '.scores.json'),
      JSON.stringify(record.scores)
    );
    const { pdb, scores, ...metadata } = record;
    report.records.push({
      ...metadata,
      scores: {
        meanPlddt: scores.meanPlddt,
        ptm: scores.ptm,
        iptm: scores.iptm,
        selectedRecycle: scores.selectedRecycle,
      },
    });
    await save();
    console.log(
      record.id,
      (record.elapsedMs / 1000).toFixed(2) + 's',
      'pLDDT',
      scores.meanPlddt.toFixed(2)
    );
  });
  await page.goto('http://127.0.0.1:8719');
  report.browser = await browser.browser().version();
  const watchdog = setTimeout(() => void browser.close(), 45 * 60 * 1000);
  try {
    for (const engine of report.config.engines) {
      console.log('Starting', engine);
      await page.evaluate(
        ({ engine, config }) =>
          new Promise((resolve, reject) => {
            const worker = new Worker(
              '/tools/amyloid-prediction/v1/worker.mjs',
              { type: 'module' }
            );
            let writes = Promise.resolve();
            worker.onmessage = ({ data }) => {
              if (data.type === 'sample')
                writes = writes.then(() => window.recordSample(data.record));
              if (data.type === 'complete') {
                worker.terminate();
                writes.then(resolve, reject);
              }
              if (data.type === 'error') {
                worker.terminate();
                writes.finally(() => reject(new Error(data.message)));
              }
            };
            worker.onerror = (event) => {
              worker.terminate();
              reject(new Error(event.message));
            };
            worker.postMessage({
              type: 'run',
              requestId: engine,
              engine,
              config,
            });
          }),
        { engine, config: report.config }
      );
    }
    report.complete = true;
  } finally {
    clearTimeout(watchdog);
  }
} catch (error) {
  report.errors.push(String(error.stack));
  console.error(error);
  process.exitCode = 1;
} finally {
  report.finishedAt = new Date().toISOString();
  await save();
  await browser?.close();
  await new Promise((r) => server.close(r));
}
