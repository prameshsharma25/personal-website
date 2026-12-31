import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import Seo from '../../components/Seo';
import styles from '../../styles/NeonDistrict.module.css';

const controls = [
  ['W A S D', 'Move'],
  ['MOUSE', 'Look around'],
  ['SHIFT', 'Sprint / bike boost'],
  ['SPACE', 'Jump / release grapple'],
  ['F', 'Fire / release grapple'],
  ['E', 'Interact / enter vehicle'],
  ['1 / 2 / 3', 'Choose equipment'],
  ['C', 'Change vehicle camera'],
  ['R', 'Respawn / get unstuck'],
  ['ESC', 'Pause / release mouse'],
];

export default function NeonDistrictPage() {
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );
  const [notice, setNotice] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDialogElement>(null);
  const gameSurface = useRef<HTMLDivElement>(null);
  const launch = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!playing) return;
    stage.current?.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onMessage(event: MessageEvent) {
      if (
        event.origin !== window.location.origin ||
        event.source !== frame.current?.contentWindow
      )
        return;
      if (event.data?.source !== 'neon-district') return;
      if (event.data.type === 'ready') setStatus('ready');
      if (event.data.type === 'error') setStatus('error');
    }
    window.addEventListener('message', onMessage);
    const onFullscreenChange = () =>
      setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('message', onMessage);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [playing]);

  function start() {
    if (
      matchMedia('(pointer: coarse)').matches &&
      !matchMedia('(any-pointer: fine)').matches
    ) {
      setNotice(
        'Open this page on a computer with a keyboard and mouse. Touch controls are not available yet.'
      );
      return;
    }
    setNotice('');
    setStatus('loading');
    setFullscreen(false);
    setPlaying(true);
  }

  function stop() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setPlaying(false);
    setNotice('');
    requestAnimationFrame(() => launch.current?.focus());
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (gameSurface.current?.requestFullscreen)
        await gameSurface.current.requestFullscreen();
      else
        setNotice(
          'Fullscreen is unavailable in this browser. You can still play in this window.'
        );
    } catch {
      setNotice(
        'Fullscreen was unavailable. You can still play in this window.'
      );
    }
  }

  return (
    <>
      <Seo
        title="Neon District: Afterhours"
        description="Explore an original cyberpunk city as an independent courier. Play the Neon District: Afterhours prototype in your browser."
        path="/games/neon-district"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Neon District', path: '/games/neon-district' },
        ]}
      />
      <main className={styles.page}>
        <div className={styles.breadcrumb}>
          <Link href="/">← Back to the website</Link>
          <span>AFTER HOURS / A GAME BY PRAMESH</span>
        </div>

        <section className={styles.hero} aria-labelledby="game-title">
          <Image
            src="/images/games/neon-district.jpg"
            alt="Neon signs, elevated roads, and towers in the Neon District prototype"
            fill
            sizes="100vw"
            priority
            className={styles.cityImage}
          />
          <div className={styles.heroShade} />
          <div className={styles.heroTop}>
            <span>
              <i /> ORIGINAL BROWSER GAME
            </span>
            <span className={styles.build}>PLAYABLE PROTOTYPE / 0.11.4</span>
          </div>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>WELCOME TO THE NIGHT SHIFT</p>
            <h1 id="game-title">
              NEON
              <br />
              <span>DISTRICT</span>
            </h1>
            <p className={styles.subtitle}>A F T E R H O U R S</p>
            <p className={styles.description}>
              A city that never clocks out. A parcel with somewhere to be. Find
              your own way through the streets, rooftops, and hidden spaces in
              between.
            </p>
            <div className={styles.actions}>
              <button
                ref={launch}
                type="button"
                onClick={start}
                className={styles.play}
              >
                Play Neon District <span aria-hidden="true">↗</span>
              </button>
              <a href="#field-guide" className={styles.guideLink}>
                Read the field guide ↓
              </a>
            </div>
            <p className={styles.requirements}>
              Desktop · Keyboard &amp; mouse · No install
            </p>
            {!playing && notice && (
              <p className={styles.notice} role="status">
                {notice}
              </p>
            )}
          </div>
          <div className={styles.heroBottom}>
            <span>COURIER. CLIMBER. CITIZEN.</span>
            <span>YOUR ROUTE. YOUR NIGHT.</span>
          </div>
        </section>

        <div className={styles.details} id="field-guide">
          <section className={styles.briefing} aria-labelledby="shift-title">
            <p className={styles.eyebrow}>01 / YOUR FIRST SHIFT</p>
            <h2 id="shift-title">
              Every parcel has a price.
              <br />
              Every route is yours.
            </h2>
            <p>
              You’re an independent courier in a city built on top of itself.
              Start in Neon Mile, follow the map toward Kitsune Market, and look
              for Courier Guild work.
            </p>
            <ol className={styles.steps}>
              <li>
                <strong>Find a contract.</strong> Walk up to contacts and press
                E to talk. Accept a courier job, then follow its pickup and
                delivery markers.
              </li>
              <li>
                <strong>Choose your route.</strong> Walk the streets, try a
                vehicle, find a metro station, or aim your grapple at the
                skyline.
              </li>
              <li>
                <strong>Learn the city.</strong> Explore interiors and alley
                entrances. R returns you to a safe street checkpoint if you get
                stuck.
              </li>
            </ol>
          </section>
          <section className={styles.controls} aria-labelledby="controls-title">
            <p className={styles.eyebrow}>02 / FIELD GUIDE</p>
            <h2 id="controls-title">Get your bearings.</h2>
            <dl>
              {controls.map(([key, action]) => (
                <div key={key}>
                  <dt>
                    <kbd>{key}</kbd>
                  </dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
            <p>
              Press H in the city for the full guide. Press Esc to pause before
              changing graphics or audio settings.
            </p>
          </section>
        </div>

        <aside className={styles.workshop} aria-label="About this prototype">
          <span className={styles.workshopMark} aria-hidden="true">
            ND<span>_</span>
          </span>
          <div>
            <h2>A city under construction.</h2>
            <p>
              This is an evolving prototype. Expect rough edges in movement,
              traffic, and the world simulation. Graphics settings are available
              in the game; performance depends on your computer.
            </p>
            <p>
              Credits, reputation, story progress, and equipment ownership save
              in this browser. Your position and active courier run reset when
              you leave. Touch controls aren’t available yet.
            </p>
          </div>
          <span className={styles.buildTag}>
            WEBSITE EDITION
            <br />
            BUILD 0.11.4
          </span>
        </aside>
      </main>

      {playing && (
        <dialog
          ref={stage}
          className={styles.stage}
          aria-label="Neon District game"
          onCancel={(event) => event.preventDefault()}
        >
          <div ref={gameSurface} className={styles.gameSurface}>
            <div className={styles.stageBar}>
              <button type="button" onClick={stop}>
                ← Exit city
              </button>
              <span className={styles.stageBrand}>
                NEON DISTRICT <small>/ AFTERHOURS</small>
              </span>
              <span role="status" className={styles.stageStatus}>
                {notice ||
                  (status === 'ready'
                    ? 'ESC to pause · R to respawn'
                    : status === 'error'
                      ? 'Use the recovery options below'
                      : 'Constructing the city…')}
              </span>
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-pressed={fullscreen}
              >
                {fullscreen ? 'Exit fullscreen ↙' : 'Fullscreen ⤢'}
              </button>
            </div>
            <iframe
              ref={frame}
              src="/games/neon-district/index.html"
              title="Neon District: Afterhours game"
              allow="fullscreen; autoplay"
              allowFullScreen
              className={styles.gameFrame}
            />
          </div>
        </dialog>
      )}
    </>
  );
}
