import { useId, useState } from 'react';
import Link from 'next/link';
import AminoAcidModel from './AminoAcidModel';
import {
  aminoAcids,
  aminoColors,
  type AminoAcidKey,
  type AminoScene,
} from '../lib/amino-acids';
import shared from '../styles/BiologyLesson.module.css';
import styles from '../styles/AminoAcids.module.css';
import useSavedLessonTopic from './useSavedLessonTopic';

const steps = [
  {
    label: 'A chain of parts',
    title: 'Small parts make a whole protein.',
    text: 'Amino acids join end to end. This protein, lysozyme, has 129 of them in one folded chain.',
    hint: 'Find the orange building block. Then look closer in step 2.',
  },
  {
    label: 'Different side chains',
    title: 'Same backbone. Different side chains.',
    text: 'Each part joins the chain through its backbone. A side chain sticks out and gives it different properties.',
    hint: 'Choose a building block. Turn it to compare its shape.',
  },
  {
    label: 'A protein’s job',
    title: 'The right parts help a protein work.',
    text: 'Lysozyme helps cut sugar chains in bacterial cell walls. Two amino acids help carry out the cut.',
    hint: 'Find the orange and purple parts. Zoom in to see them together.',
  },
];

export default function AminoAcidLesson() {
  const id = useId();
  const [step, setStep] = useSavedLessonTopic('amino-acids');
  const [selected, setSelected] = useState<AminoAcidKey>('serine');
  const [close, setClose] = useState(false);
  const [ready, setReady] = useState(false);
  const [resetViewKey, setResetViewKey] = useState(0);
  const [answer, setAnswer] = useState<'backbone' | 'sidechain' | null>(null);
  const current = steps[step];
  const amino = aminoAcids.find((item) => item.key === selected)!;
  const view: AminoScene =
    step === 0
      ? 'chain'
      : step === 1
        ? 'sidechain'
        : close
          ? 'site'
          : 'function';
  function changeStep(next: number) {
    setStep(next);
    setClose(false);
    setResetViewKey((value) => value + 1);
  }
  return (
    <>
      <section
        id="lesson"
        className={shared.lesson}
        aria-label="Explore amino acids"
        data-step={step}
      >
        <ol
          className={`${shared.steps} ${styles.steps}`}
          aria-label="Lesson steps"
        >
          {steps.map((item, index) => (
            <li key={item.label}>
              <button
                type="button"
                aria-pressed={step === index}
                aria-controls={`${id}-scene`}
                onClick={() => changeStep(index)}
              >
                <span aria-hidden="true">{index + 1}</span>
                {item.label}
              </button>
            </li>
          ))}
        </ol>
        <div className={shared.lessonBody}>
          <div className={shared.explanation}>
            <p className={shared.stepCount}>
              Step {step + 1} of {steps.length}
            </p>
            <div aria-live="polite" aria-atomic="true">
              <h2>{current.title}</h2>
              <p>{current.text}</p>
            </div>
            <div className={shared.tryThis}>
              <span>Try it</span>
              <p>{current.hint}</p>
            </div>
            <div className={shared.stepNavigation}>
              <button
                type="button"
                disabled={step === 0}
                onClick={() => changeStep(step - 1)}
              >
                ← Back
              </button>
              <button
                type="button"
                disabled={step === steps.length - 1}
                onClick={() => changeStep(step + 1)}
              >
                Next →
              </button>
            </div>
          </div>
          <div id={`${id}-scene`} className={shared.stage}>
            <div className={shared.visualHeader}>
              <span>Lysozyme · PDB 1LYZ</span>
              <span>
                {step === 1
                  ? `${amino.name} · Part ${amino.residue}`
                  : 'Experimental protein structure'}
              </span>
            </div>
            {step === 1 && (
              <div
                className={styles.choices}
                role="group"
                aria-label="Choose an amino acid"
              >
                {aminoAcids.map((item) => (
                  <button
                    type="button"
                    key={item.key}
                    aria-pressed={selected === item.key}
                    onClick={() => setSelected(item.key)}
                  >
                    <strong aria-hidden="true">{item.symbol}</strong>
                    <span>
                      {item.name}
                      <small>{item.label}</small>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <figure
              className={styles.figure}
              aria-label={
                step === 1
                  ? `${amino.name}: backbone and side chain`
                  : step === 0
                    ? 'Amino acids form one lysozyme chain'
                    : 'Lysozyme with two active-site amino acids highlighted'
              }
            >
              <AminoAcidModel
                view={view}
                selected={step === 0 ? 'serine' : selected}
                onReady={setReady}
                resetViewKey={resetViewKey}
              />
              <figcaption>
                {step === 0
                  ? 'Orange marks one amino acid in the folded chain.'
                  : step === 1
                    ? amino.text
                    : 'Orange: glutamate 35 · Purple: aspartate 52'}
              </figcaption>
            </figure>
            {step === 1 && (
              <ul className={styles.legend} aria-label="Model colors">
                <li>
                  <i
                    style={{ background: aminoColors.backbone }}
                    aria-hidden="true"
                  />
                  Backbone
                </li>
                <li>
                  <i
                    style={{ background: aminoColors.sidechain }}
                    aria-hidden="true"
                  />
                  Side chain {selected === 'glycine' && '(hydrogen not drawn)'}
                </li>
              </ul>
            )}
            {step === 2 && (
              <div className={styles.job}>
                <div
                  className={styles.sugarChain}
                  role="img"
                  aria-label="Schematic: a joined sugar chain becomes two shorter pieces"
                >
                  <span aria-hidden="true">⬡—⬡—⬡—⬡</span>
                  <b aria-hidden="true">→</b>
                  <span aria-hidden="true">⬡—⬡　⬡—⬡</span>
                </div>
                <p>
                  A cut in a sugar chain{' '}
                  <small>
                    Schematic · The sugar chain and reaction are not shown in
                    the 3D model.
                  </small>
                </p>
              </div>
            )}
            <div className={`${shared.modelControls} ${styles.controls}`}>
              {step === 0 && (
                <button type="button" onClick={() => changeStep(1)}>
                  Look at one building block →
                </button>
              )}
              {step === 2 && (
                <button
                  type="button"
                  aria-pressed={close}
                  onClick={() => setClose((value) => !value)}
                >
                  {close
                    ? 'See the whole protein'
                    : 'Zoom into the working parts'}
                </button>
              )}
              <button
                type="button"
                disabled={!ready}
                onClick={() => setResetViewKey((value) => value + 1)}
              >
                Reset View
              </button>
            </div>
            <p className={styles.hint}>
              {ready
                ? 'Drag to turn · Scroll to explore the page · Arrow keys turn the focused model'
                : 'A still image shows the same experimental structure.'}
            </p>
          </div>
        </div>
      </section>
      <section className={shared.check} aria-labelledby={`${id}-question`}>
        <div>
          <p className={shared.eyebrow}>Try one question</p>
          <h2 id={`${id}-question`}>
            Which part gives amino acids their different properties?
          </h2>
        </div>
        <div>
          <div className={shared.answers}>
            <button
              type="button"
              aria-pressed={answer === 'backbone'}
              onClick={() => setAnswer('backbone')}
            >
              Backbone
            </button>
            <button
              type="button"
              aria-pressed={answer === 'sidechain'}
              onClick={() => setAnswer('sidechain')}
            >
              Side chain
            </button>
          </div>
          <p className={shared.feedback} role="status">
            {answer === 'sidechain'
              ? 'Yes! Side chains differ in size, charge, and how they interact with water.'
              : answer === 'backbone'
                ? 'The backbone forms the chain. Look at the orange side chains to see what differs.'
                : 'Choose an answer. You can change your mind.'}
          </p>
        </div>
      </section>
      <div className={shared.more}>
        <div className={shared.workConnection}>
          <p className={shared.eyebrow}>From parts to shape</p>
          <h2>Many small interactions add up.</h2>
          <p>
            Now that you know the building blocks, explore what helps the chain
            fold. A change to a side chain can affect a protein’s shape or job,
            but not every change has the same effect.
          </p>
          <Link href="/resources/biology/protein-folding">Continue to Lesson 02 →</Link>
        </div>
        <details className={shared.sources}>
          <summary>Go deeper: names and sources</summary>
          <p>
            Proteins commonly use 20 kinds of amino acids. The linked units are
            called residues. This model uses the 129-residue chain A of hen
            egg-white lysozyme, PDB 1LYZ. The close-ups show different existing
            residues, not mutations or simulated folding.
          </p>
          <p>
            Backbone atoms N, Cα, C, and O are blue-gray; side-chain atoms are
            orange. Hydrogen atoms and water are omitted. Glycine’s side chain
            is hydrogen, so it has no orange atoms in this view. Charge labels
            describe typical behavior near neutral pH; local surroundings
            matter. Colors identify parts, not chemical elements.
          </p>
          <p>
            Glutamate 35 and aspartate 52 are catalytic residues. They help
            lysozyme hydrolyze bonds in bacterial peptidoglycan. The cartoon and
            atoms use deposited coordinates; the sugar-chain drawing is a
            separate schematic, not a reaction trajectory.
          </p>
          <ul>
            <li>
              <a
                href="https://www.rcsb.org/structure/1LYZ"
                target="_blank"
                rel="noreferrer"
              >
                RCSB PDB: lysozyme structure 1LYZ
              </a>
            </li>
            <li>
              <a
                href="https://www.ebi.ac.uk/training/online/courses/foundations-protein-structure/fundamentals-of-protein-composition/the-building-blocks-amino-acids/general-structure/"
                target="_blank"
                rel="noreferrer"
              >
                EMBL-EBI: side-chain chemistry
              </a>
            </li>
            <li>
              <a
                href="https://www.ncbi.nlm.nih.gov/books/NBK9879/"
                target="_blank"
                rel="noreferrer"
              >
                The Cell: amino acids and proteins
              </a>
            </li>
            <li>
              <a
                href="https://www.ncbi.nlm.nih.gov/books/NBK26911/"
                target="_blank"
                rel="noreferrer"
              >
                Molecular Biology of the Cell: protein function
              </a>
            </li>
          </ul>
          <Link href="/tools/protein-annotations">
            Explore protein annotations →
          </Link>
        </details>
      </div>
    </>
  );
}
