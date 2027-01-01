import Link from 'next/link';
import Seo from '../components/Seo';
import ProteinStudy from '../components/ProteinStudy';
import LifeJourney from '../components/LifeJourney';
import ActionLink from '../components/ActionLink';
import HomeResearchGuides from '../components/HomeResearchGuides';
import styles from '../styles/Home.module.css';
import resource from '../styles/Resources.module.css';

export default function Home() {
  return (
    <>
      <Seo
        title="Computational Biologist"
        description="I study protein structure and fold switching at the NIH. Here I share my research, experiences moving from software into biology, and advice on finding a lab."
        path="/"
        schema={{
          '@type': 'Person',
          name: 'Pramesh Sharma',
          url: 'https://prameshsharma.com',
          jobTitle: 'Computational biologist',
          alumniOf: {
            '@type': 'CollegeOrUniversity',
            name: 'University of California, Davis',
          },
          sameAs: ['https://github.com/prameshsharma25'],
        }}
      />
      <main className={styles.home}>
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <p className={resource.eyebrow}>COMPUTATIONAL BIOLOGIST</p>
            <h1 className={styles.heroTitle}>
              <span>Hi, I’m</span> <span className={styles.name}>Pramesh.</span>
            </h1>
            <p className={styles.description}>
              At the NIH, I study proteins that can switch between different
              shapes. I use machine learning to understand these changes and the
              limits of protein structure prediction.
            </p>
            <p className={styles.description}>
              Getting here took a few changes of direction. I’ve shared what
              helped me find a lab, reach out to mentors, and move from software
              engineering into research.
            </p>
            <div className={resource.actions}>
              <ActionLink
                href="/resources"
                event="biology_lessons_open"
                source="home"
                className={resource.primaryButton}
              >
                Explore Biology Lessons →
              </ActionLink>
              <Link href="/experience" className={resource.secondaryButton}>
                About My Work
              </Link>
            </div>
          </div>
          <ProteinStudy />
        </section>
        <LifeJourney />
        <HomeResearchGuides />
        <p className={styles.personalNote}>Views are my own.</p>
      </main>
    </>
  );
}
