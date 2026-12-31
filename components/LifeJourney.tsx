import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import styles from '../styles/LifeJourney.module.css';

const chapters = [
  {
    label: 'The cosmos',
    title: 'Start with a little wonder.',
    copy: 'Science fiction makes room for questions that feel too big. What is life? How does it begin? What else could it become?',
  },
  {
    label: 'Our planet',
    title: 'Then look a little closer.',
    copy: 'On one small planet, chemistry became something that could grow, copy itself, and change. We’re still piecing together how life began.',
  },
  {
    label: 'A first cell',
    title: 'A boundary. A new possibility.',
    copy: 'A membrane can keep an inside different from the outside. Early cells brought chemistry and inherited information together in a living system.',
  },
  {
    label: 'Life, unfolding',
    title: 'The extraordinary is happening inside us.',
    copy: 'Much later in life’s history, complex cells evolved ways to carefully share their chromosomes. These tiny processes make growth and reproduction possible.',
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

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setReduced(preference.matches);
    const visibility = () => setTabVisible(!document.hidden);
    motion();
    visibility();
    preference.addEventListener('change', motion);
    document.addEventListener('visibilitychange', visibility);
    const observer = new IntersectionObserver((entries) =>
      setVisible(entries[entries.length - 1]?.isIntersecting ?? false)
    );
    if (root.current) observer.observe(root.current);
    let frame = 0;
    const measure = () => {
      frame = 0;
      const target = innerHeight * 0.6;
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

  return (
    <section
      ref={root}
      className={styles.journey}
      aria-labelledby="journey-title"
    >
      <header className={styles.heading}>
        <p>Across scales / Into life</p>
        <h2 id="journey-title">
          From science fiction
          <br />
          to questions we can test.
        </h2>
        <p>The bigger the question, the closer I want to look.</p>
      </header>
      <div className={styles.layout}>
        <div className={styles.sticky}>
          <figure
            className={styles.scene}
            data-chapter={chapter}
            data-division={division}
            data-running={visible && tabVisible && !paused && !reduced}
            aria-label={`${chapters[chapter].label}: an animated journey from the cosmos into living cells`}
          >
            <div className={styles.readout}>
              <span>FIELD OF VIEW</span>
              <span>0{chapter + 1} / 04</span>
            </div>
            <svg
              viewBox="0 0 800 600"
              className={styles.world}
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="journey-planet">
                  <stop stopColor="#82c0db" />
                  <stop offset=".7" stopColor="#397da7" />
                  <stop offset="1" stopColor="#163d68" />
                </radialGradient>
                <radialGradient id="journey-cell">
                  <stop stopColor="#ebf6fa" />
                  <stop offset=".7" stopColor="#b7d9e9" />
                  <stop offset="1" stopColor="#779dbb" />
                </radialGradient>
                <clipPath id="journey-globe">
                  <circle cx="400" cy="300" r="145" />
                </clipPath>
              </defs>
              <g className={styles.cosmos}>
                {Array.from({ length: 72 }, (_, i) => (
                  <circle
                    key={i}
                    cx={(i * 137.51) % 800}
                    cy={(i * 91.73) % 600}
                    r={i % 7 === 0 ? 2 : 1}
                    fill="#d9edff"
                    opacity={0.25 + (i % 5) * 0.13}
                  />
                ))}
                <g className={styles.galaxy} fill="none" stroke="#9bc6ed">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <ellipse
                      key={i}
                      cx="400"
                      cy="300"
                      rx={90 + i * 43}
                      ry={25 + i * 21}
                      transform={`rotate(-26 400 300)`}
                      opacity={0.38 - i * 0.055}
                      strokeDasharray={`${4 + i} ${14 - i}`}
                    />
                  ))}
                  <circle
                    cx="400"
                    cy="300"
                    r="14"
                    fill="#dcf1ff"
                    stroke="none"
                  />
                </g>
                <path
                  d="M150 165h55m-28-27v55M630 430h35m-18-17v35"
                  stroke="#98c3e8"
                  strokeWidth="1"
                  opacity=".5"
                />
              </g>
              <g className={styles.planet}>
                <circle
                  cx="400"
                  cy="300"
                  r="157"
                  fill="none"
                  stroke="#9acfe6"
                  opacity=".3"
                />
                <circle cx="400" cy="300" r="145" fill="url(#journey-planet)" />
                <g clipPath="url(#journey-globe)">
                  <g className={styles.continents} fill="#93bfae">
                    <path d="m275 220 42-35 52 10 15 32-25 17-11 36-35-8-29-31Zm66 78 34 5 19 30-12 47-30 44-14-38 9-35-19-30Z" />
                    <path d="m413 213 34-26 66 20 22 25-38 21 22 24-29 17-35-14-18 28-24-12-28-42Zm18 88 34 9 18 30-19 48-24 18-15-40-17-21Zm74 80 35-15 26 32-22 19-38-13Z" />
                    <path
                      d="m285 220 42-35 52 10 15 32-25 17-11 36-35-8-29-31Z"
                      transform="translate(300 0)"
                    />
                  </g>
                  <g fill="none" stroke="#e2f4ff" opacity=".3" strokeWidth="9">
                    <path d="M260 247q140-50 270 0M280 338q140 55 280-5M355 180q50 8 100-4" />
                  </g>
                </g>
                <ellipse
                  cx="400"
                  cy="300"
                  rx="210"
                  ry="44"
                  transform="rotate(-25 400 300)"
                  fill="none"
                  stroke="#aed4ec"
                  strokeDasharray="2 10"
                  opacity=".5"
                />
              </g>
              <g className={styles.firstCell}>
                <path
                  d="M224 310C211 200 330 140 425 156S588 235 572 334 459 457 359 430 238 389 224 310Z"
                  fill="url(#journey-cell)"
                  fillOpacity=".92"
                  stroke="#baddec"
                  strokeWidth="5"
                />
                <path
                  d="M237 309C227 214 331 155 422 171S571 235 557 332 456 442 363 415 250 381 237 309Z"
                  fill="none"
                  stroke="#335e87"
                  strokeWidth="2"
                />
                <g
                  className={styles.chemistry}
                  fill="none"
                  stroke="#245b8b"
                  strokeWidth="5"
                  strokeLinecap="round"
                >
                  <path d="M308 290q20-55 54-9t55 11 50-37q-6 65-56 56t-25 46-75-5" />
                  <path
                    d="m305 225 26 7 16-19m104 165 20-15 24 11"
                    strokeWidth="3"
                  />
                </g>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <circle
                    key={i}
                    className={styles.particle}
                    cx={290 + ((i * 61) % 215)}
                    cy={220 + ((i * 43) % 170)}
                    r={5 + (i % 3)}
                    fill={i % 2 ? '#c8a1aa' : '#538d9a'}
                    style={{ animationDelay: `${i * -0.8}s` }}
                  />
                ))}
              </g>
              <g className={styles.divisionScene}>
                <g className={styles.parentCell}>
                  <ellipse
                    cx="400"
                    cy="300"
                    rx="115"
                    ry="100"
                    fill="url(#journey-cell)"
                    stroke="#d5eaf4"
                    strokeWidth="3"
                  />
                  <ellipse
                    cx="400"
                    cy="300"
                    rx="65"
                    ry="60"
                    fill="#668ab033"
                    stroke="#537ca4"
                    strokeDasharray="4 5"
                  />
                  <path
                    d="m376 276 14 44m0-44-14 44"
                    stroke="#ad6686"
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                  <path
                    d="m414 276 14 44m0-44-14 44"
                    stroke="#245b8b"
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                </g>
                {[0, 1, 2, 3].map((i) => (
                  <g
                    key={i}
                    className={styles.daughter}
                    data-cell={i}
                    style={
                      {
                        '--dx': `${i % 2 ? 125 : -125}px`,
                        '--dy': `${i < 2 ? -100 : 100}px`,
                      } as CSSProperties
                    }
                  >
                    <ellipse
                      cx="400"
                      cy="300"
                      rx="78"
                      ry="70"
                      fill="url(#journey-cell)"
                      stroke="#d5eaf4"
                      strokeWidth="3"
                    />
                    <circle
                      cx="400"
                      cy="300"
                      r="38"
                      fill="#628ab02b"
                      stroke="#537ca4"
                      strokeWidth="1"
                    />
                    <path
                      className={styles.chromosomeA}
                      d="m388 281 3 38"
                      stroke="#ad6686"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                    <path
                      className={styles.sister}
                      d="m405 281-14 38"
                      stroke="#ad6686"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                    <path
                      className={styles.chromosomeB}
                      d="m410 281-3 38"
                      stroke="#245b8b"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </g>
                ))}
              </g>
            </svg>
            <figcaption className={styles.caption}>
              <span>{chapters[chapter].label}</span>
              <span>
                {chapter === 3
                  ? division === 'mitosis'
                    ? '1 division → 2 cells · same chromosome count'
                    : '2 divisions → 4 cells · half the chromosome count'
                  : 'A schematic journey across scales'}
              </span>
            </figcaption>
            <button
              className={styles.pause}
              type="button"
              disabled={reduced}
              onClick={() => setPaused(!paused)}
            >
              {reduced
                ? 'Reduced motion'
                : paused
                  ? 'Play motion'
                  : 'Pause motion'}
            </button>
          </figure>
          <div
            className={styles.sceneControls}
            role="group"
            aria-label="Choose a scale"
          >
            {chapters.map((item, i) => (
              <button
                key={item.label}
                type="button"
                aria-pressed={chapter === i}
                onClick={() =>
                  entries.current[i]?.scrollIntoView({
                    block: 'center',
                    behavior: reduced ? 'instant' : 'smooth',
                  })
                }
              >
                {item.label}
              </button>
            ))}
          </div>
          <div
            className={styles.divisionControls}
            role="group"
            aria-label="Compare cell division"
            hidden={chapter !== 3}
          >
            <button
              type="button"
              aria-pressed={division === 'mitosis'}
              onClick={() => setDivision('mitosis')}
            >
              Mitosis · Growth &amp; repair
            </button>
            <button
              type="button"
              aria-pressed={division === 'meiosis'}
              onClick={() => setDivision('meiosis')}
            >
              Meiosis · Making egg &amp; sperm cells
            </button>
            <p>
              One chromosome pair shown. DNA is copied before division begins.
            </p>
          </div>
        </div>
        <div className={styles.chapters}>
          {chapters.map((item, i) => (
            <article
              ref={(el) => {
                entries.current[i] = el;
              }}
              key={item.label}
              className={styles.chapter}
              data-active={chapter === i}
            >
              <p className={styles.number}>
                0{i + 1} / {item.label}
              </p>
              <h3>{item.title}</h3>
              <p>{item.copy}</p>
              {i === 3 && (
                <Link href="/tools/cell-atlas">
                  Look inside the Cell Atlas →
                </Link>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
