import Seo from '../../../components/Seo';
import Link from 'next/link';
import BiologyFoldLesson from '../../../components/BiologyFoldLesson';
import styles from '../../../styles/BiologyLesson.module.css';

export default function FoldSwitchingLesson() {
  return (
    <>
      <Seo
        title="One protein, two shapes"
        description="Explore how a protein is made of tiny parts, how those parts form a shape, and how some proteins can fold in another way."
        path="/resources/biology/fold-switching"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Biology Lessons', path: '/resources' },
          {
            name: 'One protein, two shapes',
            path: '/resources/biology/fold-switching',
          },
        ]}
      />
      <main className={styles.page}>
        <header className={styles.intro}>
          <nav className={styles.breadcrumbs} aria-label="Lesson navigation">
            <Link href="/resources#biology">← Biology Lessons</Link>
            <Link href="/resources/biology/protein-folding">
              ← Lesson 02: Protein Folding
            </Link>
          </nav>
          <p className={styles.eyebrow}>Biology Behind the Work · 03</p>
          <h1>How can one protein have two shapes?</h1>
          <p>
            Proteins are tiny tools inside living things. Let’s look at how
            their parts fit together.
          </p>
        </header>
        <BiologyFoldLesson />
        <nav className={styles.lessonNavigation} aria-label="Continue learning">
          <Link href="/resources/biology/protein-folding">
            ← Lesson 02: Protein Folding
          </Link>
          <Link href="/resources/biology/protein-structure">
            Next: Protein Structure Levels →
          </Link>
        </nav>
      </main>
    </>
  );
}
