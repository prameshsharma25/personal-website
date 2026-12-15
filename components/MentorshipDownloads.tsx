import Link from 'next/link';
import ui from '../styles/Interface.module.css';
import styles from '../styles/Resources.module.css';

export default function MentorshipDownloads() {
  return (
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
  );
}
