#!/usr/bin/env node
// Optional real-browser diagnostic; never changes game timing or test assertions.
// Build the game first, then: node scripts/diagnose-veilrun-renderers.cjs
// Output: .local/veilrun-renderer-diagnostics.json
// Optional: VEILRUN_RENDERER_PROBE=chromium-default (or comma-separated names).
// ANGLE modes: chromium.googlesource.com/chromium/src/+/main/docs/gpu/swiftshader.md
// WARP: chromium.googlesource.com/chromium/src.git/+/cb1b55a689b912032d11b6c4b20fa29c6db38b2d
const { chromium } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { mkdir, writeFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const { platform, arch } = require('node:os');

const root = resolve(__dirname, '..');
const output = resolve(root, '.local', 'veilrun-renderer-diagnostics.json');
const origin = 'http://127.0.0.1:3838';
const sampleMs = 8000;
const variants = [
  { name: 'chromium-default', args: [] },
  {
    name: 'angle-swiftshader',
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
  },
  {
    name: 'angle-d3d11-warp',
    args: ['--use-gl=angle', '--use-angle=d3d11-warp'],
    windowsOnly: true,
  },
];
const selected = process.env.VEILRUN_RENDERER_PROBE?.split(',').map((name) =>
  name.trim()
);

function deadline(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`${label} exceeded ${ms} ms`)),
        ms
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

function startServer() {
  const child = spawn(process.execPath, ['scripts/serve-veilrun.mjs'], {
    cwd: root,
    env: { ...process.env, VEILRUN_PORT: '3838' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const ready = new Promise((resolveReady, reject) => {
    let log = '';
    child.stdout.on('data', (chunk) => {
      log = (log + chunk.toString()).slice(-4000);
      if (log.includes(`VEILRUN test server ${origin}`)) resolveReady();
    });
    child.stderr.on('data', (chunk) => {
      log = (log + chunk.toString()).slice(-4000);
    });
    child.once('error', reject);
    child.once('exit', (code) =>
      reject(new Error(`Static server exited (${code}): ${log}`))
    );
  });
  return { child, ready: deadline(ready, 15000, 'Static server startup') };
}

async function stopServer(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const ended = new Promise((resolveEnded) => child.once('exit', resolveEnded));
  child.kill();
  try {
    await deadline(ended, 5000, 'Static server shutdown');
  } catch {
    child.kill('SIGKILL');
    await deadline(ended, 5000, 'Static server forced shutdown').catch(
      () => {}
    );
  }
}

async function runVariant(variant) {
  const result = {
    name: variant.name,
    args: variant.args,
    console: [],
    pageErrors: [],
    pointerLockEvents: [],
  };
  if (variant.windowsOnly && platform() !== 'win32') {
    return { ...result, skipped: 'D3D11 WARP is Windows-only' };
  }
  let browser;
  try {
    browser = await chromium.launch({
      channel: 'chromium',
      headless: true,
      args: variant.args,
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
        : {}),
    });
    result.browser = browser.version();
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    page.setDefaultTimeout(90000);
    page.on('pageerror', (error) => result.pageErrors.push(error.message));
    page.on('console', (message) => {
      if (result.console.length < 100) {
        result.console.push({
          type: message.type(),
          text: message.text().slice(0, 2000),
        });
      }
    });
    await page.addInitScript(() => {
      localStorage.setItem(
        'neon-district-settings-v1',
        JSON.stringify({ quality: 'PERFORMANCE', audio: false })
      );
      window.__rendererProbePointerEvents = [];
      for (const type of ['pointerlockchange', 'pointerlockerror']) {
        document.addEventListener(type, () => {
          window.__rendererProbePointerEvents.push({
            type,
            timeMs: performance.now(),
            locked: document.pointerLockElement !== null,
          });
        });
      }
    });
    await page.goto(
      `${origin}/games/neon-district/index.html?diagnostics=1&test=1`
    );
    await page.locator('#enter-button').waitFor({ state: 'visible' });
    await page.locator('#enter-button').click();
    try {
      await page.waitForFunction(
        () =>
          document.pointerLockElement !== null &&
          !window.neonDistrictDiagnostics().paused,
        undefined,
        { timeout: 30000, polling: 200 }
      );
      result.nativePointerLock = true;
    } catch (error) {
      result.nativePointerLock = false;
      result.pointerLockError = error.message;
    }

    // Turn only the camera down the spawn street before physical key input.
    // This fixture never moves the player or changes velocity, time or physics.
    await page.evaluate(() => {
      const position = window.neonDistrictDiagnostics().position;
      window.veilrunTest.lookAt({
        x: position.x,
        y: position.y,
        z: position.z - 100,
      });
    });
    // Count real RAF callbacks during real W input and unmodified rendering.
    // Native pointer lock remains required; there is no simulation stepping.
    const sampleStart = Date.now();
    await page.keyboard.down('KeyW');
    try {
      result.sample = await deadline(
        page.evaluate(async (durationMs) => {
          const snapshot = () => {
            const d = window.neonDistrictDiagnostics();
            return {
              backend: d.backend,
              antialiasSamples: d.antialiasSamples,
              renderScale: d.renderScale,
              renderSize: d.renderSize,
              quality: d.quality,
              effectiveQuality: d.effectiveQuality,
              frameMs: d.frameMs,
              elapsed: d.elapsed,
              paused: d.paused,
              nativePointerLock: document.pointerLockElement !== null,
              calls: d.calls,
              triangles: d.triangles,
              geometries: d.geometries,
              gpuBytes: d.gpuBytes,
              position: d.position,
            };
          };
          const before = snapshot();
          const times = [];
          const started = performance.now();
          await new Promise((done) => {
            function frame() {
              const now = performance.now();
              times.push(now);
              if (now - started >= durationMs) done();
              else requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
          });
          const observedMs = performance.now() - started;
          const intervals = times
            .slice(1)
            .map((time, index) => time - times[index]);
          const sorted = [...intervals].sort((a, b) => a - b);
          const percentile = (p) =>
            sorted.length ? sorted[Math.round((sorted.length - 1) * p)] : null;
          const after = snapshot();
          return {
            requestedMs: durationMs,
            observedMs,
            frames: times.length,
            framesPerSecond: (times.length * 1000) / observedMs,
            rafIntervalMs: {
              min: sorted[0] ?? null,
              median: percentile(0.5),
              p95: percentile(0.95),
              max: sorted.at(-1) ?? null,
            },
            simulationSeconds: after.elapsed - before.elapsed,
            before,
            after,
          };
        }, sampleMs),
        60000,
        `${variant.name} rendering sample`
      );
    } finally {
      await page.keyboard.up('KeyW');
    }
    result.sample.wallMs = Date.now() - sampleStart;
    result.sample.distance = Math.hypot(
      result.sample.after.position.x - result.sample.before.position.x,
      result.sample.after.position.z - result.sample.before.position.z
    );
    result.pointerLockEvents = await page.evaluate(
      () => window.__rendererProbePointerEvents
    );

    // Probe capabilities after timing, so the extra GL context cannot skew it.
    result.capabilities = await deadline(
      page.evaluate(async () => {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2');
        let webgl = { available: false };
        if (gl) {
          const debug = gl.getExtension('WEBGL_debug_renderer_info');
          webgl = {
            available: true,
            vendor: gl.getParameter(gl.VENDOR),
            renderer: gl.getParameter(gl.RENDERER),
            unmaskedVendor: debug
              ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL)
              : null,
            unmaskedRenderer: debug
              ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
              : null,
            version: gl.getParameter(gl.VERSION),
          };
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
        let webgpu = {
          apiAvailable: !!navigator.gpu,
          defaultAdapterAvailable: false,
        };
        if (navigator.gpu) {
          try {
            const adapter = await navigator.gpu.requestAdapter();
            const info = adapter?.info;
            webgpu = {
              ...webgpu,
              defaultAdapterAvailable: !!adapter,
              info: info
                ? {
                    vendor: info.vendor,
                    architecture: info.architecture,
                    device: info.device,
                    description: info.description,
                    isFallbackAdapter:
                      info.isFallbackAdapter ??
                      adapter.isFallbackAdapter ??
                      null,
                  }
                : null,
            };
          } catch (error) {
            webgpu.error = error.message;
          }
        }
        return { webgl, webgpu };
      }),
      20000,
      `${variant.name} capability probe`
    );
    try {
      const cdp = await browser.newBrowserCDPSession();
      const { gpu } = await cdp.send('SystemInfo.getInfo');
      result.gpu = {
        devices: gpu.devices,
        featureStatus: gpu.featureStatus,
        auxAttributes: gpu.auxAttributes,
        glRenderer: gpu.auxAttributes?.glRenderer,
        glVendor: gpu.auxAttributes?.glVendor,
        displayType: gpu.auxAttributes?.displayType,
      };
      await cdp.detach();
    } catch (error) {
      result.gpuProbeError = error.message;
    }
  } catch (error) {
    result.error = error.message;
  } finally {
    if (browser) await browser.close();
  }
  return result;
}

async function main() {
  const report = {
    platform: platform(),
    arch: arch(),
    viewport: { width: 1280, height: 800 },
    quality: 'PERFORMANCE',
    sampleMs,
    recommendedAngle: null,
    results: [],
  };
  let server;
  await mkdir(resolve(root, '.local'), { recursive: true });
  try {
    server = startServer();
    await server.ready;
    if (
      selected?.some(
        (name) => !variants.some((variant) => variant.name === name)
      )
    ) {
      throw new Error(
        'VEILRUN_RENDERER_PROBE must contain recognized variant names'
      );
    }
    for (const variant of variants.filter(
      (variant) => !selected || selected.includes(variant.name)
    )) {
      const result = await runVariant(variant);
      report.results.push(result);
      const eligible = report.results
        .filter(
          (candidate) =>
            !candidate.error &&
            !candidate.skipped &&
            candidate.nativePointerLock &&
            candidate.pageErrors.length === 0 &&
            candidate.sample?.frames > 1 &&
            candidate.sample.after.calls > 0 &&
            candidate.sample.after.triangles > 0 &&
            candidate.sample.after.nativePointerLock &&
            !candidate.sample.after.paused &&
            Number.isFinite(candidate.sample.distance) &&
            candidate.sample.distance > 0.25
        )
        .sort((a, b) => b.sample.framesPerSecond - a.sample.framesPerSecond);
      report.recommendedAngle = eligible.length
        ? {
            'chromium-default': 'default',
            'angle-swiftshader': 'swiftshader',
            'angle-d3d11-warp': 'd3d11-warp',
          }[eligible[0].name]
        : null;
      await writeFile(output, JSON.stringify(report, null, 2) + '\n');
      console.log(
        JSON.stringify({
          name: result.name,
          error: result.error,
          skipped: result.skipped,
          nativePointerLock: result.nativePointerLock,
          fps: result.sample?.framesPerSecond,
          movement: result.sample?.distance,
          renderer: result.capabilities?.webgl?.unmaskedRenderer,
          renderSize: result.sample?.after?.renderSize,
          recommendedAngle: report.recommendedAngle,
        })
      );
    }
  } catch (error) {
    report.error = error.message;
    process.exitCode = 1;
  } finally {
    await stopServer(server?.child);
    await writeFile(output, JSON.stringify(report, null, 2) + '\n');
    console.log(
      'Renderer diagnostic report: .local/veilrun-renderer-diagnostics.json'
    );
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
