import { useId, useState } from 'react';
import Link from 'next/link';
import ProteinForcesModel from './ProteinForcesModel';
import { foldingTopics } from '../lib/protein-folding';
import base from '../styles/BiologyLesson.module.css';
import styles from '../styles/ProteinFolding.module.css';
import useSavedLessonTopic from './useSavedLessonTopic';

const spacingStates = [
  {
    name: 'Too far',
    explanation: 'Far apart, these atoms barely attract each other.',
    separation: 170,
  },
  {
    name: 'Close fit',
    explanation:
      'At a comfortable distance, a small attraction helps them pack together.',
    separation: 88,
  },
  {
    name: 'Too close',
    explanation: 'Crowding their electron clouds creates strong repulsion.',
    separation: 55,
  },
];

export default function ProteinFoldingLesson() {
  const id = useId();
  const [selected, setSelected] = useSavedLessonTopic('protein-folding');
  const [close, setClose] = useState(false);
  const [guides, setGuides] = useState(true);
  const [rotation, setRotation] = useState(0);
  const [resetViewKey, setResetViewKey] = useState(0);
  const [ready, setReady] = useState(false);
  const [spacing, setSpacing] = useState(1);
  const [answer, setAnswer] = useState<string | null>(null);
  const topic = foldingTopics[selected];

  function select(index: number) {
    setSelected(index);
    setClose(index > 1);
    setGuides(true);
    setRotation(0);
  }

  return (
    <>
      <section
        id="lesson"
        className={base.lesson}
        aria-label="Explore what helps proteins fold"
      >
        <div className={styles.topicIntro}>
          Six ideas to explore. These work together, rather than in a fixed
          order.
        </div>
        <ol className={styles.topics} aria-label="Folding interactions">
          {foldingTopics.map((item, index) => (
            <li key={item.key}>
              <button
                type="button"
                aria-pressed={selected === index}
                aria-controls={`${id}-scene`}
                onClick={() => select(index)}
              >
                <span aria-hidden="true">0{index + 1}</span>
                {item.label}
              </button>
            </li>
          ))}
        </ol>
        <div className={base.lessonBody}>
          <div className={base.explanation}>
            <p className={base.stepCount}>{topic.term}</p>
            <div aria-live="polite" aria-atomic="true">
              <h2 id={`${id}-heading`}>{topic.title}</h2>
              <p>{topic.text}</p>
            </div>
            <div className={base.tryThis}>
              <span>Try it</span>
              <p>{topic.hint}</p>
            </div>
            <div className={base.stepNavigation}>
              <button
                type="button"
                disabled={selected === 0}
                onClick={() => select(selected - 1)}
              >
                ← Back
              </button>
              <button
                type="button"
                disabled={selected === foldingTopics.length - 1}
                onClick={() => select(selected + 1)}
              >
                Next →
              </button>
            </div>
          </div>
          <div
            className={base.stage}
            id={`${id}-scene`}
            aria-labelledby={`${id}-heading`}
          >
            <div className={base.visualHeader}>
              <span>{close ? 'A closer look' : 'The whole protein'}</span>
              <a
                href="https://www.rcsb.org/structure/5PTI"
                target="_blank"
                rel="noreferrer"
              >
                BPTI · 5PTI ↗
              </a>
            </div>
            <div
              role="group"
              aria-label={`${topic.term} in the measured BPTI structure. ${topic.caption}`}
            >
              <ProteinForcesModel
                topic={topic.key}
                close={close}
                guides={guides}
                rotation={rotation}
                resetViewKey={resetViewKey}
                onReady={setReady}
              />
            </div>
            <p className={styles.caption} aria-live="polite">
              {ready && !guides
                ? 'Highlight hidden. The atom positions stay the same.'
                : topic.caption}
            </p>
            <ul className={styles.legend} aria-label="Atom colors">
              {(topic.key === 'water'
                ? [
                    ['#83b2ad', 'Protein backbone'],
                    ['#c58a17', 'Water-avoiding parts'],
                  ]
                : [
                    ['#18867d', 'Carbon'],
                    ['#2769b4', 'Nitrogen'],
                    ['#c24746', 'Oxygen'],
                    ...(topic.key === 'disulfide'
                      ? [['#bf870e', 'Sulfur']]
                      : []),
                  ]
              ).map(([color, label]) => (
                <li key={label}>
                  <span style={{ background: color }} aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
            {ready && (
              <p className={styles.gestureHint}>
                Drag the protein to turn it. Scroll to explore the page.
              </p>
            )}
            <div
              className={styles.controls}
              role="group"
              aria-label="Protein view controls"
            >
              <button
                type="button"
                disabled={!ready}
                onClick={() => setRotation((value) => value - 30)}
              >
                ↶ Turn left
              </button>
              <button
                type="button"
                disabled={!ready}
                onClick={() => setRotation((value) => value + 30)}
              >
                Turn right ↷
              </button>
              <button
                type="button"
                disabled={!ready}
                onClick={() => {
                  setRotation(0);
                  setResetViewKey((value) => value + 1);
                }}
              >
                Reset view
              </button>
              {topic.key !== 'water' && (
                <button
                  type="button"
                  disabled={!ready}
                  aria-pressed={close && ready}
                  onClick={() => {
                    setClose((value) => !value);
                    setRotation(0);
                  }}
                >
                  {close ? 'Show whole protein' : 'Look closer'}
                </button>
              )}
              <button
                type="button"
                disabled={!ready}
                aria-pressed={guides && ready}
                onClick={() => setGuides((value) => !value)}
              >
                {topic.key === 'water'
                  ? 'Highlight oily parts'
                  : 'Show contact guide'}
              </button>
            </div>
            <p className={styles.modelNote} aria-live="polite">
              {ready
                ? 'A measured folded shape. Turning it does not make it fold.'
                : 'Explore the same contacts in these still pictures while the 3D view is unavailable.'}
            </p>
          </div>
        </div>
        {topic.key === 'packing' && (
          <div className={styles.spacingActivity}>
            <div>
              <p className={base.eyebrow}>Try the spacing · illustration</p>
              <h3>How close is too close?</h3>
              <p>Choose a gap between two atoms.</p>
              <div
                className={styles.controls}
                role="group"
                aria-label="Atom spacing"
              >
                {spacingStates.map((item, index) => (
                  <button
                    key={item.name}
                    type="button"
                    aria-pressed={spacing === index}
                    onClick={() => setSpacing(index)}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
              <p className={styles.spacingFeedback} aria-live="polite">
                {spacingStates[spacing].explanation}
              </p>
            </div>
            <div
              className={styles.spacingPicture}
              role="img"
              aria-label={`Two illustrated atoms: ${spacingStates[spacing].name.toLowerCase()}. ${spacingStates[spacing].explanation}`}
            >
              <svg viewBox="0 0 320 190" aria-hidden="true">
                <defs>
                  <radialGradient id={`${id}-atom`} cx="32%" cy="28%">
                    <stop offset="0" stopColor="#a0e0d5" />
                    <stop offset="0.55" stopColor="#29998f" />
                    <stop offset="1" stopColor="#145d59" />
                  </radialGradient>
                </defs>
                {[
                  160 - spacingStates[spacing].separation / 2,
                  160 + spacingStates[spacing].separation / 2,
                ].map((x, index) => (
                  <g key={index}>
                    <circle
                      cx={x}
                      cy="95"
                      r="48"
                      fill="#18867d16"
                      stroke={spacing === 2 ? '#b34a38' : '#18867d80'}
                      strokeWidth="2"
                      strokeDasharray="5 5"
                    />
                    <circle cx={x} cy="95" r="34" fill={`url(#${id}-atom)`} />
                  </g>
                ))}
                {spacing === 2 && (
                  <path
                    d="M119 30h-24m0 0 9-8m-9 8 9 8m97-8h24m0 0-9-8m9 8-9 8"
                    fill="none"
                    stroke="#b34a38"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <span>{spacingStates[spacing].name}</span>
            </div>
          </div>
        )}
        <details className={styles.detail} key={topic.key}>
          <summary>A little more: {topic.term}</summary>
          <p>{topic.detail}</p>
        </details>
      </section>

      <section className={styles.together} aria-labelledby={`${id}-together`}>
        <p className={base.eyebrow}>Put it together</p>
        <h2 id={`${id}-together`}>Folding is a team effort.</h2>
        <p>
          The chain keeps moving and making contacts. Its sequence and
          surroundings help determine which shapes are favored. Cells also have
          helper proteins, called chaperones, that can keep folding proteins
          from getting stuck together.
        </p>
        <div className={styles.takeaways}>
          <div>
            <span aria-hidden="true">01</span>
            <h3>Keep the chain joined</h3>
            <p>Peptide bonds connect its parts.</p>
          </div>
          <div>
            <span aria-hidden="true">02</span>
            <h3>Many small contributions</h3>
            <p>
              Water, hydrogen bonds, charges, and close contacts work together.
            </p>
          </div>
          <div>
            <span aria-hidden="true">03</span>
            <h3>Extra links in some proteins</h3>
            <p>Disulfide bonds can help secure a fold.</p>
          </div>
        </div>
      </section>
      <section className={base.check} aria-labelledby={`${id}-check`}>
        <div>
          <p className={base.eyebrow}>Try one question</p>
          <h2 id={`${id}-check`}>
            Which can help folding without making a new bond?
          </h2>
        </div>
        <div>
          <div
            className={base.answers}
            role="group"
            aria-label="Choose a folding answer"
          >
            {['The hydrophobic effect', 'Making a disulfide bond'].map(
              (choice) => (
                <button
                  key={choice}
                  type="button"
                  aria-pressed={answer === choice}
                  onClick={() => setAnswer(choice)}
                >
                  {choice}
                </button>
              )
            )}
          </div>
          <p className={base.feedback} aria-live="polite">
            {answer === 'The hydrophobic effect'
              ? 'Exactly. Tucking oily parts away from water does not create a new bond.'
              : answer
                ? 'A disulfide is a new covalent bond. Think about what water does around oily parts.'
                : 'Choose an answer. You can change your mind.'}
          </p>
        </div>
      </section>
      <div className={base.more}>
        <div className={base.workConnection}>
          <p className={base.eyebrow}>Connected to my research</p>
          <h2>The same chain can make different contacts.</h2>
          <p>
            Comparing protein shapes means looking at how their parts fit
            together. These interactions help explain why a change in shape can
            matter.
          </p>
          <div className={styles.researchLinks}>
            <Link href="/resources/biology/protein-structure">
              Next: explore the four levels of protein structure →
            </Link>
            <Link href="/tools/amyloid-inspector">
              Explore the structure analysis tool →
            </Link>
          </div>
        </div>
        <details className={base.sources}>
          <summary>Go deeper: other interactions and sources</summary>
          <p>
            Some proteins also use metal coordination: several atoms hold a
            metal ion in place. Aromatic rings can form π–π contacts or interact
            with a nearby positive charge (cation–π). These contributions
            overlap with the forces above; there is no single bond used by every
            protein to fold.
          </p>
          <p>
            “Weak interactions” is a group description, not an extra bond type.
            Their combined effect can be substantial. Folding balances contact
            energies, interactions with water, and the chain’s freedom to move.
            This lesson does not assign a universal strength ranking or show an
            actual folding pathway.
          </p>
          <ul>
            <li>
              <a
                href="https://www.ncbi.nlm.nih.gov/books/NBK26830/"
                target="_blank"
                rel="noreferrer"
              >
                Molecular Biology of the Cell: The Shape and Structure of
                Proteins
              </a>
            </li>
            <li>
              <a
                href="https://www.ncbi.nlm.nih.gov/books/NBK9879/"
                target="_blank"
                rel="noreferrer"
              >
                The Cell: The Molecular Composition of Cells
              </a>
            </li>
            <li>
              <a
                href="https://openstax.org/books/biology-2e/pages/3-4-proteins"
                target="_blank"
                rel="noreferrer"
              >
                OpenStax Biology 2e: Proteins
              </a>
            </li>
            <li>
              <a
                href="https://pmc.ncbi.nlm.nih.gov/articles/PMC11115603/"
                target="_blank"
                rel="noreferrer"
              >
                Protein folding in membranes: aromatic and other interactions
              </a>
            </li>
            <li>
              <a
                href="https://www.rcsb.org/structure/5PTI"
                target="_blank"
                rel="noreferrer"
              >
                RCSB PDB 5PTI: bovine pancreatic trypsin inhibitor (BPTI)
              </a>
            </li>
          </ul>
          <p>
            The model uses chain A, residues 1–58, from joint X-ray and neutron
            refinement. Only protein heavy atoms are drawn, using alternate
            position A where needed. Hydrogen/deuterium atoms, water, and other
            molecules are omitted. Gold side chains are Phe4, Phe22, Phe33, and
            Phe45. Distances come from the deposited coordinates and do not
            measure interaction energy.
          </p>
          <a href="/structures/folding/5PTI-chainA.pdb" download>
            Download the displayed coordinates →
          </a>
        </details>
      </div>
    </>
  );
}
