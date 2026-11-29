import { useEffect, useMemo, useRef, useState } from 'react';
import { useProteinInspectionBank } from '../lib/use-protein-inspection';
import AdditionalProteinInput from './AdditionalProteinInput';
import MultipleProteinComparison from './MultipleProteinComparison';
import type {
  ComparisonEntry,
  ComparisonEvidence,
} from '../lib/protein-multiple';
import AnnotationStructureViewer from './AnnotationStructureViewer';
import ProteinComparison from './ProteinComparison';
import ProteinAccessionSearch from './ProteinAccessionSearch';
import ProteinAccessionLoader from './ProteinAccessionLoader';
import ProteinSourcePicker from './ProteinSourcePicker';
import { referenceAccession } from '../lib/protein-reference-accession';
import { parseAccessionModel } from '../lib/protein-accession-model';
import type { ComparisonReport } from '../lib/protein-comparison';
import AnnotationTypeIcon from './AnnotationTypeIcon';
import {
  ANNOTATION_LIMITS,
  annotationPositions,
  evidenceUrl,
  mapSequence,
  neighbors,
  parseSequence,
  regionAnnotations,
  type ProteinInput,
  type ReferenceProtein,
  type Residue,
} from '../lib/protein-annotations';
import { parseProteinStructure } from '../lib/protein-input';
import styles from '../styles/ProteinAnnotations.module.css';

const title = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
export default function ProteinAnnotationExplorer({
  initialProteins = [],
}: { initialProteins?: ProteinInput[] } = {}) {
  // A parent opens a new workspace with a new React key. Seeds are applied only
  // at mount, so subsequent inspection and edits cannot reload old structures.
  const seed = useRef(initialProteins).current;
  const [ready, setReady] = useState(false);
  const [showInputs, setShowInputs] = useState(!seed.length);
  const [additionalProteins, setAdditionalProteins] = useState<
    { id: string; number: number; input: ProteinInput | null; chain: string }[]
  >(() =>
    seed.slice(2).map((input, i) => ({
      id: `protein-${i + 3}`,
      number: i + 3,
      input,
      chain: input.chains[0].id,
    }))
  );
  const nextProtein = useRef(Math.max(3, seed.length + 1));
  const inspectionBank = useProteinInspectionBank();
  const [inputRevision, setInputRevision] = useState(0);
  const [comparisonInput, setComparisonInput] = useState<ProteinInput | null>(
    seed[1] || null
  );
  const [comparisonEnabled, setComparisonEnabled] = useState(seed.length > 1);
  const [comparisonChain, setComparisonChain] = useState(
    seed[1]?.chains[0].id || ''
  );
  const [comparisonBusy, setComparisonBusy] = useState('');
  const [comparisonError, setComparisonError] = useState('');
  const comparisonOperation = useRef(0);
  const comparisonAbort = useRef<AbortController | null>(null);
  const [comparison, setComparison] = useState<ComparisonReport | null>(null);
  const [primaryInput, setInput] = useState<ProteinInput | null>(
    seed[0] || null
  );
  const [primaryChain, setPrimaryChain] = useState(seed[0]?.chains[0].id || '');
  const [inspectionProtein, setInspectionProtein] = useState<string>('primary');
  const primaryInspection = inspectionBank.get('primary');
  const comparisonInspection = inspectionBank.get('comparison');
  const allSlots = [
    { id: 'primary', number: 1, input: primaryInput, chain: primaryChain },
    {
      id: 'comparison',
      number: 2,
      input: comparisonInput,
      chain: comparisonChain,
    },
    ...additionalProteins,
  ];
  const inspectedSlot =
    (comparisonEnabled
      ? allSlots.find((slot) => slot.id === inspectionProtein && slot.input) ||
        allSlots.find((slot) => slot.input)
      : allSlots[0]) || allSlots[0];
  const inspectionSide = inspectedSlot.id;
  const inspection = inspectionBank.get(inspectionSide);
  const input = inspectedSlot.input;
  const chain = inspectedSlot.chain;
  const multiEntries = useMemo<ComparisonEntry[]>(
    () =>
      [
        { id: 'primary', number: 1, input: primaryInput, chain: primaryChain },
        {
          id: 'comparison',
          number: 2,
          input: comparisonInput,
          chain: comparisonChain,
        },
        ...additionalProteins,
      ]
        .filter((slot) => Boolean(slot.input?.pdb))
        .map((slot) => ({ ...slot, label: `Protein ${slot.number}` })),
    [
      primaryInput,
      primaryChain,
      comparisonInput,
      comparisonChain,
      additionalProteins,
    ]
  );
  const {
    reference,
    accession,
    setAccession,
    selectedKeys,
    setSelectedKeys,
    activeAnnotationId,
    selectAnnotation,
    category,
    setCategory,
    radius,
    setRadius,
    regions,
    setRegions,
    regionName,
    setRegionName,
    notes,
    setNotes,
  } = inspection;
  const inputVersions = useRef<Record<string, number>>({
    primary: 0,
    comparison: 0,
    ...Object.fromEntries(seed.slice(2).map((_, i) => [`protein-${i + 3}`, 0])),
  });
  const [hover, setHover] = useState<Residue | null>(null);
  const [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [paste, setPaste] = useState('');
  const [focus, setFocus] = useState(0);
  const inspectingLabel = `Protein ${inspectedSlot.number}`;
  const operation = useRef(0),
    abort = useRef<AbortController | null>(null),
    anchor = useRef<number | null>(null),
    dragging = useRef(false);
  const residueRefs = useRef(new Map<string, HTMLButtonElement>());
  const sequenceStrip = useRef<HTMLDivElement>(null);
  const structurePanel = useRef<HTMLDivElement>(null);
  const [viewerScroll, setViewerScroll] = useState<{
    primary: ProteinInput;
    other: ProteinInput | null;
    waitForAlignment: boolean;
  } | null>(() =>
    seed[0]
      ? {
          primary: seed[0],
          other: seed[1] || null,
          waitForAlignment: seed.length === 2,
        }
      : null
  );
  useEffect(() => {
    if (!viewerScroll) return;
    // A newer input or a mode switch cancels navigation for the old example.
    if (
      viewerScroll.primary !== primaryInput ||
      viewerScroll.other !== (comparisonEnabled ? comparisonInput : null)
    ) {
      setViewerScroll(null);
      return;
    }
    if (viewerScroll.waitForAlignment && viewerScroll.other && !comparison)
      return;
    // Wait for the new viewer and annotation selection layout to commit. The
    // canvas host has a stable height even while WebGL is still initializing.
    const frame = requestAnimationFrame(() => {
      const target = input?.pdb
        ? structurePanel.current?.querySelector<HTMLElement>('[role="img"]') ||
          structurePanel.current
        : sequenceStrip.current;
      target?.scrollIntoView({
        block: input?.pdb ? 'center' : 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
      });
      setViewerScroll(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [
    viewerScroll,
    primaryInput,
    comparisonInput,
    comparisonEnabled,
    comparison,
    input,
  ]);
  useEffect(() => {
    // Range anchors and hover belong to the displayed sequence, including when
    // Annotation View temporarily returns inspection to Protein 1.
    setHover(null);
    anchor.current = null;
    dragging.current = false;
  }, [input, chain, inspectionSide]);
  useEffect(() => {
    // Retain the stable ref objects so cleanup invalidates the latest request.
    const comparisonRequests = comparisonOperation;
    const comparisonController = comparisonAbort;
    setReady(true);
    const stop = () => {
      dragging.current = false;
    };
    window.addEventListener('pointerup', stop);
    window.addEventListener('blur', stop);
    return () => {
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('blur', stop);
      abort.current?.abort();
      comparisonRequests.current++;
      comparisonController.current?.abort();
    };
  }, []);
  const residues = useMemo(
    () => input?.chains.find((c) => c.id === chain)?.residues || [],
    [input, chain]
  );
  const sequence = useMemo(
    () => residues.map((r) => r.letter).join(''),
    [residues]
  );
  const primaryMapping = useMemo(() => {
    const sequence = primaryInput?.chains
      .find((c) => c.id === primaryChain)
      ?.residues.map((r) => r.letter)
      .join('');
    return primaryInspection.reference && sequence
      ? mapSequence(sequence, primaryInspection.reference.sequence)
      : null;
  }, [primaryInput, primaryChain, primaryInspection.reference]);
  const comparisonMapping = useMemo(() => {
    const sequence = comparisonInput?.chains
      .find((c) => c.id === comparisonChain)
      ?.residues.map((r) => r.letter)
      .join('');
    return comparisonInspection.reference && sequence
      ? mapSequence(sequence, comparisonInspection.reference.sequence)
      : null;
  }, [comparisonInput, comparisonChain, comparisonInspection.reference]);
  const evidenceCache = useRef(
    new Map<
      string,
      {
        input: ProteinInput;
        chain: string;
        reference: ReferenceProtein | null;
        evidence: ComparisonEvidence;
      }
    >()
  );
  for (const id of evidenceCache.current.keys())
    if (!allSlots.some((slot) => slot.id === id))
      evidenceCache.current.delete(id);
  const multiEvidence = Object.fromEntries(
    allSlots
      .filter((slot) => slot.input)
      .map((slot) => {
        const ref = inspectionBank.get(slot.id).reference,
          previous = evidenceCache.current.get(slot.id);
        if (
          previous?.input === slot.input &&
          previous.chain === slot.chain &&
          previous.reference === ref
        )
          return [slot.id, previous.evidence];
        const sequence = slot.input.chains
          .find((c) => c.id === slot.chain)
          ?.residues.map((r) => r.letter)
          .join('');
        const mapping =
          slot.id === 'primary'
            ? primaryMapping
            : slot.id === 'comparison'
              ? comparisonMapping
              : ref && sequence
                ? mapSequence(sequence, ref.sequence)
                : null;
        const evidence = { reference: ref, mapping };
        evidenceCache.current.set(slot.id, {
          input: slot.input,
          chain: slot.chain,
          reference: ref,
          evidence,
        });
        return [slot.id, evidence];
      })
  );
  const mapping = multiEvidence[inspectionSide]?.mapping || null;
  const selected = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const mapped = useMemo(
    () =>
      reference && mapping?.usable
        ? reference.annotations.filter(
            (a) => annotationPositions(a, residues, mapping).length > 0
          )
        : [],
    [reference, mapping, residues]
  );
  const annotated = useMemo(
    () =>
      new Set(
        mapping
          ? mapped
              .filter((a) => category === 'All' || a.category === category)
              .flatMap((a) =>
                annotationPositions(a, residues, mapping).map((r) => r.key)
              )
          : []
      ),
    [mapped, residues, mapping, category]
  );
  const relevant = useMemo(
    () =>
      selected.size && mapping
        ? regionAnnotations(mapped, residues, mapping, selected)
        : mapped,
    [mapped, residues, mapping, selected]
  );
  const categories = useMemo(
    () => [...new Set(mapped.map((a) => a.category))].sort(),
    [mapped]
  );
  const displayed = relevant.filter(
    (a) => category === 'All' || a.category === category
  );
  const autoReference = (
    side: string,
    protein: ProteinInput | null,
    chain: string
  ) => {
    const id = referenceAccession(protein, chain);
    if (id) void inspectionBank.get(side).retrieveReference(id);
  };
  useEffect(() => {
    seed.forEach((protein, index) => {
      autoReference(
        index === 0
          ? 'primary'
          : index === 1
            ? 'comparison'
            : `protein-${index + 1}`,
        protein,
        protein.chains[0].id
      );
    });
    // Each seeded workspace mounts independently, including a Strict Mode retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);
  const enableComparison = () => {
    setComparisonEnabled(true);
    if (!primaryInspection.reference && !primaryInspection.referenceLoading)
      autoReference('primary', primaryInput, primaryChain);
    if (
      !comparisonInspection.reference &&
      !comparisonInspection.referenceLoading
    )
      autoReference('comparison', comparisonInput, comparisonChain);
  };
  const replaceInput = (
    next: ProteinInput,
    ref: ReferenceProtein | null = null,
    keepComparison = false
  ) => {
    setInputRevision((v) => v + 1);
    if (!keepComparison) {
      removeComparison();
      setComparisonEnabled(false);
      for (const slot of additionalProteins) {
        inspectionBank.remove(slot.id);
        delete inputVersions.current[slot.id];
      }
      setAdditionalProteins([]);
    }
    setComparison(null);
    inputVersions.current.primary++;
    setInput(next);
    setPrimaryChain(next.chains[0].id);
    primaryInspection.reset(
      ref,
      ref?.accession || next.suggestedAccession || ''
    );
    setInspectionProtein('primary');
    if (!ref && keepComparison)
      autoReference('primary', next, next.chains[0].id);
    setHover(null);
    anchor.current = null;
  };
  const run = async (
    label: string,
    task: (signal: AbortSignal, current: () => boolean) => Promise<void>
  ) => {
    const id = ++operation.current;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setBusy(label);
    setError('');
    try {
      await task(
        controller.signal,
        () => operation.current === id && !controller.signal.aborted
      );
    } catch (e) {
      if (operation.current === id && !controller.signal.aborted)
        setError(
          e instanceof Error ? e.message : 'The protein could not be opened.'
        );
    } finally {
      if (operation.current === id) setBusy('');
    }
  };
  const get = async (url: string, signal: AbortSignal) => {
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new Error(
        data?.error || 'The data could not be loaded. Try again shortly.'
      );
    }
    return response;
  };
  const cancelPrimaryLoad = () => {
    operation.current++;
    abort.current?.abort();
    setBusy('');
    setError('');
  };
  const loadFile = (file?: File) => {
    if (!file) return;
    void run('Opening Your File…', async (_, current) => {
      if (file.size > ANNOTATION_LIMITS.bytes)
        throw new Error('Choose a file up to 5 MB.');
      const text = new TextDecoder('utf-8', { fatal: true }).decode(
        await file.arrayBuffer()
      );
      const next = /\.(pdb|cif|mmcif)$/i.test(file.name)
        ? parseProteinStructure(text, file.name)
        : /\.(fa|fasta|faa|txt)$/i.test(file.name)
          ? parseSequence(text, file.name)
          : null;
      if (!next) throw new Error('Choose PDB, mmCIF, or a protein FASTA file.');
      if (current()) {
        replaceInput(next, null, comparisonEnabled);
      }
    });
  };
  const cancelComparisonLoad = () => {
    comparisonOperation.current++;
    comparisonAbort.current?.abort();
    setComparisonBusy('');
    setComparisonError('');
  };
  const removeComparison = () => {
    cancelComparisonLoad();
    inputVersions.current.comparison++;
    comparisonInspection.reset();
    setInspectionProtein('primary');
    setComparisonInput(null);
    setComparisonChain('');
    setComparison(null);
    setComparisonBusy('');
    setComparisonError('');
  };
  const loadComparisonFile = async (file?: File) => {
    if (!file) return;
    removeComparison();
    const id = comparisonOperation.current;
    setComparisonBusy('Opening Protein 2…');
    try {
      if (file.size > ANNOTATION_LIMITS.bytes)
        throw new Error('Choose a comparison structure up to 5 MB.');
      if (!/\.(pdb|cif|mmcif)$/i.test(file.name))
        throw new Error('Protein 2 needs a PDB or mmCIF structure.');
      const text = new TextDecoder('utf-8', { fatal: true }).decode(
        await file.arrayBuffer()
      );
      if (comparisonOperation.current !== id) return;
      const next = parseProteinStructure(text, file.name);
      inputVersions.current.comparison++;
      comparisonInspection.reset(null, next.suggestedAccession || '');
      setComparisonInput(next);
      setComparisonChain(next.chains[0].id);
      autoReference('comparison', next, next.chains[0].id);
    } catch (e) {
      if (comparisonOperation.current === id)
        setComparisonError(
          e instanceof Error ? e.message : 'Protein 2 could not be opened.'
        );
    } finally {
      if (comparisonOperation.current === id) setComparisonBusy('');
    }
  };
  const fetchAccessionStructure = async (id: string, signal: AbortSignal) => {
    const data = await (
      await get(
        `/api/protein-annotations?kind=model&id=${encodeURIComponent(id)}`,
        signal
      )
    ).json();
    return parseAccessionModel(id, data);
  };
  const loadPrimaryAccession = (id: string) =>
    void run('Loading Protein 1 From UniProt…', async (signal, current) => {
      const next = await fetchAccessionStructure(id, signal);
      if (current()) {
        replaceInput(next, null, true);
      }
    });
  const loadComparisonAccession = async (id: string) => {
    cancelComparisonLoad();
    const request = comparisonOperation.current;
    const controller = new AbortController();
    comparisonAbort.current = controller;
    setComparisonBusy('Loading Protein 2 From UniProt…');
    try {
      const next = await fetchAccessionStructure(id, controller.signal);
      if (comparisonOperation.current !== request || controller.signal.aborted)
        return;
      inputVersions.current.comparison++;
      comparisonInspection.reset(null, next.suggestedAccession || '');
      setComparisonInput(next);
      setComparisonChain(next.chains[0].id);
      autoReference('comparison', next, next.chains[0].id);
      setComparison(null);
    } catch (error) {
      if (comparisonOperation.current === request && !controller.signal.aborted)
        setComparisonError(
          error instanceof Error
            ? error.message
            : 'The model could not be loaded.'
        );
    } finally {
      if (comparisonOperation.current === request) setComparisonBusy('');
    }
  };
  const openReferenceProtein = (data: ReferenceProtein) => {
    replaceInput(
      {
        ...parseSequence(data.sequence, data.name),
        suggestedAccession: data.accession,
        origin: `UniProt ${data.accession}, ${data.organism}. Reference sequence.`,
      },
      data
    );
    primaryInspection.setAccession(data.accession);
    setError('');
  };
  const loadReference = (asNewProtein = false) => {
    const target = inspectionSide;
    const version = inputVersions.current[target];
    void inspection.retrieveReference(accession).then((data) => {
      if (
        data &&
        inputVersions.current[target] === version &&
        target === 'primary' &&
        (!input || asNewProtein)
      )
        openReferenceProtein(data);
    });
  };
  const loadExample = () =>
    void run('Opening Lysozyme…', async (signal, current) => {
      const [structure, data] = await Promise.all([
        get('/tools/protein-annotations/1LYZ.pdb', signal).then((r) =>
          r.text()
        ),
        get('/tools/protein-annotations/P00698.json', signal).then((r) =>
          r.json()
        ),
      ]);
      if (current()) {
        const next = {
          ...parseProteinStructure(structure, '1LYZ.pdb'),
          origin: 'RCSB PDB 1LYZ, chicken lysozyme. Bundled public structure.',
        };
        replaceInput(next, data);
        primaryInspection.setAccession('P00698');
        setViewerScroll({
          primary: next,
          other: null,
          waitForAlignment: false,
        });
      }
    });
  const loadComparisonExample = () =>
    void run('Opening The RfaH States…', async (signal, current) => {
      const [alpha, beta] = await Promise.all([
        get('/structures/rfah/2OUG-CTD.pdb', signal).then((r) => r.text()),
        get('/structures/rfah/2LCL-CTD.pdb', signal).then((r) => r.text()),
      ]);
      const primary = {
        ...parseProteinStructure(alpha, 'RfaH 2OUG CTD.pdb'),
        // https://www.rcsb.org/structure/2OUG
        suggestedAccession: 'P0AFW0',
        origin:
          'RfaH C terminal domain from PDB 2OUG, chain A, observed residues 115 to 156. Alpha helical state.',
      };
      const secondary = {
        ...parseProteinStructure(beta, 'RfaH 2LCL CTD.pdb'),
        // https://www.rcsb.org/structure/2LCL
        suggestedAccession: 'P0AFW0',
        origin:
          'Isolated RfaH C terminal domain from PDB 2LCL, first NMR model. Beta barrel state.',
      };
      if (current()) {
        replaceInput(primary);
        setComparisonInput(secondary);
        setComparisonChain(secondary.chains[0].id);
        setComparisonEnabled(true);
        autoReference('primary', primary, primary.chains[0].id);
        autoReference('comparison', secondary, secondary.chains[0].id);
        setViewerScroll({ primary, other: secondary, waitForAlignment: true });
      }
    });
  const loadModel = () =>
    void run(
      'Retrieving An Existing AlphaFold Model…',
      async (signal, current) => {
        if (
          !reference ||
          sequence !== reference.sequence ||
          input?.kind !== 'sequence'
        )
          throw new Error(
            'An existing model can only be loaded for an exact reference sequence. Upload your own structure for a variant or fragment.'
          );
        const data = await (
          await get(
            `/api/protein-annotations?kind=model&id=${reference.accession}`,
            signal
          )
        ).json();
        if (data.sequence !== sequence)
          throw new Error(
            'The available model uses a different sequence version. Upload a matching structure instead.'
          );
        const next = {
          ...parseProteinStructure(data.text, data.name),
          origin: data.label,
        };
        if (
          next.chains.length !== 1 ||
          next.chains[0].residues.map((r) => r.letter).join('') !== sequence
        )
          throw new Error(
            'The model coordinates do not cover this exact sequence. Upload a matching structure instead.'
          );
        if (current()) replaceInput(next, reference, comparisonEnabled);
      }
    );
  const switchProteinChain = (side: string, id: string) => {
    setComparison(null);
    if (side === 'primary') setPrimaryChain(id);
    else if (side === 'comparison') setComparisonChain(id);
    else
      setAdditionalProteins((old) =>
        old.map((slot) => (slot.id === side ? { ...slot, chain: id } : slot))
      );
    const state = inspectionBank.get(side);
    state.setSelectedKeys([]);
    state.setCategory('All');
    if (comparisonEnabled) {
      const protein = allSlots.find((slot) => slot.id === side)?.input;
      state.clearReference(referenceAccession(protein, id) || '');
      autoReference(side, protein, id);
    }
    setHover(null);
    anchor.current = null;
    dragging.current = false;
  };
  const switchChain = (id: string) => switchProteinChain(inspectionSide, id);
  const switchInspection = (side: string) => {
    setInspectionProtein(side);
    setHover(null);
    anchor.current = null;
    dragging.current = false;
  };
  const revealResidue = (key: string) => {
    const strip = sequenceStrip.current,
      residue = residueRefs.current.get(key);
    if (!strip || !residue) return;
    strip.scrollTo({
      left: residue.offsetLeft - (strip.clientWidth - residue.offsetWidth) / 2,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    });
  };
  const highlightAnnotation = (id: string, hits: Residue[]) => {
    if (!hits.length) return;
    selectAnnotation(
      id,
      hits.map((r) => r.key)
    );
    setHover(null);
    anchor.current = null;
    revealResidue(hits[0].key);
    if (input?.pdb) setFocus((v) => v + 1);
    setViewerScroll({
      primary: primaryInput,
      other: comparisonEnabled ? comparisonInput : null,
      waitForAlignment: false,
    });
  };
  const pick = (key: string, add: boolean) => {
    const target = input?.chains.find((c) =>
      c.residues.some((r) => r.key === key)
    );
    if (!target) return;
    if (target.id !== chain) {
      switchChain(target.id);
      setSelectedKeys([key]);
    } else
      setSelectedKeys((old) =>
        add
          ? old.includes(key)
            ? old.filter((k) => k !== key)
            : [...old, key]
          : [key]
      );
    anchor.current = target.residues.findIndex((r) => r.key === key);
    if (target.id === chain) revealResidue(key);
  };
  const pickSequence = (index: number, range: boolean, add: boolean) => {
    if (range && anchor.current != null)
      setSelectedKeys(
        residues
          .slice(
            Math.min(anchor.current, index),
            Math.max(anchor.current, index) + 1
          )
          .map((r) => r.key)
      );
    else {
      anchor.current = index;
      const key = residues[index].key;
      setSelectedKeys((old) =>
        add
          ? old.includes(key)
            ? old.filter((k) => k !== key)
            : [...old, key]
          : [key]
      );
    }
  };
  const exportRegion = () => {
    const document = {
      schema: 'protein-annotation-review-1.0',
      inspectedProtein: inspectionSide,
      proteins: {
        primary: {
          name: primaryInput?.name,
          chain: primaryChain,
          reference: primaryInspection.reference,
          selectedKeys: primaryInspection.selectedKeys,
          savedRegions: primaryInspection.regions,
          draftNotes: primaryInspection.notes,
        },
        comparison: comparisonInput
          ? {
              name: comparisonInput.name,
              chain: comparisonChain,
              reference: comparisonInspection.reference,
              selectedKeys: comparisonInspection.selectedKeys,
              savedRegions: comparisonInspection.regions,
              draftNotes: comparisonInspection.notes,
            }
          : null,
      },
      additionalProteins: additionalProteins.map((slot) => ({
        id: slot.id,
        name: slot.input?.name,
        chain: slot.chain,
        reference: inspectionBank.get(slot.id).reference,
        selectedKeys: inspectionBank.get(slot.id).selectedKeys,
        savedRegions: inspectionBank.get(slot.id).regions,
        draftNotes: inspectionBank.get(slot.id).notes,
      })),
      exportedAt: new Date().toISOString(),
      input: {
        name: input.name,
        kind: input.kind,
        origin: input.origin,
        chains: input.chains,
      },
      chain,
      residues,
      selectedResidues: residues.filter((r) => selected.has(r.key)),
      mapping,
      reference,
      savedRegions: regions,
      comparison,
      note: 'Annotations describe the cited reference. Mapping is not experimental validation of the uploaded protein. Neighborhoods use alpha carbon distances within the selected chain.',
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(document, null, 2)], {
        type: 'application/json',
      })
    );
    const link = window.document.createElement('a');
    link.href = url;
    link.download = 'protein-annotation-review.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const referenceStatus = (
    state: typeof primaryInspection,
    label: string,
    retry = () => {
      void state.retrieveReference(state.accession);
    }
  ) =>
    state.referenceLoading ? (
      <p role="status" className={styles.small}>
        Loading {label} Annotations…
      </p>
    ) : state.referenceError ? (
      <div role="alert" className={styles.mappingWarning}>
        <p>
          {label} Annotations: {state.referenceError}
        </p>
        <button type="button" onClick={retry}>
          Retry {label} Annotations
        </button>
      </div>
    ) : null;
  const inspectionControls =
    comparisonEnabled && allSlots.filter((slot) => slot.input).length > 1 ? (
      <div
        className={styles.inspectionControls}
        role="group"
        aria-label="Protein To Inspect"
      >
        {allSlots
          .filter((slot) => slot.input)
          .map(({ id: side, number }) => (
            <button
              key={side}
              type="button"
              aria-pressed={inspectionSide === side}
              onClick={() => switchInspection(side)}
            >
              Inspect Protein {number}
            </button>
          ))}
        <p className={styles.small}>
          Sequence, selections, annotations, and notes follow {inspectingLabel}.
          Selections stay attached to the inspected protein.
        </p>
      </div>
    ) : null;
  const referenceControls = (
    <>
      <p className={styles.eyebrow}>02 / Reference Annotations</p>
      <h2>Connect A Reference Protein.</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadReference();
        }}
      >
        <label htmlFor="protein-accession">UniProt Accession</label>
        <ProteinAccessionSearch
          key={inspectionSide}
          id="protein-accession"
          value={accession}
          disabled={!ready || Boolean(busy)}
          onChange={setAccession}
        >
          <button
            className={styles.primary}
            disabled={
              !ready ||
              Boolean(busy) ||
              inspection.referenceLoading ||
              !accession.trim()
            }
          >
            Load Annotations
          </button>
        </ProteinAccessionSearch>
        {input && inspectionSide === 'primary' && (
          <button
            className={styles.newProtein}
            type="button"
            disabled={
              !ready ||
              Boolean(busy) ||
              inspection.referenceLoading ||
              !accession.trim()
            }
            onClick={() => loadReference(true)}
          >
            Open As New Protein
          </button>
        )}
      </form>
      <p className={styles.small}>
        {comparisonEnabled
          ? `Annotations load automatically for ${inspectingLabel} when a UniProt accession is available. You can enter a different reference here. Use the protein’s upload card to replace its structure.`
          : input
            ? 'Load Annotations compares the reference with your current protein. Open As New Protein replaces it with the reference sequence and clears the current selection and notes.'
            : 'Enter an accession to open its reference sequence and annotations. You can then load its existing AlphaFold structure.'}
      </p>
      {input && (
        <div
          className={styles.proteinContext}
          aria-label="Loaded Protein And Reference"
        >
          <p>
            <strong>Currently Viewing:</strong> {input.name} · Chain{' '}
            {chain || 'Unnamed'} · {residues.length} Residues
          </p>
          <p>
            <strong>Annotations From:</strong>{' '}
            {reference
              ? `${reference.name} (${reference.accession})`
              : 'No Reference Loaded'}
          </p>
        </div>
      )}
    </>
  );
  return (
    <section
      className={styles.explorer}
      aria-label="Protein Annotation Explorer"
    >
      {!ready && (
        <p className={styles.status}>
          Enable JavaScript to open proteins, select residues, and retrieve
          annotations.
        </p>
      )}
      {seed.length > 0 && (
        <button
          type="button"
          aria-expanded={showInputs}
          onClick={() => setShowInputs((value) => !value)}
          style={{ marginBottom: '1.5rem' }}
        >
          {' '}
          {showInputs ? 'Hide' : 'Edit'} Structures And References
        </button>
      )}
      <div hidden={!showInputs}>
        <div
          className={styles.entryModes}
          role="group"
          aria-label="Explorer Mode"
        >
          {[
            {
              compare: false,
              name: 'Annotation View',
              scope: 'One Protein',
              description:
                'Explore published features on a sequence and its 3D structure.',
            },
            {
              compare: true,
              name: 'Compare Structures',
              scope: 'Multiple Proteins',
              description:
                'Align structures to a common reference, overlay their folds, and inspect residue differences.',
            },
          ].map((mode) => (
            <button
              key={mode.name}
              type="button"
              data-mode={mode.compare ? 'comparison' : 'annotation'}
              aria-label={mode.name}
              aria-describedby={`protein-mode-${mode.compare ? 'comparison' : 'annotation'}`}
              aria-pressed={comparisonEnabled === mode.compare}
              onClick={
                mode.compare
                  ? enableComparison
                  : () => setComparisonEnabled(false)
              }
            >
              <span className={styles.modeCardTop}>
                <svg
                  className={styles.modeIcon}
                  viewBox="0 0 64 48"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path
                    d="M6 35C13 35 8 8 20 10S18 40 30 37 28 9 41 11 43 35 56 19"
                    stroke="#83caff"
                    strokeWidth="3"
                  />
                  {mode.compare ? (
                    <path
                      d="M6 29C15 32 10 4 22 6S22 34 33 32 33 5 45 8 47 30 58 14"
                      stroke="#f6b989"
                      strokeWidth="3"
                    />
                  ) : (
                    <>
                      <circle
                        cx="31"
                        cy="25"
                        r="12"
                        stroke="#8fe3d7"
                        strokeWidth="2"
                      />
                      <path
                        d="m40 34 9 9M29 25h4m-2-2v4"
                        stroke="#8fe3d7"
                        strokeWidth="2"
                      />
                    </>
                  )}
                </svg>
                <span className={styles.modeState}>
                  {comparisonEnabled === mode.compare
                    ? '✓ Selected'
                    : mode.scope}
                </span>
              </span>
              <strong>{mode.name}</strong>
              <span
                id={`protein-mode-${mode.compare ? 'comparison' : 'annotation'}`}
                className={styles.modeDescription}
              >
                {mode.description}
              </span>
            </button>
          ))}
        </div>
        <div className={styles.examples}>
          <button
            className={styles.example}
            onClick={comparisonEnabled ? loadComparisonExample : loadExample}
            disabled={!ready || Boolean(busy)}
          >
            {comparisonEnabled ? 'Compare RfaH States' : 'Try Lysozyme'}{' '}
            <span aria-hidden="true">↗</span>
          </button>
        </div>
        <div
          className={`${styles.setup} ${styles.comparisonSetup} ${!comparisonEnabled ? styles.singleSetup : ''}`}
        >
          <header className={styles.comparisonSetupHeading}>
            <p className={styles.eyebrow}>
              {comparisonEnabled
                ? '01 / Comparison Inputs'
                : '01 / Your Protein'}
            </p>
            <h2>
              {comparisonEnabled ? 'Load Your Proteins.' : 'Load Your Protein.'}
            </h2>
            <p className={styles.small}>
              {comparisonEnabled
                ? 'Choose a source for each protein. Alignment and available annotations load automatically.'
                : 'Upload your own structure or load an existing prediction with its UniProt accession.'}
            </p>
          </header>
          <div
            className={`${styles.inputPanel} ${comparisonEnabled ? styles.primaryProtein : ''}`}
            role="group"
            aria-label={comparisonEnabled ? 'Protein 1 Input' : 'Protein Input'}
          >
            {comparisonEnabled && (
              <h3 className={styles.proteinSlotHeading}>
                Protein 1{' '}
                <span>
                  {additionalProteins.length ? 'Structure' : 'Primary'}
                </span>
              </h3>
            )}
            <ProteinSourcePicker
              slot={1}
              onChange={cancelPrimaryLoad}
              upload={
                <>
                  <label htmlFor="protein-upload">Upload Protein</label>
                  <input
                    id="protein-upload"
                    type="file"
                    accept=".pdb,.cif,.mmcif,.fasta,.fa,.faa,.txt"
                    disabled={!ready || Boolean(busy)}
                    onChange={(e) => {
                      loadFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <p className={styles.small}>
                    PDB, mmCIF, or one FASTA sequence. Up to 5 MB and 2,000
                    residues per chain.
                  </p>
                  <details>
                    <summary>Paste A Sequence</summary>
                    <label htmlFor="protein-sequence">
                      Protein Sequence Or FASTA
                    </label>
                    <textarea
                      id="protein-sequence"
                      value={paste}
                      maxLength={6000}
                      onChange={(e) => setPaste(e.target.value)}
                      placeholder="Paste amino acid letters here"
                      rows={4}
                    />
                    <button
                      disabled={!ready || Boolean(busy) || !paste.trim()}
                      onClick={() => {
                        setError('');
                        try {
                          const next = parseSequence(paste);
                          replaceInput(next, null, comparisonEnabled);
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      Open Sequence
                    </button>
                  </details>
                </>
              }
              accession={
                <ProteinAccessionLoader
                  slot={1}
                  disabled={!ready || Boolean(busy)}
                  loading={busy === 'Loading Protein 1 From UniProt…'}
                  onLoad={loadPrimaryAccession}
                  onCancel={cancelPrimaryLoad}
                />
              }
            />
            {busy && <p role="status">{busy}</p>}
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
            {referenceStatus(primaryInspection, 'Protein 1')}
            {primaryInput && (
              <>
                <p className={styles.loadedFile}>
                  <strong>{primaryInput?.name || 'No Structure Loaded'}</strong>
                  <br />
                  {primaryInput?.pdb
                    ? 'Structure Ready'
                    : primaryInput
                      ? 'Sequence Loaded · Add Coordinates To Align'
                      : 'Upload A Structure Or Load An Accession'}
                </p>
                {primaryInput?.origin && (
                  <details className={styles.sourceDetails}>
                    <summary>Structure Source</summary>
                    <p className={styles.small}>{primaryInput.origin}</p>
                  </details>
                )}
                {primaryInput && (
                  <label>
                    Primary Chain
                    <select
                      value={primaryChain}
                      onChange={(e) =>
                        switchProteinChain('primary', e.target.value)
                      }
                    >
                      {primaryInput.chains.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id || 'Unnamed'} · {c.residues.length} Residues
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
          </div>
          <div
            hidden={!comparisonEnabled}
            className={`${styles.inputPanel} ${styles.secondaryProtein}`}
            role="group"
            aria-label="Protein 2 Input"
          >
            <h3 className={styles.proteinSlotHeading}>
              Protein 2{' '}
              <span>
                {additionalProteins.length ? 'Structure' : 'Comparison'}
              </span>
            </h3>
            <ProteinSourcePicker
              slot={2}
              onChange={cancelComparisonLoad}
              upload={
                <>
                  <label htmlFor="comparison-upload">
                    Comparison Structure
                  </label>
                  <input
                    id="comparison-upload"
                    type="file"
                    accept=".pdb,.cif,.mmcif"
                    disabled={!ready}
                    onChange={(e) => {
                      void loadComparisonFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <p className={styles.small}>
                    PDB or mmCIF. Up to 5 MB and 2,000 residues per chain. This
                    structure joins the comparison below.
                  </p>
                </>
              }
              accession={
                <ProteinAccessionLoader
                  slot={2}
                  disabled={!ready}
                  loading={comparisonBusy === 'Loading Protein 2 From UniProt…'}
                  onLoad={(id) => {
                    void loadComparisonAccession(id);
                  }}
                  onCancel={cancelComparisonLoad}
                />
              }
            />
            <p className={styles.loadedFile}>
              <strong>{comparisonInput?.name || 'No Structure Loaded'}</strong>
              <br />
              {comparisonInput
                ? 'Structure Ready'
                : 'Upload A Structure Or Load An Accession'}
            </p>
            {referenceStatus(comparisonInspection, 'Protein 2')}
            {comparisonInput?.origin && (
              <details className={styles.sourceDetails}>
                <summary>Structure Source</summary>
                <p className={styles.small}>{comparisonInput.origin}</p>
              </details>
            )}
            {comparisonInput && (
              <>
                <label>
                  Comparison Chain
                  <select
                    value={comparisonChain}
                    onChange={(e) =>
                      switchProteinChain('comparison', e.target.value)
                    }
                  >
                    {comparisonInput.chains.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.id || 'Unnamed'} · {c.residues.length} Residues
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" onClick={removeComparison}>
                  Remove Comparison
                </button>
              </>
            )}
            {comparisonBusy && <p role="status">{comparisonBusy}</p>}
            {comparisonError && (
              <p role="alert" className={styles.error}>
                {comparisonError}
              </p>
            )}
          </div>
          {additionalProteins.map((slot) => (
            <AdditionalProteinInput
              key={slot.id}
              hidden={!comparisonEnabled}
              number={slot.number}
              input={slot.input}
              chain={slot.chain}
              onLoad={(next) => {
                inputVersions.current[slot.id] =
                  (inputVersions.current[slot.id] || 0) + 1;
                inspectionBank
                  .get(slot.id)
                  .reset(null, next.suggestedAccession || '');
                setAdditionalProteins((old) =>
                  old.map((item) =>
                    item.id === slot.id
                      ? { ...item, input: next, chain: next.chains[0].id }
                      : item
                  )
                );
                autoReference(slot.id, next, next.chains[0].id);
              }}
              onChain={(id) => switchProteinChain(slot.id, id)}
              onRemove={() => {
                inspectionBank.remove(slot.id);
                delete inputVersions.current[slot.id];
                setAdditionalProteins((old) =>
                  old.filter((item) => item.id !== slot.id)
                );
                if (inspectionProtein === slot.id) switchInspection('primary');
              }}
            >
              {referenceStatus(
                inspectionBank.get(slot.id),
                `Protein ${slot.number}`
              )}
            </AdditionalProteinInput>
          ))}
          {comparisonEnabled && (
            <div className={styles.addProtein}>
              <button
                type="button"
                onClick={() => {
                  const number = nextProtein.current++,
                    id = `protein-${number}`;
                  inputVersions.current[id] = 0;
                  setAdditionalProteins((old) => [
                    ...old,
                    { id, number, input: null, chain: '' },
                  ]);
                }}
              >
                Add Protein
              </button>
              <p className={styles.small}>
                Add more structures to the same overlay. Each is aligned
                independently to your chosen reference. Larger sets use more of
                your device’s memory.
              </p>
            </div>
          )}
          <div className={`${styles.inputPanel} ${styles.referencePanel}`}>
            <details>
              <summary>
                {comparisonEnabled
                  ? `Reference Annotations For ${inspectingLabel}`
                  : 'Reference Annotations'}
              </summary>
              {referenceControls}
            </details>
          </div>
        </div>
      </div>
      {comparisonEnabled && (
        <div className={styles.comparisonNext}>
          <p role="status">
            {multiEntries.length >= 2
              ? `${multiEntries.length} Structures Ready. Your Alignments Appear Below.`
              : !primaryInput?.pdb
                ? 'Add Coordinates For Protein 1 To Continue.'
                : 'Add Protein 2 To Start The Comparison.'}
          </p>
          <button
            type="button"
            disabled={multiEntries.length < 2}
            onClick={() => {
              structurePanel.current?.scrollIntoView({
                behavior: window.matchMedia('(prefers-reduced-motion: reduce)')
                  .matches
                  ? 'auto'
                  : 'smooth',
                block: 'start',
              });
              structurePanel.current?.focus({ preventScroll: true });
            }}
          >
            View Comparison ↓
          </button>
        </div>
      )}
      <p className={styles.privacy}>
        Your uploaded sequence and coordinates stay in this tab. Annotation
        lookups send only the accession to this website, UniProt, and InterPro.
        Loading an existing model requests it from AlphaFold DB. No structure
        prediction runs here.
      </p>
      {!input && (
        <div className={styles.welcome}>
          <span className={styles.orbit} aria-hidden="true">
            ◎
          </span>
          <div>
            <h2>
              {comparisonEnabled
                ? 'See Where Two Structures Differ.'
                : 'Follow A Region From Sequence To Structure.'}
            </h2>
            <p>
              {comparisonEnabled
                ? 'Load proteins to align their structures. Compare residue positions, toggle structures in the overlay, and inspect each protein’s annotations.'
                : 'Select residues to inspect binding sites, catalytic features, domains, modifications, and published variants. Try lysozyme to explore a real example with known catalytic residues.'}
            </p>
          </div>
        </div>
      )}
      {input && (
        <>
          <div className={styles.heading}>
            <div>
              <p className={styles.eyebrow}>
                03 /{' '}
                {comparisonEnabled
                  ? `Inspecting ${inspectingLabel}`
                  : 'Explore Your Protein'}
              </p>
              <h2>{input.name}</h2>
              <p className={styles.small}>
                {input.kind === 'structure'
                  ? 'First coordinate model · Observed protein residues · Original residue labels'
                  : 'Sequence view · Positions start at 1'}
                {input.origin && (
                  <>
                    <br />
                    {input.origin}
                  </>
                )}
              </p>
            </div>
            <div className={styles.inline}>
              <button onClick={exportRegion}>Export Review</button>
              <button
                disabled={!ready || Boolean(busy)}
                onClick={() => {
                  if (inspectionSide === 'comparison') {
                    removeComparison();
                    return;
                  }
                  if (inspectionSide !== 'primary') {
                    inspectionBank.remove(inspectionSide);
                    delete inputVersions.current[inspectionSide];
                    setAdditionalProteins((old) =>
                      old.filter((slot) => slot.id !== inspectionSide)
                    );
                    switchInspection('primary');
                    return;
                  }
                  if (additionalProteins.length > 0) {
                    cancelPrimaryLoad();
                    inputVersions.current.primary++;
                    primaryInspection.reset();
                    setInput(null);
                    setComparison(null);
                    switchInspection('comparison');
                    return;
                  }

                  inputVersions.current.primary++;
                  primaryInspection.reset();
                  setInput(null);
                  removeComparison();
                  setComparison(null);
                  setError('');
                }}
              >
                Clear Protein
              </button>
            </div>
          </div>
          <div className={styles.workspace}>
            <div className={styles.visualColumn}>
              <div
                ref={structurePanel}
                tabIndex={-1}
                className={`${styles.panel} ${styles.structurePanel}`}
              >
                {!comparisonEnabled && (
                  <div className={styles.toolbar}>
                    <label>
                      Chain
                      <select
                        value={chain}
                        onChange={(e) => switchChain(e.target.value)}
                      >
                        {input.chains.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.id || 'Unnamed Chain'} ({c.residues.length}{' '}
                            Residues)
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className={styles.hover} aria-live="polite">
                      {hover
                        ? `${hover.name} ${hover.number} · ${hover.chain || 'Unnamed Chain'}`
                        : 'Hover To Inspect A Residue'}
                    </div>
                  </div>
                )}
                {input.pdb ? (
                  additionalProteins.length > 0 ? (
                    <>
                      <div hidden={!comparisonEnabled}>
                        <MultipleProteinComparison
                          enabled={comparisonEnabled}
                          entries={multiEntries}
                          inspectionId={inspectionSide}
                          evidence={multiEvidence}
                          selected={selected}
                          focus={focus}
                          onReport={setComparison}
                          onInspect={switchInspection}
                          onPick={(id, key, add) => {
                            switchInspection(id);
                            inspectionBank
                              .get(id)
                              .setSelectedKeys((old) =>
                                add
                                  ? old.includes(key)
                                    ? old.filter((k) => k !== key)
                                    : [...old, key]
                                  : [key]
                              );
                          }}
                        />
                      </div>
                      {!comparisonEnabled && (
                        <AnnotationStructureViewer
                          input={input}
                          chain={chain}
                          selected={selected}
                          annotated={annotated}
                          reference={reference}
                          mapping={mapping}
                          onPick={pick}
                          onHover={setHover}
                          focus={focus}
                        />
                      )}
                    </>
                  ) : (
                    <ProteinComparison
                      key={inputRevision}
                      input={primaryInput}
                      chain={primaryChain}
                      other={comparisonInput}
                      otherChain={comparisonChain}
                      enabled={comparisonEnabled && Boolean(primaryInput?.pdb)}
                      inspectionProtein={
                        inspectionSide === 'primary' ? 'primary' : 'comparison'
                      }
                      primaryReference={primaryInspection.reference}
                      primaryMapping={primaryMapping}
                      comparisonReference={comparisonInspection.reference}
                      comparisonMapping={comparisonMapping}
                      selected={selected}
                      onPick={pick}
                      focus={focus}
                      onReport={setComparison}
                    >
                      <>
                        <AnnotationStructureViewer
                          input={input}
                          chain={chain}
                          selected={selected}
                          annotated={annotated}
                          reference={reference}
                          mapping={mapping}
                          onPick={pick}
                          onHover={setHover}
                          focus={focus}
                        />
                        <p className={styles.small}>
                          Drag the structure to rotate. Hover over a residue for
                          its amino acid and annotation preview. Click to select
                          it. Hold Shift to add residues. Use Color By to change
                          the palette.
                        </p>
                      </>
                    </ProteinComparison>
                  )
                ) : (
                  <div className={styles.noStructure}>
                    <h3>Sequence Ready</h3>
                    <p>
                      Select residues below to explore annotations. A 3D view
                      needs coordinates.
                    </p>
                    <button
                      disabled={
                        Boolean(busy) ||
                        !reference ||
                        sequence !== reference.sequence
                      }
                      onClick={loadModel}
                    >
                      Load Existing AlphaFold Structure
                    </button>
                    <p className={styles.small}>
                      Available when this sequence exactly matches the
                      reference. Predicted models are labeled as predictions.
                    </p>
                  </div>
                )}
              </div>
              <div className={styles.panel}>
                <div className={styles.heading}>
                  <h3>
                    Residue Selection
                    {comparisonEnabled ? ` · ${inspectingLabel}` : ''}
                  </h3>
                  <span className={styles.badge} role="status">
                    {selected.size} Selected
                  </span>
                </div>
                <p className={styles.small}>
                  Scroll horizontally to explore the sequence. Drag across
                  letters or use Shift + click to select a range. Use Tab and
                  Enter for keyboard selection. Labels preserve your file’s
                  residue numbers.
                </p>
                <div
                  ref={sequenceStrip}
                  className={styles.sequence}
                  key={inspectionSide}
                  aria-label="Protein Sequence"
                  onPointerLeave={() => {
                    dragging.current = false;
                  }}
                >
                  {residues.map((r, i) => (
                    <button
                      key={r.key}
                      ref={(node) => {
                        if (node) residueRefs.current.set(r.key, node);
                        else residueRefs.current.delete(r.key);
                      }}
                      type="button"
                      aria-label={`${r.name} ${r.number}, ${chain || 'Unnamed Chain'}${mapping?.usable && mapping.positions[i] ? `, Reference ${mapping.positions[i]}` : ''}`}
                      aria-pressed={selected.has(r.key)}
                      data-annotated={annotated.has(r.key)}
                      title={`${r.name} ${r.number}${mapping?.usable ? ` · UniProt ${mapping.positions[i] || 'Unmapped'}` : ''}`}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        pickSequence(i, e.shiftKey, e.ctrlKey || e.metaKey);
                        dragging.current =
                          e.pointerType === 'mouse' && !e.ctrlKey && !e.metaKey;
                      }}
                      onPointerEnter={() => {
                        setHover(r);
                        if (dragging.current) pickSequence(i, true, false);
                      }}
                      onPointerUp={() => {
                        dragging.current = false;
                      }}
                      onPointerCancel={() => {
                        dragging.current = false;
                      }}
                      onMouseLeave={() => setHover(null)}
                      onClick={(e) => {
                        if (e.detail === 0)
                          pickSequence(i, e.shiftKey, e.ctrlKey || e.metaKey);
                      }}
                    >
                      <strong>{r.letter}</strong>
                      <small>{r.number}</small>
                    </button>
                  ))}
                </div>
                {inspectionControls}
                <div className={styles.actions}>
                  <button
                    disabled={!selected.size}
                    onClick={() => {
                      setSelectedKeys([]);
                      anchor.current = null;
                    }}
                  >
                    Clear Selection
                  </button>
                  <button
                    disabled={!selected.size || !input.pdb}
                    onClick={() => setFocus((v) => v + 1)}
                  >
                    Focus Selection
                  </button>
                </div>
                {input.pdb && (
                  <div className={styles.neighborhood}>
                    <label>
                      Neighborhood Radius (Å)
                      <input
                        type="number"
                        min={1}
                        max={12}
                        step={1}
                        value={radius}
                        onChange={(e) => setRadius(Number(e.target.value))}
                      />
                    </label>
                    <button
                      disabled={!selected.size || radius < 1 || radius > 12}
                      onClick={() =>
                        setSelectedKeys(neighbors(residues, selected, radius))
                      }
                    >
                      Include Nearby Residues
                    </button>
                    <p className={styles.small}>
                      Alpha carbon distances within this chain. This does not
                      calculate atomic contacts or binding pockets.
                    </p>
                  </div>
                )}
              </div>
              <details className={styles.panel}>
                <summary>Save A Region And Notes</summary>
                <p className={styles.small}>
                  Saved regions stay in this tab and are included in Export
                  Review. Download your review before leaving.
                </p>
                <label>
                  Region Name
                  <input
                    value={regionName}
                    maxLength={100}
                    onChange={(e) => setRegionName(e.target.value)}
                    placeholder="For Example, Catalytic Region"
                  />
                </label>
                <label>
                  Research Notes
                  <textarea
                    value={notes}
                    maxLength={4000}
                    rows={3}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </label>
                <button
                  disabled={
                    !selected.size || !regionName.trim() || regions.length >= 30
                  }
                  onClick={() => {
                    setRegions((old) => [
                      ...old,
                      {
                        name: regionName.trim(),
                        notes,
                        chain,
                        keys: [...selected],
                      },
                    ]);
                    setRegionName('');
                    setNotes('');
                  }}
                >
                  Save Selected Region
                </button>
                {regions.map((region, i) => (
                  <div key={i} className={styles.saved}>
                    <button
                      onClick={() => {
                        if (region.chain !== chain) switchChain(region.chain);
                        setSelectedKeys(region.keys);
                        setCategory('All');
                        anchor.current = null;
                      }}
                    >
                      {region.name} · {region.keys.length} Residues
                    </button>
                    <button
                      aria-label={`Remove ${region.name}`}
                      onClick={() =>
                        setRegions((old) => old.filter((_, j) => i !== j))
                      }
                    >
                      Remove
                    </button>
                    <p>{region.notes}</p>
                  </div>
                ))}
              </details>
            </div>
            <aside
              className={styles.annotationPanel}
              aria-label="Region Annotations"
            >
              <p className={styles.eyebrow}>04 / What Is Known Here?</p>
              {comparisonEnabled && (
                <p className={styles.small}>
                  {inspectingLabel} · {input.name} · Chain {chain || 'Unnamed'}
                </p>
              )}
              <h2>
                {selected.size
                  ? 'Selected Region'
                  : 'Annotations In This Chain'}
              </h2>
              {!reference ? (
                <p>
                  {inspection.referenceLoading
                    ? `Loading annotations for ${accession}…`
                    : inspection.referenceError
                      ? 'Annotations could not be loaded. Retry from the reference controls above.'
                      : 'Enter a UniProt accession in the reference controls above to connect this protein to published annotations.'}
                </p>
              ) : (
                <>
                  <div className={styles.reference}>
                    <a
                      href={`https://www.uniprot.org/uniprotkb/${reference.accession}/entry`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {reference.name} ↗
                    </a>
                    <p>
                      {reference.accession} · {reference.organism}
                    </p>
                    <p>
                      {reference.reviewed
                        ? 'Reviewed UniProt Entry'
                        : 'Unreviewed UniProt Entry'}{' '}
                      · Version {reference.version}
                    </p>
                    <p>Retrieved {reference.retrievedAt.slice(0, 10)}</p>
                  </div>
                  {mapping && (
                    <div
                      className={
                        mapping.usable ? styles.mapping : styles.mappingWarning
                      }
                    >
                      <strong>
                        {mapping.usable
                          ? mapping.exact
                            ? 'Exact Sequence Match'
                            : 'Aligned To Reference'
                          : 'Reference Mapping Needs Review'}
                      </strong>
                      <p>
                        {Math.round(mapping.identity * 100)}% Sequence Identity
                        · {Math.round(mapping.coverage * 100)}% Query Coverage ·{' '}
                        {mapping.substitutions} Substitutions
                      </p>
                      <p>
                        {mapping.usable
                          ? 'Annotations describe the reference protein. Their presence here does not establish function in your uploaded structure.'
                          : mapping.identity < 0.9 || mapping.coverage < 0.9
                            ? 'The loaded protein does not closely match this reference. Mapping requires at least 90% identity and 90% query coverage. Annotations are withheld. Check the accession and selected chain, or open the reference as a new protein.'
                            : mapping.ambiguous
                              ? 'This sequence has more than one equally scoring alignment. Annotations are withheld to avoid assigning them to the wrong region.'
                              : 'Too few matching residues support this mapping. Check the accession and selected chain. Annotations are withheld.'}
                      </p>
                      {!mapping.usable && (
                        <>
                          <p>
                            Comparing {input.name}, chain {chain || 'Unnamed'},
                            with {reference.name} ({reference.accession}).
                            Loading annotations keeps the current protein in the
                            viewer.
                          </p>
                          {inspectionSide === 'primary' && (
                            <>
                              <button
                                disabled={Boolean(busy)}
                                onClick={() => openReferenceProtein(reference)}
                              >
                                Open Reference Protein
                              </button>
                              <p className={styles.small}>
                                Opens {reference.accession} as a new sequence
                                and clears the current selection and notes. You
                                can then load its existing AlphaFold structure.
                              </p>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  <div className={styles.sourceStatus}>
                    {reference.sources.map((source) => (
                      <p key={source.name}>
                        {source.name}: {title(source.status)}
                        {source.message && ` · ${source.message}`}
                      </p>
                    ))}
                  </div>
                  {mapping?.usable && (
                    <>
                      <label>
                        Annotation Type
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                        >
                          <option value="All">All Types</option>
                          {categories.map((c) => (
                            <option key={c} value={c}>
                              {title(c)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <p className={styles.small}>
                        Click an annotation to highlight and center its mapped
                        region.
                      </p>
                      <p className={styles.small}>
                        {displayed.length} Annotations
                        {selected.size
                          ? ' Overlap Your Selection'
                          : ' Mapped To This Chain'}
                      </p>
                      <div className={styles.cards}>
                        {!displayed.length && (
                          <p className={styles.empty}>
                            {category === 'All'
                              ? 'No annotation found for this region in the available sources. This does not mean the region has no function.'
                              : 'No annotations of this type overlap the selection. Try All Types.'}
                          </p>
                        )}
                        {displayed.map((annotation) => {
                          const hits = annotationPositions(
                            annotation,
                            residues,
                            mapping
                          );
                          const mismatches = hits.filter(
                            (r) =>
                              r.letter !==
                              reference.sequence[
                                mapping.positions[r.position - 1] - 1
                              ]
                          );
                          return (
                            <article
                              key={annotation.id}
                              className={styles.annotationCard}
                              data-selected={
                                activeAnnotationId === annotation.id
                              }
                            >
                              <button
                                type="button"
                                className={styles.annotationSummary}
                                onClick={() =>
                                  highlightAnnotation(annotation.id, hits)
                                }
                                aria-pressed={
                                  activeAnnotationId === annotation.id
                                }
                                aria-label={`Highlight ${title(annotation.category)} At Reference ${annotation.spans.map(([a, b]) => (a === b ? a : `${a} to ${b}`)).join(', ')}`}
                              >
                                <span className={styles.heading}>
                                  <span className={styles.badge}>
                                    {annotation.source}
                                  </span>
                                  <span className={styles.annotationType}>
                                    {title(annotation.category)}
                                    <AnnotationTypeIcon
                                      category={annotation.category}
                                    />
                                  </span>
                                </span>
                                <span className={styles.annotationTitle}>
                                  {annotation.description}
                                </span>
                                <span className={styles.small}>
                                  Reference Residues:{' '}
                                  {annotation.spans
                                    .map(([a, b]) =>
                                      a === b ? a : `${a} to ${b}`
                                    )
                                    .join(', ')}
                                </span>
                              </button>
                              {mismatches.length > 0 && (
                                <p className={styles.caution}>
                                  The uploaded chain has a sequence difference
                                  within this annotation. Reference activity may
                                  not transfer.
                                </p>
                              )}
                              {annotation.uncertainty && (
                                <p className={styles.caution}>
                                  {annotation.uncertainty}
                                </p>
                              )}
                              <details>
                                <summary>Evidence And Residue Mapping</summary>
                                <p>
                                  {annotation.evidence.length
                                    ? 'Evidence reported by the source:'
                                    : 'No feature evidence code was supplied by the source.'}
                                </p>
                                <ul>
                                  {annotation.evidence.map((e, i) => {
                                    const url = evidenceUrl(e.source, e.id);
                                    return (
                                      <li key={i}>
                                        {e.code}
                                        {e.source && ` · ${e.source}`}
                                        {url ? (
                                          <>
                                            {' '}
                                            ·{' '}
                                            <a
                                              href={url}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                            >
                                              {e.id} ↗
                                            </a>
                                          </>
                                        ) : e.id ? (
                                          ` · ${e.id}`
                                        ) : (
                                          ''
                                        )}
                                      </li>
                                    );
                                  })}
                                </ul>
                                <p>
                                  File Residues:{' '}
                                  {hits
                                    .map((r) => `${r.letter}${r.number}`)
                                    .join(', ')}
                                </p>
                              </details>
                              <div className={styles.actions}>
                                <button
                                  onClick={() =>
                                    highlightAnnotation(annotation.id, hits)
                                  }
                                  aria-pressed={
                                    activeAnnotationId === annotation.id
                                  }
                                >
                                  Highlight Region
                                </button>
                                <a
                                  href={annotation.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  View Source ↗
                                </a>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </>
                  )}
                </>
              )}
            </aside>
          </div>
        </>
      )}
    </section>
  );
}
