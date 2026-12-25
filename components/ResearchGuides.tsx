import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import ChoiceGroup from './ChoiceGroup';
import { STARTING_GUIDES } from '../lib/site';
import type { GuideMetadata } from '../lib/guides';
import ui from '../styles/Interface.module.css';
import styles from '../styles/Resources.module.css';
import carousel from '../styles/GuideCarousel.module.css';

const guideLabels: Record<string, string> = {
  'phd-toolkit': 'Prepare For PhD Applications',
  'early-career-programs': 'Explore Undergraduate Opportunities',
  'college-essay': 'Read My College Essay',
};

function GuideMotif({ theme }: { theme: string }) {
  return (
    <svg
      className={carousel.motif}
      viewBox="0 0 200 200"
      fill="none"
      aria-hidden="true"
    >
      {theme === 'nih' && (
        <>
          <circle cx="100" cy="100" r="62" />
          <circle cx="100" cy="100" r="35" />
          <circle cx="100" cy="100" r="10" />
          <path d="M100 19v29m0 105v28M19 100h29m105 0h28M43 43l21 21m72 72 21 21m0-114-21 21m-72 72-21 21" />
          <circle cx="100" cy="38" r="5" />
          <circle cx="162" cy="100" r="5" />
          <circle cx="100" cy="162" r="5" />
          <circle cx="38" cy="100" r="5" />
        </>
      )}
      {theme === 'outreach' && (
        <>
          <rect x="30" y="52" width="140" height="100" rx="14" />
          <path d="m35 62 65 54 65-54M37 145l48-42m78 42-48-42" />
          <path d="M46 31c34-23 80-17 105 10" strokeDasharray="4 9" />
          <path d="m142 28 11 13 4-17" />
        </>
      )}
      {(theme === 'programs' || theme === 'early-career-programs') && (
        <>
          <path d="M34 159h132M45 150l35-39 27 18 47-70" />
          <circle cx="45" cy="150" r="8" />
          <circle cx="80" cy="111" r="8" />
          <circle cx="107" cy="129" r="8" />
          <circle cx="154" cy="59" r="11" />
          <path d="m144 61 10-14 10 14" />
          <path d="M49 43v25m-12-12h24M112 29v24m-12-12h24" />
        </>
      )}
      {theme === 'phd-toolkit' && (
        <>
          <path d="M53 28h70l27 27v116H53z" />
          <path d="M123 28v29h27M70 78h62M70 98h48M70 126h18m8 0 8 8 17-20M70 151h47" />
          <path d="m55 52-19 11v20l19 11" strokeDasharray="3 7" />
        </>
      )}
      {theme === 'college-essay' && (
        <>
          <path d="M47 29h76l29 29v114H47z" />
          <path d="M123 29v31h29M65 80h67M65 99h52M65 119c17-13 28 13 43 0s24 8 31 2M65 145h44" />
          <path d="m132 155 27-27 10 10-27 27-15 5zM155 132l10 10" />
        </>
      )}
      <circle className={carousel.motifDot} cx="167" cy="39" r="4" />
    </svg>
  );
}

export default function ResearchGuides({
  guides,
  topic: requestedTopic,
  onTopicChange,
}: {
  guides: GuideMetadata[];
  topic: string;
  onTopicChange: (value: string) => void;
}) {
  const topic = ['Find A Lab', 'Write An Application'].includes(requestedTopic)
    ? requestedTopic : 'All Guides';
  const starting = STARTING_GUIDES.map((guide) => ({
    ...guide,
    topic: 'Find A Lab',
  }));
  const startingPaths = new Set(starting.map((guide) => guide.href));
  const allGuides = [
    ...starting,
    ...guides
      .filter((guide) => !startingPaths.has(guide.path))
      .map((guide) => ({
        href: guide.path,
        label: guideLabels[guide.slug] || guide.title,
        description: guide.description,
        theme: guide.slug,
        topic:
          guide.slug === 'early-career-programs'
            ? 'Find A Lab'
            : 'Write An Application',
      })),
  ];
  const visible = allGuides.filter(
    (guide) => topic === 'All Guides' || guide.topic === topic
  );
  const viewport = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
    viewport.current?.scrollTo({ left: 0, behavior: 'instant' });
  }, [topic, visible.length]);

  function goToGuide(index: number) {
    const frame = viewport.current;
    if (!frame) return;
    frame.scrollTo({ left: index * frame.clientWidth, behavior: 'smooth' });
  }

  return (
    <>
      <section
        id="guides"
        className={ui.section}
        aria-labelledby="guides-heading"
      >
        <div data-reveal className={ui.sectionHeading}>
          <h2 id="guides-heading">Start With A Guide</h2>
          <p>Choose What You’re Working On</p>
        </div>
        <ChoiceGroup
          label="Filter Guides By Goal"
          value={topic}
          onChange={onTopicChange}
          options={['All Guides', 'Find A Lab', 'Write An Application'].map(
            (value) => ({ value, label: value })
          )}
        />
        <p role="status" className={ui.results}>
          {visible.length} Guides
        </p>
        <div className={carousel.carousel} key={topic}>
          <div
            className={carousel.viewport}
            ref={viewport}
            role="group"
            aria-label="Research guides"
            aria-roledescription="carousel"
            onScroll={(event) => {
              const frame = event.currentTarget;
              setActiveIndex(
                Math.min(
                  visible.length - 1,
                  Math.round(frame.scrollLeft / frame.clientWidth)
                )
              );
            }}
          >
            {visible.map((guide, index) => (
              <Link
                data-tilt
                href={guide.href}
                key={guide.href}
                className={`${ui.panel} ${styles.guideCard} ${carousel.slide}`}
                aria-label={`${guide.label}. Guide ${index + 1} of ${visible.length}`}
                data-active={index === activeIndex}
                data-side={index < activeIndex ? 'previous' : 'next'}
                data-index={String(index + 1).padStart(2, '0')}
                data-theme={guide.theme}
              >
                <GuideMotif theme={guide.theme} />
                <div className={`${ui.meta} ${styles.guideMeta}`}>
                  <span>{guide.topic}</span>
                  <span aria-hidden="true">↗</span>
                </div>
                <h3>{guide.label}</h3>
                <p>{guide.description}</p>
                <span className={styles.guideAction}>
                  Read The Guide <span aria-hidden="true">→</span>
                </span>
              </Link>
            ))}
          </div>
          <div className={carousel.controls}>
            <span className={carousel.position} aria-live="polite">
              <strong>{String(activeIndex + 1).padStart(2, '0')}</strong>
              <span aria-hidden="true"> / </span>
              {String(visible.length).padStart(2, '0')}
            </span>
            <div className={carousel.progress} aria-hidden="true">
              <span
                style={{
                  transform: `scaleX(${(activeIndex + 1) / visible.length})`,
                }}
              />
            </div>
            <div className={carousel.buttons}>
              <button
                type="button"
                aria-label="Previous guide"
                disabled={activeIndex === 0}
                onClick={() => goToGuide(activeIndex - 1)}
              >
                ←
              </button>
              <button
                type="button"
                aria-label="Next guide"
                disabled={activeIndex >= visible.length - 1}
                onClick={() => goToGuide(activeIndex + 1)}
              >
                →
              </button>
            </div>
          </div>
        </div>
      </section>

    </>
  );
}
