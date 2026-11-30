import { useEffect, useMemo, useState } from 'react';
import type { ReferenceProtein, Residue } from '../lib/protein-annotations';
import { evidenceUrl } from '../lib/protein-annotations';
import type { PaperStructure } from '../lib/paper-structures';
import {
  mappedPaperAnnotations,
  paperAnnotationChains,
  type PaperProteinInput,
  type PaperPolymerSequence,
} from '../lib/paper-annotations';
import styles from '../styles/PaperStructures.module.css';

type Highlight = (residues: Residue[]) => void;

export default function PaperReferenceAnnotations({
  input,
  structure,
  onHighlight,
  active = true,
}: {
  input: PaperProteinInput;
  structure: PaperStructure;
  onHighlight: Highlight;
  active?: boolean;
}) {
  const chains = useMemo(
    () => paperAnnotationChains(input, structure),
    [input, structure]
  );
  const [chainId, setChainId] = useState(
    () => (chains.find((c) => c.accessions.length) || chains[0])?.id
  );
  const [chosenAccession, setChosenAccession] = useState('');
  const chain = chains.find((c) => c.id === chainId) || chains[0];
  const accession = chain?.accessions.includes(chosenAccession)
    ? chosenAccession
    : chain?.accessions[0];
  return (
    <section className={styles.annotations} aria-label="Structure Annotations">
      <h4>Reference Annotations</h4>
      <p className={styles.caption}>
        UniProt and InterPro features for this protein. These come from
        reference databases, separately from the paper’s passage. A reference
        feature can describe another conformation; highlights show its
        corresponding residues in this model.
      </p>
      {chains.length > 1 ? (
        <label>
          Annotation Chain
          <select
            value={chain.id}
            onChange={(e) => {
              onHighlight([]);
              setChainId(e.target.value);
              setChosenAccession('');
            }}
          >
            {chains.map((c) => (
              <option key={c.id} value={c.id}>
                Chain {c.id || '(Unnamed)'} · {c.residues.length} Residues
                {!c.accessions.length ? ' · No Reference' : ''}
              </option>
            ))}
          </select>
        </label>
      ) : (
        chain && (
          <p className={styles.caption}>
            Chain {chain.id || '(Unnamed)'} · {chain.residues.length} Observed
            Residues
          </p>
        )
      )}
      {chain?.accessions.length > 1 && (
        <label>
          Reference Protein
          <select
            value={accession}
            onChange={(e) => {
              onHighlight([]);
              setChosenAccession(e.target.value);
            }}
          >
            {chain.accessions.map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
          <span>
            This chain links to several references. Only confidently mapped
            regions can be highlighted.
          </span>
        </label>
      )}
      {accession && chain ? (
        <ReferenceFeatures
          key={`${chain.id}:${accession}`}
          accession={accession}
          residues={chain.residues}
          polymer={input.paperSequences?.[chain.id]}
          onHighlight={onHighlight}
          active={active}
        />
      ) : (
        <p>
          No supported UniProt reference is linked to this chain in the archive.
          Its structure and paper context are still available.
        </p>
      )}
    </section>
  );
}

function ReferenceFeatures({
  accession,
  residues,
  polymer,
  onHighlight,
  active = true,
}: {
  accession: string;
  residues: Residue[];
  polymer?: PaperPolymerSequence;
  onHighlight: Highlight;
  active?: boolean;
}) {
  const [reference, setReference] = useState<ReferenceProtein | null>(null);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(true);
  const [retry, setRetry] = useState(0),
    [selected, setSelected] = useState<string | null>(null);
  const [category, setCategory] = useState('All');
  useEffect(() => {
    if (!active) setSelected(null);
  }, [active]);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setBusy(true);
    setReference(null);
    setError('');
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
        if (!response.ok)
          throw new Error(data.error || 'Annotations could not be loaded.');
        if (
          data.accession !== accession ||
          typeof data.sequence !== 'string' ||
          !Array.isArray(data.annotations) ||
          !Array.isArray(data.sources)
        )
          throw new Error(
            'The annotation reference did not match this protein.'
          );
        if (active) setReference(data);
      } catch (e) {
        if (active)
          setError(
            e instanceof Error && e.name !== 'TimeoutError'
              ? e.message
              : 'Annotation loading timed out. Try again.'
          );
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [accession, retry]);
  const mapped = useMemo(() => {
    if (!reference) return null;
    try {
      return mappedPaperAnnotations(residues, reference, polymer);
    } catch {
      return null;
    }
  }, [reference, residues, polymer]);
  const categories = [
    ...new Set(mapped?.features.map((f) => f.annotation.category) || []),
  ].sort();
  const features =
    mapped?.features.filter(
      (f) => category === 'All' || f.annotation.category === category
    ) || [];
  const reload = () => {
    onHighlight([]);
    setSelected(null);
    setCategory('All');
    setRetry((n) => n + 1);
  };
  return (
    <>
      {busy && (
        <p className={styles.status} role="status">
          <span className={styles.loadingDial} aria-hidden="true" />
          <span>Loading Annotations For {accession}…</span>
        </p>
      )}
      {error && (
        <div className={styles.annotationNotice} role="alert">
          <p>{error}</p>
          <button onClick={reload}>Retry Annotations</button>
        </div>
      )}
      {reference && (
        <>
          <p>
            <a
              href={`https://www.uniprot.org/uniprotkb/${accession}/entry`}
              target="_blank"
              rel="noreferrer"
            >
              {reference.name} ({accession}) ↗
            </a>
          </p>
          <p className={styles.caption}>
            {reference.organism} ·{' '}
            {reference.reviewed ? 'Reviewed' : 'Unreviewed'} UniProt Record
          </p>
          {reference.sources.map((source) =>
            source.status !== 'available' || source.message ? (
              <p key={source.name} className={styles.annotationNotice}>
                {source.name}: {source.message || source.status}
              </p>
            ) : null
          )}
          {reference.sources.some((s) => s.status !== 'available') && (
            <button onClick={reload}>Retry Annotation Sources</button>
          )}
          {!mapped?.mapping.usable ? (
            <p className={styles.annotationNotice}>
              Reference Mapping Needs Review.{' '}
              {mapped?.mapping.ambiguous
                ? 'This sequence has more than one equally scoring placement.'
                : 'This chain could not be mapped confidently to the reference sequence.'}{' '}
              Reference features are available at the source, but are not placed
              on this structure.
            </p>
          ) : (
            <>
              <p className={styles.caption}>
                {Math.round(mapped.mapping.identity * 100)}% Sequence Identity ·{' '}
                {Math.round(mapped.mapping.coverage * 100)}% Observed Chain
                Coverage
                {mapped.mapping.substitutions > 0
                  ? ` · ${mapped.mapping.substitutions} Substitutions`
                  : ''}
              </p>
              {mapped.mapping.method.startsWith('Deposited polymer') && (
                <p className={styles.caption}>
                  Mapped Using The Deposited Polymer Sequence
                </p>
              )}
              {!mapped.features.length ? (
                <p>
                  No reference features overlap the observed residues in this
                  chain.
                </p>
              ) : (
                <>
                  <label>
                    Feature Type
                    <select
                      value={category}
                      onChange={(e) => {
                        onHighlight([]);
                        setSelected(null);
                        setCategory(e.target.value);
                      }}
                    >
                      <option value="All">
                        All Features ({mapped.features.length})
                      </option>
                      {categories.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <p className={styles.caption}>
                    Select a feature to highlight its observed residues in gold.
                  </p>
                  <div
                    className={styles.annotationList}
                    tabIndex={0}
                    aria-label="Reference Features"
                  >
                    {features.map(({ annotation, residues: hits }) => (
                      <div
                        key={annotation.id}
                        className={styles.annotationItem}
                        data-active={selected === annotation.id}
                      >
                        <button
                          className={styles.annotationFeature}
                          aria-pressed={selected === annotation.id}
                          onClick={() => {
                            const next =
                              selected === annotation.id ? null : annotation.id;
                            setSelected(next);
                            onHighlight(next ? hits : []);
                          }}
                        >
                          <span className={styles.featureSource}>
                            {annotation.source} · {annotation.category}
                          </span>
                          <strong>{annotation.description}</strong>
                          <span>
                            Reference Residues:{' '}
                            {annotation.spans
                              .map(([s, e]) => (s === e ? s : `${s} to ${e}`))
                              .join(', ')}
                          </span>
                          <span>
                            {hits.length} Observed{' '}
                            {hits.length === 1 ? 'Residue' : 'Residues'} ·{' '}
                            {selected === annotation.id
                              ? 'Highlighted'
                              : 'Highlight In 3D'}
                          </span>
                        </button>
                        {annotation.uncertainty && (
                          <p className={styles.caption}>
                            {annotation.uncertainty}
                          </p>
                        )}
                        <a
                          href={annotation.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          View {annotation.source} Source ↗
                        </a>
                        {!!annotation.evidence.length && (
                          <details>
                            <summary>
                              Evidence ({annotation.evidence.length})
                            </summary>
                            <ul>
                              {annotation.evidence.map((e, i) => {
                                const url = evidenceUrl(e.source, e.id);
                                return (
                                  <li key={i}>
                                    {e.code}
                                    {e.source && ` · ${e.source}`}
                                    {e.id && ` ${e.id}`}
                                    {url && (
                                      <>
                                        {' '}
                                        ·{' '}
                                        <a
                                          href={url}
                                          target="_blank"
                                          rel="noreferrer"
                                        >
                                          Source ↗
                                        </a>
                                      </>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          </details>
                        )}
                      </div>
                    ))}
                  </div>
                  {selected && (
                    <button
                      onClick={() => {
                        setSelected(null);
                        onHighlight([]);
                      }}
                    >
                      Clear Feature Highlight
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
