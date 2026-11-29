import { startServer } from './server.mjs';
import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { messages, score, summarize, OUTPUT_SCHEMA } from './mapping.mjs';
const root = path.dirname(fileURLToPath(import.meta.url));
process.chdir(root);
const output = path.resolve(process.env.BENCHMARK_OUTPUT || '.local/results');
await mkdir(output, { recursive: true });
const suite = JSON.parse(await readFile('cases.json', 'utf8'));
const cases = process.env.BENCHMARK_CASES
  ? suite.cases.filter((x) =>
      process.env.BENCHMARK_CASES.split(',').includes(x.id)
    )
  : suite.cases;
const runtimes = (
  process.env.BENCHMARK_RUNTIMES || 'webllm-gpu,onnx-cpu'
).split(',');
const size = process.env.BENCHMARK_MODEL_SIZE || '0.5B';
if (!['0.5B', '1.5B'].includes(size)) throw Error('Invalid model size');
const repeats = Number(process.env.BENCHMARK_REPEATS || 2);
if (
  !cases.length ||
  runtimes.some((x) => !['webllm-gpu', 'onnx-cpu', 'onnx-gpu'].includes(x)) ||
  !Number.isInteger(repeats) ||
  repeats < 1 ||
  repeats > 10
)
  throw Error('Invalid benchmark options');
const server = await startServer();
let browser;
try {
  browser = await chromium.launch({
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: process.env.BENCHMARK_HEADED !== 'true',
    args: ['--enable-precise-memory-info'],
  });
} catch (error) {
  await new Promise((resolve) => server.close(resolve));
  throw error;
}
const packages = JSON.parse(await readFile('package.json', 'utf8'));
const record = {
  outputConstraint: 'JSON schema',
  outputSchema: OUTPUT_SCHEMA,
  packages: packages.dependencies,
  startedAt: new Date().toISOString(),
  environment: {
    cpu: os.cpus()[0]?.model,
    memoryGiB: os.totalmem() / 1024 ** 3,
    platform: `${os.platform()} ${os.arch()}`,
    browser: browser.version(),
  },
  suiteSha256: createHash('sha256').update(JSON.stringify(suite)).digest('hex'),
  repeats,
  modelSize: size,
  prompt: messages('EXAMPLE')[0].content,
  runs: [],
};
const save = () =>
  writeFile(path.join(output, 'results.json'), JSON.stringify(record, null, 2));
const watchdog = (promise, ms) => {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(
        () => reject(Error(`Timed out after ${ms / 1000}s`)),
        ms
      );
    }),
  ]).finally(() => clearTimeout(timer));
};
const cdp = await browser.newBrowserCDPSession();
async function rss() {
  try {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    const pids = processInfo.map((p) => p.id).join(',');
    return (
      execFileSync('ps', ['-o', 'rss=', '-p', pids], { encoding: 'utf8' })
        .trim()
        .split(/\s+/)
        .map(Number)
        .reduce((a, b) => a + b, 0) / 1024
    );
  } catch {
    return null;
  }
}
try {
  for (const runtime of runtimes) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 700));
    });
    const run = {
      runtime,
      loads: [],
      cases: [],
      errors,
      network: [],
      rssMiB: { baseline: await rss(), peak: null },
      networkScope:
        'Page CDP session only; excludes model downloads in workers. Do not interpret as total transfer.',
      state: 'loading',
    };
    record.runs.push(run);
    await save();
    const monitor = setInterval(async () => {
      const m = await rss();
      if (m !== null) run.rssMiB.peak = Math.max(run.rssMiB.peak || 0, m);
    }, 2000);
    const network = await context.newCDPSession(page);
    await network.send('Network.enable');
    network.on('Network.loadingFinished', (e) => {
      run.network.push({ encodedDataLength: e.encodedDataLength });
    });
    const logs = setInterval(async () => {
      try {
        const last = await page.evaluate(() => window.benchmark.events.at(-1));
        if (last) console.log(runtime, last.text);
      } catch {}
    }, 15000);
    try {
      await page.goto('http://127.0.0.1:3904');
      await page.waitForFunction(() => window.benchmark);
      run.environment = await page.evaluate(() =>
        window.benchmark.environment()
      );
      console.log(runtime, JSON.stringify(run.environment));
      if (runtime.endsWith('gpu') && !run.environment.adapter)
        throw Error('No WebGPU adapter. GPU benchmark cannot run.');
      if (
        runtime.endsWith('gpu') &&
        (run.environment.adapter?.isFallbackAdapter ||
          /swiftshader|software/i.test(
            run.environment.adapter?.description || ''
          ))
      )
        throw Error(
          'Software GPU detected; refusing to label it a hardware GPU benchmark.'
        );
      run.loads.push({
        kind: 'empty-browser-cache',
        ...(await watchdog(
          page.evaluate(
            ({ runtime, size }) => window.benchmark.load(runtime, size),
            { runtime, size }
          ),
          600000
        )),
      });
      console.log(runtime, 'loaded', run.loads[0].loadMs.toFixed(0), 'ms');
      clearInterval(logs);
      run.state = 'warming';
      run.warmup = await watchdog(
        page.evaluate(
          (m) => window.benchmark.infer('warmup', m),
          messages('The RfaH mutation E48S was examined.')
        ),
        180000
      );
      for (let round = 0; round < repeats; round++) {
        run.state = 'running';
        const order = round % 2 ? [...cases].reverse() : cases;
        for (const c of order) {
          const result = await watchdog(
            page.evaluate(({ id, m }) => window.benchmark.infer(id, m), {
              id: c.id,
              m: messages(c.text),
            }),
            180000
          );
          const checked = score(result.text, c.expected, c.text);
          run.cases.push({ id: c.id, round: round + 1, ...result, ...checked });
          console.log(
            runtime,
            c.id,
            `${(result.wallMs / 1000).toFixed(2)}s`,
            checked.exact ? 'PASS' : 'FAIL',
            result.text
          );
          await save();
        }
      }
      await page.evaluate(() => window.benchmark.stop());
      run.state = 'cached-load';
      run.loads.push({
        kind: 'warm-browser-cache-new-worker',
        ...(await watchdog(
          page.evaluate(
            ({ runtime, size }) => window.benchmark.load(runtime, size),
            { runtime, size }
          ),
          300000
        )),
      });
      run.summary = summarize(run.cases);
      run.state = 'complete';
    } catch (e) {
      run.state = 'failed';
      run.failure = e.stack || String(e);
      console.error(runtime, run.failure);
      process.exitCode = 1;
    } finally {
      clearInterval(logs);
      clearInterval(monitor);
      await save();
      await context.close();
    }
  }
} finally {
  record.finishedAt = new Date().toISOString();
  await save();
  await browser.close();
  await new Promise((r) => server.close(r));
}
console.log('Results:', path.join(output, 'results.json'));
