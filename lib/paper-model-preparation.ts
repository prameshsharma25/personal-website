import type { PaperRuntime } from './paper-ai-runtime';

export const PAPER_WORKER_URL = '/vendor/paper-ai/paper-ai.js?v=5';
type Phase = 'idle' | 'detecting' | 'loading' | 'ready' | 'error' | 'claimed';
export type PreparationState = {
  phase: Phase;
  runtime: PaperRuntime | null;
  status: string;
  reason: string;
};
const idle: PreparationState = {
  phase: 'idle',
  runtime: null,
  status: '',
  reason: '',
};

/** Owns only the unclaimed warm worker. The insight card takes ownership once,
 * including in-flight initialization, so no second model is downloaded/allocated. */
export class PaperModelPreparation {
  private worker: Worker | null = null;
  private state = idle;
  private fallback = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  constructor(private create: () => Worker) {}
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  snapshot = () => this.state;
  serverSnapshot = () => idle;
  private update(state: PreparationState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
  private release() {
    clearTimeout(this.timer);
    const current = this.worker;
    this.worker = null;
    current?.terminate();
  }
  stop = (resetClaim = false) => {
    if (this.state.phase === 'claimed' && !resetClaim) return;
    this.release();
    this.fallback = false;
    this.update(idle);
  };
  prepare = () => {
    if (this.state.phase !== 'idle') return;
    this.start('auto');
  };
  private start(mode: 'auto' | 'wasm-cpu') {
    this.fallback = mode === 'wasm-cpu';
    this.update({
      phase: mode === 'auto' ? 'detecting' : 'loading',
      runtime: mode === 'auto' ? null : 'wasm-cpu',
      status:
        mode === 'auto'
          ? 'Checking GPU Availability…'
          : 'Loading The CPU Model…',
      reason:
        mode === 'auto'
          ? ''
          : 'GPU analysis could not run. Automatically switching to CPU.',
    });
    let current: Worker;
    try {
      current = this.worker = this.create();
    } catch {
      this.update({
        ...idle,
        phase: 'error',
        status:
          'This browser could not start local analysis. Try a current desktop browser.',
      });
      return;
    }
    const fail = (message: string) => {
      if (current !== this.worker) return;
      const retry = this.state.runtime === 'webllm-gpu' && !this.fallback;
      this.release();
      if (retry) this.start('wasm-cpu');
      else this.update({ ...idle, phase: 'error', status: message });
    };
    current.onerror = () =>
      fail(
        'The local model could not load. You can retry from Experimental Insights.'
      );
    current.onmessage = ({ data }) => {
      if (current !== this.worker) return;
      if (data.type === 'runtime')
        this.update({
          ...this.state,
          phase: 'loading',
          runtime: data.runtime,
          reason: this.fallback ? this.state.reason : String(data.reason || ''),
        });
      if (data.type === 'progress')
        this.update({ ...this.state, status: String(data.text).slice(0, 250) });
      if (data.type === 'loaded') {
        clearTimeout(this.timer);
        this.update({
          ...this.state,
          phase: 'ready',
          runtime: data.runtime,
          status: 'Model Ready For Experimental Insights',
        });
      }
      if (data.type === 'error') {
        if (data.runtime) this.update({ ...this.state, runtime: data.runtime });
        fail(
          String(data.error || 'The local model could not load.').slice(0, 400)
        );
      }
    };
    this.timer = setTimeout(
      () =>
        fail(
          'Local model preparation timed out. Try again from Experimental Insights.'
        ),
      900000
    );
    try {
      current.postMessage({ type: 'load', runtime: mode });
    } catch {
      fail(
        'The local model could not start. Try again from Experimental Insights.'
      );
    }
  }
  take() {
    if (this.state.phase === 'idle' || this.state.phase === 'claimed')
      return null;
    clearTimeout(this.timer);
    const prepared = {
      worker: this.worker,
      state: this.state,
      fallback: this.fallback,
    };
    this.worker = null;
    this.update({ ...idle, phase: 'claimed' });
    return prepared;
  }
}

export const paperModelPreparation = new PaperModelPreparation(
  () => new Worker(PAPER_WORKER_URL, { type: 'module' })
);
