import Link from 'next/link';
import Seo from '../../components/Seo';
import AminoAcidPreview from '../../components/AminoAcidPreview';
import BiologyLessonPreview from '../../components/BiologyLessonPreview';
import ProteinFoldingPreview from '../../components/ProteinFoldingPreview';
import ProteinHierarchyModel from '../../components/ProteinHierarchyModel';
import ContinueLearning from '../../components/ContinueLearning';
import PageIllustration from '../../components/PageIllustration';
import ui from '../../styles/Interface.module.css';
import styles from '../../styles/BiologyResources.module.css';
import folding from '../../styles/ProteinFolding.module.css';

export default function Resources() {
  return (
    <>
      <Seo
        title="Interactive Biology Lessons"
        description="Explore biology one idea at a time with simple explanations, real protein structures, and interactive lessons connected to Pramesh Sharma’s research."
        path="/resources"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Biology Lessons', path: '/resources' },
        ]}
      />
      <main className={ui.page}>
        <header className={`${styles.intro} ${styles.notebookIntro}`}>
          <p className={styles.eyebrow}>Resources / Biology Behind The Work</p>
          <h1>Biology, One Idea At A Time.</h1>
          <p>
            Start with a question. Explore a real shape. Try it for yourself.
            These visual lessons connect simple ideas to the research I do.
          </p>
          <PageIllustration
            topic="resources"
            className={styles.lessonDrawing}
          />
        </header>
        <ContinueLearning />
        <nav
          className={`${styles.lessonIndex} ${styles.fourLessons}`}
          aria-label="Choose A Biology Lesson"
        >
          <a href="#amino-acids">
            <span>01</span>
            <strong>Amino Acids</strong>
            <span aria-hidden="true">↘</span>
          </a>
          <a href="#protein-folding">
            <span>02</span>
            <strong>Bonds & Interactions</strong>
            <span aria-hidden="true">↘</span>
          </a>
          <a href="#protein-structure">
            <span>03</span>
            <strong>Structure Levels</strong>
            <span aria-hidden="true">↘</span>
          </a>
          <a href="#fold-switching">
            <span>04</span>
            <strong>Two Protein Shapes</strong>
            <span aria-hidden="true">↘</span>
          </a>
        </nav>
        <section id="biology" aria-labelledby="biology-heading">
          <div className={styles.sectionHeading}>
            <h2 id="biology-heading">Explore The Visual Lessons</h2>
          </div>
          <article id="amino-acids" className={styles.feature}>
            <AminoAcidPreview />
            <div className={styles.featureCopy}>
              <p className={styles.eyebrow}>Lesson 01 / Amino Acids</p>
              <h3>How Do Tiny Building Blocks Shape A Protein?</h3>
              <p>
                Meet amino acids, compare their side chains, and see how the
                tiny parts help a protein do its job.
              </p>
              <ul className={styles.lessonSkills} aria-label="Things to try">
                <li>Find A Building Block</li>
                <li>Compare Side Chains</li>
                <li>Explore A Protein’s Job</li>
              </ul>
              <Link
                href="/resources/biology/amino-acids"
                className={styles.startLink}
              >
                Start The Visual Lesson <span aria-hidden="true">→</span>
              </Link>
            </div>
          </article>
          <article
            id="protein-folding"
            className={`${styles.feature} ${folding.nextLesson}`}
          >
            <ProteinFoldingPreview />
            <div className={styles.featureCopy}>
              <p className={styles.eyebrow}>Lesson 02 / Bonds & Interactions</p>
              <h3>What Helps A Protein Fold?</h3>
              <p>
                Look inside a protein to explore hydrogen bonds, charges, close
                contacts, sulfur bridges, and the role of water.
              </p>
              <ul className={styles.lessonSkills} aria-label="Things to try">
                <li>Zoom Into A Bond</li>
                <li>Explore Six Ideas</li>
                <li>Try The Spacing</li>
              </ul>
              <Link
                href="/resources/biology/protein-folding"
                className={styles.startLink}
              >
                Explore What Helps Proteins Fold{' '}
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </article>
          <article
            id="protein-structure"
            className={`${styles.feature} ${folding.nextLesson}`}
          >
            <figure
              className={styles.preview}
              aria-label="Interactive experimental hemoglobin structure"
            >
              <p className={styles.previewTitle}>Four chains. One protein.</p>
              <div className={styles.hierarchyPreview}>
                <ProteinHierarchyModel kind="quaternary" compact />
              </div>
              <figcaption>
                Human hemoglobin · PDB 4HHB · Drag to rotate
              </figcaption>
            </figure>
            <div className={styles.featureCopy}>
              <p className={styles.eyebrow}>Lesson 03 / Protein Structure</p>
              <h3>What Are The Four Levels Of Protein Structure?</h3>
              <p>
                Follow the chain from its amino-acid sequence to local shapes, a
                whole folded chain, and assemblies of multiple chains.
              </p>
              <ul className={styles.lessonSkills} aria-label="Things to learn">
                <li>Tell The Four Levels Apart</li>
                <li>See How They Build On Each Other</li>
                <li>Learn Real Protein Examples</li>
              </ul>
              <Link
                href="/resources/biology/protein-structure"
                className={styles.startLink}
              >
                Explore Protein Structure Levels{' '}
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </article>
          <article
            id="fold-switching"
            className={`${styles.feature} ${folding.nextLesson}`}
          >
            <BiologyLessonPreview />
            <div className={styles.featureCopy}>
              <p className={styles.eyebrow}>Lesson 04 / Protein Shapes</p>
              <h3>How Can One Protein Have Two Shapes?</h3>
              <p>
                A protein is a chain of tiny parts. See how those parts can fit
                together in different ways.
              </p>
              <ul className={styles.lessonSkills} aria-label="Things to try">
                <li>Pick A Bead</li>
                <li>Turn A Model</li>
                <li>Compare Two Shapes</li>
              </ul>
              <Link
                href="/resources/biology/fold-switching"
                className={styles.startLink}
              >
                Compare Two Protein Shapes <span aria-hidden="true">→</span>
              </Link>
            </div>
          </article>
        </section>
        <p className={styles.mentorshipLink}>
          Looking for lab-search advice, application guides, or essay examples?{' '}
          <Link href="/mentorship#guides">Find them in Mentorship →</Link>
        </p>
      </main>
    </>
  );
}
