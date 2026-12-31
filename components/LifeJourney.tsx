import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import BiologyScene from './BiologyScene';
import styles from '../styles/LifeJourney.module.css';

const chapters = [
  {
    label: 'The cosmos',
    tag: 'Matter',
    title: 'Before there was life, there was possibility.',
    copy: 'The elements in living things belong to the same universe as stars and planets. Biology is what happens when some of that matter becomes organized enough to keep itself going.',
    caption: 'From matter to possibility',
    detail: 'An imagined spiral galaxy · A change of scale',
  },
  {
    label: 'Early Earth',
    tag: 'Environment',
    title: 'A world where chemistry could keep trying.',
    copy: 'Water. Minerals. Sources of energy. Early Earth offered places where molecules could meet and react. How those reactions became life is still one of science’s great open questions.',
    caption: 'A planet of chemical possibilities',
    detail: 'Early Earth, imagined · Oceans, crust, and atmosphere',
  },
  {
    label: 'A boundary',
    tag: 'Compartment',
    title: 'An inside, different from the outside.',
    copy: 'Simple fatty molecules can assemble into membranes. A small enclosure could keep useful molecules together while exchanging material with its surroundings. A boundary alone is not life, but it changes what chemistry can do.',
    caption: 'Inside a possible protocell',
    detail: 'Cutaway view · Membrane molecules and an aqueous interior',
  },
  {
    label: 'Living chemistry',
    tag: 'Information',
    title: 'Chemistry that might begin to remember.',
    copy: 'RNA can carry information, and some RNA molecules help reactions happen. Researchers are testing how copying, energy use, and membranes could have worked together. No one knows the exact recipe for the first cell.',
    caption: 'Information meets a membrane',
    detail: 'RNA-like strands · Small molecules in constant motion',
  },
  {
    label: 'A first cell',
    tag: 'Continuity',
    title: 'Not just existing. Continuing.',
    copy: 'To become a lineage, a system must grow, pass on information, and give rise to descendants. This imagined division brings those ideas together. It is a possible beginning, not a recording of how life started.',
    caption: 'One beginning, many descendants',
    detail: 'Conceptual protocell division · Not mitosis or meiosis',
  },
  {
    label: 'And then, us',
    tag: 'Life today',
    title: 'That small world is still inside us.',
    copy: 'Much later, complex cells evolved elaborate ways to divide. Mitosis supports growth and repair; meiosis reduces chromosome sets for sexual reproduction. From a membrane to a human life, the questions keep getting more interesting.',
    caption: 'Life, carried forward',
    detail: 'A time jump to modern cells · Division overview, simplified',
  },
];

export default function LifeJourney() {
  const root = useRef<HTMLElement>(null);
  const entries = useRef<Array<HTMLElement | null>>([]);
  const [chapter, setChapter] = useState(0);
  const [division, setDivision] = useState<'mitosis' | 'meiosis'>('mitosis');
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [visible, setVisible] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [enhanced, setEnhanced] = useState(false);
  useEffect(() => {
    setEnhanced(true);
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setReduced(preference.matches);
    const visibility = () => setTabVisible(!document.hidden);
    motion();
    visibility();
    preference.addEventListener('change', motion);
    document.addEventListener('visibilitychange', visibility);
    const observer = new IntersectionObserver((items) =>
      setVisible(items[items.length - 1]?.isIntersecting ?? false)
    );
    if (root.current) observer.observe(root.current);
    let frame = 0;
    const measure = () => {
      frame = 0;
      const target = innerHeight * (innerWidth <= 760 ? 0.78 : 0.5);
      let closest = 0,
        distance = Infinity;
      entries.current.forEach((entry, i) => {
        if (!entry) return;
        const rect = entry.getBoundingClientRect();
        const next = Math.abs(rect.top + rect.height / 2 - target);
        if (next < distance) {
          distance = next;
          closest = i;
        }
      });
      setChapter(closest);
    };
    const scroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', scroll);
    measure();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      preference.removeEventListener('change', motion);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('resize', scroll);
    };
  }, []);
  function choose(index: number) {
    const entry = entries.current[index];
    if (!entry) return;
    const target = innerHeight * (innerWidth <= 760 ? 0.78 : 0.5);
    const rect = entry.getBoundingClientRect();
    window.scrollTo({
      top: scrollY + rect.top + rect.height / 2 - target,
      behavior: 'instant',
    });
    setChapter(index);
  }
  const running = visible && tabVisible && !paused && !reduced;
  return (
    <section
      id="why-biology"
      ref={root}
      className={styles.journey}
      aria-labelledby="journey-title"
      data-enhanced={enhanced}
    >
      <header className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>A question that keeps getting bigger</p>
          <h2 id="journey-title">Why Biology</h2>
        </div>
        <p>
          How does matter become something alive?
          <br />
          For me, that question is also personal.
        </p>
      </header>
      <div className={styles.layout}>
        <div className={styles.sticky}>
          <figure
            className={styles.scene}
            data-chapter={chapter}
            data-division={division}
            data-running={running}
            aria-label={chapters[chapter].caption}
          >
            <BiologyScene
              chapter={chapter}
              division={division}
              running={running}
            />
            <div className={styles.readout}>
              <span>WHY BIOLOGY / {chapters[chapter].tag.toUpperCase()}</span>
              <span>0{chapter + 1} — 06</span>
            </div>
            <div className={styles.sceneShade} />
            <figcaption className={styles.caption} aria-live="polite">
              <span>{chapters[chapter].caption}</span>
              <span>
                {chapter === 5
                  ? `${division === 'mitosis' ? 'Mitosis · 2 cells with the same chromosome sets' : 'Meiosis · 4 cells with half the chromosome sets'}`
                  : chapters[chapter].detail}
              </span>
            </figcaption>
            <button
              className={styles.pause}
              type="button"
              hidden={!enhanced}
              disabled={reduced}
              aria-pressed={paused}
              onClick={() => setPaused((value) => !value)}
            >
              {reduced ? 'Still view' : paused ? 'Play motion' : 'Pause motion'}
            </button>
          </figure>
          <div
            className={styles.sceneControls}
            role="group"
            aria-label="Choose a scale"
            hidden={!enhanced}
          >
            {chapters.map((item, i) => (
              <button
                key={item.label}
                type="button"
                onClick={() => choose(i)}
                aria-pressed={chapter === i}
              >
                <span aria-hidden="true">0{i + 1}</span>
                {item.label}
              </button>
            ))}
          </div>
          <div
            className={styles.divisionControls}
            role="group"
            aria-label="Compare modern cell division"
            hidden={chapter !== 5 || !enhanced}
          >
            <button
              type="button"
              aria-pressed={division === 'mitosis'}
              onClick={() => setDivision('mitosis')}
            >
              Mitosis
            </button>
            <button
              type="button"
              aria-pressed={division === 'meiosis'}
              onClick={() => setDivision('meiosis')}
            >
              Meiosis
            </button>
            <span>Modern cells, much later in life’s history.</span>
          </div>
          <p className={styles.scrollHint}>
            Scroll to move through the story <span aria-hidden="true">↓</span>
          </p>
        </div>
        <div className={styles.chapters}>
          {chapters.map((item, i) => (
            <article
              key={item.label}
              ref={(element) => {
                entries.current[i] = element;
              }}
              className={styles.chapter}
              data-active={chapter === i}
            >
              <p className={styles.number}>
                0{i + 1} <span>/ {item.tag}</span>
              </p>
              <h3>{item.title}</h3>
              <p>{item.copy}</p>
              {i === 5 && (
                <Link href="/resources/biology/protein-structure">
                  Look closer at proteins <span aria-hidden="true">↗</span>
                </Link>
              )}
            </article>
          ))}
        </div>
      </div>
      <div className={styles.personal}>
        <p className={styles.eyebrow}>Where this becomes personal</p>
        <h3>
          A molecular change.
          <br />
          An entire human life.
        </h3>
        <div>
          <p>
            I was born with Pyruvate Kinase Deficiency. The connection between a
            molecule and a person is something I’ve lived with. Now I study
            proteins, using code to ask what their shapes can tell us.
          </p>
          <Link href="/experience">
            The questions behind my work <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>
      <details className={styles.sources}>
        <summary>About the science &amp; visualizations</summary>
        <p>
          These are artistic 3D reconstructions, not microscope footage or a
          molecular simulation. The protocell represents ideas being
          investigated, not an established appearance or sequence of events.
          Molecules are enlarged for visibility. The final scene jumps to modern
          eukaryotic cells; its division movements are simplified.
        </p>
        <a
          href="https://science.nasa.gov/astrobiology/learning-resources/alp/first-cells-arise/"
          target="_blank"
          rel="noopener noreferrer"
        >
          NASA · How did the first cells arise? ↗
        </a>
        <a
          href="https://www3.mrc-lmb.cam.ac.uk/sites/recipe4life/the-science/to-life/"
          target="_blank"
          rel="noopener noreferrer"
        >
          MRC Laboratory of Molecular Biology · To life ↗
        </a>
      </details>
    </section>
  );
}
