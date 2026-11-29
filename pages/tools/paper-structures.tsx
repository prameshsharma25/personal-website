import Link from 'next/link';
import Seo from '../../components/Seo';
import PageIntro from '../../components/PageIntro';
import PaperStructureExplorer from '../../components/PaperStructureExplorer';
import ui from '../../styles/Interface.module.css';
import styles from '../../styles/Tools.module.css';

export default function PaperStructuresPage() {
  return (
    <>
      <Seo
        title="Paper To Structure Explorer"
        description="Find protein structures linked to a research paper by article link, DOI, PubMed ID, or PMCID. Explore PDB coordinates in 3D, compare conformations, and follow a guided RfaH walkthrough."
        path="/tools/paper-structures"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Tools', path: '/tools' },
          {
            name: 'Paper To Structure Explorer',
            path: '/tools/paper-structures',
          },
        ]}
        schema={{
          '@type': 'SoftwareApplication',
          name: 'Paper To Structure Explorer',
          applicationCategory: 'ScienceApplication',
          operatingSystem: 'Web Browser',
          isAccessibleForFree: true,
          url: 'https://prameshsharma.com/tools/paper-structures',
        }}
      />
      <main className={`${ui.page} ${styles.toolsPage}`}>
        <div className={styles.breadcrumb}>
          <Link href="/tools">← All Tools</Link>
          <span>Research Preview / Literature And Structure</span>
        </div>
        <PageIntro
          eyebrow="Tools / From Paper To Coordinates"
          title="Paper To Structure"
          accent="Explorer."
          description="Follow a paper into its structures. Find the coordinates, inspect the residues, and compare the conformations behind the research."
        />
        <PaperStructureExplorer />
      </main>
    </>
  );
}
