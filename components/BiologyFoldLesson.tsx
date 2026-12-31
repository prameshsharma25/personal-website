import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import ProjectMolecule, { type MolecularStyleLayer } from './ProjectMolecule';
import structures from '../data/rfah.json';
import styles from '../styles/BiologyLesson.module.css';
import useSavedLessonTopic from './useSavedLessonTopic';

const steps = [
  {
    label: 'Tiny parts',
    title: 'A protein is a chain of tiny parts.',
    text: 'Think of beads on a string. Each bead stands for a small part called an amino acid.',
    hint: 'Pick a bead to find one tiny part.',
  },
  {
    label: 'One shape',
    title: 'The chain folds into a shape.',
    text: 'The parts stay joined. Here, one part of a protein bends into two coils.',
    hint: 'Turn the model to look around it. It is still the same shape.',
  },
  {
    label: 'Another shape',
    title: 'Some proteins can make another shape.',
    text: 'This is another shape made by the same part of a protein. Its pieces fit together in a different way.',
    hint: 'The flat arrows show stretches of the chain. They do not show movement.',
  },
  {
    label: 'Compare both',
    title: 'Same parts. Different shapes.',
    text: 'The order of the parts stays the same. The way they fit together changes. This is called fold switching.',
    hint: 'Find the same piece in both shapes.',
  },
];

const colors = { alpha: '#168278', beta: '#7650a8' };
const beadColors = ['#70bcce', '#b8a1d9', '#e3b875', '#84baa6'];
const highlightedResidues = Array.from({ length: 14 }, (_, i) => 117 + i);

function Molecule({
  fold,
  visible,
  rotation,
  resetViewKey,
  highlight,
  onReady,
}: {
  fold: 'alpha' | 'beta';
  visible: boolean;
  rotation: number;
  resetViewKey: number;
  highlight: boolean;
  onReady: (ready: boolean) => void;
}) {
  const layers = useMemo<MolecularStyleLayer[]>(
    () => [
      {
        selection: {},
        style: {
          cartoon: { color: colors[fold], thickness: 0.5, arrows: true },
        },
      },
      ...(highlight
        ? [
            {
              selection: { resi: highlightedResidues },
              style: {
                cartoon: { color: '#b55a08', thickness: 0.65, arrows: true },
              },
            },
          ]
        : []),
    ],
    [fold, highlight]
  );
  return (
    <div className={styles.modelCard} data-fold={fold}>
      <div
        className={styles.model}
        role="group"
        aria-label={`${fold === 'alpha' ? 'Two coils' : 'A folded barrel'}: experimental RfaH structure${highlight ? ', with the same piece highlighted in orange' : ''}`}
      >
        <ProjectMolecule
          model={fold === 'alpha' ? 'rfahAlpha' : 'rfahBeta'}
          enabled={visible}
          running={false}
          fitToViewport
          viewRotation={rotation}
          resetViewKey={resetViewKey}
          layers={layers}
          onReadyChange={onReady}
        />
      </div>
      <p className={styles.modelLabel}>
        <span
          className={styles.swatch}
          style={{ background: colors[fold] }}
          aria-hidden="true"
        />
        {fold === 'alpha' ? 'Two coils' : 'A folded barrel'}
      </p>
      <span className={styles.modelSubLabel}>
        {fold === 'alpha' ? 'Alpha-helical shape' : 'Beta-barrel shape'}
      </span>
    </div>
  );
}

export default function BiologyFoldLesson() {
  const id = useId();
  const [step, setStep] = useSavedLessonTopic('fold-switching');
  const [selectedBead, setSelectedBead] = useState<number | null>(null);
  const [rotation, setRotation] = useState(0);
  const [resetViewKey, setResetViewKey] = useState(0);
  const [highlight, setHighlight] = useState(false);
  const [answer, setAnswer] = useState<'yes' | 'no' | null>(null);
  const [visible, setVisible] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [alphaReady, setAlphaReady] = useState(false);
  const [betaReady, setBetaReady] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const current = steps[step];
  const modelsReady =
    step === 1 ? alphaReady : step === 2 ? betaReady : alphaReady && betaReady;

  useEffect(() => {
    const update = () => setPageVisible(!document.hidden);
    update();
    document.addEventListener('visibilitychange', update);
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries[0].isIntersecting),
      { rootMargin: '100px' }
    );
    if (stage.current) observer.observe(stage.current);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  function changeStep(next: number) {
    setStep(next);
    setRotation(0);
    setResetViewKey((value) => value + 1);
  }

  return (
    <>
      <section
        id="lesson"
        className={styles.lesson}
        aria-label="Explore protein shapes"
        data-step={step}
      >
        <ol className={styles.steps} aria-label="Lesson steps">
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

        <div className={styles.lessonBody}>
          <div className={styles.explanation}>
            <p className={styles.stepCount}>
              Step {step + 1} of {steps.length}
            </p>
            <div aria-live="polite" aria-atomic="true">
              <h2 id={`${id}-heading`}>{current.title}</h2>
              <p>{current.text}</p>
            </div>
            <div className={styles.tryThis}>
              <span>Try it</span>
              <p>{current.hint}</p>
            </div>
            <div className={styles.stepNavigation}>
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

          <div
            ref={stage}
            id={`${id}-scene`}
            className={styles.stage}
            aria-labelledby={`${id}-heading`}
          >
            <div className={styles.visualHeader}>
              <span>
                {step === 0 ? 'A closer look' : 'Look at the real shapes'}
              </span>
              <span>{step === 0 ? 'Bead model' : 'RfaH protein'}</span>
            </div>
            {step === 0 ? (
              <div className={styles.chainScene}>
                <div
                  className={styles.chain}
                  role="group"
                  aria-label="A bead model of a short piece of a protein chain"
                >
                  {Array.from({ length: 12 }, (_, index) => (
                    <div
                      className={styles.beadSlot}
                      key={index}
                      style={{
                        gridRow: Math.floor(index / 4) + 1,
                        gridColumn:
                          Math.floor(index / 4) % 2
                            ? 4 - (index % 4)
                            : (index % 4) + 1,
                      }}
                    >
                      <button
                        type="button"
                        aria-label={`Bead ${index + 1}`}
                        aria-pressed={selectedBead === index}
                        className={styles.bead}
                        style={
                          {
                            '--bead-color':
                              beadColors[index % beadColors.length],
                          } as React.CSSProperties
                        }
                        onClick={() => setSelectedBead(index)}
                      >
                        <span>{index + 1}</span>
                      </button>
                    </div>
                  ))}
                </div>
                <div
                  className={styles.beadDetail}
                  aria-live="polite"
                  aria-atomic="true"
                >
                  <div
                    className={styles.largeBead}
                    aria-hidden="true"
                    style={
                      {
                        '--bead-color':
                          selectedBead === null
                            ? '#70bcce'
                            : beadColors[selectedBead % beadColors.length],
                      } as React.CSSProperties
                    }
                  >
                    {selectedBead === null ? '?' : selectedBead + 1}
                  </div>
                  <div>
                    <h3>
                      {selectedBead === null
                        ? 'Every bead is one part.'
                        : `You found part ${selectedBead + 1}.`}
                    </h3>
                    <p>
                      {selectedBead === null
                        ? 'Tap any bead to take a closer look.'
                        : 'This tiny part is an amino acid. Many join together to make a protein.'}
                    </p>
                  </div>
                </div>
                <p className={styles.figureNote}>
                  A short, made-up chain to show the idea.
                </p>
              </div>
            ) : (
              <>
                <div className={styles.models} data-compare={step === 3}>
                  {(step === 1 || step === 3) && (
                    <Molecule
                      fold="alpha"
                      visible={visible && pageVisible}
                      rotation={rotation}
                      resetViewKey={resetViewKey}
                      highlight={step === 3 && highlight && modelsReady}
                      onReady={setAlphaReady}
                    />
                  )}
                  {(step === 2 || step === 3) && (
                    <Molecule
                      fold="beta"
                      visible={visible && pageVisible}
                      rotation={rotation}
                      resetViewKey={resetViewKey}
                      highlight={step === 3 && highlight && modelsReady}
                      onReady={setBetaReady}
                    />
                  )}
                </div>
                {modelsReady && (
                  <p className={styles.figureNote}>
                    Drag a protein to turn it. Scroll to explore the page.
                  </p>
                )}
                <div
                  className={styles.modelControls}
                  aria-label="Model controls"
                >
                  <button
                    type="button"
                    disabled={!modelsReady}
                    onClick={() => setRotation((value) => value - 35)}
                  >
                    ↶ Turn left
                  </button>
                  <button
                    type="button"
                    disabled={!modelsReady}
                    onClick={() => setRotation((value) => value + 35)}
                  >
                    Turn right ↷
                  </button>
                  <button
                    type="button"
                    disabled={!modelsReady}
                    onClick={() => {
                      setRotation(0);
                      setResetViewKey((value) => value + 1);
                    }}
                  >
                    Reset view
                  </button>
                  {step === 3 && (
                    <button
                      type="button"
                      disabled={!modelsReady}
                      className={styles.highlightButton}
                      aria-pressed={highlight && modelsReady}
                      onClick={() => setHighlight((value) => !value)}
                    >
                      {highlight && modelsReady
                        ? 'Hide the matching piece'
                        : 'Show the same piece'}
                    </button>
                  )}
                </div>
                <p className={styles.figureNote} aria-live="polite">
                  {!modelsReady
                    ? 'You can also explore the shapes in these still pictures.'
                    : step === 3 && highlight
                      ? 'Orange marks the same piece in both shapes.'
                      : step === 3
                        ? 'Two measured shapes. The change between them is not shown.'
                        : 'Turning the model changes your view, not its fold.'}
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      <section className={styles.check} aria-labelledby={`${id}-check`}>
        <div>
          <p className={styles.eyebrow}>Try one question</p>
          <h2 id={`${id}-check`}>If you turn a model, has its fold changed?</h2>
        </div>
        <div>
          <div
            className={styles.answers}
            role="group"
            aria-label="Choose an answer"
          >
            <button
              type="button"
              aria-pressed={answer === 'yes'}
              onClick={() => setAnswer('yes')}
            >
              Yes
            </button>
            <button
              type="button"
              aria-pressed={answer === 'no'}
              onClick={() => setAnswer('no')}
            >
              No
            </button>
          </div>
          <p className={styles.feedback} aria-live="polite">
            {answer === 'no'
              ? 'That’s right! You see a new side, but the parts still fit together in the same way.'
              : answer === 'yes'
                ? 'Take another look. Turning a toy does not change its shape. Turning a protein model works the same way.'
                : 'Choose an answer. You can change your mind.'}
          </p>
        </div>
      </section>

      <div className={styles.more}>
        <div className={styles.workConnection}>
          <p className={styles.eyebrow}>Why I study this</p>
          <h2>One picture may miss part of the story.</h2>
          <p>
            I build tools that compare protein shapes. I want to understand what
            our computer models show—and what they might miss.
          </p>
          <Link href="/experience#research">Explore my research →</Link>
        </div>
        <details className={styles.sources}>
          <summary>Go deeper: names and sources</summary>
          <p>
            The real example is the C-terminal domain of RfaH, a bacterial
            protein. A domain is one part of a protein that forms a structural
            unit. It can adopt an alpha-helical hairpin or a beta-barrel.
          </p>
          <ul>
            <li>
              <a
                href="https://www.rcsb.org/structure/2OUG"
                target="_blank"
                rel="noreferrer"
              >
                2OUG
              </a>
              : chain A, residues 115–156; cropped from full-length RfaH, X-ray
              diffraction.
            </li>
            <li>
              <a
                href="https://www.rcsb.org/structure/2LCL"
                target="_blank"
                rel="noreferrer"
              >
                2LCL
              </a>
              : chain A, residues 115–162; isolated domain, NMR model 1 of 20.
            </li>
          </ul>
          <p>
            The 42 shared residues have the same sequence. The beta structure
            includes additional terminal residues; unresolved crystal residues
            are omitted from the alpha view. The orange highlight marks residues
            117–130 in both. These models compare experimental states, not a
            folding pathway.
          </p>
          <p>
            The bead activity is a simplified illustration, not RfaH’s exact
            sequence. Its colors help distinguish beads; the numbers show their
            order.
          </p>
          <p>
            <a
              href="https://doi.org/10.1016/j.cell.2012.05.042"
              target="_blank"
              rel="noreferrer"
            >
              Read the RfaH study
            </a>{' '}
            ·{' '}
            <a href={structures.alpha.file} download>
              Download coil coordinates
            </a>{' '}
            ·{' '}
            <a href={structures.beta.file} download>
              Download barrel coordinates
            </a>
          </p>
          <Link href="/tools/protein-annotations">
            Explore protein structures and annotations →
          </Link>
        </details>
      </div>
    </>
  );
}
