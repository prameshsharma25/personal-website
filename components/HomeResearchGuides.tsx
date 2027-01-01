import Link from 'next/link';
import { STARTING_GUIDES } from '../lib/site';
import styles from '../styles/HomeResearchGuides.module.css';

export default function HomeResearchGuides() {
  return (
    <section className={styles.section} aria-labelledby="start-heading">
      <div className={styles.header}>
        <h2 id="start-heading">Looking for your first research lab?</h2>
        <p className={styles.intro}>
          Find a lab, write your first email, or explore research opportunities.
        </p>
      </div>

      <div className={styles.grid}>
        {STARTING_GUIDES.map((guide) => (
          <article className={styles.card} key={guide.href}>
            <h3>
              <Link href={guide.href} className={styles.guideLink}>
                {guide.label}
              </Link>
            </h3>
            <p className={styles.description}>{guide.description}</p>
            <div className={styles.cardFooter} aria-hidden="true">
              <span>
                {guide.theme === 'programs' ? 'Explore programs' : 'Read the guide'}
              </span>
              <span className={styles.arrow}>→</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
