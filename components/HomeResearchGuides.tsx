import Link from 'next/link';
import ActionLink from './ActionLink';
import { STARTING_GUIDES } from '../lib/site';
import styles from '../styles/HomeResearchGuides.module.css';

const GUIDE_DETAILS = {
  nih: {
    step: 'Find your fit',
    format: 'A firsthand guide',
    takeaways: [
      'How I narrowed down labs',
      'What I brought to the interview',
      'Questions about mentoring and fit',
    ],
    action: 'Read my lab-search guide',
  },
  outreach: {
    step: 'Start a conversation',
    format: 'Real emails + templates',
    takeaways: [
      'Emails I sent and the replies',
      'Templates for different situations',
      'Subject lines and follow-ups',
    ],
    action: 'See the emails and templates',
  },
  programs: {
    step: 'Explore your options',
    format: 'A program directory',
    takeaways: [
      'Science, technology, and policy',
      'Fellowships and research programs',
      'Official links to explore each one',
    ],
    action: 'Browse the opportunities',
  },
} as const;

type GuideTheme = keyof typeof GUIDE_DETAILS;

function GuidePreview({ theme }: { theme: GuideTheme }) {
  if (theme === 'nih') {
    return (
      <div
        className={`${styles.preview} ${styles.labPreview}`}
        aria-hidden="true"
      >
        <div className={styles.folderTab}>My lab search</div>
        <div className={styles.labNotes}>
          <div className={styles.paperHeading}>
            <span>Notes on a potential lab</span>
            <span className={styles.paperMark}>↗</span>
          </div>
          <div className={styles.noteRow}>
            <span>Research</span>
            <strong>Fold-switching proteins</strong>
          </div>
          <div className={styles.noteRow}>
            <span>My connection</span>
            <strong>Computing + biology</strong>
          </div>
          <div className={styles.noteAnnotation}>What could I learn here?</div>
        </div>
      </div>
    );
  }

  if (theme === 'outreach') {
    return (
      <div
        className={`${styles.preview} ${styles.emailPreview}`}
        aria-hidden="true"
      >
        <div className={styles.email}>
          <div className={styles.paperHeading}>
            <svg viewBox="0 0 24 24" fill="none">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m4 7 8 6 8-6" />
            </svg>
            <span>From my NIH introduction</span>
          </div>
          <span className={styles.emailLine} />
          <span className={styles.emailLine} />
          <blockquote>
            “I was curious if you were taking any postbac students this year?”
          </blockquote>
          <div className={styles.emailAnnotation}>One clear question</div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${styles.preview} ${styles.programPreview}`}
      aria-hidden="true"
    >
      <div className={styles.directory}>
        <div className={styles.paperHeading}>A few places to start</div>
        {['Amgen Scholars', 'NOAA Hollings', 'Coding it Forward'].map(
          (name, i) => (
            <div className={styles.programRow} key={name}>
              <span className={styles.programIndex}>0{i + 1}</span>
              <span>{name}</span>
              <span>↗</span>
            </div>
          )
        )}
      </div>
    </div>
  );
}

export default function HomeResearchGuides() {
  return (
    <section className={styles.section} aria-labelledby="start-heading">
      <div className={styles.header}>
        <p className={styles.eyebrow}>
          From the first search to the first email
        </p>
        <h2 id="start-heading">Looking for your first research lab?</h2>
        <p className={styles.intro}>
          Start with how I chose a lab, see the emails I actually sent, or
          explore programs for your own shortlist. These are the guides I wish
          I’d had.
        </p>
      </div>

      <div className={styles.grid}>
        {STARTING_GUIDES.map((guide, i) => {
          const theme = guide.theme as GuideTheme;
          const details = GUIDE_DETAILS[theme];
          return (
            <article className={styles.card} key={guide.href}>
              <div className={styles.step}>
                <span className={styles.number}>0{i + 1}</span>
                <span>{details.step}</span>
              </div>
              <GuidePreview theme={theme} />
              <div className={styles.copy}>
                <p className={styles.format}>{details.format}</p>
                <h3>
                  <Link href={guide.href} className={styles.guideLink}>
                    {guide.label}
                  </Link>
                </h3>
                <p className={styles.description}>{guide.description}</p>
                <ul className={styles.takeaways} aria-label="Inside this guide">
                  {details.takeaways.map((takeaway) => (
                    <li key={takeaway}>{takeaway}</li>
                  ))}
                </ul>
              </div>
              <div className={styles.cardFooter} aria-hidden="true">
                <span>{details.action}</span>
                <span className={styles.arrow}>→</span>
              </div>
            </article>
          );
        })}
      </div>

      <div className={styles.tracker}>
        <div className={styles.workbook} aria-hidden="true">
          <div className={styles.workbookHeader}>Lab-search tracker</div>
          <div className={styles.worksheet}>
            <span>Lab</span>
            <span>Contact</span>
            <span>Next step</span>
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
          <div className={styles.sheetTabs}>
            <span>Shortlist</span>
            <span>Outreach</span>
          </div>
        </div>
        <div className={styles.trackerCopy}>
          <p className={styles.format}>Put it into practice</p>
          <h3>Give your search a home.</h3>
          <p>
            Keep your lab shortlist, outreach, follow-ups, and mentor-fit notes
            in one workbook.
          </p>
        </div>
        <div className={styles.trackerAction}>
          <ActionLink
            href="/resources/lab-search-tracker"
            event="tracker_invitation_click"
            source="home"
          >
            Get The Free Lab-Search Tracker <span aria-hidden="true">→</span>
          </ActionLink>
          <span>Excel, CSV & PDF · No signup</span>
        </div>
      </div>
    </section>
  );
}
