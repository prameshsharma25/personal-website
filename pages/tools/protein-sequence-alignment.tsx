import Link from 'next/link';
import Seo from '../../components/Seo';
import PageIntro from '../../components/PageIntro';
import ProteinSequenceAlignmentTool from '../../components/ProteinSequenceAlignmentTool';
import ui from '../../styles/Interface.module.css';
import styles from '../../styles/Tools.module.css';
import pageStyles from '../../styles/ProteinSequenceAlignment.module.css';

export default function ProteinSequenceAlignmentPage() {
  return (
    <>
      <Seo
        title="Protein Sequence Alignment Tool | Compare Amino Acid Sequences"
        description="Compare protein sequences in your browser with global, local, or semiglobal alignment, selectable substitution matrices, and adjustable gap penalties."
        path="/tools/protein-sequence-alignment"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Tools', path: '/tools' },
          {
            name: 'Protein Sequence Alignment',
            path: '/tools/protein-sequence-alignment',
          },
        ]}
        schema={{
          '@type': 'SoftwareApplication',
          name: 'Protein Sequence Alignment Tool',
          applicationCategory: 'ScienceApplication',
          operatingSystem: 'Web Browser',
          isAccessibleForFree: true,
          url: 'https://prameshsharma.com/tools/protein-sequence-alignment',
        }}
      />
      <main className={`${ui.page} ${styles.toolsPage} ${pageStyles.page}`}>
        <div className={styles.breadcrumb}>
          <Link href="/tools">← All Tools</Link>
          <span>Tools / Protein Sequence</span>
        </div>
        <PageIntro
          eyebrow="Tools / Pairwise Protein Alignment"
          title="Compare Protein"
          accent="Sequences."
          description="Paste two amino acid sequences. We’ll line them up and make the matches, changes, and gaps easy to read."
        />
        <ProteinSequenceAlignmentTool />
        <section
          className={pageStyles.explainer}
          aria-labelledby="alignment-about"
        >
          <p className={pageStyles.eyebrow}>A quick guide</p>
          <h2 id="alignment-about">What does a protein alignment show?</h2>
          <p>
            An alignment places residues from two sequences into columns.
            Matching letters mark identical amino acids. A dash marks a gap
            added to make a possible correspondence easier to see. Similarity
            scores reward some amino-acid substitutions that share chemical
            properties.
          </p>
          <p>
            Global alignment with BLOSUM62 is the default. Advanced settings
            also offer local and semiglobal modes, BLOSUM45, BLOSUM80, PAM250,
            adjustable gap penalties, and optional low complexity masking. The
            tool does not search a protein database, calculate an E-value, or
            prove that two proteins share a biological function.
          </p>
          <p>
            The example uses the chicken lysozyme precursor and its mature
            chain. The mature protein begins at residue 19 after the signal
            peptide is removed.{' '}
            <a
              href="https://www.uniprot.org/uniprotkb/P00698/entry"
              target="_blank"
              rel="noreferrer"
            >
              UniProt P00698 ↗
            </a>
          </p>
        </section>
      </main>
    </>
  );
}
