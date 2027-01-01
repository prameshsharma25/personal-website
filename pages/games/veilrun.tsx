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
  ['LMB / X', 'Katana cut'],
  ['RMB / Q', 'Guard / timed parry'],
  ['C', 'Vehicle camera'],
  ['R', 'Return to a safe street'],
  ['ESC', 'Pause'],
];
const views = [
  {
    name: 'Street level',
    src: '/images/games/veilrun-lantern-court.jpg',
    caption: 'Lantern Court, Kabuki Ward',
    alt: 'Residents beneath paper lanterns, timber shopfronts and a pagoda in Lantern Court.',
  },
  {
    name: 'Above the roofs',
    src: '/images/games/veilrun-kabuki.jpg',
    caption: 'Thousand Eaves, Kabuki Ward',
    alt: 'Six illuminated pagodas cascading across Kabuki’s night skyline.',
  },
];

export default function VeilrunPage() {
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );
  const [captured, setCaptured] = useState(false);
  const [notice, setNotice] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const [view, setView] = useState(0);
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
        event.source !== frame.current?.contentWindow ||
        event.data?.source !== 'neon-district'
      )
        return;
      if (event.data.type === 'ready') setStatus('ready');
      if (event.data.type === 'error') {
        setStatus('error');
        setCaptured(false);
      }
      if (event.data.type === 'playing') setCaptured(true);
      if (event.data.type === 'paused') setCaptured(false);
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
        'Bring a keyboard and mouse. You can browse here on your phone; the game needs a desktop for now.'
      );
      return;
    }
    setNotice('');
    setStatus('loading');
    setFullscreen(false);
    setCaptured(false);
    setPlaying(true);
  }
  function stop() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setPlaying(false);
    setCaptured(false);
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
          'Fullscreen is unavailable here. You can keep playing in this window.'
        );
    } catch {
      setNotice(
        'Fullscreen is unavailable here. You can keep playing in this window.'
      );
    }
  }

  return (
    <>
      <Seo
        title="VEILRUN: Night Dispatch"
        description="A night job in a city of lantern alleys and rooftop shortcuts. An independent cyberpunk courier game by Pramesh."
        path="/games/veilrun"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'VEILRUN', path: '/games/veilrun' },
        ]}
      />
      <main className={styles.page}>
        <div className={styles.editionLine}>
          <Link href="/">← Back to the website</Link>
          <span>
            A game by Pramesh <span aria-hidden="true">/</span> In development,
            v0.13
          </span>
        </div>
        <header className={styles.masthead}>
          <div>
            <p className={styles.label}>An independent courier game</p>
            <h1>VEILRUN</h1>
          </div>
          <p className={styles.subtitle}>
            Night
            <br />
            <em>Dispatch.</em>
          </p>
        </header>

        <section className={styles.cover} aria-label="Welcome to VEILRUN">
          <figure className={styles.photograph}>
            <div className={styles.photoWindow}>
              <Image
                key={views[view].src}
                src={views[view].src}
                alt={views[view].alt}
                fill
                priority={view === 0}
                sizes="(max-width: 760px) 100vw, 72vw"
                className={styles.cityImage}
              />
              <span className={styles.photoIndex} aria-hidden="true">
                {String(view + 1).padStart(2, '0')} / KABUKI
              </span>
            </div>
            <figcaption>
              <div>
                <span>{views[view].caption}</span>
                <small>Captured in the game</small>
              </div>
              <div
                className={styles.viewSwitch}
                role="group"
                aria-label="City photographs"
              >
                {views.map((item, index) => (
                  <button
                    key={item.name}
                    type="button"
                    aria-pressed={view === index}
                    onClick={() => setView(index)}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            </figcaption>
          </figure>
          <aside
            className={styles.dispatchSlip}
            aria-labelledby="dispatch-title"
          >
            <div className={styles.slipTop}>
              <span>NIGHT DISPATCH</span>
              <span>013</span>
            </div>
            <p className={styles.shiftNote}>
              The clinic is <br />
              still waiting.
            </p>
            <div className={styles.job}>
              <span className={styles.label}>Your first delivery</span>
              <h2 id="dispatch-title">First Light</h2>
              <dl>
                <div>
                  <dt>Collect</dt>
                  <dd>Courier Guild kiosk</dd>
                </div>
                <div>
                  <dt>Deliver</dt>
                  <dd>Public Clinic</dd>
                </div>
              </dl>
              <p>
                Find the amber kiosk beside you. Pick up the parcel and take it
                north. You’ll learn the city on the way.
              </p>
            </div>
            <button
              ref={launch}
              type="button"
              onClick={start}
              className={styles.play}
            >
              Play VEILRUN <span aria-hidden="true">↗</span>
            </button>
            <p className={styles.requirements}>
              Keyboard &amp; mouse. No install.
            </p>
            {!playing && notice && (
              <p className={styles.notice} role="status">
                {notice}
              </p>
            )}
            <a className={styles.guideLink} href="#field-guide">
              Before you head out ↓
            </a>
            <div className={styles.slipEnd}>
              <span className={styles.barcode} aria-hidden="true" />
              <span>VR—013 / COURIER COPY</span>
            </div>
          </aside>
        </section>

        <section
          className={styles.afterHours}
          aria-labelledby="after-hours-title"
        >
          <span className={styles.marginLabel}>After the first run</span>
          <div className={styles.story}>
            <h2 id="after-hours-title">
              Mara needs her
              <br />
              <em>water meter delivered.</em>
            </h2>
            <p>
              In Lower Grid, the water co-op has a record someone wants kept
              quiet. Carry Mara’s fragile meter through Neon Mile to the Federal
              rooftop registry. Decide who gets the evidence.
            </p>
            <p>
              The metro costs money. The grapple route is exposed. A damaged
              parcel still earns something, but you’ll feel it in your pay.
            </p>
            <p className={styles.storyTitle}>
              THE LAST CLEAN LITRE <span>/ available at Night Dispatch</span>
            </p>
          </div>
          <ol
            className={styles.routeNotes}
            aria-label="The Last Clean Litre route"
          >
            <li>
              <span className={styles.routeStop} aria-hidden="true">
                01
              </span>
              <div>
                <span>Lower Grid</span>
                <h3>Mara</h3>
                <p>Collect the fragile meter at the water co-op.</p>
              </div>
            </li>
            <li>
              <span className={styles.routeStop} aria-hidden="true">
                02
              </span>
              <div>
                <span>Neon Mile</span>
                <h3>Jun</h3>
                <p>Choose a public record or a private audit.</p>
              </div>
            </li>
            <li>
              <span className={styles.routeStop} aria-hidden="true">
                03
              </span>
              <div>
                <span>Federal rooftop</span>
                <h3>Inez</h3>
                <p>Reach the registry by lift or grapple relay.</p>
              </div>
            </li>
          </ol>
        </section>

        <section
          id="field-guide"
          className={styles.manual}
          aria-labelledby="manual-title"
        >
          <div className={styles.manualHeading}>
            <span className={styles.label}>Keep this handy</span>
            <h2 id="manual-title">Before you head out.</h2>
            <p>
              There’s no rush to take a job. Walk the lantern alleys, try the
              metro, or find a way onto the roofs.
            </p>
          </div>
          <div className={styles.manualBody}>
            <div className={styles.essentials}>
              {[
                ['W A S D', 'Move'],
                ['MOUSE', 'Look'],
                ['E', 'Interact'],
                ['ESC', 'Pause'],
              ].map(([key, action]) => (
                <div key={key}>
                  <kbd>{key}</kbd>
                  <span>{action}</span>
                </div>
              ))}
            </div>
            <details className={styles.controlDetails}>
              <summary>
                All controls &amp; getting unstuck{' '}
                <span aria-hidden="true">+</span>
              </summary>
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
                Press H for the in-game guide. Controls can be remapped in the
                pause menu; R returns you to a safe street.
              </p>
            </details>
            <details className={styles.controlDetails}>
              <summary>
                Your progress &amp; graphics <span aria-hidden="true">+</span>
              </summary>
              <p>
                Progress stays in this browser. Press Esc, then open Controls
                &amp; save files to download a backup or import one on another
                computer.
              </p>
              <p>
                Choose Low in the pause menu if the city feels heavy. WebGL
                compatibility is available when WebGPU isn’t supported. Touch
                controls are still to come.
              </p>
            </details>
          </div>
        </section>
        <footer className={styles.colophon}>
          <span>Made by Pramesh.</span>
          <p>
            A playable work in progress. The streets are open; the city is still
            being built.
          </p>
          <a href="#dispatch-title">Back to dispatch ↑</a>
        </footer>
      </main>

      {playing && (
        <dialog
          ref={stage}
          className={styles.stage}
          aria-label="VEILRUN game"
          onCancel={(event) => event.preventDefault()}
        >
          <div
            ref={gameSurface}
            className={styles.gameSurface}
            data-captured={captured}
          >
            <div className={styles.stageBar}>
              <button type="button" onClick={stop}>
                ← Exit city
              </button>
              <span className={styles.stageBrand}>
                VEILRUN <small>/ NIGHT DISPATCH</small>
              </span>
              <span role="status" className={styles.stageStatus}>
                {notice ||
                  (status === 'ready'
                    ? 'Esc to pause · H for the guide'
                    : status === 'error'
                      ? 'Startup failed — recovery options below'
                      : 'Opening the city…')}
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
              title="VEILRUN: Night Dispatch game"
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
