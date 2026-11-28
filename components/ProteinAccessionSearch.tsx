import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  PROTEIN_SEARCH_MAX_LENGTH,
  proteinSearchQuery,
  type ProteinSearchMatch,
  type ProteinSearchResults,
} from '../lib/protein-search';
import {
  proteinSearchClient,
  proteinSearchDelay,
} from '../lib/protein-search-client';
import styles from '../styles/ProteinAccessionSearch.module.css';

export default function ProteinAccessionSearch({
  id,
  value,
  onChange,
  disabled,
  children,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [data, setData] = useState<ProteinSearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [chosen, setChosen] = useState<ProteinSearchMatch | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const pointerDown = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const query = value.trim().replace(/\s+/g, ' ');
  const results = data?.query === query ? data.results : [];
  const expanded = open && !disabled && query.length >= 2;
  const listId = `${id}-matches`;
  let sourceQuery = query;
  try {
    sourceQuery = proteinSearchQuery(query).providerQuery;
  } catch {
    /* An incomplete query is not sent. */
  }

  useEffect(() => {
    if (!open) return;
    // Keep the inline list in place until a pointer click reaches its target.
    // Collapsing it during blur can move a button between pointerdown and click.
    const down = () => {
      pointerDown.current = true;
    };
    const up = () => {
      pointerDown.current = false;
    };
    const outside = (event: MouseEvent) => {
      if (!host.current?.contains(event.target as Node)) setOpen(false);
    };
    const cancel = () => {
      up();
      if (!host.current?.contains(document.activeElement)) setOpen(false);
    };
    const blur = () => {
      up();
      setOpen(false);
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', cancel, true);
    document.addEventListener('click', outside);
    window.addEventListener('blur', blur);
    return () => {
      up();
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', cancel, true);
      document.removeEventListener('click', outside);
      window.removeEventListener('blur', blur);
    };
  }, [open]);
  useEffect(() => {
    setActive(-1);
    setData(null);
    setError('');
    setLoading(false);
    if (!expanded) return;
    // Source controls stay mounted when hidden. Never search for a hidden input.
    if (!input.current?.getClientRects().length) return;
    let disposed = false;
    let lease: ReturnType<typeof proteinSearchClient.acquire> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const showError = (error: unknown) => {
      if (disposed) return;
      setLoading(false);
      setError(
        error instanceof Error && error.name === 'TimeoutError'
          ? 'UniProt search took too long. Please try again.'
          : error instanceof Error
            ? error.message
            : 'Search could not be completed.'
      );
    };
    const search = () => {
      if (!input.current?.getClientRects().length) {
        setLoading(false);
        return;
      }
      try {
        lease = proteinSearchClient.acquire(query);
        lease.promise.then((body) => {
          if (!disposed) {
            setData(body);
            setLoading(false);
          }
        }, showError);
      } catch (error) {
        showError(error);
      }
    };
    try {
      const cached = proteinSearchClient.peek(query);
      if (cached) {
        setData(cached);
      } else {
        setLoading(true);
        const delay = proteinSearchClient.hasPending(query)
          ? 0
          : proteinSearchDelay(query);
        if (delay) timer = setTimeout(search, delay);
        else search();
      }
    } catch (error) {
      showError(error);
    }
    return () => {
      disposed = true;
      clearTimeout(timer);
      lease?.release();
    };
  }, [query, expanded, retry]);
  useEffect(() => {
    if (active >= 0)
      document
        .getElementById(`${listId}-${active}`)
        ?.scrollIntoView({ block: 'nearest' });
  }, [active, listId]);
  const choose = (match: ProteinSearchMatch) => {
    onChange(match.accession);
    setChosen(match);
    input.current?.focus();
    setOpen(false);
    setActive(-1);
  };
  return (
    <div
      ref={host}
      className={styles.search}
      onBlur={(event) => {
        if (
          !pointerDown.current &&
          !event.currentTarget.contains(event.relatedTarget as Node)
        )
          setOpen(false);
      }}
    >
      <div className={styles.row}>
        <input
          ref={input}
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? listId : undefined}
          aria-activedescendant={
            expanded && results[active] ? `${listId}-${active}` : undefined
          }
          aria-describedby={`${id}-hint`}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setChosen(null);
            setActive(-1);
            setData(null);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Escape') {
              e.preventDefault();
              setOpen(false);
              setActive(-1);
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setOpen(true);
              if (results.length)
                setActive((old) =>
                  e.key === 'ArrowDown'
                    ? (old + 1) % results.length
                    : old <= 0
                      ? results.length - 1
                      : old - 1
                );
            }
            if (e.key === 'Enter' && expanded && results[active]) {
              e.preventDefault();
              choose(results[active]);
            }
          }}
          maxLength={PROTEIN_SEARCH_MAX_LENGTH}
          placeholder="FUBP1 Human Or Q96AE4"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
        />
        <div className={styles.actions}>{children}</div>
      </div>
      <p id={`${id}-hint`} className={styles.hint}>
        Search by accession, protein name, gene, or organism. Choose a match,
        then load it.
      </p>
      {expanded && (
        <div className={styles.dropdown}>
          <p className={styles.status} role="status">
            {loading
              ? 'Searching UniProt…'
              : error
                ? 'Search Unavailable'
                : data?.query === query
                  ? results.length
                    ? `${results.length} UniProt Matches · Refine Your Search For More Specific Results`
                    : 'No Matches Found. Try A Gene Name Or Add An Organism.'
                  : 'Searching UniProt…'}
          </p>
          <ul
            id={listId}
            role="listbox"
            aria-label="UniProt Search Results"
            aria-busy={loading}
            className={styles.results}
          >
            {results.map((match, index) => (
              <li
                key={match.accession}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={active === index}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(match)}
              >
                <div className={styles.resultTop}>
                  <strong>{match.accession}</strong>
                  <span>{match.reviewed ? 'Reviewed' : 'Unreviewed'}</span>
                </div>
                <strong className={styles.name}>{match.name}</strong>
                <span className={styles.organism}>{match.organism}</span>
                <small>
                  {match.entry}
                  {match.genes.length ? ` · ${match.genes.join(', ')}` : ''}
                  {match.length
                    ? ` · ${match.length.toLocaleString('en-US')} Residues`
                    : ''}
                </small>
              </li>
            ))}
          </ul>
          {error && (
            <div className={styles.error}>
              <p role="alert">
                {error} You can still load an accession directly.
              </p>
              <button type="button" onClick={() => setRetry((n) => n + 1)}>
                Retry Search
              </button>
            </div>
          )}
          <p className={styles.footer}>
            Source:{' '}
            <a
              href={`https://www.uniprot.org/uniprotkb?query=${encodeURIComponent(sourceQuery)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              UniProt
            </a>
            . A search match does not guarantee an AlphaFold structure is
            available.
          </p>
        </div>
      )}
      {!expanded && chosen?.accession === value.trim().toUpperCase() && (
        <p className={styles.chosen}>
          {chosen.name} · {chosen.organism}
        </p>
      )}
    </div>
  );
}
