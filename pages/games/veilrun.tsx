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
  ['LMB / X', 'Katana cut / follow-up'],
  ['RMB / Q', 'Hold guard / timed parry'],
  ['C', 'Change vehicle camera'],
  ['R', 'Respawn / get unstuck'],
  ['ESC', 'Pause / release mouse'],
];

const districts = [
  [
    'Lower Grid',
    'Built by its residents',
    'Stacked homes, exposed utilities, and improvised terraces.',
  ],
  [
    'Neon Mile',
    'The city on display',
    'Media towers and luminous facades above the commercial avenue.',
  ],
  [
    'Kabuki Ward',
    'Tradition, extended upward',
    'Cascading shrine towers, lantern alleys, tea houses and garden terraces beneath seven-tier Thousand Eaves.',
  ],
  [
    'Federal District',
    'Power above the street',
    'Monumental towers, precise setbacks, and restrained gold light.',
  ],
  [
    'Glass Quarter',
    'A polished corporate future',
    'Faceted glass silhouettes and cool, illuminated edges.',
  ],
  [
    'Central Grid',
    'Where the routes meet',
    'Civic towers and stepped structures at the city’s center.',
  ],
  [
    'Old Signal',
    'Industry never sleeps',
    'Brick, service gantries, and the bones of old infrastructure.',
  ],
  [
    'Eastern Stacks',
    'A place to come home',
    'Residential terraces and planted edges beyond the towers.',
  ],
];

export default function VeilrunPage() {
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
        title="VEILRUN: Night Dispatch"
        description="Explore an original cyberpunk city as an independent courier. Play the VEILRUN: Night Dispatch prototype in your browser."
        path="/games/veilrun"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'VEILRUN', path: '/games/veilrun' },
        ]}
      />
      <main className={styles.page}>
        <div className={styles.breadcrumb}>
          <Link href="/">← Back to the website</Link>
          <span>NIGHT DISPATCH / A GAME BY PRAMESH</span>
        </div>

        <section className={styles.hero} aria-labelledby="game-title">
          <Image
            src="/images/games/veilrun.jpg"
            alt="Cascading pagodas, illuminated screens and lantern courts in VEILRUN’s Kabuki Ward"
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
            <span className={styles.build}>PLAYABLE ALPHA / 0.13</span>
          </div>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>WELCOME TO THE NIGHT SHIFT</p>
            <h1 id="game-title">
              VEIL<span>RUN</span>
            </h1>
            <p className={styles.subtitle}>N I G H T D I S P A T C H</p>
            <p className={styles.description}>
              The city belongs to the corporations. The routes belong to you.
              Carry what matters through neon canyons, stacked neighborhoods,
              and towers built above the clouds.
            </p>
            <div className={styles.actions}>
              <button
                ref={launch}
                type="button"
                onClick={start}
                className={styles.play}
              >
                Play VEILRUN <span aria-hidden="true">↗</span>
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
            <span>ONE CITY. MANY WORLDS.</span>
            <span>EVERY HANDOVER MATTERS.</span>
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
              Learn the streets with FIRST LIGHT, a short clinic delivery from
              the amber Courier Guild kiosk. Then visit Night Dispatch nearby
              for The Last Clean Litre: three clients, a fragile water meter,
              and a choice about who gets the evidence.
            </p>
            <ol className={styles.steps}>
              <li>
                <strong>Take the first job.</strong> Press E at the amber
                dispatch kiosk, accept FIRST LIGHT, then press E again to
                collect the parcel.
              </li>
              <li>
                <strong>Make the handover.</strong> Follow the amber marker
                north along the avenue to the Public Clinic. Press E at the
                dropbox to deliver and collect your payment.
              </li>
              <li>
                <strong>Take the night shift.</strong> At Night Dispatch, carry
                Mara’s meter from Lower Grid through Jun’s Neon Mile exchange to
                Inez on the Federal rooftop. Walk to the public roof lift, pay
                for metro travel, or risk the grapple relays. Your decision
                changes faction trust and opens a new route benefit.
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
              changing graphics or audio settings. Controls &amp; save files
              lets you remap keys and download or load your progress.
            </p>
          </section>
        </div>

        <section className={styles.districts} aria-labelledby="districts-title">
          <div className={styles.districtHeading}>
            <div>
              <p className={styles.eyebrow}>03 / KNOW YOUR CITY</p>
              <h2 id="districts-title">Read the skyline.</h2>
            </div>
            <p>
              Every neighborhood tells you who built it, who owns it, and who
              keeps it running.
            </p>
          </div>
          <div className={styles.districtGrid}>
            {districts.map(([name, identity, architecture], index) => (
              <article key={name} className={styles.districtCard}>
                <span className={styles.districtNumber}>
                  {String(index + 1).padStart(2, '0')} / DISTRICT FILE
                </span>
                <h3>{name}</h3>
                <strong>{identity}</strong>
                <p>{architecture}</p>
              </article>
            ))}
          </div>
        </section>

        <aside className={styles.workshop} aria-label="About this prototype">
          <span className={styles.workshopMark} aria-hidden="true">
            VR<span>_</span>
          </span>
          <div>
            <h2>A city under construction.</h2>
            <p>
              This playable alpha is growing from a browser prototype. Some
              routes and systems are still being refined. Press Esc for graphics
              and audio settings; choose Low for a lighter city.
            </p>
            <p>
              Progress is saved on this browser and device. Download a save from
              the pause menu to back it up or move it to another browser. A
              keyboard and mouse are required; touch controls are planned for a
              later version.
            </p>
          </div>
          <span className={styles.buildTag}>
            NIGHT DISPATCH
            <br />
            BUILD 0.13
          </span>
        </aside>
      </main>

      {playing && (
        <dialog
          ref={stage}
          className={styles.stage}
          aria-label="VEILRUN game"
          onCancel={(event) => event.preventDefault()}
        >
          <div ref={gameSurface} className={styles.gameSurface}>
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
                    ? 'ESC settings · H guide · R unstuck'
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
