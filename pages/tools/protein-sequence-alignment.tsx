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
      </main>
    </>
  );
}
