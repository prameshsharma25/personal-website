import { useEffect, useRef, useState } from 'react';
import {
  EXAMPLE,
  ENGINE_NAMES,
  validateConfig,
  plannedJobs,
  validateWeightFiles,
} from '../public/tools/amyloid-prediction/v1/protocol.mjs';
import {
  INITIAL_PREDICTION,
  PredictionSession,
  predictionArchiveEntries,
  type PredictionEngine,
} from '../lib/amyloid-prediction';
import styles from '../styles/AmyloidPrediction.module.css';
import type { PredictionGpu } from '../lib/use-prediction-gpu';

const PREDICTION_ENGINES: PredictionEngine[] = [
  'colabfold',
  'boltz2',
  'esmfold2',
  'af3-no-templates',
  'af3-templates',
];

type Props = {
  disabled: boolean;
  gpu: PredictionGpu;
  onRetryGpu: () => void;
  onUse: (files: File[]) => Promise<void>;
  onBusyChange: (busy: boolean) => void;
};
export default function AmyloidPrediction({
  disabled,
  gpu,
  onRetryGpu,
  onUse,
  onBusyChange,
}: Props) {
  const [batch, setBatch] = useState(INITIAL_PREDICTION);
  const session = useRef<PredictionSession | null>(null);
  const [sequence, setSequence] = useState<string>(EXAMPLE.sequence);
  const [copies, setCopies] = useState(5);
  const [samples, setSamples] = useState(25);
  const [seed, setSeed] = useState(0);
  const [engine, setEngine] = useState<PredictionEngine | 'all'>('colabfold');
  const [checkpoints, setCheckpoints] = useState('all');
  const [alignment, setAlignment] = useState('');
  const [alignmentName, setAlignmentName] = useState('');
  const [template, setTemplate] = useState<{
    name: string;
    text: string;
  } | null>(null);
  const [templateChain, setTemplateChain] = useState('A');
  const [weightFiles, setWeightFiles] = useState<File[]>([]);
  const [loadingInput, setLoadingInput] = useState(false);
  const engines = engine === 'all' ? PREDICTION_ENGINES : [engine];
  const hasAf3 = engines.some((selected) => selected.startsWith('af3-'));
  const hasTemplate = engines.includes('af3-templates');
  const hasColabfold = engines.includes('colabfold');
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [accepted, setAccepted] = useState('');
  const active = batch.state === 'running';
  useEffect(() => {
    const controller = new PredictionSession(setBatch);
    session.current = controller;
    return () => controller.dispose();
  }, []);
  useEffect(() => {
    onBusyChange(active);
    return () => onBusyChange(false);
  }, [active, onBusyChange]);
  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [active]);
  async function readInput(file: File | undefined, kind: 'msa' | 'template') {
    if (kind === 'msa') {
      setAlignment('');
      setAlignmentName('');
    } else setTemplate(null);
    if (!file) return;
    setError('');
    setLoadingInput(true);
    try {
      if (!file.size || file.size > 5 * 1024 * 1024)
        throw new Error('Choose a nonempty file under 5 MB.');
      const text = await file.text();
      if (kind === 'msa') {
        setAlignment(text);
        setAlignmentName(file.name);
      } else setTemplate({ name: file.name, text });
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : 'The file could not be read.'
      );
    } finally {
      setLoadingInput(false);
    }
  }
  function start() {
    setError('');
    setAccepted('');
    try {
      const config = validateConfig({
        sequence,
        copies,
        samples,
        seed,
        engines,
        colabfoldModels:
          checkpoints === 'all' ? [1, 2, 3, 4, 5] : [Number(checkpoints)],
        alignment: engine === 'esmfold2' ? '' : alignment,
        template:
          hasTemplate && template
            ? { ...template, chainId: templateChain.trim() }
            : undefined,
      });
      session.current?.start(config, { af3WeightFiles: weightFiles });
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : 'Prediction could not start.'
      );
    }
  }
  async function download() {
    setExporting(true);
    setError('');
    try {
      // This small ZIP module is separate from the inference runtime and weights.
      const zipModule = '/tools/amyloid-prediction/v1/zip.mjs';
      const { writeZip } = await import(/* webpackIgnore: true */ zipModule);
      const response = await fetch('/tools/amyloid-prediction/v1/runtime.json');
      if (!response.ok)
        throw new Error(
          'Prediction provenance could not be loaded. Try downloading again.'
        );
      const entries = predictionArchiveEntries(batch, await response.json());
      const bytes = await writeZip(entries);
      const url = URL.createObjectURL(
        new Blob([bytes], { type: 'application/zip' })
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = `amyloid-predictions-${batch.records.length}-samples.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : 'The download could not be created.'
      );
    } finally {
      setExporting(false);
    }
  }
  async function selectGeneratedStructures() {
    setError('');
    try {
      await onUse(
        batch.records.map(
          (record) =>
            new File([record.pdb], record.id + '.pdb', {
              type: 'chemical/x-pdb',
            })
        )
      );
      setAccepted(
        `${batch.records.length} generated structures selected below. Choose Analyze On My Device to calculate descriptors, clustering, and candidate rankings.`
      );
      requestAnimationFrame(() =>
        document.getElementById('amyloid-device-files')?.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)')
            .matches
            ? 'instant'
            : 'smooth',
          block: 'center',
        })
      );
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : 'The structures could not be selected.'
      );
    }
  }
  const total = batch.config ? plannedJobs(batch.config).length : 0;
  const progress = total
    ? Math.min(
        100,
        ((batch.records.length + (active ? batch.fraction : 0)) / total) * 100
      )
    : 0;
  return (
    <section className={styles.panel} aria-label="GPU Structure Prediction">
      <div className={styles.heading}>
        <div>
          <span className={styles.tag}>Experimental</span>
          <h2>Predict From A Sequence</h2>
          <p>
            Generate an assembly from a sequence, then assess the resulting
            structures.
          </p>
        </div>
        <span className={styles.gpu} data-active={active} role="status">
          <span aria-hidden="true" />
          {active ? 'GPU Active' : gpu.label}
        </span>
      </div>
      <p className={styles.caption}>{gpu.message}</p>
      {gpu.state === 'unavailable' && (
        <button onClick={onRetryGpu}>Check GPU Again</button>
      )}
      {gpu.state === 'ready' && !batch.config && (
        <>
          <fieldset className={styles.form} disabled={disabled || loadingInput}>
            <div className={styles.sequence}>
              <div className={styles.labelRow}>
                <label htmlFor="prediction-sequence">Protein Sequence</label>
                <button
                  onClick={() => {
                    setSequence(EXAMPLE.sequence);
                    setCopies(EXAMPLE.copies);
                  }}
                >
                  Use 2BEG Example
                </button>
              </div>
              <textarea
                id="prediction-sequence"
                value={sequence}
                onChange={(e) => setSequence(e.target.value)}
                rows={3}
                spellCheck={false}
              />
              <p className={styles.caption}>
                One sequence or FASTA record. The 2BEG example uses an Aβ42
                fragment repeated in five chains.
              </p>
            </div>
            <label>
              Model
              <select
                aria-label="Prediction Model"
                value={engine}
                onChange={(e) => {
                  setEngine(e.target.value as PredictionEngine | 'all');
                  setError('');
                }}
              >
                {PREDICTION_ENGINES.map((model) => (
                  <option value={model} key={model}>
                    {ENGINE_NAMES[model]}
                  </option>
                ))}
                <option value="all">Run All Five</option>
              </select>
            </label>
            <label>
              Chain Copies
              <input
                type="number"
                min={2}
                max={8}
                value={copies}
                onChange={(e) => setCopies(Number(e.target.value))}
              />
            </label>
            <label>
              Samples Per Model
              <input
                type="number"
                min={1}
                max={25}
                value={samples}
                onChange={(e) => setSamples(Number(e.target.value))}
              />
            </label>
            <label>
              Starting Seed
              <input
                type="number"
                min={0}
                max={2147483647}
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value))}
              />
            </label>
            {hasColabfold && (
              <div className={styles.sequence}>
                <label>
                  ColabFold Checkpoints
                  <select
                    aria-label="ColabFold Checkpoints"
                    value={checkpoints}
                    onChange={(e) => setCheckpoints(e.target.value)}
                  >
                    <option value="all">
                      All Five Multimer v3 Checkpoints
                    </option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option value={n} key={n}>
                        Multimer v3 · Model {n}
                      </option>
                    ))}
                  </select>
                </label>
                <p className={styles.caption}>
                  The sample budget is shared across the selected checkpoints.
                  With all five selected, 25 samples gives five seeds per
                  checkpoint. This browser port accepts an uploaded MSA; it does
                  not run the ColabFold search service.
                </p>
              </div>
            )}
            {engine !== 'esmfold2' && (
              <div className={styles.sequence}>
                <details>
                  <summary>Add An MSA (Optional)</summary>
                  <label>
                    MSA Alignment
                    <input
                      type="file"
                      accept=".a3m"
                      onChange={(e) =>
                        void readInput(e.target.files?.[0], 'msa')
                      }
                    />
                  </label>
                  <p className={styles.caption}>
                    Upload a monomer or assembly A3M. Without one, prediction
                    uses only your sequence. AF3 template modes share the same
                    MSA. ESMFold2 does not use this input.
                  </p>
                  {alignmentName && (
                    <p>
                      {alignmentName}{' '}
                      <button
                        onClick={() => {
                          setAlignment('');
                          setAlignmentName('');
                        }}
                      >
                        Remove MSA
                      </button>
                    </p>
                  )}
                </details>
              </div>
            )}
            {hasAf3 && (
              <div className={`${styles.sequence} ${styles.notice}`}>
                <h3>Local AF3 Weights</h3>
                <label>
                  AF3 Weight Bundle
                  <input
                    type="file"
                    accept=".json,.bin"
                    multiple
                    onChange={(e) => {
                      setWeightFiles([]);
                      setError('');
                      const files = Array.from(e.target.files ?? []);
                      if (!files.length) return;
                      try {
                        validateWeightFiles(files);
                        setWeightFiles(files);
                      } catch (problem) {
                        setError(
                          problem instanceof Error
                            ? problem.message
                            : 'Invalid weight files.'
                        );
                      }
                    }}
                  />
                </label>
                <p className={styles.caption}>
                  Select manifest.json and every shard from your converted AF3
                  bundle. Use weights obtained under{' '}
                  <a
                    href="https://github.com/google-deepmind/alphafold3/blob/main/WEIGHTS_TERMS_OF_USE.md"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Google DeepMind’s terms
                  </a>
                  . These files stay on your device.
                </p>
                <a
                  href="/tools/amyloid-prediction/AF3-SETUP.txt"
                  target="_blank"
                  rel="noreferrer"
                >
                  Prepare Your AF3 Bundle ↗
                </a>
                {weightFiles.length > 0 && (
                  <p role="status">
                    {weightFiles.length} Weight Files Selected
                  </p>
                )}
              </div>
            )}
            {hasTemplate && (
              <div className={styles.sequence}>
                <h3>AF3 Template</h3>
                <label>
                  Template Structure
                  <input
                    type="file"
                    accept=".pdb,.cif,.mmcif"
                    onChange={(e) =>
                      void readInput(e.target.files?.[0], 'template')
                    }
                  />
                </label>
                <label>
                  Template Chain ID
                  <input
                    value={templateChain}
                    maxLength={8}
                    onChange={(e) => setTemplateChain(e.target.value)}
                  />
                </label>
                <p className={styles.caption}>
                  This chain is mapped independently to each copy of your
                  sequence. It guides chain structure, without imposing the
                  template’s assembly arrangement. Only AF3 With Templates uses
                  this input, including when you run all five models.
                </p>
                {template && <p>{template.name}</p>}
              </div>
            )}
            <div className={styles.sequence}>
              {Number.isInteger(samples) && samples >= 1 && samples <= 25 && (
                <p className={styles.caption} role="status">
                  {samples * engines.length} Structures · {samples} Per Model
                  {engine === 'all' && ' · Five Models Run In Sequence'}
                </p>
              )}
              <button className={styles.primary} onClick={start}>
                Generate Structures
              </button>
            </div>
          </fieldset>
          {(engine === 'esmfold2' || engine === 'all') && (
            <p className={styles.caption}>
              ESMFold2 uses the experimental 600M browser model with a
              separately trained Synthyra confidence head. It has not been
              validated against the ESMFold2 predictions in Amyloid Benchmark.
            </p>
          )}
          {disabled && (
            <p>
              Finish or pause the active analysis before generating structures.
            </p>
          )}
        </>
      )}
      {batch.config && (
        <>
          <p className={styles.summary}>
            {batch.config.copies} Chains ·{' '}
            {batch.config.sequence.length * batch.config.copies} Residues ·{' '}
            {batch.config.samples} Samples Per Model
          </p>
          <div className={styles.progressHeader}>
            <strong>{batch.message}</strong>
            <span>
              {batch.records.length} / {total} Samples
            </span>
          </div>
          <progress
            value={progress}
            max={100}
            aria-label="Prediction Batch Progress"
          />
          {batch.current && <p className={styles.caption}>{batch.current}</p>}
          <div className={styles.actions}>
            {active && (
              <button onClick={() => session.current?.stop()}>
                Pause Prediction
              </button>
            )}
            {['paused', 'failed'].includes(batch.state) && (
              <button
                disabled={disabled || gpu.state !== 'ready'}
                onClick={() => session.current?.resume()}
              >
                Resume Prediction
              </button>
            )}
            {!!batch.records.length && (
              <button disabled={exporting} onClick={() => void download()}>
                {exporting ? 'Preparing ZIP…' : 'Download Predictions ZIP'}
              </button>
            )}
            {!!batch.records.length && (
              <button
                className={styles.primary}
                disabled={active || disabled}
                onClick={() => void selectGeneratedStructures()}
              >
                Analyze Generated Structures
              </button>
            )}
            {!active && (
              <button
                onClick={() => {
                  session.current?.reset();
                  setError('');
                  setAccepted('');
                }}
              >
                New Prediction Batch
              </button>
            )}
          </div>
          {batch.records.length > 0 && (
            <div
              className={styles.results}
              tabIndex={0}
              aria-label="Generated Samples"
            >
              <table>
                <thead>
                  <tr>
                    <th>Model</th>
                    <th>Seed</th>
                    <th>Mean pLDDT</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {batch.records.map((record) => (
                    <tr key={record.id}>
                      <td>
                        {ENGINE_NAMES[record.engine]}
                        {record.checkpoint
                          ? ` · Model ${record.checkpoint}`
                          : ''}
                      </td>
                      <td>{record.seed}</td>
                      <td>{record.scores.meanPlddt.toFixed(1)}</td>
                      <td>{(record.elapsedMs / 1000).toFixed(1)} s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className={styles.caption}>
            Completed samples remain available while this page is open. Download
            your ZIP before leaving or starting a new batch. Resume retries the
            unfinished sample.
          </p>
        </>
      )}
      {(error || batch.error) && (
        <p className={styles.error} role="alert">
          {error || batch.error}
        </p>
      )}
      {accepted && (
        <p role="status" className={styles.notice} data-tone="success">
          {accepted}
        </p>
      )}
      <p className={styles.caption}>
        Hardware GPU required. Public model files download when you generate and
        may be cached. AF3 weights are imported locally. This release supports
        up to 256 total residues and 25 samples per model. Your sequence stays
        on your device.
      </p>
      <p className={styles.notice} data-tone="warning">
        Experimental predictions can be inaccurate. These models use browser
        inference ports. MSA and template use are recorded in each export.
        Results have not been validated as equivalent to the native pipelines.
        Confidence scores do not establish an amyloid structure. Analyze the
        generated structures to assess geometry, packing, and energetics.
      </p>
      <p className={styles.caption}>
        Powered by{' '}
        <a
          href="https://github.com/sokrypton/localfold"
          target="_blank"
          rel="noreferrer"
        >
          LocalFold
        </a>
        , with{' '}
        <a
          href="https://github.com/sokrypton/ColabFold"
          target="_blank"
          rel="noreferrer"
        >
          ColabFold
        </a>
        ,{' '}
        <a
          href="https://github.com/jwohlwend/boltz"
          target="_blank"
          rel="noreferrer"
        >
          Boltz
        </a>
        , and{' '}
        <a
          href="https://github.com/Biohub/esm"
          target="_blank"
          rel="noreferrer"
        >
          Biohub ESMFold2
        </a>{' '}
        model parameters. The experimental ESMFold2 confidence head is from{' '}
        <a
          href="https://huggingface.co/Synthyra/ESMFold2-600"
          target="_blank"
          rel="noreferrer"
        >
          Synthyra
        </a>
        .
      </p>
    </section>
  );
}
