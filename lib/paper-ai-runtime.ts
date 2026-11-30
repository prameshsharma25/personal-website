export type PaperRuntime = 'webllm-gpu' | 'wasm-cpu';
// Native limits published for the pinned Qwen2.5 0.5B model. The context
// includes prompt and output; generation stops at EOS and need not use the cap.
export const PAPER_RESPONSE_TOKENS = 8192;
export const PAPER_CONTEXT_TOKENS = 32768;
export const PAPER_OUTPUT_MAX_CHARACTERS = 100000;
export const PAPER_GENERATION_STALL_MS = 120000;
export const PAPER_GENERATION_MAX_MS = 2 * 60 * 60 * 1000;
type Adapter = {
  features: { has: (feature: string) => boolean };
  info?: { isFallbackAdapter?: boolean };
  isFallbackAdapter?: boolean;
};
type GPUAccess = { requestAdapter: () => Promise<Adapter | null> };
export type RuntimeChoice = { runtime: PaperRuntime; reason: string };

/** Probe inside the inference worker, before downloading either model runtime. */
export async function choosePaperRuntime(
  gpu?: GPUAccess,
  timeoutMs = 8000
): Promise<RuntimeChoice> {
  const cpu = (reason: string): RuntimeChoice => ({
    runtime: 'wasm-cpu',
    reason,
  });
  if (!gpu) return cpu('WebGPU is unavailable. Using CPU on this device.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const adapter = await Promise.race([
      gpu.requestAdapter(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(Error('GPU detection timed out')),
          timeoutMs
        );
      }),
    ]);
    if (!adapter)
      return cpu('No compatible GPU is available. Using CPU on this device.');
    if (adapter.info?.isFallbackAdapter || adapter.isFallbackAdapter)
      return cpu('Only a software GPU is available. Using CPU on this device.');
    if (!adapter.features.has('shader-f16'))
      return cpu(
        'This GPU does not support the model. Using CPU on this device.'
      );
    return { runtime: 'webllm-gpu', reason: 'Using GPU on this device.' };
  } catch {
    return cpu(
      'GPU access could not be established. Using CPU on this device.'
    );
  } finally {
    if (timer) clearTimeout(timer);
  }
}
