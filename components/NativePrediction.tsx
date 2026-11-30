import { useEffect, useRef, useState } from 'react';
import {
  nativeRequest,
  nativeStructureFiles,
  NATIVE_ENGINE_NAMES,
  type NativeEngine,
  type NativeRun,
  type NativeSummary,
} from '../lib/native-prediction';
import type { NativeConnection } from '../lib/use-native-prediction';
import { EXAMPLE } from '../public/tools/amyloid-prediction/v1/protocol.mjs';
import styles from '../styles/AmyloidPrediction.module.css';

export function LocalPredictionConnection({
  connection,
  disabled,
}: {
  connection: NativeConnection;
  disabled: boolean;
}) {
  const [input, setInput] = useState('');
  return (
    <details className={`${styles.panel} ${styles.connection}`}>
      <summary>Connect A Local CUDA GPU For Full Models</summary>
      <p className={styles.caption}>
        Full ColabFold, official AF3, and ESMFold2 run in an installed Python
        runner on this computer. These options require a working NVIDIA CUDA
        GPU. Browser GPU detection alone does not enable them.
      </p>
      <a
        href="https://github.com/prameshsharma25/personal-website/tree/main/services/prediction"
        target="_blank"
        rel="noreferrer"
      >
        Local Runner Setup ↗
      </a>
      <div className={styles.actions}>
        <label className={styles.token}>
          Connection Token
          <input
            type="password"
            autoComplete="off"
            value={input}
            disabled={disabled || connection.connecting}
            onChange={(event) => setInput(event.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={disabled || connection.connecting || !input.trim()}
          onClick={() => {
            void connection.connect(input);
            setInput('');
          }}
        >
          {connection.connecting
            ? 'Checking Local GPU…'
            : 'Connect Local Runner'}
        </button>
        {connection.health && (
          <button
            type="button"
            disabled={disabled}
            onClick={connection.disconnect}
          >
            Disconnect
          </button>
        )}
      </div>
      {connection.error && (
        <p className={styles.error} role="alert">
          {connection.error}
        </p>
      )}
      {connection.health && (
        <ul className={styles.capabilities}>
          {(Object.keys(NATIVE_ENGINE_NAMES) as NativeEngine[]).map(
            (engine) => (
              <li key={engine}>
                <strong>{NATIVE_ENGINE_NAMES[engine]}</strong>:{' '}
                {connection.health!.engines[engine].ready
                  ? `GPU Ready · ${connection.health!.engines[engine].gpu?.name || 'CUDA'}`
                  : connection.health!.engines[engine].reason || 'Unavailable'}
              </li>
            )
          )}
        </ul>
      )}
    </details>
  );
}

export default function NativePrediction({
  connection,
  disabled,
  onUse,
  onBusyChange,
}: {
  connection: NativeConnection;
  disabled: boolean;
  onUse: (files: File[]) => Promise<void>;
  onBusyChange: (busy: boolean) => void;
}) {
  const [engine, setEngine] = useState<NativeEngine>('colabfold');
  const [sequence, setSequence] = useState<string>(EXAMPLE.sequence);
  const [copies, setCopies] = useState(5);
  const [count, setCount] = useState(5);
  const [seed, setSeed] = useState(0);
  const [msa, setMsa] = useState('search');
  const [templates, setTemplates] = useState('none');
  const [a3m, setA3m] = useState('');
  const [templateFiles, setTemplateFiles] = useState<
    { name: string; text: string }[]
  >([]);
  const [allowSearch, setAllowSearch] = useState(false);
  const [models, setModels] = useState([1, 2, 3, 4, 5]);
  const [recycles, setRecycles] = useState(3);
  const [diffusionSamples, setDiffusionSamples] = useState(5);
  const isAf3 = engine.startsWith('af3_');
  const [loops, setLoops] = useState(20);
  const [steps, setSteps] = useState(200);
  const [runs, setRuns] = useState<NativeSummary[]>([]);
  const [run, setRun] = useState<NativeRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const selected = useRef<string | null>(null);
  const tokenRef = useRef(connection.token);
  tokenRef.current = connection.token;
  const active = run?.status === 'running';
  useEffect(() => {
    onBusyChange(active || busy);
    return () => onBusyChange(false);
  }, [active, busy, onBusyChange]);
  useEffect(() => {
    selected.current = null;
    setRun(null);
    setRuns([]);
    if (!connection.token) return;
    const controller = new AbortController();
    void nativeRequest<NativeSummary[]>(
      connection.token,
      '/runs',
      undefined,
      controller.signal
    )
      .then(async (items) => {
        if (controller.signal.aborted) return;
        setRuns(items);
        const running = items.find((item) => item.status === 'running');
        if (running) {
          selected.current = running.id;
          const loaded = await nativeRequest<NativeRun>(
            connection.token,
            `/runs/${running.id}`,
            undefined,
            controller.signal
          );
          if (!controller.signal.aborted) setRun(loaded);
        }
      })
      .catch((problem) => {
        if (!controller.signal.aborted) setError(problem.message);
      });
    return () => controller.abort();
  }, [connection.token]);
  useEffect(() => {
    if (!active || !run || !connection.token) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const id = run.id;
    async function poll() {
      try {
        const next = await nativeRequest<NativeRun>(
          connection.token,
          `/runs/${id}`,
          undefined,
          controller.signal
        );
        if (controller.signal.aborted || selected.current !== id) return;
        setRun(next);
        setError('');
        setRuns((items) =>
          items.map((item) =>
            item.id === next.id
              ? {
                  id: next.id,
                  engine: next.engine,
                  status: next.status,
                  completed: next.completed,
                  total: next.total,
                  createdAt: next.createdAt,
                }
              : item
          )
        );
        if (next.status !== 'running') {
          return;
        }
      } catch {
        if (!controller.signal.aborted)
          setError(
            'Connection interrupted. The local runner may still be working. Reconnecting will restore saved runs.'
          );
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, 2500);
    }
    timer = setTimeout(poll, 1000);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [active, run?.id, connection.token]); // eslint-disable-line react-hooks/exhaustive-deps

  async function action(work: (token: string) => Promise<void>) {
    if (!connection.token) return;
    const token = connection.token;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work(token);
    } catch (problem) {
      if (tokenRef.current === token)
        setError(
          problem instanceof Error
            ? problem.message
            : 'The local runner could not finish this action.'
        );
    } finally {
      setBusy(false);
    }
  }
  async function updateRun(token: string, path: string, body?: unknown) {
    const next = await nativeRequest<NativeRun>(token, path, body);
    if (tokenRef.current !== token) return;
    selected.current = next.id;
    setRun(next);
    const items = await nativeRequest<NativeSummary[]>(token, '/runs');
    if (tokenRef.current === token) setRuns(items);
  }
  async function upload(files: FileList | null, kind: 'msa' | 'templates') {
    setError('');
    try {
      if (!files?.length) return;
      if (
        files.length > (kind === 'msa' ? 1 : 4) ||
        Array.from(files).some((file) => file.size > 1024 * 1024)
      )
        throw new Error(
          'Choose one A3M or up to four PDB templates, each up to 1 MiB.'
        );
      const values = await Promise.all(
        Array.from(files).map(async (file) => ({
          name: file.name,
          text: await file.text(),
        }))
      );
      if (kind === 'msa') setA3m(values[0].text);
      else setTemplateFiles(values);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }
  const ready = connection.health?.engines[engine].ready;
  const total =
    count *
    (engine === 'colabfold' ? models.length : isAf3 ? diffusionSamples : 1);
  const searching = !isAf3 && (msa === 'search' || templates === 'search');
  return (
    <section className={styles.panel} aria-label="Full Model Prediction">
      <div className={styles.heading}>
        <div>
          <span className={styles.tag}>Local CUDA Runner</span>
          <h2>Full Model Prediction</h2>
          <p>
            Generate structures with upstream ColabFold, official AlphaFold 3,
            or Biohub ESMFold2.
          </p>
        </div>
      </div>
      <p className={styles.notice}>
        Experimental integration. Results may be inaccurate. Matching the
        Amyloid Benchmark generation recipe is unverified.
      </p>
      {!connection.health && (
        <p>
          Connect your local runner above to check which full models your GPU
          can run.
        </p>
      )}
      <fieldset
        className={styles.form}
        disabled={disabled || active || busy || !connection.health}
      >
        <label className={styles.sequence}>
          Full Prediction Engine
          <select
            value={engine}
            onChange={(event) => {
              const next = event.target.value as NativeEngine;
              setEngine(next);
              setCount(next === 'esmfold2_full' ? 25 : 5);
              setMsa(
                next.startsWith('af3_')
                  ? 'af3'
                  : next === 'colabfold'
                    ? 'search'
                    : 'single'
              );
              setTemplates(next === 'af3_templates' ? 'search' : 'none');
              setRecycles(next.startsWith('af3_') ? 10 : 3);
              setA3m('');
              setTemplateFiles([]);
              setAllowSearch(false);
            }}
          >
            {(Object.keys(NATIVE_ENGINE_NAMES) as NativeEngine[]).map((key) => (
              <option key={key} value={key}>
                {NATIVE_ENGINE_NAMES[key]}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.sequence}>
          Sequence For Full Model
          <textarea
            rows={3}
            value={sequence}
            onChange={(event) => setSequence(event.target.value)}
            spellCheck={false}
          />
        </label>
        <label>
          Chain Copies
          <input
            type="number"
            value={copies}
            min={2}
            max={8}
            onChange={(event) => setCopies(Number(event.target.value))}
          />
        </label>
        <label>
          Seeds
          <input
            type="number"
            value={count}
            min={1}
            max={25}
            onChange={(event) => setCount(Number(event.target.value))}
          />
        </label>
        <label>
          Starting Seed
          <input
            type="number"
            value={seed}
            min={0}
            onChange={(event) => setSeed(Number(event.target.value))}
          />
        </label>
        {isAf3 ? (
          <div className={`${styles.sequence} ${styles.notice}`}>
            <strong>Official AF3 MSA Search</strong>
            <p>
              Jackhmmer searches your installed UniRef90, MGnify, small BFD, and
              UniProt databases. AF3 prepares its own alignments and chain
              pairing. ColabFold alignments are not used.
            </p>
            <p>
              {engine === 'af3_templates'
                ? 'AF3 also searches the local PDB template database.'
                : 'Template search is disabled. Native MSA generation still runs.'}
            </p>
            <p>
              The search runs on your computer’s CPU before GPU prediction.
              Prepared alignments are saved for later seeds and resumes.
            </p>
          </div>
        ) : (
          <label>
            Sequence Alignment
            <select
              value={msa}
              onChange={(event) => setMsa(event.target.value)}
            >
              <option value="single">Single Sequence</option>
              {engine === 'colabfold' && (
                <option value="search">ColabFold MMseqs2 Search</option>
              )}
              <option value="upload">Upload A3M</option>
            </select>
          </label>
        )}
        {!isAf3 && msa === 'upload' && (
          <label className={styles.sequence}>
            A3M For One Chain
            <input
              type="file"
              accept=".a3m"
              onChange={(event) => {
                setA3m('');
                void upload(event.target.files, 'msa');
              }}
            />
          </label>
        )}
        {engine === 'colabfold' ? (
          <>
            <label>
              Templates
              <select
                value={templates}
                onChange={(event) => setTemplates(event.target.value)}
              >
                <option value="none">No Templates</option>
                <option value="search">Public Template Search</option>
                <option value="upload">Upload PDB Templates</option>
              </select>
            </label>
            <label>
              Recycles
              <input
                type="number"
                min={1}
                max={20}
                value={recycles}
                onChange={(event) => setRecycles(Number(event.target.value))}
              />
            </label>
            <div className={styles.sequence}>
              <span>AF2 Multimer Models</span>
              <div className={styles.modelChoices}>
                {[1, 2, 3, 4, 5].map((model) => (
                  <label key={model}>
                    <input
                      type="checkbox"
                      checked={models.includes(model)}
                      onChange={(event) =>
                        setModels(
                          event.target.checked
                            ? [...models, model].sort()
                            : models.filter((value) => value !== model)
                        )
                      }
                    />
                    Model {model}
                  </label>
                ))}
              </div>
            </div>
            {templates === 'upload' && (
              <label className={styles.sequence}>
                PDB Templates
                <input
                  type="file"
                  accept=".pdb"
                  multiple
                  onChange={(event) => {
                    setTemplateFiles([]);
                    void upload(event.target.files, 'templates');
                  }}
                />
              </label>
            )}
          </>
        ) : isAf3 ? (
          <>
            <label>
              Diffusion Samples Per Seed
              <input
                type="number"
                min={1}
                max={5}
                value={diffusionSamples}
                onChange={(event) =>
                  setDiffusionSamples(Number(event.target.value))
                }
              />
            </label>
            <label>
              AF3 Recycles
              <input
                type="number"
                min={1}
                max={20}
                value={recycles}
                onChange={(event) => setRecycles(Number(event.target.value))}
              />
            </label>
          </>
        ) : (
          <>
            <label>
              Trunk Passes
              <input
                type="number"
                min={1}
                max={40}
                value={loops}
                onChange={(event) => setLoops(Number(event.target.value))}
              />
            </label>
            <label>
              Sampling Steps
              <input
                type="number"
                min={15}
                max={400}
                value={steps}
                onChange={(event) => setSteps(Number(event.target.value))}
              />
            </label>
          </>
        )}
        {searching && (
          <label className={`${styles.sequence} ${styles.consent}`}>
            <input
              type="checkbox"
              checked={allowSearch}
              onChange={(event) => setAllowSearch(event.target.checked)}
            />
            Allow this sequence to be sent to ColabFold’s public service for
            alignment or template search.
          </label>
        )}
        <p className={`${styles.caption} ${styles.sequence}`}>
          {total} Structures ·{' '}
          {engine === 'colabfold'
            ? `${models.length} Models × ${count} Seeds`
            : isAf3
              ? `${diffusionSamples} Samples × ${count} Seeds`
              : `${count} Seeds With ESMC 6B`}{' '}
          · Up To 2,000 Total Residues. GPU memory may impose a smaller limit.
        </p>
        <button
          type="button"
          className={`${styles.primary} ${styles.sequence}`}
          disabled={
            !ready ||
            (searching && !allowSearch) ||
            (engine === 'colabfold' && !models.length)
          }
          onClick={() =>
            void action((token) =>
              updateRun(token, '/runs', {
                engine,
                sequence,
                copies,
                seed_count: count,
                seed,
                msa: isAf3 ? 'af3' : msa,
                templates: isAf3
                  ? engine === 'af3_templates'
                    ? 'search'
                    : 'none'
                  : templates,
                a3m: isAf3 ? '' : a3m,
                template_files: isAf3 ? [] : templateFiles,
                allow_search: isAf3 ? false : allowSearch,
                ...(engine === 'colabfold'
                  ? { models, recycles, pair_mode: 'unpaired_paired' }
                  : isAf3
                    ? { recycles, diffusion_samples: diffusionSamples }
                    : { loops, steps }),
              })
            )
          }
        >
          Generate With Local GPU
        </button>
      </fieldset>
      {connection.health && !ready && (
        <p className={styles.notice}>
          {connection.health.engines[engine].reason ||
            'This engine has no working CUDA GPU.'}
        </p>
      )}
      {!!runs.length && (
        <label className={styles.savedRun}>
          Saved Prediction Runs
          <select
            value={run?.id || ''}
            disabled={active || busy || disabled}
            onChange={(event) => {
              const id = event.target.value;
              if (id) void action((token) => updateRun(token, `/runs/${id}`));
            }}
          >
            <option value="">Choose A Run</option>
            {runs.map((item) => (
              <option key={item.id} value={item.id}>
                {NATIVE_ENGINE_NAMES[item.engine] || item.engine} ·{' '}
                {item.status} · {item.completed}/{item.total} ·{' '}
                {item.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
      )}
      {run && (
        <div>
          <div className={styles.progressHeader}>
            <strong>{run.message || run.status}</strong>
            <span>
              {run.completed} / {run.total} Structures
            </span>
          </div>
          <progress
            value={run.completed}
            max={run.total || 1}
            aria-label="Full Model Prediction Progress"
          />
          {run.error && <p className={styles.error}>{run.error}</p>}
          <div className={styles.actions}>
            {active ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void action((token) =>
                    updateRun(token, `/runs/${run.id}/stop`, {})
                  )
                }
              >
                Pause Local Prediction
              </button>
            ) : (
              <>
                {run.status !== 'completed' && (
                  <button
                    type="button"
                    disabled={
                      disabled ||
                      busy ||
                      !connection.health?.engines[run.engine]?.ready
                    }
                    onClick={() =>
                      void action((token) =>
                        updateRun(token, `/runs/${run.id}/resume`, {})
                      )
                    }
                  >
                    Resume Local Prediction
                  </button>
                )}
                {!!run.completed && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void action(async (token) => {
                          const blob = await nativeRequest<Blob>(
                            token,
                            `/runs/${run.id}/download`
                          );
                          const url = URL.createObjectURL(blob);
                          const link = document.createElement('a');
                          link.href = url;
                          link.download = `amyloid-native-${run.id}.zip`;
                          link.click();
                          setTimeout(() => URL.revokeObjectURL(url), 10_000);
                        })
                      }
                    >
                      Download Full Model ZIP
                    </button>
                    <button
                      type="button"
                      disabled={busy || disabled}
                      onClick={() =>
                        void action(async (token) => {
                          const files = nativeStructureFiles(
                            await nativeRequest(
                              token,
                              `/runs/${run.id}/structures`
                            )
                          );
                          await onUse(files);
                          setNotice(
                            `${files.length} generated structures selected for analysis.`
                          );
                        })
                      }
                    >
                      Analyze Local Predictions
                    </button>
                  </>
                )}
              </>
            )}
          </div>
          <p className={styles.caption}>
            Completed samples are saved in the runner’s folder. Pausing stops
            the current calculation; resuming reuses saved samples. Download
            includes structures, confidence scores, seeds, settings, and
            provenance. Descriptor and clustering reports are produced by the
            next analysis step.
          </p>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && (
        <div className={styles.error} role="alert">
          {error}
          {active && (
            <button
              type="button"
              onClick={() => {
                selected.current = null;
                setRun(null);
                connection.disconnect();
              }}
            >
              Disconnect From Runner
            </button>
          )}
        </div>
      )}
    </section>
  );
}
