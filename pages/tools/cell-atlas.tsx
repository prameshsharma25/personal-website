import Link from 'next/link';
import CellAtlasViewer from '../../components/CellAtlasViewer';
import Seo from '../../components/Seo';
import ui from '../../styles/Interface.module.css';
import styles from '../../styles/Tools.module.css';
import atlas from '../../styles/CellAtlas.module.css';

const title = 'Interactive Cell Atlas';
const description =
  'Explore an interactive 3D schematic of an animal cell. Rotate the model, select organelles, and learn about their structures and functions.';

export default function ProteinCellAtlasPage() {
  return (
    <>
      <Seo
        title={title}
        description={description}
        path="/tools/cell-atlas"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Tools', path: '/tools' },
          { name: title, path: '/tools/cell-atlas' },
        ]}
        schema={{
          '@type': 'SoftwareApplication',
          name: title,
          applicationCategory: 'EducationalApplication',
          operatingSystem: 'Web Browser',
          isAccessibleForFree: true,
          url: 'https://prameshsharma.com/tools/cell-atlas',
          description,
        }}
      />
      <main className={`${ui.page} ${styles.toolsPage} ${atlas.page}`}>
        <div className={`${styles.breadcrumb} ${atlas.breadcrumb}`}>
          <Link href="/tools">← All Tools</Link>
          <span>Cell Biology / Interactive Model</span>
        </div>
        <header className={atlas.heading}>
          <p className={atlas.eyebrow}>Cell Biology / Interactive 3D Atlas</p>
          <h1>Explore The Animal Cell</h1>
          <p>Look inside an animal cell, follow the structures that keep it running, and discover how their jobs connect. Read the guide or open the model to explore in 3D.</p>
        </header>
        <section
          className={atlas.viewerSection}
          aria-label="Interactive cell atlas"
        >
          <CellAtlasViewer />
          <p className={atlas.note}>
            Educational schematic of a generalized animal cell. Organelles are
            illustrative and are not shown to scale.
          </p>
        </section>
      </main>
    </>
  );
}
