import { useEffect, useState } from 'react';

export type PredictionGpu = {
  state: 'checking' | 'ready' | 'unavailable';
  label: string;
  message: string;
};

/** Probe hardware without downloading model weights or starting inference. */
export function usePredictionGpu() {
  const [gpu, setGpu] = useState<PredictionGpu>({
    state: 'checking',
    label: 'Checking GPU',
    message: '',
  });
  const [probeVersion, setProbeVersion] = useState(0);
  useEffect(() => {
    let disposed = false,
      worker: Worker | undefined;
    const unavailable = (message: string) => {
      if (!disposed)
        setGpu({ state: 'unavailable', label: 'GPU Unavailable', message });
      worker?.terminate();
    };
    const timer = setTimeout(
      () =>
        unavailable(
          'The GPU check timed out. You can retry or analyze existing structures.'
        ),
      15000
    );
    setGpu({ state: 'checking', label: 'Checking GPU', message: '' });
    try {
      worker = new Worker('/tools/amyloid-prediction/v1/worker.mjs', {
        type: 'module',
      });
      worker.onmessage = ({ data }) => {
        if (disposed) return;
        clearTimeout(timer);
        if (data.type === 'ready')
          setGpu({
            state: 'ready',
            label: 'GPU Ready',
            message: [data.gpu.vendor, data.gpu.architecture]
              .filter(Boolean)
              .join(' · '),
          });
        else if (data.type === 'error') unavailable(data.message);
        worker?.terminate();
      };
      worker.onerror = () => {
        clearTimeout(timer);
        unavailable(
          'The GPU check could not run in this browser. Structure analysis remains available.'
        );
      };
      worker.postMessage({ type: 'probe', requestId: 'probe' });
    } catch {
      clearTimeout(timer);
      unavailable('This browser does not support GPU prediction workers.');
    }
    return () => {
      disposed = true;
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [probeVersion]);
  return { gpu, retry: () => setProbeVersion((v) => v + 1) };
}
