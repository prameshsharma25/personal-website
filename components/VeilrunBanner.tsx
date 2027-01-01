import Image from 'next/image';
import localFont from 'next/font/local';
import ActionLink from './ActionLink';
import styles from '../styles/VeilrunBanner.module.css';

const cyber = localFont({
  src: '../public/fonts/Orbitron.ttf',
  weight: '400 900',
  display: 'swap',
  variable: '--font-veilrun',
  preload: false,
  adjustFontFallback: false,
});

export default function VeilrunBanner() {
  return (
    <section
      className={`${styles.banner} ${cyber.variable}`}
      aria-labelledby="veilrun-banner-title"
    >
      <div className={styles.city} aria-hidden="true">
        <Image
          src="/images/games/veilrun-banner.jpg"
          alt=""
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 850px) 85vw, (max-width: 1760px) 75vw, 1272px"
          className={styles.cityImage}
        />
      </div>
      <div className={styles.scanlines} aria-hidden="true" />
      <div className={styles.frame} aria-hidden="true" />

      <div className={styles.topline}>
        <span>A game by Pramesh</span>
        <span className={styles.status}>
          <i aria-hidden="true" /> Playable / In development
        </span>
      </div>

      <div className={styles.copy}>
        <p className={styles.eyebrow}>Night dispatch</p>
        <h2 id="veilrun-banner-title" className={styles.title}>
          VEILRUN
        </h2>
        <p className={styles.tagline}>Take the job. Lose the tail.</p>
        <p className={styles.description}>
          Run deliveries, grapple between rooftops, and outrun the police in a
          city that never sleeps.
        </p>
        <div className={styles.actions}>
          <ActionLink
            href="/veilrun"
            event="veilrun_open"
            source="posts_banner"
            className={styles.play}
          >
            Play Veilrun
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 12h15m-6-6 6 6-6 6" />
            </svg>
          </ActionLink>
          <p className={styles.requirements}>
            No download.
            <br />
            Keyboard + mouse.
          </p>
        </div>
      </div>

      <div className={styles.bottomline}>
        <ul className={styles.features} aria-label="Game features">
          <li>Courier runs</li>
          <li>Rooftop grappling</li>
          <li>Police pursuits</li>
        </ul>
        <span className={styles.location}>Neon Mile / In-game view</span>
      </div>
    </section>
  );
}
