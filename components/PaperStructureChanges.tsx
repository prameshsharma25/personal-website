import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';
import {
  suggestedChangeReference,
  type PaperChangeProposal,
} from '../lib/paper-ai-output';
import type { ProteinInput, Residue } from '../lib/protein-annotations';
import { parseProteinStructure } from '../lib/protein-input';
import { parsePaperStructure } from '../lib/paper-annotations';
import { pdbIdentifier, type PaperStructures } from '../lib/paper-structures';
import type { PaperBlock } from '../lib/paper-reader-types';
import type { ProteinComparisonResult } from '../lib/protein-comparison';
import {
  CONTACT_METHOD,
  residueLabel,
  type EnvironmentComparison,
} from '../lib/paper-structure-changes';
import styles from '../styles/PaperStructureChanges.module.css';
const Overlay = dynamic(() => import('./ProteinComparisonViewer'), {
  ssr: false,
});
export type InvestigationSite = {
  residues: Residue[];
  evidence: string;
  block: PaperBlock;
  origin: 'ai' | 'manual';
  reportedChange?: PaperChangeProposal;
};
type Calculated = {
  fit: ProteinComparisonResult;
  environment: EnvironmentComparison;
};

export default function PaperStructureChanges({
  input,
  structureId,
  data,
  block,
  seed,
  active,
  onComparisonReady,
  viewerHost,
  showViewer,
  onFocusViewer,
  onPassage,
}: {
  input: ProteinInput;
  structureId: string;
  data: PaperStructures;
  block?: PaperBlock;
  seed?: InvestigationSite;
  active: boolean;
  onComparisonReady?: (ready: boolean) => void;
  viewerHost: HTMLElement | null;
  showViewer: boolean;
  onFocusViewer: () => void;
  onPassage: (block: PaperBlock) => void;
}) {
  const [primaryChain, setPrimaryChain] = useState(
    seed?.residues[0]?.chain ?? input.chains[0].id
  );
  const residues =
    input.chains.find((c) => c.id === primaryChain)?.residues || [];
  const [center, setCenter] = useState(
    seed?.residues[0]?.key ??
      (seed?.reportedChange
        ? ''
        : residues[Math.floor(residues.length / 2)]?.key) ??
      ''
  );
  const suggestedReference = suggestedChangeReference(
    seed?.reportedChange,
    structureId
  );
  const [source, setSource] = useState(
    suggestedReference &&
      !data.structures.some((s) => s.id === suggestedReference)
      ? 'pdb'
      : 'paper'
  );
  const [setupOpen, setSetupOpen] = useState(true);
  const [pdb, setPdb] = useState(suggestedReference);
  const [comparison, setComparison] = useState<{
    input: ProteinInput;
    source: string;
    id?: string;
  } | null>(null);
  const [comparisonChain, setComparisonChain] = useState('');
  const [cutoff, setCutoff] = useState(4.5);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [calculated, setCalculated] = useState<Calculated | null>(null);
  const comparisonReady = useRef(onComparisonReady);
  comparisonReady.current = onComparisonReady;
  useEffect(() => {
    comparisonReady.current?.(!!calculated);
  }, [calculated]);
  const [neighbor, setNeighbor] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [focus, setFocus] = useState(0);
  const [exporting, setExporting] = useState(false);
  const request = useRef(0),
    controller = useRef<AbortController | null>(null);
  const activeWork = useRef(true);
  const passage = seed?.block || block;
  const evidence = seed?.evidence || passage?.text || '';
  useEffect(() => {
    activeWork.current = true;
    return () => {
      activeWork.current = false;
      // Invalidate the current asynchronous load on unmount, including file reads.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++request.current;
      controller.current?.abort();
    };
  }, []);
  function resetComparison() {
    ++request.current;
    controller.current?.abort();
    setComparison(null);
    setCalculated(null);
    setBusy('');
    setError('');
  }
  async function load(file?: File) {
    resetComparison();
    const generation = request.current;
    const abort = new AbortController();
    controller.current = abort;
    setBusy('Loading Comparison Structure…');
    try {
      let next: ProteinInput, provenance: string;
      if (file) {
        if (file.size > 5 * 1024 * 1024)
          throw new Error('Choose a structure file up to 5 MB.');
        next = parseProteinStructure(await file.text(), file.name);
        provenance = `Local File: ${file.name}`;
      } else {
        const id = pdbIdentifier(pdb);
        if (!id) throw new Error('Enter a valid PDB accession.');
        const response = await fetch(
          `/api/paper-structures?kind=structure&id=${encodeURIComponent(id)}`,
          {
            signal: AbortSignal.any([abort.signal, AbortSignal.timeout(35000)]),
          }
        );
        const payload = await response.json();
        if (
          !response.ok ||
          payload.id !== id ||
          typeof payload.text !== 'string'
        )
          throw new Error(
            payload.error || 'The comparison structure could not be loaded.'
          );
        next = parsePaperStructure(payload.text, `${id}.cif`);
        provenance = `https://www.rcsb.org/structure/${id}`;
      }
      if (generation !== request.current) return;
      setComparison({
        input: next,
        source: provenance,
        id: file ? undefined : pdbIdentifier(pdb) || undefined,
      });
      setComparisonChain(next.chains[0].id);
      setBusy('');
    } catch (e) {
      if (generation !== request.current) return;
      setBusy('');
      setError(
        e instanceof Error ? e.message : 'Unable to load this structure.'
      );
    }
  }
  useEffect(() => {
    setCalculated(null);
    setNeighbor(null);
    setError('');
    if (!active || !comparison || !center) return;
    setBusy('Aligning And Measuring Contacts…');
    let cancelled = false;
    let worker: Worker;
    const finishError = (message: string) => {
      if (!cancelled) {
        setError(message);
        setBusy('');
      }
    };
    try {
      worker = new Worker(
        new URL('../lib/paper-structure-changes-worker.ts', import.meta.url)
      );
      worker.onmessage = (event) => {
        if (cancelled) return;
        if (event.data.error) finishError(event.data.error);
        else {
          setCalculated(event.data as Calculated);
          setSetupOpen(false);
          setBusy('');
        }
        worker.terminate();
        clearTimeout(timer);
      };
      worker.onerror = () => {
        finishError(
          'The comparison worker stopped. Reload the comparison to retry.'
        );
        worker.terminate();
        clearTimeout(timer);
      };
      worker.postMessage({
        primary: input,
        comparison: comparison.input,
        primaryChain,
        comparisonChain,
        centerKey: center,
        cutoff,
      });
    } catch {
      finishError('Your browser could not start the comparison worker.');
      worker?.terminate();
      return;
    }
    const timer = setTimeout(() => {
      finishError('The comparison took too long. Try a smaller chain.');
      worker?.terminate();
    }, 60000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [
    input,
    comparison,
    primaryChain,
    comparisonChain,
    center,
    cutoff,
    active,
  ]);
  const selected = useMemo(
    () => new Set([center, ...(neighbor ? [neighbor] : [])]),
    [center, neighbor]
  );
  function pickCenter(key: string) {
    setCenter(key);
    setNeighbor(null);
  }
  async function download() {
    if (!calculated || !comparison) return;
    setExporting(true);
    try {
      const digest = async (text: string) =>
        Array.from(
          new Uint8Array(
            await crypto.subtle.digest(
              'SHA-256',
              new TextEncoder().encode(text)
            )
          )
        )
          .map((n) => n.toString(16).padStart(2, '0'))
          .join('');
      const report = {
        schema: 'paper-structure-investigation/1.0',
        createdAt: new Date().toISOString(),
        paper: { ...data.paper, sourceUrl: data.reading?.sourceUrl },
        passage: passage
          ? {
              id: passage.id,
              sourceUrl: passage.sourceUrl,
              text: passage.text,
              excerpt: evidence,
            }
          : null,
        reportedChange: seed?.reportedChange || null,
        comparisonReference: {
          id: comparison.id || null,
          role:
            comparison.id === suggestedReference
              ? seed?.reportedChange?.referenceKind
              : 'unspecified',
          basis:
            comparison.id === suggestedReference
              ? seed?.reportedChange?.referenceEvidence
              : null,
          interpretation:
            'Reader selected comparison. Any native or wild type role is an experimental AI interpretation of the quoted passage, not independently verified.',
        },
        siteSelection:
          seed?.origin === 'ai' && seed.residues.some((r) => r.key === center)
            ? 'Experimental AI proposal, mapped to coordinates and selected by the reader'
            : 'Reader selected residue',
        method: CONTACT_METHOD,
        thresholdAngstroms: cutoff,
        selection: { centerKey: center, neighborKey: neighbor },
        structures: await Promise.all(
          [
            {
              role: 'primary',
              input,
              source: `https://www.rcsb.org/structure/${structureId}`,
              chain: primaryChain,
            },
            { role: 'comparison', ...comparison, chain: comparisonChain },
          ].map(async (s) => ({
            role: s.role,
            name: s.input.name,
            source: s.source,
            chain: s.chain,
            coordinateFormat: 'Normalized PDB',
            sha256: await digest(s.input.pdb!),
            pdb: s.input.pdb,
            residues: s.input.chains,
          }))
        ),
        alignment: calculated.fit,
        environment: calculated.environment,
        interpretation:
          'Geometric proximity only. This comparison does not test causality, affinity or the biological claim in the passage. Check variant, construct and experimental conditions in the original records.',
      };
      if (!activeWork.current) return;
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(report, null, 2)], {
          type: 'application/json',
        })
      );
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${structureId}-structure-investigation.json`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('The report could not be exported. Please try again.');
    } finally {
      if (activeWork.current) setExporting(false);
    }
  }
  const result = calculated?.environment;
  return (
    <section className={styles.root} aria-label="Structure Investigation">
      <header>
        <span className={styles.eyebrow}>
          From The Passage To The Coordinates
        </span>
        <h4>Inspect The Structural Change</h4>
        <p>
          Compare the selected structure with a reference from the paper. Choose
          a site to measure how its observed surroundings differ.
        </p>
      </header>
      {seed?.reportedChange && (
        <div className={styles.evidence} aria-label="Reported Change">
          <strong>Reported In The Paper · Experimental AI Extraction</strong>
          <p>{seed.reportedChange.description}</p>
          <blockquote>{seed.reportedChange.evidence}</blockquote>
        </div>
      )}
      <p className={styles.fine}>
        {suggestedReference
          ? `Suggested ${seed?.reportedChange?.referenceKind === 'wild_type' ? 'Wild Type' : seed?.reportedChange?.referenceKind === 'native' ? 'Native' : 'Comparison'} Reference: ${suggestedReference}. Confirm the construct and conditions before loading.`
          : 'No native reference has been established. Select a wild type or native structure supported by the paper, or choose another comparison.'}
      </p>
      {suggestedReference && (
        <blockquote className={styles.referenceQuote}>
          {seed?.reportedChange?.referenceEvidence}
        </blockquote>
      )}
      {seed?.reportedChange && !seed.residues.length && (
        <p className={styles.fine}>
          The passage does not identify a mapped residue. Choose a site below to
          measure local contacts.
        </p>
      )}
      {evidence && !seed?.reportedChange && (
        <details className={styles.evidence}>
          <summary>
            {seed?.origin === 'ai' &&
            seed.residues.some((r) => r.key === center)
              ? 'Site Suggested By Experimental AI'
              : 'Paper Context'}
          </summary>
          <blockquote>{evidence}</blockquote>
          <button onClick={() => passage && onPassage(passage)}>
            Read Supporting Passage
          </button>
        </details>
      )}
      <details
        className={styles.setup}
        open={setupOpen}
        onToggle={(event) => setSetupOpen(event.currentTarget.open)}
      >
        <summary>
          {comparison
            ? `Comparison: ${structureId} / ${comparison.input.name}`
            : 'Choose The Structures'}
        </summary>
        <div className={styles.fields}>
          <label>
            Protein 1 Chain
            <select
              value={primaryChain}
              onChange={(e) => {
                setPrimaryChain(e.target.value);
                pickCenter(
                  input.chains.find((c) => c.id === e.target.value)!.residues[0]
                    .key
                );
              }}
            >
              {input.chains.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id || 'Unnamed'} · {c.residues.length} Residues
                </option>
              ))}
            </select>
          </label>
          <label>
            Comparison Source
            <select
              value={source}
              onChange={(e) => {
                resetComparison();
                setSource(e.target.value);
                setPdb('');
              }}
            >
              <option value="paper">Structures Linked To This Paper</option>
              <option value="pdb">PDB Accession</option>
              <option value="file">Upload PDB Or mmCIF</option>
            </select>
          </label>
          {source === 'file' ? (
            <label>
              Comparison Structure File
              <input
                type="file"
                accept=".pdb,.cif,.mmcif"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void load(file);
                }}
              />
            </label>
          ) : (
            <>
              <label>
                Protein 2 Structure
                {source === 'paper' ? (
                  <select
                    value={pdb}
                    onChange={(e) => {
                      resetComparison();
                      setPdb(e.target.value);
                    }}
                  >
                    <option value="">Choose A Structure</option>
                    {data.structures.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id} · {s.title}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={pdb}
                    maxLength={20}
                    placeholder="2LCL"
                    onChange={(e) => {
                      resetComparison();
                      setPdb(e.target.value);
                    }}
                  />
                )}
              </label>
              <button
                disabled={!pdb.trim() || !!busy}
                onClick={() => void load()}
              >
                Load Comparison
              </button>
            </>
          )}
          {comparison && (
            <>
              <p className={styles.loaded}>{comparison.input.name}</p>
              <label>
                Protein 2 Chain
                <select
                  value={comparisonChain}
                  onChange={(e) => setComparisonChain(e.target.value)}
                >
                  {comparison.input.chains.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id || 'Unnamed'} · {c.residues.length} Residues
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>
      </details>
      <div className={styles.siteControls}>
        <label>
          Site To Inspect
          <select value={center} onChange={(e) => pickCenter(e.target.value)}>
            <option value="" disabled>
              Choose A Site
            </option>
            {residues.map((r) => (
              <option key={r.key} value={r.key}>
                {residueLabel(r)}
                {seed?.residues.some((s) => s.key === r.key)
                  ? ' · Passage Site'
                  : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          Contact Threshold
          <select
            value={cutoff}
            onChange={(e) => setCutoff(Number(e.target.value))}
          >
            {[3, 3.5, 4, 4.5, 5, 6, 8].map((n) => (
              <option key={n} value={n}>
                {n.toFixed(1)} Å
              </option>
            ))}
          </select>
        </label>
      </div>
      {busy && active && <p role="status">{busy}</p>}
      {error && (
        <p className={styles.warning} role="alert">
          {error}
        </p>
      )}
      {result && comparison && (
        <>
          <div className={styles.pair}>
            <strong>{residueLabel(result.center.primary)}</strong>
            <span>Compared With {residueLabel(result.center.comparison)}</span>
            <span>
              {result.center.displacement.toFixed(2)} Å Cα Displacement After
              Fitting
            </span>
          </div>
          {viewerHost &&
            showViewer &&
            createPortal(
              <div className={styles.topViewer}>
                <Overlay
                  primary={input}
                  comparison={comparison.input}
                  result={calculated.fit}
                  selected={selected}
                  inspectionProtein="primary"
                  active={hover}
                  onActive={setHover}
                  onPick={(key) => pickCenter(key)}
                  reference={null}
                  mapping={null}
                  focus={focus}
                  environment
                />
                <button
                  onClick={() => {
                    setFocus((n) => n + 1);
                    onFocusViewer();
                  }}
                >
                  Focus On Selected Site
                </button>
              </div>,
              viewerHost
            )}
          <div className={styles.counts}>
            {Object.entries(result.counts).map(([label, count]) => (
              <div key={label}>
                <strong>{count}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
          <p>
            Observed neighbors within {cutoff.toFixed(1)} Å. Select a row to
            highlight the inspected site and any matched neighbor.
          </p>
          <div className={styles.contacts} aria-label="Contact Measurements">
            {!result.contacts.length && (
              <p>
                No observed heavy atom neighbors fall within this threshold.
              </p>
            )}
            {result.contacts.map((c, i) => (
              <button
                key={i}
                className={styles.contact}
                aria-pressed={neighbor !== null && neighbor === c.primary?.key}
                disabled={!c.primary}
                onClick={() => {
                  setNeighbor((n) =>
                    n === c.primary?.key ? null : c.primary?.key || null
                  );
                  setFocus((n) => n + 1);
                }}
              >
                <span className={styles.contactStatus} data-status={c.status}>
                  {c.status}
                </span>
                <strong>
                  {c.primary
                    ? residueLabel(c.primary)
                    : 'No Protein 1 Correspondence'}
                </strong>
                <span>
                  {c.comparison
                    ? residueLabel(c.comparison)
                    : 'No Protein 2 Correspondence'}
                </span>
                <span>
                  Protein 1:{' '}
                  {c.before
                    ? `${c.before.distance.toFixed(2)} Å (${c.before.atoms.join(' / ')})`
                    : 'Unavailable'}
                </span>
                <span>
                  Protein 2:{' '}
                  {c.after
                    ? `${c.after.distance.toFixed(2)} Å (${c.after.atoms.join(' / ')})`
                    : 'Unavailable'}
                </span>
                {c.reason && <small>{c.reason}</small>}
              </button>
            ))}
          </div>
          <details className={styles.methods}>
            <summary>Methods And Interpretation</summary>
            <p>{CONTACT_METHOD}</p>
            <p>{calculated.fit.method}</p>
            <p>
              {Math.round(calculated.fit.identity * 100)}% Sequence Identity ·{' '}
              {calculated.fit.pairs.length} Paired Residues
            </p>
            {result.warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
            <p>
              Check the construct, mutation, organism and experimental
              conditions before interpreting a difference. The paper provides
              context; it does not establish that either model tests the claim.
            </p>
          </details>
          <p className={styles.warning}>
            Geometric proximity does not establish a hydrogen bond, binding
            affinity or functional change.
            {result.counts['Not Comparable'] > 0
              ? ' Some neighbors cannot be compared reliably. See their reasons above.'
              : ''}
          </p>
          <button disabled={exporting} onClick={() => void download()}>
            {exporting ? 'Preparing Report…' : 'Download Investigation'}
          </button>
          <p className={styles.fine}>
            Includes the passage, normalized coordinates, residue mapping,
            measurements, thresholds and source records as JSON. Download Image
            saves the current 3D view.
          </p>
        </>
      )}
      {!result && !busy && (
        <p className={styles.fine}>
          Both structures need atomic coordinates. You can investigate manually
          even when the experimental AI does not identify a site.
        </p>
      )}
    </section>
  );
}
