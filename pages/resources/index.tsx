import Link from 'next/link';
import type { GetStaticProps } from 'next';
import { getAllGuides, type GuideMetadata } from '../../lib/guides';
import ResearchGuides from '../../components/ResearchGuides';
import Seo from '../../components/Seo';
import AminoAcidPreview from '../../components/AminoAcidPreview';
import BiologyLessonPreview from '../../components/BiologyLessonPreview';
import ProteinFoldingPreview from '../../components/ProteinFoldingPreview';
import resource from '../../styles/Resources.module.css';
import ui from '../../styles/Interface.module.css';
import styles from '../../styles/BiologyResources.module.css';
import folding from '../../styles/ProteinFolding.module.css';

export default function Resources({ guides }: { guides: GuideMetadata[] }) {
  return (
    <>
      <Seo
        title="Biology Lessons & Research Guides"
        description="Explore interactive biology lessons and practical guides to finding a research lab, writing cold emails, and preparing college and PhD applications."
        path="/resources"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Resources', path: '/resources' },
        ]}
      />
      <main id="main-content" className={ui.page}>
        <header className={styles.intro}>
          <p className={styles.eyebrow}>Resources / Biology Behind The Work</p>
          <h1>Biology, One Idea At A Time.</h1>
          <p>
            Start with a question. Explore a real shape. Try it for yourself.
            These visual lessons connect simple ideas to the research I do.
          </p>
        </header>
        <nav className={resource.actions} aria-label="Resource collections">
          <a href="#biology" className={resource.textLink}>Biology Lessons ↓</a>
          <a href="#guides" className={resource.textLink}>Research & Application Guides ↓</a>
        </nav>
        <section id="biology" aria-labelledby="biology-heading">
          <div className={styles.sectionHeading}>
            <h2 id="biology-heading">Explore The Visual Lessons</h2>
            <p>No Background Needed</p>
          </div>
          <article className={styles.feature}>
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
              <Link href="/resources/biology/amino-acids" className={styles.startLink}>
                Start The Visual Lesson <span aria-hidden="true">→</span>
              </Link>
            </div>
          </article>
          <article className={`${styles.feature} ${folding.nextLesson}`}>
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
          <article className={`${styles.feature} ${folding.nextLesson}`}>
            <BiologyLessonPreview />
            <div className={styles.featureCopy}>
              <p className={styles.eyebrow}>Lesson 03 / Protein Shapes</p>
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
              <Link href="/resources/biology/fold-switching" className={styles.startLink}>
                Compare Two Protein Shapes <span aria-hidden="true">→</span>
              </Link>
            </div>
          </article>
        </section>
        <ResearchGuides guides={guides} />
        <p className={styles.mentorshipLink}>
          Want to work through your next step together?{' '}
          <Link href="/mentorship">Explore Mentorship →</Link>
        </p>
      </main>
    </>
  );
}

export const getStaticProps: GetStaticProps = async () => ({
  props: { guides: getAllGuides() },
  revalidate: 3600,
});
