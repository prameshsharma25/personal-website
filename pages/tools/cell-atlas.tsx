import Link from 'next/link';
import CellAtlasViewer from '../../components/CellAtlasViewer';
import Seo from '../../components/Seo';
import ui from '../../styles/Interface.module.css';
import styles from '../../styles/Tools.module.css';
import atlas from '../../styles/CellAtlas.module.css';

const title = 'Interactive Cell Atlas';
const description =
  'Explore an interactive 3D model of an animal cell. Rotate and zoom the model, select organelles, and learn about their structures and functions.';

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
          <p>
            Click a structure in the cell to discover what it does. Drag to look
            around, or scroll to get closer.
          </p>
        </header>
        <section aria-label="Interactive cell atlas">
          <CellAtlasViewer />
          <p className={atlas.note}>
            Illustrative animal cell model. Structures are not shown to scale.
          </p>
        </section>
      </main>
    </>
  );
}
