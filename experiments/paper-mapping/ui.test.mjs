import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { startServer } from './server.mjs';
let server, browser;
before(async () => {
  server = await startServer(3905);
  browser = await chromium.launch({
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
  });
});
after(async () => {
  await browser?.close();
  if (server) await new Promise((r) => server.close(r));
});
async function open(t) {
  const context = await browser.newContext();
  t.after(() => context.close());
  const page = await context.newPage();
  const remote = [];
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).hostname !== '127.0.0.1') {
      remote.push(route.request().url());
      return route.abort();
    }
    return route.continue();
  });
  await page.addInitScript(() => {
    window.modelText = JSON.stringify({
      mentions: [
        { protein: 'RfaH', site: 'E48S', evidence: 'RfaH mutation E48S' },
      ],
    });
    window.terminatedWorkers = 0;
    window.mockWorkers = [];
    window.Worker = class {
      constructor() {
        window.mockWorkers.push(this);
      }
      terminate() {
        this.stopped = true;
        window.terminatedWorkers++;
      }
      postMessage(data) {
        queueMicrotask(() => {
          if (this.stopped || window.holdModel) return;
          if (data.type === 'load')
            this.onmessage({ data: { type: 'loaded', loadMs: 10 } });
          else if (window.modelError) {
            this.onmessage({
              data: { type: 'error', error: 'Simulated inference error' },
            });
          } else
            this.onmessage({
              data: {
                type: 'result',
                text: window.modelText,
                wallMs: 100,
                firstTextMs: 20,
              },
            });
        });
      }
    };
  });
  await page.goto('http://127.0.0.1:3905');
  await page.waitForFunction(() => window.benchmark);
  return { page, remote };
}
test('preview does not download a model automatically', async (t) => {
  const { page, remote } = await open(t);
  assert.equal(await page.locator('#extract').isDisabled(), true);
  assert.equal(await page.locator('#viewer').isHidden(), true);
  assert.equal(
    await page.locator('#status').textContent(),
    'Ready. No model is loaded.'
  );
  assert.deepEqual(remote, []);
});
test('stop cancels loading and changing runtime requires a fresh load', async (t) => {
  const { page } = await open(t);
  await page.evaluate(() => {
    window.holdModel = true;
  });
  await page.locator('#load').click();
  await page.locator('#stop').click();
  assert.equal(await page.locator('#load').isEnabled(), true);
  assert.equal(await page.locator('#extract').isDisabled(), true);
  await page.evaluate(() => {
    window.holdModel = false;
  });
  await page.locator('#load').click();
  await page.waitForFunction(
    () => !document.getElementById('extract').disabled
  );
  await page.locator('#runtime').selectOption('onnx-cpu');
  assert.equal(await page.locator('#extract').isDisabled(), true);
  assert.ok((await page.evaluate(() => window.terminatedWorkers)) >= 2);
});
test('a supported site highlights real coordinates; invalid evidence has no highlight action', async (t) => {
  const { page } = await open(t);
  await page.locator('#load').click();
  await page.locator('#extract').click();
  await page
    .getByRole('button', { name: 'Check Against RfaH Structure' })
    .click();
  await page.waitForFunction(() =>
    document
      .getElementById('mapping-status')
      .textContent.includes('1 Observed Residues Highlighted')
  );
  assert.equal((await page.locator('#viewer canvas').count()) > 0, true);
  await page.screenshot({
    path: '.local/prototype-desktop.png',
    fullPage: true,
  });
  await page.evaluate(() => {
    window.modelText = JSON.stringify({
      mentions: [{ protein: 'RfaH', site: 'E48S', evidence: 'made up quote' }],
    });
  });
  await page.locator('#extract').click();
  await page.waitForFunction(() =>
    document
      .getElementById('mentions')
      .textContent.includes('Unsupported Model Output')
  );
  assert.equal(
    await page
      .getByRole('button', { name: 'Check Against RfaH Structure' })
      .count(),
    0
  );
});
test('inference errors can be retried and named domains remain unresolved', async (t) => {
  const { page } = await open(t);
  await page.locator('#load').click();
  await page.evaluate(() => {
    window.modelError = true;
  });
  await page.locator('#extract').click();
  await page.waitForFunction(() =>
    document
      .getElementById('status')
      .textContent.includes('Simulated inference error')
  );
  await page.evaluate(() => {
    window.modelError = false;
    window.modelText = JSON.stringify({
      mentions: [
        { protein: 'RfaH', site: 'CTD', evidence: 'C-terminal domain of RfaH' },
      ],
    });
  });
  await page
    .locator('#passage')
    .fill('The C-terminal domain of RfaH adopts an alternative fold.');
  await page.locator('#extract').click();
  await page
    .getByRole('button', { name: 'Check Against RfaH Structure' })
    .click();
  await page.waitForFunction(() =>
    document
      .getElementById('mapping-status')
      .textContent.includes('Verified domain boundaries required')
  );
});
test('mobile preview fits and oversized passages are rejected', async (t) => {
  const { page } = await open(t);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    ),
    true
  );
  await page.locator('#load').click();
  await page.locator('#passage').fill('x'.repeat(3001));
  await page.locator('#extract').click();
  assert.match(await page.locator('#status').textContent(), /3,000/);
});

test('late messages from an unloaded worker cannot complete a new load', async (t) => {
  const { page } = await open(t);
  await page.evaluate(() => window.benchmark.load('webllm-gpu', '0.5B'));
  await page.evaluate(() => {
    window.holdModel = true;
    window.newLoadCompleted = false;
    window.benchmark
      .load('onnx-cpu', '0.5B')
      .then(() => {
        window.newLoadCompleted = true;
      })
      .catch(() => {});
    window.mockWorkers[0].onmessage({ data: { type: 'loaded', loadMs: 0 } });
  });
  assert.equal(await page.evaluate(() => window.newLoadCompleted), false);
  await page.evaluate(() => window.benchmark.stop());
});
