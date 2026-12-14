import Seo from '../../components/Seo';
import Link from 'next/link';
import BiologyFoldLesson from '../../components/BiologyFoldLesson';
import styles from '../../styles/BiologyLesson.module.css';

export default function FoldSwitchingLesson() {
  return (
    <>
      <Seo
        title="One protein, two shapes"
        description="Explore how a protein is made of tiny parts, how those parts form a shape, and how some proteins can fold in another way."
        path="/biology/fold-switching"
        noindex
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Biology Lessons', path: '/resources' },
          { name: 'One protein, two shapes', path: '/biology/fold-switching' },
        ]}
      />
      <main id="main-content" className={styles.page}>
        <header className={styles.intro}>
          <nav className={styles.breadcrumbs} aria-label="Lesson navigation">
            <Link href="/resources#biology">← Biology Lessons</Link>
            <Link href="/experience#research">My Research</Link>
          </nav>
          <p className={styles.eyebrow}>Biology Behind the Work · 01</p>
          <h1>How can one protein have two shapes?</h1>
          <p>
            Proteins are tiny tools inside living things. Let’s look at how
            their parts fit together.
          </p>
        </header>
        <BiologyFoldLesson />
        <nav className={styles.lessonNavigation} aria-label="Continue learning">
          <Link href="/resources#biology">All Biology Lessons</Link>
          <Link href="/biology/protein-folding">Next: What Helps A Protein Fold? →</Link>
        </nav>
      </main>
    </>
  );
}
