export type NativeEngine = 'colabfold' | 'esmfold2_full';
export const NATIVE_ENGINE_NAMES: Record<NativeEngine, string> = {
  colabfold: 'ColabFold Full Workflow',
  esmfold2_full: 'ESMFold2 With ESMC 6B',
};
export type NativeCapability = {
  ready: boolean;
  reason?: string;
  gpu?: { name: string; backend: string };
};
export type NativeHealth = {
  protocol: 1;
  engines: Record<NativeEngine, NativeCapability>;
};
export type NativeSummary = {
  id: string;
  engine: NativeEngine;
  status: 'running' | 'paused' | 'completed' | 'failed';
  completed: number;
  total: number;
  createdAt: number;
};
export type NativeRun = NativeSummary & {
  message?: string;
  error?: string;
  elapsedSeconds: number;
  records: {
    id: string;
    filename: string;
    meanPlddt: number;
    seed: number;
    model: string | number;
  }[];
  settings: {
    sequence: string;
    copies: number;
    seed_count: number;
    seed: number;
  };
};
export const NATIVE_ENDPOINT = 'http://127.0.0.1:8766';

export async function nativeRequest<T>(
  token: string,
  path: string,
  body?: unknown,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(NATIVE_ENDPOINT + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: signal ?? AbortSignal.timeout(110_000),
  });
  if (!response.ok) {
    const value = await response.json().catch(() => null);
    throw new Error(
      value?.error || `Local runner returned ${response.status}.`
    );
  }
  return path.endsWith('/download')
    ? ((await response.blob()) as T)
    : ((await response.json()) as T);
}

export function validateNativeHealth(value: NativeHealth): NativeHealth {
  if (
    value?.protocol !== 1 ||
    !value.engines ||
    Object.keys(NATIVE_ENGINE_NAMES).some(
      (key) => typeof value.engines[key as NativeEngine]?.ready !== 'boolean'
    )
  )
    throw new Error(
      'This runner version is not supported. Update the local runner.'
    );
  return value;
}

export function nativeStructureFiles(
  value: { name: string; text: string }[]
): File[] {
  if (!Array.isArray(value) || !value.length || value.length > 125)
    throw new Error('Expected 1 to 125 completed structures.');
  const names = new Set<string>();
  let size = 0;
  return value.map((entry) => {
    if (
      typeof entry?.name !== 'string' ||
      !/^[a-z0-9_-]+\.pdb$/i.test(entry.name) ||
      names.has(entry.name) ||
      typeof entry.text !== 'string' ||
      !entry.text.includes('ATOM  ')
    )
      throw new Error('The runner returned an invalid structure.');
    names.add(entry.name);
    const file = new File([entry.text], entry.name, { type: 'chemical/x-pdb' });
    size += file.size;
    if (file.size > 10 * 1024 * 1024 || size > 100 * 1024 * 1024)
      throw new Error(
        'This batch exceeds the analysis file limits. Download it and analyze a smaller selection.'
      );
    return file;
  });
}
