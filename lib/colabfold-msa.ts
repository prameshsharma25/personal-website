import {
  normalizeAlignment,
  validateConfig,
} from '../public/tools/amyloid-prediction/v1/protocol.mjs';

export const MSA_SERVICE = 'https://api.colabfold.com';
export const MSA_CACHE_DAYS = 7;
const CACHE_VERSION = 1;
const MAX_ROWS = 4096;
const MAX_DOWNLOAD = 32 * 1024 * 1024;
const MAX_EXPANDED = 64 * 1024 * 1024;
const MAX_WAIT = 20 * 60 * 1000;
const A3M_FILES = ['uniref.a3m', 'bfd.mgnify30.metaeuk30.smag30.a3m'];
export type MsaResult = {
  version: number;
  sequence: string;
  a3m: string;
  uniqueRows: number;
  retainedRows: number;
  searchedAt: string;
};
export type MsaSource = {
  kind: 'colabfold-search';
  service: string;
  mode: 'env';
  searchedAt: string;
  uniqueRows: number;
  retainedRows: number;
};
export type MsaSearchResult = MsaResult & {
  cached: boolean;
  cacheWarning?: string;
};
export type MsaCache = {
  read: (sequence: string) => Promise<MsaResult | undefined>;
  write: (result: MsaResult) => Promise<void>;
  clear: () => Promise<void>;
};

/** Match the prediction protocol's single FASTA and canonical residue rules. */
export function msaSequence(sequence: string) {
  return validateConfig({
    sequence,
    copies: 2,
    samples: 1,
    seed: 0,
    engines: ['colabfold'],
  }).sequence as string;
}

function abortIfNeeded(signal: AbortSignal) {
  signal.throwIfAborted();
}
export function msaDelay(ms: number, signal: AbortSignal): Promise<void> {
  abortIfNeeded(signal);
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

async function readBounded(
  stream: ReadableStream<Uint8Array>,
  limit: number,
  signal: AbortSignal
) {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    while (true) {
      abortIfNeeded(signal);
      const chunk = await reader.read();
      abortIfNeeded(signal);
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit)
        throw new Error(
          'The MSA response exceeds the browser download limit. Use a smaller uploaded A3M.'
        );
      chunks.push(chunk.value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return bytes;
  } finally {
    signal.removeEventListener('abort', cancel);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** Read only the two expected regular files. No archive paths are written to disk. */
export function msaFilesFromTar(tar: Uint8Array): string[] {
  if (tar.length > MAX_EXPANDED)
    throw new Error('The MSA archive is too large.');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const files = new Map<string, string>();
  for (let offset = 0; offset + 512 <= tar.length; ) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const field = (start: number, end: number) =>
      decoder
        .decode(header.subarray(start, end))
        .replace(/\0[\s\S]*$/, '')
        .trim();
    const octal = (start: number, end: number) => {
      const value = field(start, end);
      if (!/^[0-7]+$/.test(value))
        throw new Error('Invalid MSA archive header.');
      return parseInt(value, 8);
    };
    const checksum = header.reduce(
      (sum, byte, i) => sum + (i >= 148 && i < 156 ? 32 : byte),
      0
    );
    if (checksum !== octal(148, 156))
      throw new Error('The MSA archive checksum is invalid.');
    const size = octal(124, 136);
    const end = offset + 512 + size;
    if (!Number.isSafeInteger(size) || end > tar.length)
      throw new Error('The MSA archive is incomplete.');
    const name = field(0, 100).replace(/^\.\//, '');
    if (A3M_FILES.includes(name)) {
      if (field(345, 500) || ![0, 48].includes(header[156]) || files.has(name))
        throw new Error('Unexpected MSA archive entry.');
      files.set(name, decoder.decode(tar.subarray(offset + 512, end)));
    }
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  if (A3M_FILES.some((name) => !files.has(name)))
    throw new Error(
      'The search did not return both expected MSA databases. Try again or upload an A3M.'
    );
  return A3M_FILES.map((name) => files.get(name)!);
}

export async function decodeMsaArchive(bytes: Uint8Array, signal: AbortSignal) {
  abortIfNeeded(signal);
  if (typeof DecompressionStream === 'undefined')
    throw new Error(
      'This browser cannot unpack MSA results. Update your browser or upload an A3M.'
    );
  if (bytes.length > MAX_DOWNLOAD)
    throw new Error('The MSA archive is too large.');
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'));
  return msaFilesFromTar(await readBounded(stream, MAX_EXPANDED, signal));
}

export function combineMsaFiles(
  files: string[],
  sequence: string,
  searchedAt = new Date().toISOString()
): MsaResult {
  const unique = new Set<string>();
  const kept: string[] = [];
  let count = 0;
  for (const text of files) {
    if (text.length > MAX_EXPANDED) throw new Error('The MSA is too large.');
    const blocks = text.split('\0').filter((part) => part.trim());
    if (blocks.length !== 1)
      throw new Error(
        'The search returned multiple queries instead of this sequence.'
      );
    let row = '',
      header = '',
      first = true;
    const finish = () => {
      if (!header) return;
      if (
        ++count > 100000 ||
        !row ||
        !/^[ACDEFGHIKLMNPQRSTVWYXBZJUOacdefghiklmnpqrstvwyxbzjuo-]+$/.test(
          row
        ) ||
        row.replace(/[a-z]/g, '').length !== sequence.length
      )
        throw new Error('The search returned an invalid A3M alignment.');
      if (first && (header !== '101' || row !== sequence))
        throw new Error('The returned MSA does not match your sequence.');
      first = false;
      // Preserve insertion differences while removing exact duplicates across databases.
      if (!unique.has(row)) {
        unique.add(row);
        if (kept.length < MAX_ROWS) kept.push(row);
      }
    };
    for (const line of blocks[0].split(/\r?\n/).map((line) => line.trim())) {
      if (!line || line.startsWith('#')) continue;
      if (line.startsWith('>')) {
        finish();
        header = line.slice(1).trim();
        row = '';
        if (!header) throw new Error('Empty A3M header.');
      } else {
        if (!header || !/^[A-Za-z.-]+$/.test(line))
          throw new Error('Invalid A3M sequence row.');
        row += line.replace(/\./g, '');
      }
    }
    finish();
    if (first) throw new Error('The search returned an empty MSA.');
  }
  if (!kept.length) throw new Error('The search returned an empty MSA.');
  return {
    version: CACHE_VERSION,
    sequence,
    a3m: kept
      .map((row, i) => `>${i === 0 ? '101' : `hit_${i}`}\n${row}\n`)
      .join(''),
    uniqueRows: unique.size,
    retainedRows: kept.length,
    searchedAt,
  };
}

/** The model port expects unpaired assembly rows, even for identical chain copies. */
export function prepareGeneratedMsa(result: MsaResult, copies: number) {
  if (
    !Number.isInteger(copies) ||
    copies < 2 ||
    copies > 8 ||
    result.sequence.length * copies > 256
  )
    throw new Error('Choose a supported chain count before preparing the MSA.');
  const rows = result.a3m
    .trim()
    .split(/\r?\n/)
    .filter((line) => !line.startsWith('>'));
  const retainedRows = Math.min(
    rows.length,
    Math.floor((MAX_ROWS - 1) / copies) + 1
  );
  const monomer = rows
    .slice(0, retainedRows)
    .map((row, i) => `>row_${i}\n${row}\n`)
    .join('');
  const alignment = normalizeAlignment(monomer, result.sequence, copies);
  const source: MsaSource = {
    kind: 'colabfold-search',
    service: MSA_SERVICE,
    mode: 'env',
    searchedAt: result.searchedAt,
    uniqueRows: result.uniqueRows,
    retainedRows,
  };
  return { alignment, source, assemblyRows: 1 + (retainedRows - 1) * copies };
}

const memory = new Map<string, MsaResult>();
function usable(
  value: MsaResult | undefined,
  sequence: string
): value is MsaResult {
  if (
    !value ||
    value.version !== CACHE_VERSION ||
    value.sequence !== sequence ||
    typeof value.a3m !== 'string' ||
    value.a3m.length > 5 * 1024 * 1024 ||
    !Number.isInteger(value.uniqueRows) ||
    !Number.isInteger(value.retainedRows) ||
    value.uniqueRows < value.retainedRows ||
    value.retainedRows < 1 ||
    value.retainedRows > MAX_ROWS
  )
    return false;
  const age = Date.now() - Date.parse(value.searchedAt);
  if (!Number.isFinite(age) || age < 0 || age > MSA_CACHE_DAYS * 86400000)
    return false;
  try {
    const rows = value.a3m.trim().split('\n');
    return (
      rows.length === value.retainedRows * 2 &&
      normalizeAlignment(value.a3m, sequence, 1).length > 0
    );
  } catch {
    return false;
  }
}
function cacheOperation<T>(
  action: (store: IDBObjectStore, complete: (value: T) => void) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    let db: IDBDatabase | undefined,
      tx: IDBTransaction | undefined,
      value: T,
      settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      db?.close();
      if (error) reject(error);
      else resolve(value);
    };
    const timer = setTimeout(() => {
      tx?.abort();
      finish(new Error('Browser storage is unavailable.'));
    }, 2000);
    try {
      const open = indexedDB.open('colabfold-msa-v1', 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore('alignments', { keyPath: 'sequence' });
      };
      open.onerror = () => finish(new Error('Browser storage is unavailable.'));
      open.onblocked = () => finish(new Error('Browser storage is blocked.'));
      open.onsuccess = () => {
        db = open.result;
        if (settled) {
          db.close();
          return;
        }
        tx = db.transaction('alignments', 'readwrite');
        tx.oncomplete = () => finish();
        tx.onerror = tx.onabort = () =>
          finish(new Error('The MSA could not be cached on this device.'));
        try {
          action(tx.objectStore('alignments'), (result) => {
            value = result;
          });
        } catch {
          tx.abort();
        }
      };
    } catch {
      finish(new Error('Browser storage is unavailable.'));
    }
  });
}
export const browserMsaCache: MsaCache = {
  read: async (sequence) => {
    const live = memory.get(sequence);
    if (usable(live, sequence)) return live;
    const result = await cacheOperation<MsaResult | undefined>(
      (store, done) => {
        const req = store.get(sequence);
        req.onsuccess = () => {
          if (usable(req.result, sequence)) done(req.result);
          else {
            store.delete(sequence);
            done(undefined);
          }
        };
      }
    );
    return result;
  },
  write: async (result) => {
    memory.delete(result.sequence);
    memory.set(result.sequence, result);
    if (memory.size > 10) memory.delete(memory.keys().next().value!);
    await cacheOperation<void>((store) => {
      store.put(result);
      const req = store.getAll();
      req.onsuccess = () => {
        const records = (req.result as MsaResult[]).sort(
          (a, b) => Date.parse(b.searchedAt) - Date.parse(a.searchedAt)
        );
        records.forEach((record, i) => {
          if (i >= 10 || !usable(record, record.sequence))
            store.delete(record.sequence);
        });
      };
    });
  },
  clear: async () => {
    memory.clear();
    await cacheOperation<void>((store) => {
      store.clear();
    });
  },
};

const tickets = new Map<string, { id: string; started: number }>();
type SearchOptions = {
  consent: boolean;
  signal: AbortSignal;
  onStatus: (message: string) => void;
  cache?: MsaCache;
  fetcher?: typeof fetch;
  delay?: typeof msaDelay;
};
/** Direct browser requests: the sequence goes to ColabFold, never to this website's API. */
export async function searchColabfoldMsa(
  input: string,
  options: SearchOptions
): Promise<MsaSearchResult> {
  const sequence = msaSequence(input);
  const { signal, onStatus, consent } = options;
  const cache = options.cache ?? browserMsaCache;
  const fetcher = options.fetcher ?? fetch;
  const delay = options.delay ?? msaDelay;
  if (!consent)
    throw new Error(
      'Allow sending this sequence to ColabFold before starting an MSA search.'
    );
  const run = async () => {
    abortIfNeeded(signal);
    onStatus('Checking Saved Alignments…');
    let cacheWarning: string | undefined;
    try {
      const cached = await cache.read(sequence);
      abortIfNeeded(signal);
      if (usable(cached, sequence)) return { ...cached, cached: true };
    } catch {
      abortIfNeeded(signal);
      cacheWarning =
        'Browser storage is unavailable. Download your MSA before leaving.';
    }
    const deadline = AbortSignal.timeout(MAX_WAIT);
    const workSignal = AbortSignal.any([signal, deadline]);
    const request = async (
      path: string,
      init?: RequestInit,
      archive = false
    ): Promise<Uint8Array> => {
      for (let attempt = 0; ; attempt++) {
        abortIfNeeded(workSignal);
        const response = await fetcher(`${MSA_SERVICE}${path}`, {
          ...init,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          signal: AbortSignal.any([workSignal, AbortSignal.timeout(60000)]),
        });
        if (
          (response.status === 429 ||
            (!init?.method && response.status >= 500)) &&
          attempt < 4
        ) {
          const retry = response.headers.get('retry-after');
          const retryMs = retry
            ? /^\d+$/.test(retry)
              ? Number(retry) * 1000
              : Date.parse(retry) - Date.now()
            : 0;
          await response.body?.cancel();
          onStatus('Search Service Busy. Waiting To Retry…');
          await delay(
            Math.max(
              5000 * (attempt + 1),
              Number.isFinite(retryMs) ? retryMs : 0
            ),
            workSignal
          );
          continue;
        }
        if (!response.ok || !response.body) {
          await response.body?.cancel();
          throw new Error(
            `ColabFold search is unavailable (HTTP ${response.status}). Retry later or upload an A3M.`
          );
        }
        return readBounded(
          response.body,
          archive ? MAX_DOWNLOAD : 64 * 1024,
          workSignal
        );
      }
    };
    const json = async (path: string, init?: RequestInit) => {
      const bytes = await request(path, init);
      try {
        const value = JSON.parse(new TextDecoder().decode(bytes));
        if (!value || typeof value.status !== 'string') throw new Error();
        return value as { id?: string; status: string };
      } catch {
        throw new Error(
          'The MSA service returned an unreadable response. Try again later.'
        );
      }
    };
    try {
      let ticket = tickets.get(sequence);
      if (ticket && Date.now() - ticket.started > MAX_WAIT) {
        tickets.delete(sequence);
        ticket = undefined;
      }
      let status = 'PENDING';
      if (!ticket) {
        for (let attempt = 0; ; attempt++) {
          onStatus('Submitting Sequence To ColabFold…');
          const result = await json('/ticket/msa', {
            method: 'POST',
            body: new URLSearchParams({
              q: `>101\n${sequence}\n`,
              mode: 'env',
            }),
          });
          status = result.status;
          if (
            ['RATELIMIT', 'UNKNOWN'].includes(status) &&
            !result.id &&
            attempt < 5
          ) {
            onStatus('Search Service Busy. Waiting To Retry…');
            await delay(10000, workSignal);
            continue;
          }
          if (status === 'MAINTENANCE')
            throw new Error(
              'ColabFold is undergoing maintenance. Retry later or upload an A3M.'
            );
          if (
            !['PENDING', 'RUNNING', 'COMPLETE', 'UNKNOWN'].includes(status) ||
            !/^[\w-]{1,200}$/.test(result.id ?? '')
          )
            throw new Error(
              'ColabFold could not accept the MSA search. Retry later or upload an A3M.'
            );
          ticket = { id: result.id!, started: Date.now() };
          tickets.set(sequence, ticket);
          break;
        }
      }
      while (status !== 'COMPLETE') {
        onStatus(
          status === 'RUNNING'
            ? 'Searching Sequence Databases…'
            : 'Waiting In The ColabFold Queue…'
        );
        await delay(5000, workSignal);
        status = (await json(`/ticket/${encodeURIComponent(ticket.id)}`))
          .status;
        if (
          !['PENDING', 'RUNNING', 'UNKNOWN', 'RATELIMIT', 'COMPLETE'].includes(
            status
          )
        ) {
          tickets.delete(sequence);
          throw new Error(
            status === 'MAINTENANCE'
              ? 'ColabFold is undergoing maintenance. Try again later.'
              : 'The MSA search failed. Retry later or upload an A3M.'
          );
        }
      }
      onStatus('Downloading And Checking The Alignment…');
      const files = await decodeMsaArchive(
        await request(
          `/result/download/${encodeURIComponent(ticket.id)}`,
          undefined,
          true
        ),
        workSignal
      );
      const result = combineMsaFiles(files, sequence);
      abortIfNeeded(workSignal);
      try {
        await cache.write(result);
      } catch {
        cacheWarning =
          'The MSA is ready, but could not be saved to browser storage. Download it before leaving.';
      }
      abortIfNeeded(signal);
      tickets.delete(sequence);
      return { ...result, cached: false, cacheWarning };
    } catch (error) {
      abortIfNeeded(signal);
      if (deadline.aborted)
        throw new Error(
          'The MSA search exceeded 20 minutes. Retry later or upload an A3M.'
        );
      if (error instanceof TypeError)
        throw new Error(
          'Could not reach ColabFold. Check your connection or upload an A3M.'
        );
      if (error instanceof Error && error.name === 'TimeoutError')
        throw new Error(
          'The MSA service took too long to respond. Retry the search.'
        );
      throw error;
    }
  };
  // Serialize this site's tabs as well as the current form; respect public server capacity.
  if (typeof navigator !== 'undefined' && navigator.locks) {
    onStatus('Waiting For Other MSA Searches On This Device…');
    return navigator.locks.request('colabfold-msa-search', { signal }, run);
  }
  return run();
}
