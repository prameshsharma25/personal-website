import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import HomeExploreVisual from './HomeExploreVisual';
import styles from '../styles/HomeExplore.module.css';

const destinations = [
  {
    scene: 'biology',
    label: 'Understand',
    title: 'Biology Resources',
    description:
      'Explore amino acids, protein folding, and changing shapes through interactive lessons.',
    href: '/resources',
    action: 'Explore the lessons',
  },
  {
    scene: 'mentorship',
    label: 'Connect',
    title: 'Mentorship',
    description:
      'Read what helped me find my way into research, or talk through your own next step.',
    href: '/mentorship',
    action: 'Find your starting point',
  },
  {
    scene: 'tools',
    label: 'Investigate',
    title: 'Research Tools',
    description:
      'Look inside a cell, inspect protein structures, or read a paper alongside its models.',
    href: '/tools',
    action: 'Try the tools',
  },
] as const;

export default function HomeExplore() {
  const section = useRef<HTMLElement>(null);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setReduced(preference.matches);
    const visibility = () => setTabVisible(!document.hidden);
    motion();
    visibility();
    preference.addEventListener('change', motion);
    document.addEventListener('visibilitychange', visibility);
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          (entry.target as HTMLElement).dataset.visible = String(
            entry.isIntersecting
          );
        });
      },
      { threshold: 0.15 }
    );
    section.current
      ?.querySelectorAll('article')
      .forEach((card) => observer.observe(card));
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', motion);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  return (
    <section
      ref={section}
      className={styles.section}
      aria-labelledby="explore-heading"
      data-running={!paused && !reduced && tabVisible}
    >
      <div className={styles.header} data-reveal>
        <div>
          <p className={styles.eyebrow}>Keep Following The Questions</p>
          <h2 id="explore-heading">Explore More</h2>
          <p className={styles.intro}>
            The science I study, the tools I build, and what I’ve learned along
            the way.
          </p>
        </div>
        {!reduced && (
          <button
            type="button"
            className={styles.motionControl}
            onClick={() => setPaused((value) => !value)}
            aria-label={
              paused ? 'Play explore animations' : 'Pause explore animations'
            }
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              {paused ? (
                <path d="m5 3 8 5-8 5Z" />
              ) : (
                <path d="M5 3v10M11 3v10" />
              )}
            </svg>
            {paused ? 'Play motion' : 'Pause motion'}
          </button>
        )}
      </div>

      <div className={styles.grid}>
        {destinations.map((destination, index) => (
          <article
            className={styles.card}
            key={destination.href}
            data-scene={destination.scene}
            data-reveal
            data-reveal-delay={index * 100}
            data-tilt
          >
            <div className={styles.visual} aria-hidden="true">
              <div className={styles.sceneLabel}>
                <span>0{index + 1}</span>
                <span>{destination.label}</span>
              </div>
              <HomeExploreVisual scene={destination.scene} />
              <span className={styles.sceneCaption}>
                {destination.scene === 'biology'
                  ? 'Lysozyme · 1LYZ'
                  : destination.scene === 'tools'
                    ? 'Pyruvate kinase · 2VGB'
                    : 'A conversation can change your direction.'}
              </span>
            </div>
            <div className={styles.cardBody}>
              <h3>
                <Link href={destination.href} className={styles.cardLink}>
                  {destination.title}
                </Link>
              </h3>
              <p className={styles.description}>{destination.description}</p>
              <div className={styles.cardFooter} aria-hidden="true">
                <span>{destination.action}</span>
                <span className={styles.arrow}>↗</span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
