import Link from 'next/link';
import styles from '../styles/HomeExplore.module.css';

const destinations = [
  {
    title: 'Biology resources',
    description:
      'Explore amino acids, protein folding, and changing shapes through interactive lessons.',
    href: '/resources',
    action: 'Explore the lessons',
  },
  {
    title: 'Research tools',
    description:
      'Look inside a cell, inspect protein structures, or read a paper alongside its models.',
    href: '/tools',
    action: 'Try the tools',
  },
  {
    title: 'Mentorship',
    description:
      'Read what helped me find my way into research, or talk through your own next step.',
    href: '/mentorship',
    action: 'Find your starting point',
  },
];

export default function HomeExplore() {
  return (
    <section className={styles.section} aria-labelledby="explore-heading">
      <div className={styles.header}>
        <h2 id="explore-heading">Explore more</h2>
        <p className={styles.intro}>
          The science I study, the tools I build, and what I’ve learned along the
          way.
        </p>
      </div>

      <div className={styles.grid}>
        {destinations.map((destination) => (
          <article className={styles.card} key={destination.href}>
            <h3>
              <Link href={destination.href} className={styles.cardLink}>
                {destination.title}
              </Link>
            </h3>
            <p className={styles.description}>{destination.description}</p>
            <div className={styles.cardFooter} aria-hidden="true">
              <span>{destination.action}</span>
              <span className={styles.arrow}>→</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
