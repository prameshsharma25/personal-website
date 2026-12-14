import { useState } from 'react';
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

export default function MentorshipResources({
  guides,
}: {
  guides: GuideMetadata[];
}) {
  const [topic, setTopic] = useState('All Guides');
  const starting = STARTING_GUIDES.map((guide) => ({
    ...guide,
    topic: 'Find A Lab',
  }));
  const startingPaths = new Set(starting.map((guide) => guide.href));
  const allGuides = [
    ...starting,
    ...guides
      .filter((guide) => !startingPaths.has(`/mentorship/${guide.slug}`))
      .map((guide) => ({
        href: `/mentorship/${guide.slug}`,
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
          onChange={setTopic}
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

      <section
        id="downloads"
        className={ui.section}
        aria-labelledby="downloads-heading"
      >
        <div data-reveal className={ui.sectionHeading}>
          <h2 id="downloads-heading">Tools You Can Use</h2>
          <p>Organize Your Search And Prepare Your Application</p>
        </div>
        <div className={ui.grid}>
          <article
            data-tilt
            data-reveal
            className={`${ui.panel} ${styles.featuredTool} ${styles.trackerTool}`}
          >
            <div className={`${ui.meta} ${styles.toolMeta}`}>
              <span>01 / Free Download</span>
              <span>Excel + CSV + PDF</span>
            </div>
            <div className={styles.trackerPreview} aria-hidden="true">
              <span>Lab</span>
              <span>Connection</span>
              <span>Next Step</span>
              {Array.from({ length: 9 }, (_, i) => (
                <i key={i} />
              ))}
            </div>
            <h3>Lab-Search Tracker</h3>
            <p>
              A lab shortlist, outreach log, follow-up dates, and a comparison
              worksheet in one workbook.
            </p>
            <Link
              href="/resources/lab-search-tracker"
              className={styles.primaryButton}
            >
              Get The Free Tracker <span aria-hidden="true">↗</span>
            </Link>
          </article>
          <article
            data-tilt
            data-reveal
            data-reveal-delay="80"
            className={`${ui.panel} ${styles.featuredTool} ${styles.essayTool}`}
          >
            <div className={`${ui.meta} ${styles.toolMeta}`}>
              <span>02 / The Application Essays</span>
              <span>$5 · PDF Collection</span>
            </div>
            <div className={styles.essayPreview} aria-hidden="true">
              <span>Research.</span>
              <span>Experience.</span>
              <span>Purpose.</span>
            </div>
            <h3>My PhD Application Essays</h3>
            <p>
              Two essays on becoming a researcher: a statement of purpose and a
              personal statement, in PDF, with a reading note.
            </p>
            <Link
              href="/resources/phd-essay-bundle"
              className={styles.secondaryButton}
            >
              Preview The Bundle <span aria-hidden="true">↗</span>
            </Link>
          </article>
        </div>
      </section>
    </>
  );
}
