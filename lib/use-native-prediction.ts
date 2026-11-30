import { useCallback, useRef, useState, useEffect } from 'react';
import {
  NATIVE_CONNECTION_TIMEOUT_MS,
  nativeRequest,
  validateNativeHealth,
  type NativeHealth,
} from './native-prediction';

export function useNativePrediction() {
  const [health, setHealth] = useState<NativeHealth | null>(null);
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [connecting, setConnecting] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const connect = useCallback(async (value: string) => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setConnecting(true);
    setError('');
    setHealth(null);
    setToken('');
    const timeout = setTimeout(() => current.abort(), NATIVE_CONNECTION_TIMEOUT_MS);
    try {
      if (!/^[A-Za-z0-9_-]{32,100}$/.test(value.trim()))
        throw new Error(
          'Paste the connection token printed by the local runner.'
        );
      const next = validateNativeHealth(
        await nativeRequest<NativeHealth>(
          value.trim(),
          '/health',
          undefined,
          current.signal
        )
      );
      if (!current.signal.aborted) {
        setToken(value.trim());
        setHealth(next);
      }
    } catch (problem) {
      if (controller.current === current)
        setError(
          problem instanceof TypeError || current.signal.aborted
            ? 'Could not reach the local runner. Start it on this computer and allow local network access if your browser asks.'
            : problem instanceof Error
              ? problem.message
              : 'The local runner could not connect.'
        );
    } finally {
      clearTimeout(timeout);
      if (controller.current === current) setConnecting(false);
    }
  }, []);
  const disconnect = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setHealth(null);
    setToken('');
    setError('');
    setConnecting(false);
  }, []);
  return {
    health,
    token,
    error,
    connecting,
    connect,
    disconnect,
    ready:
      !!health && Object.values(health.engines).some((engine) => engine.ready),
  };
}
export type NativeConnection = ReturnType<typeof useNativePrediction>;
