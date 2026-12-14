import Link from 'next/link';
import Seo from '../../components/Seo';
import ProteinFoldingLesson from '../../components/ProteinFoldingLesson';
import styles from '../../styles/BiologyLesson.module.css';

export default function ProteinFoldingPage() {
  return (
    <>
      <Seo
        title="What helps a protein fold?"
        description="Explore hydrogen bonds, charges, van der Waals contacts, the hydrophobic effect, and disulfide bonds in an interactive protein structure."
        path="/biology/protein-folding"
        noindex
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Biology Lessons', path: '/resources' },
          {
            name: 'What helps a protein fold?',
            path: '/biology/protein-folding',
          },
        ]}
      />
      <main id="main-content" className={styles.page}>
        <header className={styles.intro}>
          <nav className={styles.breadcrumbs} aria-label="Lesson navigation">
            <Link href="/resources#biology">← Biology Lessons</Link>
            <Link href="/biology/fold-switching">
              ← Lesson 01: Protein Shapes
            </Link>
          </nav>
          <p className={styles.eyebrow}>Biology Behind the Work · 02</p>
          <h1>What helps a protein fold?</h1>
          <p>
            A chain bends into a shape. Zoom in to explore the bonds and tiny
            attractions that help it hold together.
          </p>
        </header>
        <ProteinFoldingLesson />
        <nav className={styles.lessonNavigation} aria-label="Continue learning">
          <Link href="/biology/fold-switching">
            ← Lesson 01: Protein Shapes
          </Link>
          <Link href="/resources#biology">All Biology Lessons →</Link>
        </nav>
      </main>
    </>
  );
}
