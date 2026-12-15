import Link from 'next/link';
import Seo from '../../../components/Seo';
import ProteinFoldingLesson from '../../../components/ProteinFoldingLesson';
import styles from '../../../styles/BiologyLesson.module.css';

export default function ProteinFoldingPage() {
  return (
    <>
      <Seo
        title="What helps a protein fold?"
        description="Explore hydrogen bonds, charges, van der Waals contacts, the hydrophobic effect, and disulfide bonds in an interactive protein structure."
        path="/resources/biology/protein-folding"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Biology Lessons', path: '/resources' },
          {
            name: 'What helps a protein fold?',
            path: '/resources/biology/protein-folding',
          },
        ]}
      />
      <main id="main-content" className={styles.page}>
        <header className={styles.intro}>
          <nav className={styles.breadcrumbs} aria-label="Lesson navigation">
            <Link href="/resources#biology">← Biology Lessons</Link>
            <Link href="/resources/biology/amino-acids">← Lesson 01: Amino Acids</Link>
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
          <Link href="/resources/biology/amino-acids">← Lesson 01: Amino Acids</Link>
          <Link href="/resources/biology/fold-switching">
            Next: How Can One Protein Have Two Shapes? →
          </Link>
        </nav>
      </main>
    </>
  );
}
