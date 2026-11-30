import { OUTPUT_SCHEMA, messages } from '../lib/paper-ai-output';
import { MODELS } from '../experiments/paper-mapping/models.mjs';
import {
  choosePaperRuntime,
  PAPER_RESPONSE_TOKENS,
  PAPER_CONTEXT_TOKENS,
  PAPER_OUTPUT_MAX_CHARACTERS,
} from '../lib/paper-ai-runtime';
// Both runtimes execute in a dedicated worker. There is no remote inference.
let runtime, engine, generator, tokenizer, streamerClass, structuredProcessor;
const now = () => performance.now();
const send = (type, value) => self.postMessage({ type, ...value });
let lastProgress = 0;
const progress = (text) => {
  if (now() - lastProgress > 1000) {
    send('progress', { text });
    lastProgress = now();
  }
};
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      const requested = data.runtime || 'auto';
      if (!['auto', 'webllm-gpu', 'wasm-cpu'].includes(requested))
        throw Error('Unsupported runtime');
      const choice =
        requested === 'wasm-cpu'
          ? { runtime: 'wasm-cpu', reason: 'Using CPU on this device.' }
          : await choosePaperRuntime(self.navigator.gpu);
      runtime = choice.runtime;
      send('runtime', choice);
      const model = MODELS['0.5B'];
      if (!['webllm-gpu', 'wasm-cpu'].includes(runtime))
        throw Error('Unsupported runtime');
      if (!model) throw Error('Unsupported model size');
      const start = now();
      if (runtime === 'webllm-gpu') {
        const { CreateMLCEngine, prebuiltAppConfig } =
          await import('@mlc-ai/web-llm');
        const id = model.mlc;
        const record = prebuiltAppConfig.model_list.find(
          (x) => x.model_id === id
        );
        if (!record) throw Error('Pinned model not in WebLLM model list');
        engine = await CreateMLCEngine(
          id,
          {
            appConfig: {
              model_list: [
                {
                  ...record,
                  model: `https://huggingface.co/mlc-ai/${id}/resolve/${model.mlcRevision}/`,
                },
              ],
            },
            initProgressCallback: (p) => progress(p.text),
            logLevel: 'WARN',
          },
          { context_window_size: PAPER_CONTEXT_TOKENS, temperature: 0 }
        );
        send('loaded', {
          runtime,
          loadMs: now() - start,
          model: id,
          revision: model.mlcRevision,
          quantization: 'q4f16_1',
          threads: null,
        });
      } else {
        const { pipeline, env, TextStreamer } =
          await import('@huggingface/transformers');
        ({ StructuredOutputProcessor: structuredProcessor } =
          await import('@huggingface/transformers-structured-output'));
        env.allowLocalModels = false;
        env.backends.onnx.wasm.wasmPaths =
          'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/';
        env.backends.onnx.wasm.numThreads = self.crossOriginIsolated
          ? Math.min(4, self.navigator.hardwareConcurrency || 1)
          : 1;
        generator = await pipeline('text-generation', model.onnx, {
          device: 'wasm',
          dtype: 'q4',
          revision: model.onnxRevision,
          progress_callback: (p) =>
            progress(
              `${p.status}: ${p.file || ''} ${Math.round(p.progress || 0)}%`
            ),
        });
        tokenizer = generator.tokenizer;
        streamerClass = TextStreamer;
        send('loaded', {
          runtime,
          loadMs: now() - start,
          model: model.onnx,
          revision: model.onnxRevision,
          quantization: 'q4',
          threads: env.backends.onnx.wasm.numThreads,
        });
      }
    } else if (data.type === 'infer') {
      if (
        typeof data.passage !== 'string' ||
        !data.passage.trim() ||
        data.passage.length > 3000
      )
        throw Error('Choose a passage of up to 3,000 characters.');
      const maxTokens = data.maxTokens ?? PAPER_RESPONSE_TOKENS;
      if (maxTokens !== PAPER_RESPONSE_TOKENS)
        throw Error('Unsupported response limit.');
      const prompt = messages(data.passage);
      const start = now();
      let first = null,
        text = '',
        tokens = 0,
        finishReason = null,
        usage = null;
      let lastGeneration = 0;
      const generation = () => {
        if (now() - lastGeneration < 1000) return;
        lastGeneration = now();
        send('generation', { id: data.id, outputTokens: tokens });
      };
      if (runtime === 'webllm-gpu') {
        await engine.resetChat();
        const output = await engine.chat.completions.create({
          messages: prompt,
          temperature: 0,
          max_tokens: maxTokens,
          response_format: {
            type: 'json_object',
            schema: JSON.stringify(OUTPUT_SCHEMA),
          },
          stream: true,
          stream_options: { include_usage: true },
        });
        for await (const part of output) {
          const piece = part.choices?.[0]?.delta?.content;
          if (piece) {
            if (first === null) first = now();
            text += piece;
            generation();
            if (text.length > PAPER_OUTPUT_MAX_CHARACTERS)
              throw Error(
                'The response exceeded the supported text size. Try a shorter excerpt.'
              );
          }
          finishReason = part.choices?.[0]?.finish_reason || finishReason;
          if (part.usage) usage = part.usage;
        }
        tokens = usage?.completion_tokens ?? null;
      } else {
        const streamer = new streamerClass(tokenizer, {
          skip_prompt: true,
          skip_special_tokens: true,
          callback_function: (piece) => {
            if (piece && first === null) first = now();
          },
          token_callback_function: (ids) => {
            tokens += ids.length;
            generation();
          },
        });
        const result = await generator(prompt, {
          max_new_tokens: maxTokens,
          do_sample: false,
          return_full_text: false,
          streamer,
          logits_processor: new structuredProcessor(tokenizer, {
            type: 'json_schema',
            json_schema: OUTPUT_SCHEMA,
          }),
        });
        const generated = result[0]?.generated_text;
        text =
          typeof generated === 'string'
            ? generated
            : generated?.at(-1)?.content;
        finishReason = tokens >= maxTokens ? 'length' : 'stop';
      }
      send('result', {
        runtime,
        id: data.id,
        text,
        wallMs: now() - start,
        firstTextMs: first === null ? null : first - start,
        outputTokens: tokens,
        finishReason,
        usage,
      });
    }
  } catch (error) {
    send('error', { runtime, error: error?.message || String(error) });
  }
};
