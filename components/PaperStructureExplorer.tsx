import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/router';
import {
  displayPaperAuthor,
  paperIdentifier,
  PAPER_INPUT_MAX_LENGTH,
  paperUrl,
  pdbIdentifier,
  type PaperStructures,
} from '../lib/paper-structures';
import PaperReadingRoom from './PaperReadingRoom';
import styles from '../styles/PaperStructures.module.css';
import { readLocalArticlePdf } from '../lib/paper-pdf-client';
import { validateArticlePdf } from '../lib/paper-pdf';
import { paperModelPreparation } from '../lib/paper-model-preparation';

export default function PaperStructureExplorer() {
  const router = useRouter();
  const preparation = useSyncExternalStore(
    paperModelPreparation.subscribe,
    paperModelPreparation.snapshot,
    paperModelPreparation.serverSnapshot
  );
  const [query, setQuery] = useState(''),
    [data, setData] = useState<PaperStructures | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [copied, setCopied] = useState('');
  const [initial, setInitial] = useState<
    { pdb: string; passage: string } | undefined
  >();
  const operation = useRef(0),
    abort = useRef<AbortController | null>(null),
    initialized = useRef(false),
    reader = useRef<HTMLDivElement>(null);
  const [inputMode, setInputMode] = useState<'link' | 'pdf'>('link');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfProgress, setPdfProgress] = useState('');
  const localPdfUrl = useRef('');
  const [revision, setRevision] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState('');
  const loadedIdentifier = useRef('');
  const activeView = useRef<{ pdb: string; passage: string } | undefined>(
    undefined
  );
  const readingId = (value: PaperStructures, fallback: string) =>
    value.paper.pmcid || value.paper.pmid || value.paper.doi || fallback;
  useEffect(
    () => () => {
      initialized.current = false;
      ++operation.current;
      abort.current?.abort();
      paperModelPreparation.stop(true);
      if (localPdfUrl.current) URL.revokeObjectURL(localPdfUrl.current);
    },
    []
  );
  function address(paper: string, pdb = '', passage = '') {
    void router.replace(
      {
        pathname: '/tools/paper-structures',
        query: {
          paper,
          ...(pdb ? { pdb } : {}),
          ...(passage ? { passage } : {}),
        },
      },
      undefined,
      { shallow: true, scroll: false }
    );
  }
  function cancel() {
    ++operation.current;
    abort.current?.abort();
    setBusy(false);
    setRefreshing(false);
    setRefreshStatus('');
    setPdfProgress('');
    paperModelPreparation.stop();
  }
  function replacePdfUrl(url = '') {
    const previous = localPdfUrl.current;
    localPdfUrl.current = url;
    if (previous && previous !== url) URL.revokeObjectURL(previous);
  }
  async function openPdf() {
    if (!pdfFile) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const generation = ++operation.current;
    setBusy(true);
    setRefreshing(false);
    setError('');
    setCopied('');
    setRefreshStatus('');
    setPdfProgress('Opening The PDF…');
    try {
      const result = await readLocalArticlePdf(pdfFile, {
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(120000),
        ]),
        onProgress: (message) => {
          if (generation === operation.current) setPdfProgress(message);
        },
      });
      if (generation !== operation.current || controller.signal.aborted) {
        URL.revokeObjectURL(result.localPdf!.url);
        return;
      }
      replacePdfUrl(result.localPdf!.url);
      loadedIdentifier.current = '';
      activeView.current = undefined;
      setData(result);
      setInitial(undefined);
      setRevision((n) => n + 1);
      // Local filenames, passages, and blob URLs must never enter shared links.
      void router.replace('/tools/paper-structures', undefined, {
        shallow: true,
        scroll: false,
      });
    } catch (e) {
      if (generation === operation.current && !controller.signal.aborted)
        setError(
          e?.name === 'TimeoutError'
            ? 'This PDF took too long to read. Try exporting fewer pages.'
            : e.message || 'This PDF could not be read. Try another copy.'
        );
    } finally {
      if (generation === operation.current) {
        setBusy(false);
        setPdfProgress('');
      }
    }
  }
  async function find(
    value: string,
    view?: { pdb: string; passage: string },
    refresh = false
  ) {
    let id: string;
    try {
      id = paperIdentifier(value).value;
    } catch (e) {
      cancel();
      setError(e.message);
      return;
    }
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const generation = ++operation.current;
    setQuery(id);
    setPdfProgress('');
    setBusy(true);
    setRefreshing(refresh);
    setRefreshStatus('');
    setError('');
    setCopied('');
    paperModelPreparation.prepare();
    try {
      const response = await fetch(
        `/api/paper-structures?kind=paper&id=${encodeURIComponent(id)}${refresh ? '&refresh=1' : ''}`,
        {
          ...(refresh ? { cache: 'no-store' as const } : {}),
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(55000),
          ]),
        }
      );
      const result: PaperStructures & { error?: string } =
        await response.json();
      if (!response.ok)
        throw new Error(result.error || 'The publication could not be loaded.');
      if (
        !result.paper?.title ||
        !Array.isArray(result.structures) ||
        !result.checks
      )
        throw new Error(
          'The publication response was incomplete. Please retry.'
        );
      if (generation !== operation.current || controller.signal.aborted) return;
      setBusy(false);
      setRefreshing(false);
      if (
        refresh &&
        data?.reading?.status === 'full_text' &&
        result.reading?.status !== 'full_text'
      ) {
        setRefreshStatus(
          'The archive did not return the full text this time. Your current paper and structure are still open. Try refreshing again shortly.'
        );
        return;
      }
      let nextView = refresh ? activeView.current : view;
      if (refresh && nextView) {
        const pdb = nextView.pdb;
        const oldBlock = data?.reading?.blocks.find(
          (b) => b.id === nextView?.passage
        );
        const matchingBlock = result.reading?.blocks.find(
          (b) =>
            b.text === oldBlock?.text && b.mentions.some((m) => m.id === pdb)
        );
        nextView = result.structures.some((s) => s.id === pdb)
          ? { pdb, passage: matchingBlock?.id || '' }
          : undefined;
      }
      replacePdfUrl();
      loadedIdentifier.current = readingId(result, id);
      activeView.current = nextView;
      setData(result);
      setInitial(nextView);
      setRevision((n) => n + 1);
      address(loadedIdentifier.current, nextView?.pdb, nextView?.passage);
      if (refresh)
        setRefreshStatus(
          result.reading?.status === 'full_text'
            ? 'Paper Refreshed.'
            : result.checks.mentions === 'unavailable'
              ? 'Paper Refreshed. Full text could not be retrieved. Try refreshing again shortly.'
              : 'Paper Refreshed. Full text is not currently available from the archive.'
        );
    } catch (e) {
      if (generation === operation.current && !controller.signal.aborted) {
        setBusy(false);
        setRefreshing(false);
        setError(e.message || 'The publication could not be loaded.');
        if (!data) paperModelPreparation.stop();
      }
    }
  }
  useEffect(() => {
    if (!data) return;
    reader.current?.scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }, [data]);
  useEffect(() => {
    if (!router.isReady || initialized.current) return;
    initialized.current = true;
    const paper =
      typeof router.query.paper === 'string' ? router.query.paper : '';
    if (paper) {
      const raw =
        typeof router.query.pdb === 'string'
          ? router.query.pdb.split(',')[0]
          : '';
      const pdb = raw ? pdbIdentifier(raw) : '';
      if (raw && !pdb) {
        setQuery(paper);
        setError(
          'This shared link has an invalid structure identifier. Search the paper to open a new reading view.'
        );
        return;
      }
      const passage =
        typeof router.query.passage === 'string' &&
        /^(?:passage-\d+|abstract)$/.test(router.query.passage)
          ? router.query.passage
          : '';
      void find(paper, pdb ? { pdb, passage } : undefined);
    }
    // Initial shared links are read once; subsequent choices belong to the reader.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);
  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied('Reading Link Copied');
    } catch {
      setCopied(
        'Copy the address from your browser to share this passage and structure.'
      );
    }
  }
  const input = (
    <form
      className={styles.search}
      onSubmit={(e) => {
        e.preventDefault();
        if (inputMode === 'pdf') void openPdf();
        else void find(query);
      }}
    >
      <div>
        <p className={styles.eyebrow}>Start With A Publication</p>
        <h2>Read It. See It In 3D.</h2>
        <p>
          Keep the paper in view. Click a highlighted structure reference to
          bring its coordinates and the authors’ passage alongside your reading.
        </p>
      </div>
      <div className={styles.searchFields}>
        <div
          className={styles.inputModes}
          role="group"
          aria-label="Publication Source"
        >
          <button
            type="button"
            aria-pressed={inputMode === 'link'}
            onClick={() => {
              cancel();
              setError('');
              setInputMode('link');
            }}
          >
            Paper Link
          </button>
          <button
            type="button"
            aria-pressed={inputMode === 'pdf'}
            onClick={() => {
              cancel();
              setError('');
              setInputMode('pdf');
            }}
          >
            Upload PDF
          </button>
        </div>
        {inputMode === 'link' ? (
          <>
            <label htmlFor="paper-id">Paper Link Or Identifier</label>
            <input
              id="paper-id"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Paste A Paper Link, DOI, PMID, Or PMCID"
              autoComplete="off"
              spellCheck={false}
              maxLength={PAPER_INPUT_MAX_LENGTH}
              aria-describedby="paper-id-help"
            />
            <p id="paper-id-help">
              Nature, PMC, Europe PMC, and supported publisher or preprint
              links. Full text is shown when publicly available. Subscription
              articles may show only their abstract.
            </p>
            <div className={styles.actions}>
              <button className={styles.primary} type="submit">
                Read Publication <span aria-hidden="true">↗</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <label htmlFor="paper-pdf">Article PDF</label>
            <input
              id="paper-pdf"
              type="file"
              accept=".pdf,application/pdf"
              aria-describedby="paper-pdf-help"
              onChange={(event) => {
                cancel();
                setError('');
                setPdfFile(null);
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                try {
                  validateArticlePdf(file);
                  setPdfFile(file);
                } catch (e) {
                  setError(e.message);
                  event.currentTarget.value = '';
                }
              }}
            />
            <p id="paper-pdf-help">
              Up to 25 MB and 100 pages. Choose a PDF with selectable text. Your
              file stays on this device. Opening 3D structures requires an
              internet connection.
            </p>
            {pdfFile && (
              <p className={styles.pdfFilename}>Selected: {pdfFile.name}</p>
            )}
            <div className={styles.actions}>
              <button
                className={styles.primary}
                type="submit"
                disabled={!pdfFile || busy}
              >
                Read PDF <span aria-hidden="true">↗</span>
              </button>
            </div>
          </>
        )}
        {busy && (
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
  return (
    <section
      className={styles.explorer}
      aria-label="Interactive Publication Viewer"
    >
      {data ? (
        <details className={styles.searchAnother}>
          <summary>Open Another Publication</summary>
          {input}
        </details>
      ) : (
        input
      )}
      {busy && (
        <p className={styles.status} role="status">
          <span className={styles.loadingDial} aria-hidden="true" />
          <span>
            {pdfProgress ||
              (refreshing
                ? 'Refreshing The Publication And Its Structure References…'
                : 'Opening The Publication And Its Structure References…')}
          </span>
        </p>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
          {data ? ' Your current paper is still open.' : ''}
        </p>
      )}
      {!['idle', 'claimed'].includes(preparation.phase) && (
        <div
          className={styles.modelPreparation}
          role="status"
          aria-label="Local Model Preparation"
        >
          {['detecting', 'loading'].includes(preparation.phase) && (
            <span className={styles.loadingDial} aria-hidden="true" />
          )}
          <div>
            <strong>
              {preparation.phase === 'error'
                ? 'Insights Preparation Stopped'
                : preparation.runtime
                  ? `${preparation.runtime === 'webllm-gpu' ? 'GPU' : 'CPU'} ${preparation.phase === 'ready' ? 'Ready' : 'Loading'}`
                  : 'Detecting Processor'}
            </strong>
            <p>{preparation.status}</p>
          </div>
          <button type="button" onClick={() => paperModelPreparation.stop()}>
            {preparation.phase === 'ready'
              ? 'Unload Model'
              : preparation.phase === 'error'
                ? 'Dismiss'
                : 'Stop Preparing'}
          </button>
        </div>
      )}
      {data && (
        <div ref={reader} className={styles.publication}>
          <header className={styles.paper} aria-label="Paper Details">
            <p className={styles.eyebrow}>
              {data.paper.journal || 'Publication'}{' '}
              {data.paper.year && `· ${data.paper.year}`}
            </p>
            <h2>{data.paper.title}</h2>
            <p>
              {data.paper.authors.map(displayPaperAuthor).join(', ') ||
                'Authors Not Listed'}
            </p>
            <div className={styles.actions}>
              <a
                href={data.localPdf?.url || paperUrl(data.paper)}
                target="_blank"
                rel="noreferrer"
              >
                {data.localPdf ? 'Open Original PDF' : 'Original Publication'} ↗
              </a>
              {!data.localPdf && (
                <>
                  <button onClick={share}>Copy Reading Link</button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void find(
                        readingId(data, loadedIdentifier.current),
                        undefined,
                        true
                      )
                    }
                  >
                    {refreshing ? 'Refreshing Paper…' : 'Refresh Paper'}
                  </button>
                  {refreshing && (
                    <button onClick={cancel}>Cancel Refresh</button>
                  )}
                </>
              )}
            </div>
            {copied && <p role="status">{copied}</p>}
            {refreshStatus && <p role="status">{refreshStatus}</p>}
          </header>
          {(!!data.warnings.length || !!data.unresolved.length) && (
            <details className={styles.notice}>
              <summary>
                Some Structure References Could Not Be Retrieved
              </summary>
              {data.warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
              {!!data.unresolved.length && (
                <p>
                  Archive details unavailable: {data.unresolved.join(', ')}.
                  These references remain plain text.
                </p>
              )}
            </details>
          )}
          <PaperReadingRoom
            key={revision}
            data={data}
            initial={initial}
            onView={(pdb, passage) => {
              activeView.current = pdb ? { pdb, passage } : undefined;
              if (!data.localPdf)
                address(
                  readingId(data, loadedIdentifier.current),
                  pdb,
                  passage
                );
            }}
          />
        </div>
      )}
    </section>
  );
}
