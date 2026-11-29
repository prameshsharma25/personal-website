import assert from 'node:assert/strict';
import test from 'node:test';
import { choosePaperRuntime } from '../lib/paper-ai-runtime';

const hardware = () => ({ features: new Set(['shader-f16']) });

test('automatic inference uses a compatible hardware GPU', async () => {
  const result = await choosePaperRuntime({
    requestAdapter: async () => hardware(),
  });
  assert.equal(result.runtime, 'webllm-gpu');
});

test('missing WebGPU or a missing adapter uses CPU', async () => {
  assert.equal((await choosePaperRuntime()).runtime, 'wasm-cpu');
  assert.equal(
    (await choosePaperRuntime({ requestAdapter: async () => null })).runtime,
    'wasm-cpu'
  );
});

test('GPUs without the required model feature use CPU', async () => {
  const result = await choosePaperRuntime({
    requestAdapter: async () => ({ features: new Set<string>() }),
  });
  assert.equal(result.runtime, 'wasm-cpu');
});

test('software adapters use CPU with both current and legacy browser flags', async () => {
  for (const adapter of [
    { ...hardware(), info: { isFallbackAdapter: true } },
    { ...hardware(), isFallbackAdapter: true },
  ]) {
    assert.equal(
      (await choosePaperRuntime({ requestAdapter: async () => adapter }))
        .runtime,
      'wasm-cpu'
    );
  }
});

test('GPU access errors fall back without rejecting the analysis', async () => {
  for (const requestAdapter of [
    () => {
      throw Error('blocked');
    },
    async () => {
      throw Error('device unavailable');
    },
  ]) {
    assert.equal(
      (await choosePaperRuntime({ requestAdapter })).runtime,
      'wasm-cpu'
    );
  }
});

test('a stalled GPU probe is bounded and a late rejection stays handled', async () => {
  let rejectAdapter!: (error: Error) => void;
  const result = await choosePaperRuntime(
    {
      requestAdapter: () =>
        new Promise((_, reject) => {
          rejectAdapter = reject;
        }),
    },
    5
  );
  assert.equal(result.runtime, 'wasm-cpu');
  rejectAdapter(Error('late device failure'));
  await new Promise((resolve) => setTimeout(resolve, 10));
});

test('unexpected adapter feature access errors use CPU', async () => {
  const result = await choosePaperRuntime({
    requestAdapter: async () => ({
      features: {
        has() {
          throw Error('device lost');
        },
      },
    }),
  });
  assert.equal(result.runtime, 'wasm-cpu');
});
