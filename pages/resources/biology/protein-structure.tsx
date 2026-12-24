import Link from 'next/link';
import Seo from '../../../components/Seo';
import ProteinStructureHierarchyLesson from '../../../components/ProteinStructureHierarchyLesson';
import styles from '../../../styles/BiologyLesson.module.css';

export default function ProteinStructurePage() {
  return (
    <>
      <Seo
        title="Protein Structure Levels: Primary, Secondary, Tertiary & Quaternary"
        description="A simple walkthrough of the four levels of protein structure, with examples including alpha helices, myoglobin, and hemoglobin."
        path="/resources/biology/protein-structure"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Biology Lessons', path: '/resources' },
          {
            name: 'Protein structure levels',
            path: '/resources/biology/protein-structure',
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
          <h1>What are the four levels of protein structure?</h1>
          <p>
            Follow a protein from its amino-acid sequence to its folded
            shape—and, sometimes, to a team of protein chains working together.
          </p>
        </header>
        <ProteinStructureHierarchyLesson />
        <nav className={styles.lessonNavigation} aria-label="Continue learning">
          <Link href="/resources/biology/protein-folding">
            ← Lesson 02: Protein Folding
          </Link>
          <Link href="/resources/biology/fold-switching">
            Lesson 04: Protein Shapes →
          </Link>
        </nav>
      </main>
    </>
  );
}
