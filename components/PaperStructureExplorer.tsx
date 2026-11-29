import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import dynamic from 'next/dynamic';
import { ACCESSION, type ProteinInput } from '../lib/protein-annotations';
import { parseProteinStructure } from '../lib/protein-input';
import {
  displayPaperAuthor,
  PAPER_OPEN_LIMIT,
  PAPER_STRUCTURE_LIMIT,
  paperIdentifier,
  PAPER_INPUT_MAX_LENGTH,
  paperUrl,
  pdbIdentifier,
  type PaperStructures,
  type PaperStructure,
} from '../lib/paper-structures';
import { paperExamples, RFAH_DOI, rfahSteps } from '../data/paper-examples';
import styles from '../styles/PaperStructures.module.css';
const Workspace = dynamic(() => import('./ProteinAnnotationExplorer'), {
  ssr: false,
  loading: () => <p role="status">Opening The Structure Workspace…</p>,
});
type WorkspaceState = {
  key: number;
  proteins: ProteinInput[];
  ids: string[];
  tour: number | null;
};
export default function PaperStructureExplorer() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [data, setData] = useState<PaperStructures | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [filter, setFilter] = useState<'all' | 'primary' | 'mentioned'>('all');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [copied, setCopied] = useState('');
  const operation = useRef(0),
    abort = useRef<AbortController | null>(null),
    initialized = useRef(false);
  const coordinateCache = useRef(new Map<string, ProteinInput>());
  function begin(message: string) {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const generation = ++operation.current;
    setBusy(message);
    setError('');
    setCopied('');
    return {
      signal: controller.signal,
      current: () =>
        generation === operation.current && !controller.signal.aborted,
    };
  }
  const cancel = () => {
    operation.current++;
    abort.current?.abort();
    setBusy('');
  };
  useEffect(
    () => () => {
      initialized.current = false;
      operation.current++;
      abort.current?.abort();
    },
    []
  );
  async function get(url: string, signal: AbortSignal) {
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(55000)]),
    });
    const value = await response.json();
    if (!response.ok)
      throw new Error(value?.error || 'The public data could not be loaded.');
    return value;
  }
  function address(
    paper: string,
    ids: string[] = [],
    tour: number | null = null
  ) {
    const query = {
      paper,
      ...(ids.length ? { pdb: ids.join(',') } : {}),
      ...(tour !== null ? { tour: 'rfah', step: String(tour + 1) } : {}),
    };
    void router.replace(
      { pathname: '/tools/paper-structures', query },
      undefined,
      { shallow: true, scroll: false }
    );
  }
  async function find(value: string, openIds: string[] = []) {
    let id: string;
    try {
      id = paperIdentifier(value).value;
    } catch (e) {
      cancel();
      setError(e.message);
      return;
    }
    const request = begin('Finding The Paper And Its Structure Links…');
    setQuery(id);
    setData(null);
    setWorkspace(null);
    setSelected([]);
    setFilter('all');
    address(id);
    try {
      const result: PaperStructures = await get(
        `/api/paper-structures?kind=paper&id=${encodeURIComponent(id)}`,
        request.signal
      );
      if (!request.current()) return;
      if (
        !result?.paper?.title ||
        !Array.isArray(result.structures) ||
        !result.checks
      )
        throw new Error('The paper response was incomplete. Please retry.');
      setData(result);
      setBusy('');
      if (openIds.length) {
        const allowed = openIds.filter((id) =>
          result.structures.some((s) => s.id === id)
        );
        if (allowed.length !== openIds.length) {
          setError(
            'Some structures in this link were not found among this paper’s verified matches. Select structures from the results below.'
          );
          return;
        }
        setSelected(allowed);
        await openStructures(allowed, result);
      }
    } catch (e) {
      if (request.current()) {
        setError(e.message || 'The paper could not be found.');
        setBusy('');
      }
    }
  }
  async function loadStructure(
    structure: PaperStructure,
    signal: AbortSignal
  ): Promise<ProteinInput> {
    const hit = coordinateCache.current.get(structure.id);
    if (hit) return hit;
    const response = await get(
      `/api/paper-structures?kind=structure&id=${encodeURIComponent(structure.id)}`,
      signal
    );
    if (response.id !== structure.id || typeof response.text !== 'string')
      throw new Error('The archive returned a different structure.');
    const protein = parseProteinStructure(response.text, `${structure.id}.cif`);
    const next = {
      ...protein,
      origin: `RCSB PDB ${structure.id}. Deposited coordinates, first model. Source: https://www.rcsb.org/structure/${structure.id}`,
      chains: protein.chains.map((chain) => {
        const entity = structure.proteins.find((p) =>
          p.chains.includes(chain.id)
        );
        return {
          ...chain,
          ...(entity?.accessions.length === 1 &&
          ACCESSION.test(entity.accessions[0])
            ? { referenceAccession: entity.accessions[0] }
            : {}),
        };
      }),
    };
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (coordinateCache.current.size >= 6)
      coordinateCache.current.delete(
        coordinateCache.current.keys().next().value
      );
    coordinateCache.current.set(structure.id, next);
    return next;
  }
  async function openStructures(ids: string[], result = data) {
    if (!result || !ids.length || ids.length > PAPER_OPEN_LIMIT) return;
    const request = begin('Opening The Selected Structures…');
    try {
      // Sequential downloads bound memory and keep a large selection from flooding the archive.
      const proteins: ProteinInput[] = [];
      for (const id of ids) {
        const entry = result.structures.find((s) => s.id === id);
        if (!entry)
          throw new Error(
            'Select structures from this paper’s verified matches.'
          );
        try {
          proteins.push(await loadStructure(entry, request.signal));
        } catch (e) {
          throw new Error(`${id}: ${e.message}`);
        }
        if (!request.current()) return;
      }
      setWorkspace({ key: operation.current, proteins, ids, tour: null });
      address(
        result.paper.doi || result.paper.pmid || result.paper.pmcid!,
        ids
      );
    } catch (e) {
      if (request.current())
        setError(
          `${e.message}${workspace ? ' Your previous workspace has been kept.' : ''}`
        );
    } finally {
      if (request.current()) setBusy('');
    }
  }
  async function tour(step: number) {
    const active = rfahSteps[step];
    if (!active) return;
    const request = begin('Opening The RfaH Walkthrough…');
    try {
      const proteins: ProteinInput[] = [];
      for (const id of active.ids) {
        const response = await fetch(`/structures/rfah/${id}-CTD.pdb`, {
          signal: request.signal,
        });
        if (!response.ok)
          throw new Error('The example could not be loaded. Try again.');
        const protein = parseProteinStructure(
          await response.text(),
          `RfaH ${id} CTD.pdb`
        );
        proteins.push({
          ...protein,
          suggestedAccession: 'P0AFW0',
          origin:
            id === '2OUG'
              ? 'PDB 2OUG, chain A, observed residues 115 to 156. Domain extracted from the earlier full length structure. https://www.rcsb.org/structure/2OUG'
              : 'PDB 2LCL, isolated C terminal domain, first NMR model. Primary structure for the 2012 Cell paper. https://www.rcsb.org/structure/2LCL',
        });
      }
      if (!request.current()) return;
      if (data?.paper.doi !== RFAH_DOI) setData(null);
      setQuery(RFAH_DOI);
      setSelected([]);
      setWorkspace({
        key: operation.current,
        proteins,
        ids: active.ids,
        tour: step,
      });
      address(RFAH_DOI, [], step);
    } catch (e) {
      if (request.current()) setError(e.message);
    } finally {
      if (request.current()) setBusy('');
    }
  }
  useEffect(() => {
    if (!router.isReady || initialized.current) return;
    initialized.current = true;
    const paper =
      typeof router.query.paper === 'string' ? router.query.paper : '';
    if (router.query.tour === 'rfah') {
      const step = Number(router.query.step || 1);
      void tour(
        Number.isInteger(step) && step >= 1 && step <= 3 ? step - 1 : 0
      );
    } else if (paper) {
      const raw =
        typeof router.query.pdb === 'string' ? router.query.pdb.split(',') : [];
      if (
        raw.some((id) => !pdbIdentifier(id)) ||
        new Set(raw).size > PAPER_OPEN_LIMIT
      ) {
        setQuery(paper);
        setError(
          'This shared link contains invalid structure identifiers or more than six structures. Search the paper to choose a new selection.'
        );
        return;
      }
      const ids = [...new Set(raw.map(pdbIdentifier))] as string[];
      void find(paper, ids);
    }
    // Initial links are applied once. Later edits belong to this workspace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);
  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied('Link Copied. It Reopens The Paper And Original Structures.');
    } catch {
      setCopied('Copy The Address From Your Browser To Share This View.');
    }
  }
  function download() {
    if (!data) return;
    const document = {
      schema: 'paper-to-structure-1.0',
      ...data,
      openedStructures: workspace?.ids || [],
      scope:
        'Primary citation matches and explicit PDB links and canonical PDB DOIs in accessible article XML outside the bibliography. Not an exhaustive literature search. Full article text is not included.',
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(document, null, 2)], {
        type: 'application/json',
      })
    );
    const link = window.document.createElement('a');
    link.href = url;
    link.download = 'paper-structure-links.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const rows =
    data?.structures.filter(
      (s) =>
        filter === 'all' ||
        (filter === 'primary'
          ? s.relations.some((r) => r.kind === 'primary')
          : !s.relations.some((r) => r.kind === 'primary'))
    ) || [];
  return (
    <section
      className={styles.explorer}
      aria-label="Paper To Structure Explorer"
    >
      <form
        className={styles.search}
        onSubmit={(e) => {
          e.preventDefault();
          void find(query);
        }}
      >
        <div>
          <p className={styles.eyebrow}>01 / Start With A Paper</p>
          <h2>Follow The Evidence Into 3D.</h2>
          <p>
            Find deposited structures and explicit structure links from a paper,
            then inspect them with the annotation and comparison tools.
          </p>
        </div>
        <div className={styles.searchFields}>
          <label htmlFor="paper-id">Paper Link Or Identifier</label>
          <input
            id="paper-id"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="10.1016/j.cell.2012.05.042"
            autoComplete="off"
            spellCheck={false}
            maxLength={PAPER_INPUT_MAX_LENGTH}
            aria-describedby="paper-id-help"
          />
          <p id="paper-id-help">
            Paste a DOI, PubMed ID, PMCID, or an article link. Supports PMC,
            Europe PMC, Nature, Science, PNAS, Wiley, Springer, PLOS, bioRxiv,
            and medRxiv.
          </p>
          <div className={styles.actions}>
            <button type="submit" className={styles.primary}>
              Find Structures <span aria-hidden="true">↗</span>
            </button>
            {busy && (
              <button type="button" onClick={cancel}>
                Cancel
              </button>
            )}
          </div>
        </div>
      </form>
      {busy && (
        <p className={styles.status} role="status">
          <span className={styles.pulse} />
          {busy}
        </p>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.examples} aria-label="Example Papers">
        {paperExamples.map((example) => (
          <button
            type="button"
            key={example.id}
            onClick={() => void find(example.id)}
          >
            <small>{example.byline}</small>
            <strong>{example.title}</strong>
            <span>{example.description}</span>
            <b aria-hidden="true">↗</b>
          </button>
        ))}
      </div>
      <div className={styles.guideEntry}>
        <p>See how a paper becomes a structural comparison.</p>
        <button type="button" onClick={() => void tour(0)}>
          Start The RfaH Walkthrough <span aria-hidden="true">→</span>
        </button>
      </div>
      {data && (
        <div className={styles.results}>
          <article className={styles.paper} aria-label="Paper Details">
            <p className={styles.eyebrow}>
              {data.paper.journal || 'Publication'}{' '}
              {data.paper.year && `· ${data.paper.year}`}
            </p>
            <h2>{data.paper.title}</h2>
            <p className={styles.authors}>
              {data.paper.authors.map(displayPaperAuthor).join(', ') ||
                'Authors Not Listed'}
            </p>
            <div className={styles.actions}>
              <a href={paperUrl(data.paper)} target="_blank" rel="noreferrer">
                Read The Paper ↗
              </a>
              {data.paper.pmid && (
                <a
                  href={`https://pubmed.ncbi.nlm.nih.gov/${data.paper.pmid}/`}
                  target="_blank"
                  rel="noreferrer"
                >
                  PubMed ↗
                </a>
              )}
              <button type="button" onClick={share}>
                Copy Paper Link
              </button>
              <button type="button" onClick={download}>
                Download Source Report
              </button>
            </div>
          </article>
          <div className={styles.counts}>
            <div>
              <strong>
                {data.checks.primary === 'complete'
                  ? data.totalPrimary
                  : data.checks.primary === 'not_available'
                    ? 'Not Available'
                    : 'Unavailable'}
              </strong>
              <span>Primary Citation Matches</span>
            </div>
            <div>
              <strong>
                {data.checks.mentions === 'complete'
                  ? data.totalMentioned
                  : 'Not Checked'}
              </strong>
              <span>Explicit Full Text Links</span>
            </div>
            <div>
              <strong>{data.structures.length}</strong>
              <span>Structure Cards Available</span>
            </div>
          </div>
          <p className={styles.explanation}>
            A primary citation match connects a deposition to this paper. Full
            text links can point to structures from earlier studies or examples
            discussed by the authors. Neither label means that a structure
            supports every claim in the paper.
          </p>
          {data.checks.mentions === 'not_available' && (
            <p className={styles.notice}>
              Accessible article XML was not available. Structures mentioned
              only in the paper or its supplements may be missing.
            </p>
          )}
          {data.checks.mentions === 'complete' && (
            <p className={styles.caption}>
              Full text discovery checks explicit PDB archive links and PDB DOIs
              outside the bibliography. Bare PDB identifiers, figures, and
              supplementary files are not searched.
            </p>
          )}
          {data.warnings.map((warning) => (
            <p className={styles.notice} key={warning} role="status">
              {warning}
            </p>
          ))}
          {!!data.unresolved.length && (
            <p className={styles.notice}>
              Archive details could not be loaded for:{' '}
              {data.unresolved.join(', ')}. These links may refer to unavailable
              records or an archive outage.
            </p>
          )}
          {(!!data.warnings.length || !!data.unresolved.length) && (
            <button
              type="button"
              onClick={() =>
                void find(
                  data.paper.doi || data.paper.pmid || data.paper.pmcid!
                )
              }
            >
              Retry Paper Lookup
            </button>
          )}
          {data.truncated && (
            <p className={styles.notice}>
              Showing up to {PAPER_STRUCTURE_LIMIT} structures. This paper has
              more matches; consult the paper and RCSB for the complete set.
            </p>
          )}
          {!data.structures.length &&
            !data.warnings.length &&
            !data.unresolved.length && (
              <div className={styles.empty}>
                <h3>No Structure Links Found</h3>
                <p>
                  This lookup found the paper but no matching PDB deposits or
                  accessible explicit structure links. The paper may still
                  discuss structures. Check its data availability section and
                  supplements.
                </p>
              </div>
            )}
          {!!data.structures.length && (
            <>
              <div className={styles.toolbar}>
                <div
                  className={styles.actions}
                  role="group"
                  aria-label="Structure Link Filter"
                >
                  {[
                    ['all', 'All Structures'],
                    ['primary', 'Primary Citation'],
                    ['mentioned', 'Full Text Only'],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={filter === value}
                      onClick={() => setFilter(value as typeof filter)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className={styles.actions}>
                  <span>
                    {selected.length} Of {PAPER_OPEN_LIMIT} Selected
                  </span>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={!selected.length || !!busy}
                    onClick={() => void openStructures(selected)}
                  >
                    {selected.length > 1
                      ? 'Compare Selected Structures'
                      : 'Open Selected Structure'}
                  </button>
                  {!!selected.length && (
                    <button type="button" onClick={() => setSelected([])}>
                      Clear Selection
                    </button>
                  )}
                </div>
              </div>
              {!rows.length && (
                <p className={styles.notice}>
                  No structures match this filter. Choose All Structures to see
                  the available matches.
                </p>
              )}
              <div className={styles.structures}>
                {rows.map((s) => (
                  <article
                    key={s.id}
                    className={styles.structure}
                    data-paper-structure={s.id}
                  >
                    <div className={styles.cardTop}>
                      <a
                        href={`https://www.rcsb.org/structure/${s.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className={styles.pdb}
                      >
                        {s.id} ↗
                      </a>
                      <label>
                        <input
                          type="checkbox"
                          aria-label={`Select ${s.id}`}
                          checked={selected.includes(s.id)}
                          disabled={
                            !!busy ||
                            (!selected.includes(s.id) &&
                              selected.length >= PAPER_OPEN_LIMIT)
                          }
                          onChange={(e) =>
                            setSelected((old) =>
                              e.target.checked
                                ? [...old, s.id]
                                : old.filter((id) => id !== s.id)
                            )
                          }
                        />
                        Select
                      </label>
                    </div>
                    <div className={styles.badges}>
                      {s.relations.map((r) => (
                        <a
                          key={r.kind}
                          data-kind={r.kind}
                          href={r.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {r.kind === 'primary'
                            ? 'Primary Citation Match'
                            : 'Linked In Full Text'}{' '}
                          ↗
                        </a>
                      ))}
                    </div>
                    <h3>{s.title}</h3>
                    <p>
                      {s.methods.join(' · ') || 'Method Not Reported'}
                      {s.resolution !== null ? ` · ${s.resolution} Å` : ''}
                    </p>
                    <ul>
                      {s.proteins.map((p, i) => (
                        <li key={i}>
                          <strong>{p.name}</strong>
                          <span>
                            Chains {p.chains.join(', ') || 'Not Listed'}
                            {p.organism ? ` · ${p.organism}` : ''}
                          </span>
                          {p.accessions.map((id) => (
                            <a
                              key={id}
                              href={`https://www.uniprot.org/uniprotkb/${encodeURIComponent(id)}/entry`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {id} ↗{' '}
                            </a>
                          ))}
                        </li>
                      ))}
                    </ul>
                    <details>
                      <summary>Structure Citation And Link Evidence</summary>
                      <p>{s.citation.title || 'No Primary Citation Listed'}</p>
                      {s.citation.doi && (
                        <a
                          href={`https://doi.org/${encodeURI(s.citation.doi)}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Read Structure Citation ↗
                        </a>
                      )}
                      <p>{s.relations.map((r) => r.source).join(' · ')}</p>
                    </details>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => void openStructures([s.id])}
                    >
                      Open {s.id} In 3D
                    </button>
                  </article>
                ))}
              </div>
              <p className={styles.caption}>
                Open up to six structures at once. The viewer uses deposited
                coordinates and the first model, with a 5 MB file limit and up
                to 2,000 residues per protein chain. Larger records remain
                accessible at RCSB.
              </p>
            </>
          )}
        </div>
      )}
      {copied && (
        <p role="status" className={styles.notice}>
          {copied}
        </p>
      )}
      {workspace && (
        <div
          className={styles.workspace}
          tabIndex={-1}
          aria-label="Paper Structure Workspace"
        >
          <div className={styles.workspaceHeading}>
            <div>
              <p className={styles.eyebrow}>02 / Explore The Coordinates</p>
              <h2>
                {workspace.tour === null
                  ? `Inspect ${workspace.ids.join(' And ')}`
                  : 'RfaH: Two Observed Folds'}
              </h2>
            </div>
            <button type="button" onClick={share}>
              Copy View Link
            </button>
          </div>
          {workspace.tour !== null && (
            <aside className={styles.walkthrough} aria-label="RfaH Walkthrough">
              <p className={styles.eyebrow}>
                Curated Walkthrough · Step {workspace.tour + 1} Of 3
              </p>
              <div className={styles.steps}>
                {rfahSteps.map((step, i) => (
                  <button
                    key={step.title}
                    type="button"
                    aria-current={workspace.tour === i ? 'step' : undefined}
                    onClick={() => void tour(i)}
                  >
                    <span>0{i + 1}</span>
                    {step.title}
                  </button>
                ))}
              </div>
              <h3>{rfahSteps[workspace.tour].title}</h3>
              <p>{rfahSteps[workspace.tour].description}</p>
              <a
                href={rfahSteps[workspace.tour].source}
                target="_blank"
                rel="noreferrer"
              >
                {rfahSteps[workspace.tour].label} ↗
              </a>
              <p className={styles.caption}>
                This walkthrough uses credited domain extracts already included
                on this site. 2OUG is an earlier reference structure, not a
                deposition from the 2012 paper.
              </p>
            </aside>
          )}
          <p className={styles.caption}>
            Select residues in the viewer or sequence to inspect annotations.
            Open Edit Structures And References to change chains or add a
            protein. Shared links reopen the original structures; selections,
            camera edits, and notes are not included. Export Review saves your
            notes.
          </p>
          <Workspace key={workspace.key} initialProteins={workspace.proteins} />
        </div>
      )}
      <footer className={styles.sources}>
        <h2>Follow Every Connection Back To Its Source.</h2>
        <p>
          Paper metadata comes from Europe PMC, with Crossref as a DOI fallback.
          Structure records and coordinates come from RCSB PDB. Accessible full
          text is checked for explicit archive links and PDB DOIs, without
          generating claims about the paper.
        </p>
        <div className={styles.actions}>
          <a
            href="https://europepmc.org/RestfulWebService"
            target="_blank"
            rel="noreferrer"
          >
            Europe PMC ↗
          </a>
          <a href="https://data.rcsb.org/" target="_blank" rel="noreferrer">
            RCSB PDB ↗
          </a>
          <a href="https://www.crossref.org/" target="_blank" rel="noreferrer">
            Crossref ↗
          </a>
          <a
            href="https://irp.nih.gov/pi/lauren-porter"
            target="_blank"
            rel="noreferrer"
          >
            Dr. Lauren Porter’s Research ↗
          </a>
        </div>
      </footer>
    </section>
  );
}
