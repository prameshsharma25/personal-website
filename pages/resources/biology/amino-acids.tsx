import Link from 'next/link';
import Seo from '../../../components/Seo';
import AminoAcidLesson from '../../../components/AminoAcidLesson';
import styles from '../../../styles/BiologyLesson.module.css';

export default function AminoAcidsPage() {
  return (
    <>
      <Seo
        title="How do tiny building blocks shape a protein?"
        description="Explore amino acids, compare their side chains, and see how tiny parts help a real protein do its job."
        path="/resources/biology/amino-acids"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Biology Lessons', path: '/resources' },
          { name: 'Amino acids', path: '/resources/biology/amino-acids' },
        ]}
      />
      <main id="main-content" className={styles.page}>
        <header className={styles.intro}>
          <nav className={styles.breadcrumbs} aria-label="Lesson navigation">
            <Link href="/resources#biology">← Biology Lessons</Link>
            <Link href="/experience#research">My Research</Link>
          </nav>
          <p className={styles.eyebrow}>Biology Behind the Work · 01</p>
          <h1>How do tiny building blocks shape a protein?</h1>
          <p>
            Proteins are chains of amino acids. Explore the tiny parts that help
            a protein take shape and do its job.
          </p>
        </header>
        <AminoAcidLesson />
        <nav className={styles.lessonNavigation} aria-label="Continue learning">
          <Link href="/resources#biology">All Biology Lessons</Link>
          <Link href="/resources/biology/protein-folding">
            Next: What Helps A Protein Fold? →
          </Link>
        </nav>
      </main>
    </>
  );
}
