import Link from 'next/link';
import ChoiceGroup from './ChoiceGroup';
import { STARTING_GUIDES } from '../lib/site';
import type { GuideMetadata } from '../lib/guides';
import ui from '../styles/Interface.module.css';
import styles from '../styles/Resources.module.css';

const guideLabels: Record<string, string> = {
  'phd-toolkit': 'Prepare For PhD Applications',
  'early-career-programs': 'Explore Undergraduate Opportunities',
  'college-essay': 'Read My College Essay',
};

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
        topic:
          guide.slug === 'early-career-programs'
            ? 'Find A Lab'
            : 'Write An Application',
      })),
  ];
  const visible = allGuides.filter(
    (guide) => topic === 'All Guides' || guide.topic === topic
  );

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
        <div className={`${ui.grid} ${ui.listEntrance}`} key={topic}>
          {visible.map((guide, index) => (
            <Link
              data-tilt
              data-reveal
              data-reveal-delay={(index % 2) * 70}
              href={guide.href}
              key={guide.href}
              className={`${ui.panel} ${styles.guideCard}`}
            >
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
      </section>

    </>
  );
}
