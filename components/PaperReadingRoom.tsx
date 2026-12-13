import PaperStructureReference from './PaperStructureReference';
import PaperStructureChanges, {
  type InvestigationSite,
} from './PaperStructureChanges';
import PaperFigure from './PaperFigure';
import PaperProteinSearch from './PaperProteinSearch';
import { proteinNameSpans } from '../lib/paper-protein-search';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  parsePaperStructure,
  type PaperProteinInput,
} from '../lib/paper-annotations';
import type { Residue } from '../lib/protein-annotations';
import PaperReferenceAnnotations from './PaperReferenceAnnotations';
import PaperLocalInsights, { type InsightActivity } from './PaperLocalInsights';
import type { PaperStructure, PaperStructures } from '../lib/paper-structures';
import type { PaperBlock, PaperMention } from '../lib/paper-reader-types';
import styles from '../styles/PaperStructures.module.css';
const Molecule = dynamic(() => import('./PaperMoleculeViewer'), {
  ssr: false,
  loading: () => <p role="status">Opening The 3D View…</p>,
});
type Span = Pick<PaperMention, 'start' | 'end'>;
type Selection = {
  id: string;
  blockId: string | null;
  start: number | null;
  end: number | null;
  proteinName?: string;
};
type NameLookup = {
  query: string;
  block: PaperBlock | null;
  span: Span | null;
};

export default function PaperReadingRoom({
  data,
  initial,
  onView,
}: {
  data: PaperStructures;
  initial?: { pdb: string; passage: string };
  onView: (id: string, passage: string) => void;
}) {
  const reading = data.reading;
  const [lookup, setLookup] = useState<NameLookup | null>(null);
  const [related, setRelated] = useState<PaperStructure | null>(null);
  const blocks = useMemo(() => reading?.blocks || [], [reading]);
  const [selected, setSelected] = useState<Selection | null>(null),
    [loaded, setLoaded] = useState<{
      id: string;
      input: PaperProteinInput;
    } | null>(null);
  const [highlighted, setHighlighted] = useState<Residue[]>([]);
  const [highlightOwner, setHighlightOwner] = useState<
    'ai' | 'reference' | null
  >(null);
  const tabsId = useId();
  const [detailsTab, setDetailsTab] = useState<'annotations' | 'investigate'>(
    'annotations'
  );
  const [sitesOpen, setSitesOpen] = useState(true);
  const [comparisonView, setComparisonView] = useState<{
    key: string;
    ready: boolean;
  } | null>(null);
  const investigationPanel = useRef<HTMLDivElement>(null);
  const [viewerHost, setViewerHost] = useState<HTMLDivElement | null>(null);
  const pendingInspection = useRef<Selection | null>(null);
  const [insightsActivity, setInsightsActivity] = useState<{
    key: string;
    state: InsightActivity;
  } | null>(null);
  const [selectedText, setSelectedText] = useState<{
    block: PaperBlock;
    excerpt: string;
    version: number;
  } | null>(null);
  const [textToAnalyze, setTextToAnalyze] = useState<typeof selectedText>(null);
  const [investigation, setInvestigation] = useState<{
    source: string;
    version: number;
    site: InvestigationSite;
  } | null>(null);
  const insightsKey = `${selected?.id || ''}:${selected?.blockId || ''}:${selected?.start ?? ''}:${textToAnalyze?.version || 0}`;
  const activity =
    insightsActivity?.key === insightsKey ? insightsActivity.state : 'idle';
  const activityText = {
    idle: 'Not Running',
    loading: 'Loading',
    analyzing: 'Analyzing',
    ready: 'Ready',
    cached: 'Cached',
    error: 'Needs Review',
  }[activity];
  const selectTab = (tab: 'annotations' | 'investigate') => {
    setDetailsTab(tab);
    setHighlighted([]);
    setHighlightOwner(null);
    requestAnimationFrame(() =>
      panel.current?.scrollTo({ top: 0, behavior: 'instant' })
    );
  };
  const panel = useRef<HTMLElement>(null);
  const scrollFrame = useRef<number | null>(null);
  const [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [textSize, setTextSize] = useState('Comfortable');
  const request = useRef(0),
    abort = useRef<AbortController | null>(null),
    cache = useRef(new Map<string, PaperProteinInput>()),
    initialized = useRef(false),
    quote = useRef<HTMLQuoteElement>(null);
  const references = useMemo(
    () =>
      blocks.flatMap((b) => b.mentions.map((m) => ({ block: b, mention: m }))),
    [blocks]
  );
  const selectedBlock = blocks.find((b) => b.id === selected?.blockId);
  const selectedMention: Span | undefined =
    selected?.start !== null &&
    selected?.start !== undefined &&
    selected.end !== null
      ? { start: selected.start, end: selected.end }
      : undefined;
  useEffect(() => {
    const box = quote.current;
    const mark = box?.querySelector('mark');
    if (box)
      box.scrollTop = mark
        ? Math.max(0, mark.offsetTop - box.clientHeight / 2)
        : 0;
  }, [selected, loaded]);
  useEffect(() => {
    const pending = pendingInspection.current;
    if (
      !pending ||
      loaded?.id !== pending.id ||
      selected?.id !== pending.id ||
      selected?.blockId !== pending.blockId ||
      selected?.start !== pending.start ||
      detailsTab !== 'investigate'
    )
      return;
    pendingInspection.current = null;
    investigationPanel.current?.focus({ preventScroll: true });
    panel.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [loaded, selected, detailsTab]);
  const current = references.findIndex(
    (r) =>
      r.block.id === selected?.blockId && r.mention.start === selected?.start
  );
  const [pdfRecords, setPdfRecords] = useState<Record<string, PaperStructure>>({});
  const structure =
    related?.id === selected?.id
      ? related
      : pdfRecords[selected?.id || ''] ||
        data.structures.find((s) => s.id === selected?.id);
  function capturePassageSelection() {
    const selection = window.getSelection();
    const text = selection?.toString().trim() || '';
    const element = (node: Node | null | undefined) =>
      node instanceof Element ? node : node?.parentElement;
    const start = element(selection?.anchorNode)?.closest('[data-passage]');
    const end = element(selection?.focusNode)?.closest('[data-passage]');
    const block = blocks.find(
      (b) => b.id === start?.getAttribute('data-passage')
    );
    if (
      !text ||
      text.length > 3000 ||
      start !== end ||
      !block?.text.includes(text)
    ) {
      setSelectedText(null);
      return;
    }
    setSelectedText((old) => ({
      block,
      excerpt: text,
      version: (old?.version || 0) + 1,
    }));
  }
  const nameSpans = useMemo(
    () => new Map(blocks.map((block) => [block.id, proteinNameSpans(block)])),
    [blocks]
  );
  useEffect(
    () => () => {
      ++request.current;
      abort.current?.abort();
      if (scrollFrame.current !== null)
        cancelAnimationFrame(scrollFrame.current);
      initialized.current = false;
    },
    []
  );
  async function choose(
    id: string,
    block: PaperBlock | null = null,
    mention: Span | null = null,
    discovered?: { structure: PaperStructure; query: string }
  ) {
    if (
      !data.structures.some((s) => s.id === id) &&
      discovered?.structure.id !== id
    )
      return;
    if (
      (discovered?.structure || null) !== related ||
      highlightOwner === 'ai'
    ) {
      setHighlighted([]);
      setHighlightOwner(null);
    }
    setSelectedText(null);
    setTextToAnalyze(null);
    setRelated(discovered?.structure || null);
    pendingInspection.current = null;
    const generation = ++request.current;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setSelected({
      id,
      blockId: block?.id || null,
      start: mention?.start ?? null,
      end: mention?.end ?? null,
      proteinName: discovered?.query,
    });
    setError('');
    // Name search results are not asserted to be explicit article references.
    onView(discovered ? '' : id, discovered ? '' : block?.id || '');
    if (scrollFrame.current !== null) cancelAnimationFrame(scrollFrame.current);
    scrollFrame.current = null;
    if (block) jump(block, mention || undefined);
    // Another passage can refer to the same structure. Keep its camera and feature selection.
    if (loaded?.id === id) {
      setBusy('');
      return;
    }
    setBusy(`Loading ${id}…`);
    // A different record's model must never appear under the newly selected passage.
    setLoaded(null);
    setHighlighted([]);
    try {
      let input = cache.current.get(id);
      if (!input) {
        const response = await fetch(
          `/api/paper-structures?kind=structure&id=${encodeURIComponent(id)}${data.localPdf ? '&metadata=1' : ''}`,
          {
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(35000),
            ]),
          }
        );
        const value = await response.json();
        if (!response.ok)
          throw new Error(value.error || 'The structure could not be loaded.');
        if (value.id !== id || typeof value.text !== 'string')
          throw new Error('The archive returned a different structure.');
        input = parsePaperStructure(value.text, `${id}.cif`);
        if (controller.signal.aborted || generation !== request.current) return;
        if (
          data.localPdf &&
          value.record?.id === id &&
          Array.isArray(value.record.proteins)
        )
          setPdfRecords((previous) => ({ ...previous, [id]: value.record }));
        if (cache.current.size >= 4)
          cache.current.delete(cache.current.keys().next().value!);
        cache.current.set(id, input);
      }
      if (generation !== request.current || controller.signal.aborted) return;
      setLoaded({ id, input });
      setBusy('');
    } catch (e) {
      if (generation === request.current && !controller.signal.aborted) {
        setBusy('');
        setError(
          e instanceof Error ? e.message : 'The structure could not be loaded.'
        );
      }
    }
  }
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    if (initial?.pdb) {
      const block = initial.passage
        ? blocks.find(
            (b) =>
              b.id === initial.passage &&
              b.mentions.some((m) => m.id === initial.pdb)
          )
        : references.find((r) => r.mention.id === initial.pdb)?.block;
      if (initial.passage && !block) {
        setError(
          'This passage is no longer available. Choose a highlighted reference in the paper.'
        );
        return;
      }
      if (!data.structures.some((s) => s.id === initial.pdb)) {
        setError(
          'The shared structure was not found in this paper. Choose a highlighted reference.'
        );
        return;
      }
      void choose(
        initial.pdb,
        block || null,
        block?.mentions.find((m) => m.id === initial.pdb) || null
      );
    }
    // A new paper remounts this reading room; later selections are owned here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const close = () => {
    pendingInspection.current = null;
    ++request.current;
    abort.current?.abort();
    if (scrollFrame.current !== null) cancelAnimationFrame(scrollFrame.current);
    scrollFrame.current = null;
    setSelected(null);
    setRelated(null);
    setLoaded(null);
    setHighlighted([]);
    setBusy('');
    setError('');
    onView('', '');
  };
  function jump(block: PaperBlock, mention?: Span, focus = false) {
    if (scrollFrame.current !== null) cancelAnimationFrame(scrollFrame.current);
    // Wait for the selected passage and mobile companion to enter the layout.
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = null;
      const passage = document.getElementById(block.id);
      const target =
        (mention &&
          passage?.querySelector<HTMLButtonElement>(
            `button[data-mention-start="${mention.start}"]`
          )) ||
        passage;
      if (!target) return;
      const mobile = matchMedia('(max-width: 800px)').matches;
      const rect = target.getBoundingClientRect();
      const top = mobile ? 24 : 112;
      const bottom =
        mobile && panel.current
          ? Math.min(
              window.innerHeight - 24,
              panel.current.getBoundingClientRect().top - 24
            )
          : window.innerHeight - 24;
      // Center the exact mention in the readable area above the mobile panel.
      const destination = top + Math.max(0, (bottom - top - rect.height) / 2);
      window.scrollTo({
        top: Math.max(0, window.scrollY + rect.top - destination),
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      });
      if (focus && target instanceof HTMLButtonElement)
        target.focus({ preventScroll: true });
    });
  }
  function navigate(index: number) {
    const r = references[index];
    if (r) {
      void choose(r.mention.id, r.block, r.mention);
    }
  }
  function paragraph(block: PaperBlock) {
    const output = [];
    let cursor = 0;
    const mentions = [
      ...block.mentions.map((m) => ({ ...m, name: null as string | null })),
      ...(nameSpans.get(block.id) || []).map((m) => ({ ...m, id: '' })),
    ].sort((a, b) => a.start - b.start);
    for (const mention of mentions) {
      output.push(block.text.slice(cursor, mention.start));
      output.push(
        mention.name ? (
          <button
            key={mention.start}
            data-mention-start={mention.start}
            className={`${styles.reference} ${styles.proteinName}`}
            aria-label={`Find Structures For ${mention.name}`}
            aria-pressed={
              selected?.blockId === block.id &&
              selected?.start === mention.start
            }
            title={`Search PDB Structures For ${mention.name}`}
            onClick={() =>
              setLookup({ query: mention.name!, block, span: mention })
            }
          >
            {block.text.slice(mention.start, mention.end)}
            <sup aria-hidden="true">⌕</sup>
          </button>
        ) : (
          <PaperStructureReference
            key={mention.start}
            block={block}
            mention={mention}
            structure={data.structures.find((entry) => entry.id === mention.id)}
            selected={
              selected?.blockId === block.id &&
              selected?.start === mention.start
            }
            onView={() => void choose(mention.id, block, mention)}
            onInspect={() => {
              selectTab('investigate');
              setSitesOpen(true);
              void choose(mention.id, block, mention);
              pendingInspection.current = {
                id: mention.id,
                blockId: block.id,
                start: mention.start,
                end: mention.end,
              };
            }}
          />
        )
      );
      cursor = mention.end;
    }
    output.push(block.text.slice(cursor));
    return output;
  }
  const headings = blocks.filter((b) => b.kind === 'heading');
  return (
    <div
      className={`${styles.readingRoom} ${selected ? styles.hasSelection : ''}`}
    >
      {lookup && (
        <PaperProteinSearch
          initialQuery={lookup.query}
          passage={lookup.block?.text}
          cited={data.structures}
          onClose={() => setLookup(null)}
          onChoose={(match, query) => {
            const context = lookup;
            setLookup(null);
            void choose(match.structure.id, context.block, context.span, {
              structure: match.structure,
              query,
            });
          }}
        />
      )}
      <div className={styles.readerToolbar}>
        <div className={styles.readerSummary}>
          <strong>
            {data.localPdf ? 'PDF Reading View' : reading?.status === 'full_text'
              ? 'Publication Reading View'
              : reading?.status === 'abstract'
                ? 'Abstract Reading View'
                : 'Publication Preview'}
          </strong>
          <p>
            {references.length} Clickable Structure References · Select Blue
            References To Open A Model
          </p>
        </div>
        <div className={styles.readerActions}>
          <button
            onClick={() => setLookup({ query: '', block: null, span: null })}
          >
            Find A Protein
          </button>
          <label>
            Reading Size
            <select
              value={textSize}
              onChange={(e) => setTextSize(e.target.value)}
            >
              <option>Comfortable</option>
              <option>Large</option>
            </select>
          </label>
          {!!headings.length && (
            <label>
              Jump To Section
              <select
                aria-label="Jump To Section"
                defaultValue=""
                onChange={(e) => {
                  const block = blocks.find((b) => b.id === e.target.value);
                  if (block) jump(block);
                }}
              >
                <option value="" disabled>
                  Choose A Section
                </option>
                {headings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.text}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <p className={styles.proteinNameHint}>
        Purple name shortcuts search for related structures. Use Find A Protein
        for any name or accession.
      </p>
      {reading?.status !== 'full_text' && (
        <div className={styles.notice}>
          <strong>
            {data.checks.mentions === 'unavailable'
              ? 'Full Text Could Not Be Loaded'
              : 'Full Text Is Not Available Here'}
          </strong>
          <p>
            {reading?.status === 'abstract'
              ? 'The available abstract is shown below.'
              : 'This provider did not return readable article text.'}{' '}
            {data.checks.mentions === 'unavailable' &&
              'Use Refresh Paper to try again. '}
            Open the original publication for the complete paper. You can still
            view any verified structures in the side panel.
          </p>
          <a
            href={
              reading?.sourceUrl ||
              (data.paper.doi && `https://doi.org/${data.paper.doi}`) ||
              `https://pubmed.ncbi.nlm.nih.gov/${data.paper.pmid}/`
            }
            target="_blank"
            rel="noreferrer"
          >
            Open Original Publication ↗
          </a>
        </div>
      )}
      {data.truncated && (
        <p className={styles.notice}>
          This paper has more structure references than the reader can open at
          once. Only the first 60 {data.localPdf ? 'PDF references' : 'verified records'} are available here. Consult
          the original publication for the remaining references.
        </p>
      )}
      {reading?.truncated && (
        <p className={styles.notice}>
          This article exceeds the reading limit. Some passages are omitted;
          consult the original publication for the complete text.
        </p>
      )}
      {reading?.notes?.map((note) => (
        <p key={note} className={styles.notice}>
          {note}
        </p>
      ))}
      {error && !selected && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.readingColumns}>
        <article
          className={styles.articleBody}
          aria-label="Publication Text"
          data-size={textSize}
          onPointerUp={(event) => {
            if (
              !(event.target as HTMLElement).closest(
                'button,a,input,select,textarea'
              )
            )
              capturePassageSelection();
          }}
          onKeyUp={(event) => {
            if (event.key === 'Shift') capturePassageSelection();
          }}
        >
          {!blocks.length && (
            <p>
              No publication text was returned. Use the original publication
              link above.
            </p>
          )}
          {blocks.map((block) => (
            <div
              key={block.id}
              id={block.id}
              data-passage={block.id}
              data-kind={block.kind}
              className={`${styles.passage} ${selected?.blockId === block.id ? styles.activePassage : ''}`}
            >
              {block.kind === 'heading' ? (
                <h3>{block.text}</h3>
              ) : block.figure ? (
                <PaperFigure block={block} caption={paragraph(block)} />
              ) : (
                <>
                  {block.section === 'Abstract' && block.id === 'abstract' && (
                    <h3>Abstract</h3>
                  )}
                  <p>{paragraph(block)}</p>
                  {block.kind === 'caption' && (
                    <a
                      className={styles.captionSource}
                      href={block.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View Figure In Original Publication ↗
                    </a>
                  )}
                </>
              )}
              {selectedText?.block.id === block.id && (
                <div
                  className={styles.selectedPassageActions}
                  role="region"
                  aria-label="Selected Passage"
                >
                  <span>{selectedText.excerpt.length} Characters Selected</span>
                  <button
                    disabled={!loaded || loaded.id !== selected?.id}
                    onClick={() => {
                      setTextToAnalyze({
                        ...selectedText,
                        version: Date.now(),
                      });
                      setSitesOpen(true);
                      selectTab('investigate');
                      panel.current?.scrollTo({ top: 0, behavior: 'instant' });
                      panel.current?.scrollIntoView({ block: 'nearest' });
                    }}
                  >
                    Analyze Highlighted Passage
                  </button>
                  {(!loaded || loaded.id !== selected?.id) && (
                    <span>
                      Open a structure reference first, then highlight a passage
                      to investigate it.
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
          <footer className={styles.readingCredit}>
            <p>
              {data.localPdf ? 'Text From Your PDF · Layout Simplified For Reading' : 'Text And Figures From The Publication · Layout Simplified For Reading'}
            </p>
            <p>
              {data.localPdf
                ? 'Blue references are explicit PDB identifiers found in your PDF. Archive records are checked when opened. Figures and equations remain available in the original PDF.'
                : 'Equations, supplementary files, and bibliography are available in the original publication. Blue references link verified PDB records; descriptions below the model quote the selected passage.'}
            </p>
            {reading?.license && (
              <details>
                <summary>Publication License</summary>
                <p>{reading.license.text}</p>
                {reading.license.url && (
                  <a
                    href={reading.license.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    License Terms ↗
                  </a>
                )}
              </details>
            )}
          </footer>
        </article>
        <aside
          ref={panel}
          className={`${styles.structurePanel} ${selected ? styles.panelOpen : ''}`}
          aria-label="Structure Reading Companion"
        >
          <div className={styles.panelHeader}>
            <div>
              <span className={styles.eyebrow}>Alongside The Paper</span>
              <h3>
                {structure ? `PDB ${structure.id}` : 'A Visual Companion'}
              </h3>
            </div>
            {selected && (
              <div className={styles.panelActions}>
                {selectedBlock && (
                  <button
                    onClick={() => jump(selectedBlock, selectedMention, true)}
                  >
                    Find In Paper
                  </button>
                )}
                <button onClick={close} aria-label="Close Structure View">
                  Close
                </button>
              </div>
            )}
          </div>
          {!selected ? (
            <>
              <p>
                Click a highlighted structure reference in the article. Its 3D
                model and the authors’ passage will appear here without leaving
                the paper.
              </p>
              <div className={styles.emptyMolecule} aria-hidden="true">
                <svg viewBox="0 0 400 210" focusable="false">
                  <path
                    d="M45 24h77l28 28v124a10 10 0 0 1-10 10H45a10 10 0 0 1-10-10V34a10 10 0 0 1 10-10Z"
                    fill="var(--navy-inset)"
                    stroke="#8ed3ff"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M122 24v28h28M52 53h43M52 69h63M52 84h77M52 141h70M52 155h53M52 169h64"
                    fill="none"
                    stroke="#7eabc9"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <g className={styles.previewHighlight}>
                    <rect
                      x="49"
                      y="98"
                      width="87"
                      height="25"
                      rx="5"
                      fill="#c4afff"
                      fillOpacity="0.15"
                      stroke="#c4afff"
                    />
                    <path
                      d="M59 110.5h48m7 0h11"
                      stroke="#ded3ff"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </g>
                  <g className={styles.previewScan}>
                    <path
                      d="M43 0h99"
                      stroke="#8ed3ff"
                      strokeWidth="8"
                      opacity="0.12"
                    />
                    <path d="M43 0h99" stroke="#bcecff" strokeWidth="1.5" />
                  </g>
                  <path
                    d="M150 110.5h25c22 0 22-16 44-16h16"
                    fill="none"
                    stroke="#675b8c"
                    strokeWidth="1.5"
                    strokeDasharray="3 5"
                  />
                  <path
                    className={styles.previewSignal}
                    d="M150 110.5h25c22 0 22-16 44-16h16"
                    fill="none"
                    stroke="#ddccff"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    pathLength="100"
                  />
                  <g className={styles.previewProtein}>
                    <ellipse
                      cx="299"
                      cy="187"
                      rx="59"
                      ry="8"
                      fill="#6cbfff"
                      opacity="0.07"
                    />
                    <image
                      href="/images/projects/rfah-2oug.webp"
                      x="208"
                      y="3"
                      width="185"
                      height="195"
                    />
                    <path
                      d="M246 39h-13v13m121 109v13h-13"
                      fill="none"
                      stroke="#8ed3ff"
                      strokeWidth="1.5"
                      opacity="0.65"
                    />
                  </g>
                </svg>
              </div>
            </>
          ) : (
            <>
              {selected.proteinName && (
                <p className={styles.notice}>
                  Found By Name: {selected.proteinName}.{' '}
                  {data.structures.some((s) => s.id === selected.id)
                    ? 'This record is also referenced elsewhere in the paper.'
                    : 'This is a related archive result, not a verified reference in this paper.'}{' '}
                  The passage does not establish that this is the exact variant
                  or conformation described.
                </p>
              )}
              {busy && (
                <p className={styles.status} role="status">
                  <span className={styles.loadingDial} aria-hidden="true" />
                  <span>{busy}</span>
                </p>
              )}
              {error && (
                <div className={styles.error} role="alert">
                  <p>{error}</p>
                  <button
                    onClick={() =>
                      void choose(
                        selected.id,
                        selectedBlock || null,
                        selectedMention || null,
                        selected.proteinName && structure
                          ? { structure, query: selected.proteinName }
                          : undefined
                      )
                    }
                  >
                    Retry Structure
                  </button>
                </div>
              )}
              <div ref={setViewerHost} data-investigation-viewer />
              {loaded?.id === selected.id &&
                (detailsTab !== 'investigate' ||
                  comparisonView?.key !== insightsKey ||
                  !comparisonView.ready ||
                  highlightOwner === 'ai') && (
                  <Molecule
                    input={loaded.input}
                    id={loaded.id}
                    highlighted={highlighted}
                  />
                )}
              {data.localPdf && loaded?.id === selected.id && structure?.referenceStatus === 'pdf_reference' && (
                <p className={styles.notice}>Coordinates loaded, but archive annotations could not be retrieved. The PDF reference and model remain available.</p>
              )}
              {structure && loaded?.id === selected.id && (
                <div className={styles.companionDetails}>
                  <div
                    role="tablist"
                    aria-label="Structure Details"
                    className={styles.detailsTabs}
                    onKeyDown={(event) => {
                      if (
                        !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(
                          event.key
                        )
                      )
                        return;
                      event.preventDefault();
                      const tabs = ['annotations', 'investigate'] as const;
                      const next =
                        tabs[
                          event.key === 'Home'
                            ? 0
                            : event.key === 'End'
                              ? 1
                              : (tabs.indexOf(detailsTab) + 1) % 2
                        ];
                      selectTab(next);
                      document.getElementById(`${tabsId}-${next}-tab`)?.focus();
                    }}
                  >
                    <button
                      role="tab"
                      id={`${tabsId}-annotations-tab`}
                      aria-label="Annotations"
                      aria-controls={`${tabsId}-annotations-panel`}
                      aria-selected={detailsTab === 'annotations'}
                      tabIndex={detailsTab === 'annotations' ? 0 : -1}
                      onClick={() => selectTab('annotations')}
                    >
                      <span>Annotations</span>
                      <small>UniProt · InterPro</small>
                    </button>
                    <button
                      role="tab"
                      id={`${tabsId}-investigate-tab`}
                      aria-label="Investigate"
                      aria-controls={`${tabsId}-investigate-panel`}
                      aria-selected={detailsTab === 'investigate'}
                      tabIndex={detailsTab === 'investigate' ? 0 : -1}
                      onClick={() => selectTab('investigate')}
                    >
                      <span>Investigate</span>
                      <small>Reported Changes · Structure Comparison</small>
                      <small data-activity={activity}>
                        {['loading', 'analyzing'].includes(activity) && (
                          <span
                            className={styles.loadingDial}
                            aria-hidden="true"
                          />
                        )}
                        {activityText}
                      </small>
                    </button>
                  </div>
                  <p className={styles.backgroundNotice} role="status">
                    {activity === 'loading' || activity === 'analyzing'
                      ? 'Experimental Insights Are Running In The Background.'
                      : activity === 'cached'
                        ? 'Experimental Insights Restored From Cache.'
                        : activity === 'ready'
                          ? 'Experimental Insights Are Ready.'
                          : activity === 'error'
                            ? 'Experimental Insights Need Review. Open Investigate For Details.'
                            : 'Insights use your device and start when a protein with a passage opens.'}
                  </p>
                  <div
                    role="tabpanel"
                    id={`${tabsId}-annotations-panel`}
                    aria-labelledby={`${tabsId}-annotations-tab`}
                    className={styles.detailsPanel}
                    hidden={detailsTab !== 'annotations'}
                    tabIndex={0}
                  >
                    <PaperReferenceAnnotations
                      key={`${loaded.id}:${JSON.stringify(structure.proteins)}`}
                      input={loaded.input}
                      structure={structure}
                      active={
                        detailsTab === 'annotations' &&
                        highlightOwner === 'reference'
                      }
                      onHighlight={(residues) => {
                        if (!residues.length && highlightOwner !== 'reference')
                          return;
                        setHighlightOwner(residues.length ? 'reference' : null);
                        setHighlighted(residues);
                        if (residues.length)
                          panel.current?.scrollTo({
                            top: 0,
                            behavior: matchMedia(
                              '(prefers-reduced-motion: reduce)'
                            ).matches
                              ? 'instant'
                              : 'smooth',
                          });
                      }}
                    />
                  </div>
                  <div
                    role="tabpanel"
                    ref={investigationPanel}
                    id={`${tabsId}-investigate-panel`}
                    aria-labelledby={`${tabsId}-investigate-tab`}
                    className={styles.detailsPanel}
                    hidden={detailsTab !== 'investigate'}
                    tabIndex={0}
                  >
                    <p className={styles.investigationIntro}>
                      Read the change described in the paper, then inspect its
                      structural context against an appropriate reference.
                    </p>
                    <details
                      className={styles.siteSuggestions}
                      open={sitesOpen}
                      onToggle={(event) => {
                        setSitesOpen(event.currentTarget.open);
                        if (
                          !event.currentTarget.open &&
                          highlightOwner === 'ai'
                        ) {
                          setHighlighted([]);
                          setHighlightOwner(null);
                        }
                      }}
                    >
                      <summary>
                        Changes And Sites From This Passage{' '}
                        <span>Experimental AI · {activityText}</span>
                      </summary>
                      <PaperLocalInsights
                        key={`ai:${insightsKey}`}
                        paperId={
                          (data.localPdf && `pdf:${data.localPdf.fingerprint}`) ||
                          data.paper.doi ||
                          data.paper.pmid ||
                          data.paper.pmcid ||
                          reading?.sourceUrl ||
                          data.paper.title
                        }
                        onActivity={(state) =>
                          setInsightsActivity({ key: insightsKey, state })
                        }
                        mentionStart={selectedMention?.start}
                        input={loaded.input}
                        structure={structure}
                        blocks={blocks}
                        initialBlock={textToAnalyze?.block || selectedBlock}
                        initialExcerpt={textToAnalyze?.excerpt}
                        onInvestigate={(site) => {
                          setInvestigation((old) => ({
                            source: insightsKey,
                            version: (old?.version || 0) + 1,
                            site,
                          }));
                          selectTab('investigate');
                          setSitesOpen(false);
                          requestAnimationFrame(() =>
                            panel.current?.scrollTo({
                              top: 0,
                              behavior: 'instant',
                            })
                          );
                        }}
                        active={
                          detailsTab === 'investigate' &&
                          sitesOpen &&
                          highlightOwner === 'ai'
                        }
                        onPassage={(block) => jump(block, undefined, true)}
                        onHighlight={(residues) => {
                          if (!residues.length && highlightOwner !== 'ai')
                            return;
                          setHighlighted(residues);
                          setHighlightOwner(residues.length ? 'ai' : null);
                          if (residues.length)
                            panel.current?.scrollTo({
                              top: 0,
                              behavior: matchMedia(
                                '(prefers-reduced-motion: reduce)'
                              ).matches
                                ? 'instant'
                                : 'smooth',
                            });
                        }}
                      />
                    </details>
                    <div className={styles.comparisonSection}>
                      <PaperStructureChanges
                        key={`${insightsKey}:${investigation?.source === insightsKey ? investigation.version : 0}`}
                        input={loaded.input}
                        structureId={loaded.id}
                        data={data}
                        block={textToAnalyze?.block || selectedBlock}
                        seed={
                          investigation?.source === insightsKey
                            ? investigation.site
                            : undefined
                        }
                        active={detailsTab === 'investigate'}
                        viewerHost={viewerHost}
                        showViewer={
                          detailsTab === 'investigate' &&
                          highlightOwner !== 'ai'
                        }
                        onFocusViewer={() =>
                          panel.current?.scrollTo({
                            top: 0,
                            behavior: 'instant',
                          })
                        }
                        onComparisonReady={(ready) => {
                          setComparisonView({ key: insightsKey, ready });
                          if (ready)
                            requestAnimationFrame(() =>
                              panel.current?.scrollTo({
                                top: 0,
                                behavior: 'instant',
                              })
                            );
                        }}
                        onPassage={(block) => jump(block, undefined, true)}
                      />
                    </div>
                  </div>
                </div>
              )}
              <div className={styles.passageContext}>
                <p className={styles.eyebrow}>
                  {selectedBlock
                    ? `From The Paper · ${selectedBlock.section}`
                    : 'Archive Record'}
                </p>
                {selectedBlock ? (
                  <>
                    <blockquote ref={quote} aria-label="Selected Paper Passage">
                      {selectedMention ? (
                        <>
                          {selectedBlock.text.slice(0, selectedMention.start)}
                          <mark>
                            {selectedBlock.text.slice(
                              selectedMention.start,
                              selectedMention.end
                            )}
                          </mark>
                          {selectedBlock.text.slice(selectedMention.end)}
                        </>
                      ) : (
                        selectedBlock.text
                      )}
                    </blockquote>
                    <div className={styles.actions}>
                      <button
                        onClick={() =>
                          jump(selectedBlock, selectedMention, true)
                        }
                      >
                        Return To Passage
                      </button>
                      <a
                        href={selectedBlock.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Original Passage ↗
                      </a>
                    </div>
                  </>
                ) : (
                  <p>
                    No matching mention was found in the available text. Open
                    the original publication to locate this structure.
                  </p>
                )}
              </div>
              {structure && (
                <details className={styles.archiveDetails}>
                  <summary>About This Structure</summary>
                  <strong>{structure.title}</strong>
                  <p>
                    {structure.methods.join(' · ')}
                    {structure.resolution ? ` · ${structure.resolution} Å` : ''}
                  </p>
                  <a
                    href={`https://www.rcsb.org/structure/${structure.id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Coordinate Source: RCSB PDB ↗
                  </a>
                </details>
              )}
              {current >= 0 && (
                <div className={styles.referenceNavigation}>
                  <button
                    disabled={current === 0}
                    onClick={() => navigate(current - 1)}
                  >
                    Previous Reference
                  </button>
                  <span>
                    {current + 1} / {references.length}
                  </span>
                  <button
                    disabled={current === references.length - 1}
                    onClick={() => navigate(current + 1)}
                  >
                    Next Reference
                  </button>
                </div>
              )}
            </>
          )}
          {!!data.structures.length && (
            <details className={styles.structureIndex} open={!selected}>
              <summary>
                Structures In This Paper ({data.structures.length})
              </summary>
              <div className={styles.actions}>
                {data.structures.map((s) => (
                  <button
                    key={s.id}
                    aria-pressed={selected?.id === s.id}
                    onClick={() => {
                      const ref = references.find((r) => r.mention.id === s.id);
                      void choose(
                        s.id,
                        ref?.block || null,
                        ref?.mention || null
                      );
                    }}
                  >
                    {s.id}
                  </button>
                ))}
              </div>
            </details>
          )}
        </aside>
      </div>
    </div>
  );
}
