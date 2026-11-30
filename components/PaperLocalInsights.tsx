import type { InvestigationSite } from './PaperStructureChanges';
import {
  PAPER_RESPONSE_TOKENS,
  PAPER_GENERATION_STALL_MS,
  PAPER_GENERATION_MAX_MS,
  type PaperRuntime,
} from '../lib/paper-ai-runtime';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  paperAnnotationChains,
  type PaperProteinInput,
} from '../lib/paper-annotations';
import { mapPaperSite } from '../lib/paper-ai';
import {
  parsePaperInsights,
  suggestedChangeReference,
  type PaperChangeProposal,
  UnsupportedPaperSiteError,
  type PaperMentionProposal,
} from '../lib/paper-ai-output';
import type { PaperBlock } from '../lib/paper-reader-types';
import type { PaperStructure } from '../lib/paper-structures';
import type { ReferenceProtein, Residue } from '../lib/protein-annotations';
import styles from '../styles/PaperStructures.module.css';
import {
  insightCacheKey,
  insightExcerpt,
  paperInsightsCache,
} from '../lib/paper-insights-cache';
import {
  PAPER_WORKER_URL,
  paperModelPreparation,
} from '../lib/paper-model-preparation';

type Phase = 'idle' | 'loading' | 'analyzing';
export type InsightActivity =
  | 'idle'
  | 'loading'
  | 'analyzing'
  | 'ready'
  | 'cached'
  | 'error';
export default function PaperLocalInsights({
  paperId,
  input,
  structure,
  blocks,
  initialBlock,
  mentionStart,
  initialExcerpt,
  onInvestigate,
  onActivity,
  active,
  onHighlight,
  onPassage,
}: {
  paperId: string;
  input: PaperProteinInput;
  structure: PaperStructure;
  blocks: PaperBlock[];
  initialBlock?: PaperBlock;
  mentionStart?: number;
  initialExcerpt?: string;
  onInvestigate?: (site: InvestigationSite) => void;
  onActivity: (activity: InsightActivity) => void;
  active: boolean;
  onHighlight: (residues: Residue[]) => void;
  onPassage: (block: PaperBlock) => void;
}) {
  const passages = useMemo(
    () => blocks.filter((b) => b.kind !== 'heading' && b.text.trim()),
    [blocks]
  );
  const [blockId, setBlockId] = useState(
    initialBlock?.id ||
      passages.find((b) => b.mentions.some((m) => m.id === structure.id))?.id ||
      ''
  );
  const block = passages.find((b) => b.id === blockId);
  const [passage, setPassage] = useState(
    () => initialExcerpt || insightExcerpt(block, structure.id, mentionStart)
  );
  const chains = useMemo(
    () => paperAnnotationChains(input, structure),
    [input, structure]
  );
  const [chainId, setChainId] = useState(chains[0]?.id || '');
  const chain = chains.find((c) => c.id === chainId);
  const [chosenAccession, setChosenAccession] = useState('');
  const accession = chain?.accessions.includes(chosenAccession)
    ? chosenAccession
    : chain?.accessions[0];
  const [numbering, setNumbering] = useState<'reference' | 'author'>(
    'reference'
  );
  const [runtimeNote, setRuntimeNote] = useState('');
  const [processor, setProcessor] = useState<PaperRuntime | null>(null);
  const activeRuntime = useRef<PaperRuntime | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [proposals, setProposals] = useState<PaperMentionProposal[] | null>(
    null
  );
  const [siteWarning, setSiteWarning] = useState('');
  const [changes, setChanges] = useState<PaperChangeProposal[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [reference, setReference] = useState<ReferenceProtein | null>(null);
  const [referenceStatus, setReferenceStatus] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [referenceRetry, setReferenceRetry] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [metrics, setMetrics] = useState('');
  const [cacheNote, setCacheNote] = useState('');
  const [fromCache, setFromCache] = useState(false);
  const cacheKey = insightCacheKey(paperId, structure.id, passage);
  const activityCallback = useRef(onActivity);
  activityCallback.current = onActivity;
  const worker = useRef<Worker | null>(null),
    ready = useRef(false),
    sequence = useRef(0);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlight = useRef(onHighlight);
  highlight.current = onHighlight;
  function dispose() {
    ++sequence.current;
    worker.current?.terminate();
    worker.current = null;
    ready.current = false;
    activeRuntime.current = null;
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = null;
  }
  function reset() {
    dispose();
    setPhase('idle');
    setProposals(null);
    setChanges([]);
    setSiteWarning('');
    setSelected(null);
    setStatus('');
    setError('');
    setMetrics('');
    setElapsed(0);
    setRuntimeNote('');
    setProcessor(null);
    setCacheNote('');
    setFromCache(false);
    highlight.current([]);
  }
  useEffect(() => () => dispose(), []);
  useEffect(() => {
    activityCallback.current(
      phase !== 'idle'
        ? phase
        : error
          ? 'error'
          : proposals
            ? fromCache
              ? 'cached'
              : 'ready'
            : 'idle'
    );
  }, [phase, error, proposals, fromCache]);
  useEffect(() => {
    if (!active) setSelected(null);
  }, [active]);
  useEffect(() => {
    if (phase === 'idle') return;
    const start = performance.now();
    setElapsed(0);
    const timer = setInterval(
      () => setElapsed(Math.floor((performance.now() - start) / 1000)),
      1000
    );
    return () => clearInterval(timer);
  }, [phase]);
  useEffect(() => {
    setReference(null);
    setReferenceStatus('');
    if (!enabled || !accession) return;
    let live = true;
    const controller = new AbortController();
    setReferenceStatus('Loading The Reference Sequence…');
    void (async () => {
      try {
        const response = await fetch(
          `/api/protein-annotations?kind=reference&id=${encodeURIComponent(accession)}`,
          {
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(25000),
            ]),
          }
        );
        const data = await response.json();
        if (
          !response.ok ||
          data.accession !== accession ||
          typeof data.sequence !== 'string' ||
          !Array.isArray(data.annotations)
        )
          throw Error('The reference sequence could not be loaded.');
        if (live) {
          setReference(data);
          setReferenceStatus('');
        }
      } catch {
        if (live)
          setReferenceStatus(
            'Reference Loading Failed. Suggestions remain available; reference highlights need a successful mapping.'
          );
      }
    })();
    return () => {
      live = false;
      controller.abort();
    };
  }, [enabled, accession, referenceRetry]);
  const validPassage =
    !!passage.trim() &&
    passage.length <= 3000 &&
    !!block?.text.includes(passage);
  const results = useMemo(
    () =>
      proposals?.map((proposal) => ({
        proposal,
        mapping: mapPaperSite({
          proposal,
          passage,
          input,
          structure,
          chainId,
          reference: reference?.accession === accession ? reference : null,
          numbering,
        }),
      })),
    [
      proposals,
      passage,
      input,
      structure,
      chainId,
      reference,
      accession,
      numbering,
    ]
  );

  function analyze(force = false) {
    if (!validPassage || phase !== 'idle') return;
    setEnabled(true);
    setError('');
    setProposals(null);
    setChanges([]);
    setSiteWarning('');
    setSelected(null);
    setMetrics('');
    setCacheNote('');
    setFromCache(false);
    highlight.current([]);
    if (!force) {
      const cached = paperInsightsCache.get(cacheKey);
      if (cached) {
        const parsed = parsePaperInsights(cached.text, passage);
        setProposals(parsed.mentions);
        setChanges(parsed.changes);
        setSiteWarning(parsed.siteWarning);
        setFromCache(true);
        setStatus('Cached Insights Ready');
        setCacheNote(
          cached.persistent ? 'Cached On This Device' : 'Cached For This Tab'
        );
        setMetrics(
          `${cached.runtime === 'webllm-gpu' ? 'GPU' : 'CPU'} · ${cached.seconds.toFixed(1)} Seconds · Previous Analysis`
        );
        return;
      }
    }
    function startAttempt(mode: 'auto' | 'wasm-cpu', isFallback = false) {
      let alreadyLoading = false;
      let preparedStatus = '';
      if (!worker.current) {
        const prepared = mode === 'auto' ? paperModelPreparation.take() : null;
        if (prepared?.state.phase === 'error') {
          setError(prepared.state.status);
          return;
        }
        if (prepared?.worker) {
          worker.current = prepared.worker;
          ready.current = prepared.state.phase === 'ready';
          activeRuntime.current = prepared.state.runtime;
          setProcessor(prepared.state.runtime);
          setRuntimeNote(prepared.state.reason);
          isFallback = prepared.fallback;
          alreadyLoading = !ready.current;
          preparedStatus = prepared.state.status;
        } else {
          activeRuntime.current = mode === 'wasm-cpu' ? 'wasm-cpu' : null;
          setProcessor(activeRuntime.current);
          try {
            worker.current = new Worker(PAPER_WORKER_URL, {
              type: 'module',
            });
          } catch {
            activeRuntime.current = null;
            setProcessor(null);
            setPhase('idle');
            setError(
              'This browser could not start local analysis. Try a current desktop browser.'
            );
            return;
          }
        }
      }
      const current = worker.current,
        job = ++sequence.current;
      let inferenceRequest = '';
      let inferenceMs = 0;
      let inferenceStarted = 0;
      const isCurrent = () =>
        worker.current === current && sequence.current === job;
      function fail(message: string, runtimeFailure = false) {
        if (!isCurrent()) return;
        const fallback =
          runtimeFailure &&
          activeRuntime.current === 'webllm-gpu' &&
          !isFallback;
        dispose();
        setProcessor(null);
        if (fallback) {
          setRuntimeNote(
            'GPU analysis could not run. Automatically switching to CPU.'
          );
          startAttempt('wasm-cpu', true);
          return;
        }
        setPhase('idle');
        setStatus('');
        setError(message);
      }
      function watchdog(ms: number) {
        if (timeout.current) clearTimeout(timeout.current);
        timeout.current = setTimeout(
          () =>
            fail(
              'Local analysis timed out. Try a shorter passage or try again.',
              true
            ),
          ms
        );
      }
      function monitorGeneration() {
        const remaining =
          PAPER_GENERATION_MAX_MS - (performance.now() - inferenceStarted);
        watchdog(Math.min(PAPER_GENERATION_STALL_MS, Math.max(1, remaining)));
      }
      function infer() {
        inferenceRequest = `${job}:${PAPER_RESPONSE_TOKENS}`;
        inferenceStarted = performance.now();
        setPhase('analyzing');
        setStatus('Reading The Passage On Your Device…');
        monitorGeneration();
        current.postMessage({
          type: 'infer',
          id: inferenceRequest,
          passage,
          maxTokens: PAPER_RESPONSE_TOKENS,
        });
      }
      current.onerror = () =>
        fail(
          'The local model could not run. Try again or reload the page.',
          true
        );
      current.onmessage = ({ data }) => {
        if (!isCurrent()) return;
        if (data.type === 'runtime') {
          activeRuntime.current = data.runtime;
          setProcessor(data.runtime);
          if (!isFallback) setRuntimeNote(String(data.reason));
        }
        if (data.type === 'progress')
          setStatus(String(data.text).slice(0, 250));
        if (data.type === 'generation' && data.id === inferenceRequest) {
          monitorGeneration();
          const count = Number(data.outputTokens);
          if (Number.isFinite(count) && count > 0)
            setStatus(
              `Reading The Passage… ${count.toLocaleString()} Tokens Generated`
            );
        }
        if (data.type === 'loaded') {
          activeRuntime.current = data.runtime;
          setProcessor(data.runtime);
          ready.current = true;
          infer();
        }
        if (data.type === 'error')
          fail(
            String(data.error || 'Local analysis failed.').slice(0, 400),
            true
          );
        if (data.type === 'result' && data.id === inferenceRequest) {
          inferenceRequest = '';
          if (timeout.current) clearTimeout(timeout.current);
          timeout.current = null;
          const duration = Number(data.wallMs);
          if (Number.isFinite(duration) && duration >= 0)
            inferenceMs += duration;
          if (data.finishReason === 'length') {
            // Output length is not a processor failure. Keep the loaded model
            // available and never offer an unfinished JSON response to mapping.
            setPhase('idle');
            setStatus('');
            setError(
              'The model reached its 8,192 token response limit. No incomplete suggestions were applied. Select a shorter excerpt and try again.'
            );
            return;
          }
          try {
            const parsed = parsePaperInsights(data.text, passage);
            setProposals(parsed.mentions);
            setChanges(parsed.changes);
            setSiteWarning(parsed.siteWarning);
            const persistent = paperInsightsCache.set({
              key: cacheKey,
              text: data.text,
              runtime: activeRuntime.current!,
              seconds: inferenceMs / 1000,
            });
            setCacheNote(
              persistent
                ? 'Saved On This Device'
                : 'Cached For This Tab. Browser Storage Is Unavailable.'
            );
            setStatus('Analysis Complete');
            setPhase('idle');
            setMetrics(
              `${activeRuntime.current === 'webllm-gpu' ? 'GPU' : 'CPU'} · ${(inferenceMs / 1000).toFixed(1)} Seconds · Qwen2.5 0.5B`
            );
          } catch (e) {
            if (e instanceof UnsupportedPaperSiteError) {
              setPhase('idle');
              setStatus('');
              setError(e.message);
              return;
            }
            fail(
              e instanceof Error
                ? e.message
                : 'The model returned an unreadable response. Try again.'
            );
          }
        }
      };
      if (ready.current) infer();
      else {
        setPhase('loading');
        setStatus(
          alreadyLoading
            ? preparedStatus
            : mode === 'auto'
              ? 'Checking GPU Availability…'
              : 'Loading The CPU Model…'
        );
        watchdog(900000);
        if (!alreadyLoading)
          current.postMessage({ type: 'load', runtime: mode });
      }
    }
    startAttempt('auto');
  }

  useEffect(() => {
    // Defer a tick so React's development effect replay cannot start two models.
    // This component is keyed to the selected protein and passage by the reader.
    const timer = setTimeout(() => analyze(), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const processorName = processor === 'webllm-gpu' ? 'GPU' : 'CPU';
  const processorState = !processor
    ? phase === 'loading'
      ? 'detecting'
      : 'standby'
    : phase === 'analyzing'
      ? 'active'
      : phase === 'loading'
        ? 'loading'
        : 'ready';
  const processorLabel = processor
    ? `${processorName} ${processorState === 'active' ? 'Active' : processorState === 'loading' ? 'Loading' : 'Ready'}`
    : processorState === 'detecting'
      ? 'Detecting Processor'
      : 'Processor Standby';

  return (
    <section
      className={styles.localInsights}
      aria-label="Experimental Paper Insights"
    >
      <div className={styles.insightsHeading}>
        <h4>Paper Insights</h4>
        <span>Experimental</span>
      </div>
      <p className={styles.insightsCaution}>
        AI suggestions may be incomplete or inaccurate. Check the quoted passage
        and residue mapping before using a highlight.
      </p>
      <div
        className={styles.processorStatus}
        role="status"
        aria-label="Local Processor"
        aria-live="polite"
        aria-atomic="true"
        data-processor={processor ? processorName.toLowerCase() : 'auto'}
        data-state={processorState}
      >
        <span className={styles.processorDial} aria-hidden="true">
          <svg viewBox="0 0 64 64" fill="none">
            <circle className={styles.processorTrack} cx="32" cy="32" r="28" />
            <circle className={styles.processorArc} cx="32" cy="32" r="28" />
          </svg>
          <span>{processor ? processorName : 'AI'}</span>
        </span>
        <div className={styles.processorDetails}>
          <strong>{processorLabel}</strong>
          <p>
            {processor
              ? runtimeNote || `Using ${processorName} On This Device`
              : processorState === 'detecting'
                ? 'Checking For A Compatible GPU'
                : fromCache
                  ? 'Cached Results. No Inference Is Running.'
                  : 'No Model Is Running'}
          </p>
        </div>
      </div>
      {proposals && (
        <section
          className={styles.reportedChanges}
          aria-label="Changes Reported In The Paper"
        >
          <h4>What Changed In The Paper</h4>
          {!changes.length && (
            <p>
              No change was extracted from this excerpt. This does not establish
              that the structures are identical.
            </p>
          )}
          {changes.map((change, i) => {
            const names = structure.proteins
              .filter((p) => p.chains.includes(chainId))
              .flatMap((p) => [p.name, ...p.accessions]);
            if (reference && chain?.accessions.includes(reference.accession))
              names.push(reference.name);
            const words = (s: string) =>
              s
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, ' ')
                .trim();
            const proteinMatches =
              words(change.protein).length >= 3 &&
              !/^(protein|domain|chain|enzyme|receptor)$/.test(
                words(change.protein)
              ) &&
              names.some((name) =>
                ` ${words(name)} `.includes(` ${words(change.protein)} `)
              );
            const mapped = change.site
              ? mapPaperSite({
                  proposal: change,
                  passage,
                  input,
                  structure,
                  chainId,
                  reference:
                    reference?.accession === accession ? reference : null,
                  numbering,
                })
              : null;
            const canInspect =
              change.evidenceSupported &&
              proteinMatches &&
              (!change.site || !!mapped?.residues.length);
            const referenceId = suggestedChangeReference(change, structure.id);
            return (
              <article key={i} className={styles.insightResult}>
                <strong>
                  {change.protein}
                  {change.site ? ` · ${change.site}` : ''}
                </strong>
                <p>
                  {change.evidenceSupported
                    ? change.description
                    : 'A suggested change could not be verified against this excerpt.'}
                </p>
                <small>Experimental AI Extraction From The Passage</small>
                <blockquote>{change.evidence}</blockquote>
                {!change.evidenceSupported && (
                  <p className={styles.annotationNotice}>
                    The supporting quote could not be verified. Inspection is
                    unavailable.
                  </p>
                )}
                {change.referenceSupported ? (
                  <>
                    <p>
                      Suggested{' '}
                      {change.referenceKind === 'wild_type'
                        ? 'Wild Type'
                        : change.referenceKind === 'native'
                          ? 'Native'
                          : 'Comparison'}{' '}
                      Reference: {change.referenceId}
                    </p>
                    <blockquote>{change.referenceEvidence}</blockquote>
                    <p className={styles.caption}>
                      Confirm the protein, construct and conditions in the paper
                      before comparing.
                    </p>
                    {!referenceId && (
                      <p>
                        This is the reference already in view. Open the other
                        state to compare it against this reference.
                      </p>
                    )}
                  </>
                ) : (
                  <p>
                    Reference Not Identified. Choose the paper’s wild type or
                    native structure when available. A comparison structure is
                    not automatically a native state.
                  </p>
                )}
                {!proteinMatches && (
                  <p>
                    Open the structure for {change.protein} to inspect this
                    change.
                  </p>
                )}
                {proteinMatches && mapped && !mapped.residues.length && (
                  <p>{mapped.reason}</p>
                )}
                <div className={styles.actions}>
                  {block && onInvestigate && (
                    <button
                      disabled={!canInspect}
                      onClick={() =>
                        onInvestigate({
                          residues: mapped?.residues || [],
                          evidence: change.evidence,
                          block,
                          origin: 'ai',
                          reportedChange: change,
                        })
                      }
                    >
                      Inspect This Change
                    </button>
                  )}
                  {block && (
                    <button onClick={() => onPassage(block)}>
                      Read Supporting Passage
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
      <div className={styles.insightsControls}>
        <p className={styles.caption}>
          Read what changed according to the paper, then inspect the relevant
          residues against a reference structure.
        </p>
        <label>
          Passage To Analyze
          <select
            value={blockId}
            onChange={(e) => {
              reset();
              setBlockId(e.target.value);
              setPassage(
                insightExcerpt(
                  passages.find((b) => b.id === e.target.value),
                  structure.id
                )
              );
            }}
          >
            <option value="" disabled>
              Select A Passage
            </option>
            {passages.map((b, i) => (
              <option key={b.id} value={b.id}>
                {i + 1}. {b.section} · {b.text.slice(0, 65)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Passage Excerpt
          <textarea
            rows={5}
            value={passage}
            onChange={(e) => {
              reset();
              setPassage(e.target.value);
            }}
          />
        </label>
        {!validPassage && (
          <p className={styles.annotationNotice}>
            Choose a nonempty, exact excerpt of up to 3,000 characters from this
            passage.
          </p>
        )}
        <div className={styles.actions}>
          <button
            onClick={() => analyze(!!proposals)}
            disabled={!validPassage || phase !== 'idle'}
          >
            {phase === 'idle'
              ? proposals
                ? 'Reanalyze Passage'
                : 'Analyze Passage'
              : phase === 'loading'
                ? 'Loading Model…'
                : 'Analyzing…'}
          </button>
          {(phase !== 'idle' || ready.current) && (
            <button
              onClick={() => {
                dispose();
                setProcessor(null);
                setRuntimeNote('');
                setPhase('idle');
                setStatus('Model Stopped And Unloaded');
              }}
            >
              {phase === 'idle' ? 'Unload Model' : 'Cancel Analysis'}
            </button>
          )}
          {proposals && phase === 'idle' && (
            <button
              onClick={() => {
                const removed = paperInsightsCache.remove(cacheKey);
                setProposals(null);
                setChanges([]);
                setSiteWarning('');
                setSelected(null);
                setCacheNote('');
                setFromCache(false);
                setMetrics('');
                setStatus(
                  removed
                    ? 'Cached Result Cleared'
                    : 'Cleared For This Tab. Browser Storage Could Not Be Updated.'
                );
                highlight.current([]);
              }}
            >
              Clear Cached Result
            </button>
          )}
        </div>
        {status && (
          <p
            role="status"
            className={phase !== 'idle' ? styles.status : styles.caption}
          >
            {phase !== 'idle' && (
              <span className={styles.loadingDial} aria-hidden="true" />
            )}
            {status}
            {phase !== 'idle' && ` · ${elapsed}s`}
          </p>
        )}
        {error && (
          <p role="alert" className={styles.annotationNotice}>
            {error}
          </p>
        )}
        {siteWarning && (
          <p className={styles.annotationNotice}>{siteWarning}</p>
        )}
        {metrics && <p className={styles.caption}>{metrics}</p>}
        {cacheNote && <p className={styles.caption}>{cacheNote}</p>}
        {proposals && (
          <>
            <label>
              Highlight Chain
              <select
                value={chainId}
                onChange={(e) => {
                  setChainId(e.target.value);
                  setChosenAccession('');
                  setSelected(null);
                  highlight.current([]);
                }}
              >
                {chains.map((c) => (
                  <option key={c.id} value={c.id}>
                    Chain {c.id || '(Unnamed)'}
                  </option>
                ))}
              </select>
            </label>
            {!!chain?.accessions.length && (
              <label>
                Mapping Reference
                <select
                  value={accession}
                  onChange={(e) => {
                    setChosenAccession(e.target.value);
                    setSelected(null);
                    highlight.current([]);
                  }}
                >
                  {chain.accessions.map((id) => (
                    <option key={id}>{id}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Residue Numbering In The Passage
              <select
                value={numbering}
                onChange={(e) => {
                  setNumbering(e.target.value as 'reference' | 'author');
                  setSelected(null);
                  highlight.current([]);
                }}
              >
                <option value="reference">UniProt Reference Positions</option>
                <option value="author">PDB Author Residue Numbers</option>
              </select>
            </label>
            <p className={styles.caption}>
              Check that the paper uses this numbering system and describes this
              protein and variant. A mapped position does not confirm the
              biological claim.
            </p>
            {referenceStatus && <p role="status">{referenceStatus}</p>}
            {referenceStatus.startsWith('Reference Loading Failed') && (
              <button onClick={() => setReferenceRetry((n) => n + 1)}>
                Retry Mapping Reference
              </button>
            )}
            {!proposals.length && (
              <p>
                No explicit sites were extracted. The model may have missed
                sites; this is not evidence that the passage contains none.
              </p>
            )}
            {results?.map(({ proposal, mapping }, i) => (
              <div
                key={i}
                className={styles.insightResult}
                data-active={active && selected === i}
              >
                <strong>
                  {proposal.protein} · {proposal.site}
                </strong>
                <blockquote>{proposal.evidence}</blockquote>
                <p>{mapping.reason}</p>
                {!!mapping.missing && (
                  <p>{mapping.missing} Positions Missing From This Model</p>
                )}
                <div className={styles.actions}>
                  <button
                    disabled={!mapping.residues.length}
                    aria-pressed={active && selected === i}
                    onClick={() => {
                      const next = active && selected === i ? null : i;
                      setSelected(next);
                      onHighlight(next === null ? [] : mapping.residues);
                    }}
                  >
                    {active && selected === i
                      ? 'Clear Highlight'
                      : `Highlight ${mapping.residues.length || ''} Residues`.replace(
                          '  ',
                          ' '
                        )}
                  </button>
                  {block && onInvestigate && (
                    <button
                      disabled={!mapping.residues.length}
                      onClick={() =>
                        onInvestigate({
                          residues: mapping.residues,
                          evidence: proposal.evidence,
                          block,
                          origin: 'ai',
                        })
                      }
                    >
                      Inspect This Site
                    </button>
                  )}
                  {block && (
                    <button onClick={() => onPassage(block)}>
                      Read Supporting Passage
                    </button>
                  )}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  );
}
