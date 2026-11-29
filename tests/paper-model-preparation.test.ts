import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PaperModelPreparation } from '../lib/paper-model-preparation';
import {
  PAPER_CONTEXT_TOKENS,
  PAPER_RESPONSE_TOKENS,
} from '../lib/paper-ai-runtime';

class FakeWorker {
  onmessage: ((event: { data: any }) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: any[] = [];
  terminated = false;
  postMessage(data: any) {
    this.sent.push(data);
  }
  terminate() {
    this.terminated = true;
  }
  emit(data: any) {
    this.onmessage?.({ data });
  }
}
function setup() {
  const workers: FakeWorker[] = [];
  const pool = new PaperModelPreparation(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return worker as unknown as Worker;
  });
  return { pool, workers };
}
test('native Qwen limits leave context room for the bounded passage and full output', () => {
  assert.equal(PAPER_RESPONSE_TOKENS, 8192);
  assert.equal(PAPER_CONTEXT_TOKENS, 32768);
  assert.ok(PAPER_CONTEXT_TOKENS - PAPER_RESPONSE_TOKENS > 3000 * 4 + 2000);
});
test('preparation is deduplicated and an in-flight worker can be claimed only once', () => {
  const { pool, workers } = setup();
  pool.prepare();
  pool.prepare();
  assert.equal(workers.length, 1);
  assert.deepEqual(workers[0].sent, [{ type: 'load', runtime: 'auto' }]);
  workers[0].emit({ type: 'runtime', runtime: 'webllm-gpu', reason: 'GPU' });
  const claimed = pool.take()!;
  assert.equal(claimed.worker, workers[0]);
  assert.equal(claimed.state.phase, 'loading');
  assert.equal(claimed.state.runtime, 'webllm-gpu');
  assert.equal(pool.take(), null);
  pool.prepare();
  pool.stop();
  assert.equal(workers.length, 1);
  assert.equal(workers[0].terminated, false);
  workers[0].emit({ type: 'loaded', runtime: 'webllm-gpu' });
  assert.equal(pool.snapshot().phase, 'claimed');
  pool.stop(true);
});
test('a fully loaded worker retains ready state and is not loaded a second time', () => {
  const { pool, workers } = setup();
  pool.prepare();
  workers[0].emit({ type: 'loaded', runtime: 'wasm-cpu' });
  pool.prepare();
  assert.equal(pool.take()!.state.phase, 'ready');
  assert.equal(workers[0].sent.length, 1);
  pool.stop(true);
});
test('GPU initialization failure retries CPU once and rejects stale GPU notifications', () => {
  const { pool, workers } = setup();
  pool.prepare();
  workers[0].emit({
    type: 'error',
    runtime: 'webllm-gpu',
    error: 'Device lost',
  });
  assert.equal(workers[0].terminated, true);
  assert.equal(workers.length, 2);
  assert.deepEqual(workers[1].sent, [{ type: 'load', runtime: 'wasm-cpu' }]);
  workers[0].emit({ type: 'loaded', runtime: 'webllm-gpu' });
  assert.equal(pool.snapshot().runtime, 'wasm-cpu');
  workers[1].emit({
    type: 'error',
    runtime: 'wasm-cpu',
    error: 'Allocation failed',
  });
  assert.equal(pool.take()!.state.status, 'Allocation failed');
  assert.equal(workers.length, 2);
  assert.equal(workers[1].terminated, true);
  pool.stop(true);
});
test('claiming during CPU fallback carries the retry state into the card', () => {
  const { pool, workers } = setup();
  pool.prepare();
  workers[0].emit({
    type: 'error',
    runtime: 'webllm-gpu',
    error: 'Device lost',
  });
  const claimed = pool.take()!;
  assert.equal(claimed.fallback, true);
  assert.equal(claimed.state.runtime, 'wasm-cpu');
  pool.stop(true);
});
test('cancelling preparation terminates its worker and stale messages cannot restart it', () => {
  const { pool, workers } = setup();
  pool.prepare();
  pool.stop();
  assert.equal(workers[0].terminated, true);
  workers[0].emit({ type: 'error', runtime: 'webllm-gpu' });
  workers[0].emit({ type: 'loaded', runtime: 'webllm-gpu' });
  assert.equal(pool.snapshot().phase, 'idle');
  assert.equal(workers.length, 1);
  pool.prepare();
  assert.equal(workers.length, 2);
  pool.stop();
});
test('worker startup failures are readable and cannot break paper loading', () => {
  const pool = new PaperModelPreparation(() => {
    throw Error('Unavailable');
  });
  assert.doesNotThrow(() => pool.prepare());
  assert.equal(pool.snapshot().phase, 'error');
  assert.equal(pool.take()!.worker, null);
  pool.stop(true);
});
