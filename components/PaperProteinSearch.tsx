import { useEffect, useId, useRef, useState } from 'react';
import {
  PROTEIN_STRUCTURE_PAGE_SIZE,
  type ProteinStructureMatch,
  type ProteinStructureResults,
} from '../lib/paper-protein-search';
import type { PaperStructure } from '../lib/paper-structures';
import styles from '../styles/PaperStructures.module.css';

export default function PaperProteinSearch({
  initialQuery,
  passage,
  cited,
  onChoose,
  onClose,
}: {
  initialQuery: string;
  passage?: string;
  cited: PaperStructure[];
  onChoose: (match: ProteinStructureMatch, query: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [query, setQuery] = useState(initialQuery),
    [organism, setOrganism] = useState('');
  const [result, setResult] = useState<ProteinStructureResults | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null),
    generation = useRef(0);
  const lastSearch = useRef({ query: initialQuery, organism: '', start: 0 });
  useEffect(() => {
    const element = dialog.current!;
    const opener = document.activeElement;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = previous;
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);
  useEffect(
    () => () => {
      ++generation.current;
      controller.current?.abort();
    },
    []
  );
  async function search(q: string, species: string, start = 0) {
    const run = ++generation.current;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    lastSearch.current = { query: q, organism: species, start };
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const response = await fetch(
        `/api/paper-proteins?${new URLSearchParams({ q, organism: species, start: String(start) })}`,
        {
          signal: AbortSignal.any([current.signal, AbortSignal.timeout(35000)]),
        }
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          data.error || 'The protein search could not be completed.'
        );
      if (!Array.isArray(data.matches))
        throw new Error('The protein search returned an unreadable response.');
      if (run === generation.current && !current.signal.aborted)
        setResult(data);
    } catch (e) {
      if (run === generation.current && !current.signal.aborted)
        setError(
          e instanceof Error
            ? e.message
            : 'The protein search could not be completed.'
        );
    } finally {
      if (run === generation.current && !current.signal.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    if (initialQuery) void search(initialQuery, '');
    // The dialog is remounted for each name selected in the publication.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const matches =
    result?.matches
      .slice()
      .sort(
        (a, b) =>
          Number(cited.some((s) => s.id === b.structure.id)) -
          Number(cited.some((s) => s.id === a.structure.id))
      ) || [];
  return (
    <dialog
      ref={dialog}
      className={styles.proteinSearchDialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header className={styles.proteinSearchHeader}>
        <div>
          <span className={styles.eyebrow}>Protein Name Lookup</span>
          <h3 id={titleId}>Find Related Structures</h3>
        </div>
        <button onClick={onClose} aria-label="Close Protein Search">
          Close
        </button>
      </header>
      <p>
        Search experimental PDB structures by protein name, gene, or UniProt
        accession. Choose the species and variant that fit your passage.
      </p>
      {passage && (
        <details className={styles.searchPassage}>
          <summary>Passage Being Read</summary>
          <blockquote>{passage}</blockquote>
        </details>
      )}
      <form
        className={styles.proteinSearchForm}
        onSubmit={(e) => {
          e.preventDefault();
          void search(query, organism);
        }}
      >
        <label>
          Protein Name Or Accession
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={120}
            minLength={2}
            required
            placeholder="KaiB, XCL1, RfaH…"
          />
        </label>
        <label>
          Organism (Optional)
          <input
            value={organism}
            onChange={(e) => setOrganism(e.target.value)}
            maxLength={120}
            placeholder="e.g. Thermosynechococcus"
          />
        </label>
        <button type="submit">Search Structures</button>
      </form>
      {busy && (
        <p role="status" className={styles.status}>
          <span className={styles.loadingDial} aria-hidden="true" />
          Searching RCSB PDB…
        </p>
      )}
      {error && (
        <div role="alert" className={styles.error}>
          <p>{error}</p>
          <button
            onClick={() =>
              void search(
                lastSearch.current.query,
                lastSearch.current.organism,
                lastSearch.current.start
              )
            }
          >
            Retry Search
          </button>
        </div>
      )}
      {result && (
        <>
          <p role="status">
            {result.total
              ? `${result.total} Matching Protein Records`
              : 'No Matching Experimental Structures'}{' '}
            · {result.query}
            {result.organism ? ` · ${result.organism}` : ''}
          </p>
          {!result.total && (
            <p>
              Try another protein name, a UniProt accession, or remove the
              organism filter. A protein may have no deposited experimental
              structure.
            </p>
          )}
          {result.partial && (
            <p className={styles.notice}>
              Some archive records could not be retrieved. Search again to retry
              their details.
            </p>
          )}
          {!!result.total && (
            <p className={styles.searchCaution}>
              A name match does not establish the exact mutant or conformation
              discussed in the paper. Mutation details below belong to the
              matching protein chain; an empty field does not confirm a wild
              type sequence.
            </p>
          )}
          <div className={styles.proteinSearchResults}>
            {matches.map((match) => (
              <article
                className={styles.proteinSearchResult}
                key={match.entityId}
              >
                <div className={styles.proteinResultHeading}>
                  <h4>
                    {match.structure.id} · {match.name}
                  </h4>
                  <span className={styles.searchBadge}>
                    {cited.some((s) => s.id === match.structure.id)
                      ? 'Referenced In This Paper'
                      : 'Related Archive Result'}
                  </span>
                </div>
                <p>
                  {match.organism || 'Organism Not Specified'} · Chain
                  {match.chains.length === 1 ? '' : 's'}{' '}
                  {match.chains.join(', ') || 'Not Specified'}
                </p>
                <p>{match.structure.title}</p>
                <p>
                  <strong>Recorded Mutations:</strong>{' '}
                  {match.mutation || 'Not specified in the archive record.'}
                </p>
                <p>
                  {match.structure.methods.join(' · ')}
                  {match.structure.resolution
                    ? ` · ${match.structure.resolution} Å`
                    : ''}
                  {match.accessions.length
                    ? ` · UniProt ${match.accessions.join(', ')}`
                    : ''}
                </p>
                <div className={styles.actions}>
                  <button
                    onClick={() => {
                      dialog.current?.close();
                      onChoose(match, result.query);
                    }}
                  >
                    View {match.structure.id} In 3D
                  </button>
                  <a
                    href={`https://www.rcsb.org/structure/${match.structure.id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Archive Record ↗
                  </a>
                </div>
              </article>
            ))}
          </div>
          {result.total > PROTEIN_STRUCTURE_PAGE_SIZE && (
            <nav
              className={styles.searchPagination}
              aria-label="Protein Search Pages"
            >
              <button
                disabled={!result.start}
                onClick={() =>
                  void search(
                    result.query,
                    result.organism,
                    result.start - PROTEIN_STRUCTURE_PAGE_SIZE
                  )
                }
              >
                Previous Results
              </button>
              <span>
                Page {result.start / PROTEIN_STRUCTURE_PAGE_SIZE + 1} Of{' '}
                {Math.ceil(result.total / PROTEIN_STRUCTURE_PAGE_SIZE)}
              </span>
              <button
                disabled={
                  result.start + PROTEIN_STRUCTURE_PAGE_SIZE >= result.total ||
                  result.start >= 10000
                }
                onClick={() =>
                  void search(
                    result.query,
                    result.organism,
                    result.start + PROTEIN_STRUCTURE_PAGE_SIZE
                  )
                }
              >
                Next Results
              </button>
            </nav>
          )}
        </>
      )}
    </dialog>
  );
}
