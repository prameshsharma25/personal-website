import Link from 'next/link';
import Seo from '../../components/Seo';
import PageIntro from '../../components/PageIntro';
import PaperStructureExplorer from '../../components/PaperStructureExplorer';
import RelatedContent from '../../components/RelatedContent';
import { pageRelatedLinks } from '../../lib/content-links';
import ui from '../../styles/Interface.module.css';
import styles from '../../styles/Tools.module.css';

export default function PaperStructuresPage() {
  return (
    <>
      <Seo
        title="Interactive Publication Viewer"
        description="Read research papers with clickable structure references. See real 3D protein models alongside the authors’ text, with source passages and publication context."
        path="/tools/paper-structures"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Tools', path: '/tools' },
          {
            name: 'Interactive Publication Viewer',
            path: '/tools/paper-structures',
          },
        ]}
        schema={{
          '@type': 'SoftwareApplication',
          name: 'Interactive Publication Viewer',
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
          title="Read The Paper."
          accent="See The Structure."
          description="A visual companion for reading research. Open a publication link or upload a PDF, follow its structure references, and see the coordinates alongside the authors’ words."
        />
        <PaperStructureExplorer />
        <RelatedContent links={pageRelatedLinks['/tools/paper-structures']} source="/tools/paper-structures" title="Explore Related Tools And Research" />
      </main>
    </>
  );
}
