import { useEffect, useId, useMemo, useRef, useState } from 'react';
import ProjectMolecule, {
  type MolecularStyleLayer,
  type ProjectStructure,
} from './ProjectMolecule';
import measurements from '../data/research-insights.json';
import structures from '../data/project-structures.json';
import styles from '../styles/ResearchInsightVisual.module.css';

const studies = {
  prediction: {
    title: 'Exploring a structure',
    steps: [
      {
        label: 'Contacts',
        caption:
          'Read the fold through measured Cα contacts in lysozyme. Each mark connects two residues less than 8 Å apart, excluding near neighbors.',
      },
      {
        label: 'Sequence',
        caption:
          'Select a residue in the experimental lysozyme sequence to locate its atoms in the structure.',
      },
      {
        label: 'Structure',
        caption:
          'Explore two experimental RfaH domain structures: an alpha-helical hairpin and a beta-barrel. Both are rendered from deposited atomic coordinates.',
      },
    ],
  },
  workflow: {
    title: 'From structures to questions',
    steps: [
      {
        label: 'Inspect',
        caption:
          'Explore the ubiquitin backbone and inspect the atoms of Lys 48 in the interactive view.',
      },
      {
        label: 'Compare',
        caption:
          'Compare the contact patterns of two RfaH folds. Both maps use the shared residue range, 115–156, and the same 8 Å threshold.',
      },
      {
        label: 'Review',
        caption:
          'Keep each structure connected to its source, chain, and observed residues before choosing the next question.',
      },
    ],
  },
} as const;

const STEP_DURATION = 8000;

type Reference = keyof typeof measurements;
type SceneProps = { enabled: boolean; running: boolean };
const lysozyme = measurements.annotationLysozyme;
const inspection = measurements.toolsUbiquitin;
const inspectedResidue = inspection.residues.find((r) => r.number === 48)!;
const sequence = lysozyme.residues.filter(
  (r) => r.number >= 25 && r.number <= 48
);
const references: Reference[] = ['toolsUbiquitin', 'rfahAlpha', 'rfahBeta'];
const titles = {
  annotationLysozyme: 'Lysozyme',
  toolsUbiquitin: 'Ubiquitin',
  rfahAlpha: 'RfaH · Alpha Fold',
  rfahBeta: 'RfaH · Beta Fold',
};

function Molecule({
  model,
  title,
  detail,
  enabled,
  running,
  layers,
}: SceneProps & {
  model: ProjectStructure;
  title: string;
  detail: string;
  layers?: readonly MolecularStyleLayer[];
}) {
  const [interactive, setInteractive] = useState(false);
  return (
    <section className={styles.modelPanel} aria-label={title}>
      <div className={styles.panelHeading}>
        <strong>{title}</strong>
        <span>{structures[model].pdb} · Chain A</span>
      </div>
      <div className={styles.modelViewport}>
        <ProjectMolecule
          model={model}
          enabled={enabled}
          running={running}
          fitToViewport
          zoomFactor={1.3}
          layers={layers}
          onReadyChange={setInteractive}
        />
      </div>
      <div className={styles.panelFooter}>
        {interactive
          ? detail
          : `Reference render · PDB ${structures[model].pdb}`}
      </div>
    </section>
  );
}

function ContactMap({
  reference,
  shared = false,
}: {
  reference: Reference;
  shared?: boolean;
}) {
  const data = measurements[reference];
  const residues = shared
    ? data.residues.filter((r) => r.number <= 156)
    : data.residues;
  const count = residues.length;
  const contacts = data.contacts.filter(([i, j]) => i < count && j < count);
  const path = contacts
    .flatMap(([i, j]) => [
      [i, j],
      [j, i],
    ])
    .map(([i, j]) => `M${i} ${j}h1v1h-1Z`)
    .join('');
  return (
    <section className={styles.mapPanel}>
      <div className={styles.panelHeading}>
        <strong>{titles[reference]}</strong>
        <span>{data.pdb} · Cα contacts</span>
      </div>
      <svg
        className={styles.contactMap}
        viewBox="0 0 180 176"
        role="img"
        aria-label={`${data.pdb}: ${contacts.length} unique Cα contacts below 8 Å, excluding pairs within two sequence positions`}
      >
        <rect
          x="26"
          y="10"
          width="140"
          height="140"
          rx="2"
          className={styles.mapField}
        />
        <g transform={`translate(26 10) scale(${140 / count})`}>
          <path d={path} fill="currentColor" />
        </g>
        <path d="M26 10V150H166" className={styles.axis} />
        <text x="26" y="164">
          {residues[0].number}
        </text>
        <text x="166" y="164" textAnchor="end">
          {residues[count - 1].number}
        </text>
        <text x="17" y="17" textAnchor="end">
          {residues[0].number}
        </text>
        <text x="17" y="150" textAnchor="end">
          {residues[count - 1].number}
        </text>
      </svg>
      <div className={styles.panelFooter}>
        {contacts.length} contacts · {count} residues
      </div>
    </section>
  );
}

function Prediction({
  step,
  selected,
  onSelect,
  ...scene
}: SceneProps & {
  step: number;
  selected: number;
  onSelect: (value: number) => void;
}) {
  const layers = useMemo<MolecularStyleLayer[]>(
    () => [
      {
        selection: { chain: 'A', resi: selected },
        style: {
          cartoon: { color: '#174b83' },
          stick: { radius: 0.18, colorscheme: 'Jmol' },
          sphere: { scale: 0.28, colorscheme: 'Jmol' },
        },
      },
    ],
    [selected]
  );
  if (step === 2)
    return (
      <div className={styles.pair}>
        <Molecule
          {...scene}
          model="aboutRfahAlpha"
          title="Alpha-Helical Hairpin"
          detail="RfaH · residues 115–156"
        />
        <Molecule
          {...scene}
          model="aboutRfahBeta"
          title="Beta-Barrel"
          detail="RfaH · residues 115–162"
        />
      </div>
    );
  if (step === 1)
    return (
      <div className={styles.pair}>
        <section className={styles.sequencePanel}>
          <div className={styles.panelHeading}>
            <strong>Lysozyme Sequence</strong>
            <span>1LYZ · residues 25–48</span>
          </div>
          <div
            className={styles.residues}
            role="group"
            aria-label="Select a lysozyme residue"
          >
            {sequence.map((residue) => (
              <button
                type="button"
                key={residue.number}
                aria-pressed={selected === residue.number}
                aria-label={`${residue.name} ${residue.number}`}
                onClick={() => onSelect(residue.number)}
              >
                <small>{residue.number}</small>
                {residue.letter}
              </button>
            ))}
          </div>
          <div className={styles.panelFooter}>
            Selected: {sequence.find((r) => r.number === selected)?.name}{' '}
            {selected}
          </div>
        </section>
        <Molecule
          {...scene}
          model="annotationLysozyme"
          title="Sequence In 3D"
          detail="Selected residue shown as atoms"
          layers={layers}
        />
      </div>
    );
  return (
    <div className={styles.pair}>
      <ContactMap reference="annotationLysozyme" />
      <Molecule
        {...scene}
        model="annotationLysozyme"
        title="Experimental Structure"
        detail="Lysozyme · 129 residues"
      />
    </div>
  );
}

const inspectLayers: MolecularStyleLayer[] = [
  {
    selection: { chain: inspection.chain, resi: inspectedResidue.number },
    style: {
      cartoon: { color: '#174b83' },
      stick: { radius: 0.2, colorscheme: 'Jmol' },
      sphere: { scale: 0.3, colorscheme: 'Jmol' },
    },
  },
];

function Workflow({ step, ...scene }: SceneProps & { step: number }) {
  if (step === 1)
    return (
      <div className={styles.pair}>
        <ContactMap reference="rfahAlpha" shared />
        <ContactMap reference="rfahBeta" shared />
      </div>
    );
  if (step === 2)
    return (
      <section
        className={styles.records}
        aria-label="Experimental structure records"
      >
        <div className={styles.recordHeader}>
          <strong>Reference Library</strong>
          <span>03 structures</span>
        </div>
        {references.map((key) => {
          const data = measurements[key];
          const model =
            key === 'rfahAlpha'
              ? 'aboutRfahAlpha'
              : key === 'rfahBeta'
                ? 'aboutRfahBeta'
                : key;
          return (
            <a
              key={key}
              className={styles.record}
              href={`https://www.rcsb.org/structure/${data.pdb}`}
              target="_blank"
              rel="noreferrer"
              aria-label={`${titles[key]}, PDB ${data.pdb}, open source in a new tab`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={structures[model].poster}
                alt=""
                width="72"
                height="72"
              />
              <span>
                <strong>{titles[key]}</strong>
                <small>
                  Chain A · {data.residues.length} residues ·{' '}
                  {data.residues[0].number}–{data.residues.at(-1)?.number}
                </small>
              </span>
              <span className={styles.recordId}>{data.pdb} ↗</span>
            </a>
          );
        })}
      </section>
    );
  return (
    <div className={styles.inspection}>
      <Molecule
        {...scene}
        model="toolsUbiquitin"
        title="Ubiquitin"
        detail="Backbone + selected side chain"
        layers={inspectLayers}
      />
      <div className={styles.readout}>
        <span className={styles.readoutTitle}>Structure Record</span>
        <dl>
          <div>
            <dt>PDB entry</dt>
            <dd>{inspection.pdb}</dd>
          </div>
          <div>
            <dt>Chain</dt>
            <dd>{inspection.chain}</dd>
          </div>
          <div>
            <dt>Residues</dt>
            <dd>{inspection.residues.length}</dd>
          </div>
          <div>
            <dt>Heavy atoms</dt>
            <dd>{inspection.atomCount.toLocaleString('en-US')}</dd>
          </div>
        </dl>
        <span className={styles.selectionLabel}>
          Selected residue
          <strong>
            {inspectedResidue.name} {inspectedResidue.number}
          </strong>
        </span>
      </div>
    </div>
  );
}

export default function ResearchInsightVisual({
  kind,
}: {
  kind: keyof typeof studies;
}) {
  const root = useRef<HTMLElement>(null);
  const id = useId();
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState(35);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [paused, setPaused] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const study = studies[kind];
  useEffect(() => {
    setReady(true);
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setReduced(preference.matches);
    const visibility = () => setTabVisible(!document.hidden);
    motion();
    visibility();
    preference.addEventListener('change', motion);
    document.addEventListener('visibilitychange', visibility);
    const observer = new IntersectionObserver(
      (entries) => {
        const latest = entries[entries.length - 1];
        if (latest) setVisible(latest.intersectionRatio >= 0.15);
      },
      { threshold: 0.15 }
    );
    if (root.current) observer.observe(root.current);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', motion);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  const running = visible && tabVisible && !reduced && !paused;
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(
      () => setStep((current) => (current + 1) % study.steps.length),
      STEP_DURATION
    );
    return () => window.clearTimeout(timer);
  }, [running, step, study.steps.length]);

  function selectStep(next: number) {
    setPaused(true);
    setStep(next);
  }

  const hasMolecule = kind === 'prediction' || step === 0;
  return (
    <figure
      ref={root}
      className={styles.study}
      aria-label={study.title}
      data-insight={kind}
      data-step={step}
      data-running={running}
    >
      <div className={styles.toolbar}>
        <span>
          <i aria-hidden="true" />
          Experimental structures
        </span>
        {ready && !reduced && (
          <button
            type="button"
            onClick={() => setPaused((value) => !value)}
            aria-label={`${paused ? 'Play' : 'Pause'} ${study.title.toLowerCase()} animation`}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              {paused ? (
                <path d="m5 3 8 5-8 5Z" />
              ) : (
                <path d="M5 3v10M11 3v10" />
              )}
            </svg>
            {paused ? 'Play' : 'Pause'}
          </button>
        )}
      </div>
      <div
        className={styles.scene}
        role="group"
        aria-label={`${study.title}: ${study.steps[step].label}`}
        onPointerDownCapture={() => setPaused(true)}
        onFocusCapture={() => setPaused(true)}
      >
        {kind === 'prediction' ? (
          <Prediction
            step={step}
            selected={selected}
            onSelect={setSelected}
            enabled={visible && tabVisible}
            running={running}
          />
        ) : (
          <Workflow
            step={step}
            enabled={visible && tabVisible}
            running={running}
          />
        )}
      </div>
      <div className={styles.sceneNote}>
        {hasMolecule ? (
          <>
            <span className={styles.interactiveHint}>
              Drag or use arrow keys to rotate
            </span>
            <span className={styles.posterHint}>
              Rendered from deposited coordinates
            </span>
          </>
        ) : (
          'Measured from deposited coordinates'
        )}
      </div>
      <div
        className={styles.controls}
        role="group"
        aria-label={`${study.title} views`}
        onFocusCapture={() => setPaused(true)}
      >
        {study.steps.map((item, index) => (
          <button
            key={item.label}
            type="button"
            disabled={!ready}
            aria-pressed={step === index}
            aria-controls={`${id}-caption`}
            onClick={() => selectStep(index)}
          >
            <span aria-hidden="true">0{index + 1}</span>
            {item.label}
          </button>
        ))}
      </div>
      <figcaption
        id={`${id}-caption`}
        className={styles.caption}
        aria-live={paused || reduced ? 'polite' : 'off'}
        aria-atomic="true"
      >
        {study.steps[step].caption}
      </figcaption>
    </figure>
  );
}
