import Link from 'next/link';
import Seo from '../../components/Seo';
import PageIntro from '../../components/PageIntro';
import ToolsStructureStudy from '../../components/ToolsStructureStudy';
import PaperStructurePreview from '../../components/PaperStructurePreview';
import AmyloidStructurePreview from '../../components/AmyloidStructurePreview';
import ProteinAnnotationPreview from '../../components/ProteinAnnotationPreview';
import ProteinSequenceAlignmentPreview from '../../components/ProteinSequenceAlignmentPreview';
import ProteinCellAtlasPreview from '../../components/ProteinCellAtlasPreview';
import ui from '../../styles/Interface.module.css';
import styles from '../../styles/Tools.module.css';

type CapabilityIcon =
  | 'inspect'
  | 'compare'
  | 'export'
  | 'read'
  | 'structure'
  | 'share';

function CapabilitySymbol({ name }: { name: CapabilityIcon }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {name === 'inspect' && (
        <>
          <circle cx="10" cy="10" r="6" />
          <path d="m14.5 14.5 5 5M10 7v6M7 10h6" />
        </>
      )}
      {name === 'compare' && (
        <>
          <path d="m3 8 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5M3 16l9 5 9-5" />
        </>
      )}
      {name === 'export' && (
        <>
          <path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5" />
        </>
      )}
      {name === 'read' && (
        <>
          <path d="M5 3h10l4 4v14H5V3Zm9 0v5h5M8 12h8M8 16h6" />
        </>
      )}
      {name === 'structure' && (
        <>
          <circle cx="6" cy="7" r="3" />
          <circle cx="18" cy="6" r="2" />
          <circle cx="15" cy="18" r="3" />
          <path d="m9 7 7-1M8 9l5 7m4-8-1 7" />
        </>
      )}
      {name === 'share' && (
        <>
          <path d="m10 14 4-4m-6 1-2 2a3.5 3.5 0 0 0 5 5l2-2m-2-8 2-2a3.5 3.5 0 0 1 5 5l-2 2" />
        </>
      )}
    </svg>
  );
}

const tools = [
  {
    id: 'amyloid',
    category: 'Structure & Geometry',
    Preview: AmyloidStructurePreview,
    title: 'Amyloid Structure Analysis',
    description:
      'Inspect amyloid structure models, compare candidate assemblies, and review analysis results in one workspace.',
    capabilities: [
      {
        icon: 'inspect',
        title: 'Inspect Each Assembly',
        description:
          'Review structural measurements and warnings for each assembly.',
      },
      {
        icon: 'compare',
        title: 'Find Diverse Candidates',
        description:
          'Compare structures, group similar candidates, and identify representative models.',
      },
      {
        icon: 'export',
        title: 'Keep Your Results',
        description:
          'Save progress and export reports or representative structures.',
      },
    ],
    input: 'PDB, mmCIF, or a sequence with GPU',
    href: '/tools/amyloid-inspector',
    action: 'Open analysis',
  },
  {
    id: 'annotations',
    category: 'Sequence & Function',
    Preview: ProteinAnnotationPreview,
    title: 'Protein Annotation Explorer',
    description:
      'Explore protein annotations alongside their sequence and structure, or compare structures to investigate differences.',
    capabilities: [
      {
        icon: 'inspect',
        title: 'Explore A Region',
        description:
          'Select sequence or structure regions to inspect associated annotations.',
      },
      {
        icon: 'compare',
        title: 'Compare Conformations',
        description:
          'Compare structures against a reference and review their differences.',
      },
      {
        icon: 'export',
        title: 'Follow The Evidence',
        description:
          'Review annotations and their sources, then export your findings.',
      },
    ],
    input: 'Structure, sequence, or UniProt',
    href: '/tools/protein-annotations',
    action: 'Open annotation explorer',
  },
  {
    id: 'papers',
    category: 'Papers & Models',
    Preview: PaperStructurePreview,
    title: 'Interactive Publication Viewer',
    description:
      'Read research papers alongside related structures, with text and models kept in context.',
    capabilities: [
      {
        icon: 'read',
        title: 'Read In Context',
        description:
          'Keep article sections, figures, and captions available while you read.',
      },
      {
        icon: 'structure',
        title: 'See What The Paper Describes',
        description: 'Open a related 3D model alongside the relevant passage.',
      },
      {
        icon: 'share',
        title: 'Return To Any Passage',
        description:
          'Return to a referenced passage or share a link to that view.',
      },
    ],
    input: 'DOI, PubMed, or a paper link',
    href: '/tools/paper-structures',
    action: 'Read a paper',
  },
  {
    id: 'alignment',
    category: 'Sequence Comparison',
    Preview: ProteinSequenceAlignmentPreview,
    title: 'Protein Sequence Alignment',
    description:
      'Compare protein sequences in a clear view that makes aligned positions and differences easier to inspect.',
    capabilities: [
      {
        icon: 'compare',
        title: 'See What Matches',
        description: 'View matching positions, substitutions, and gaps.',
      },
      {
        icon: 'inspect',
        title: 'Understand The Score',
        description: 'Review factors that influence the alignment score.',
      },
      {
        icon: 'share',
        title: 'Keep It Simple',
        description:
          'Create and copy a formatted alignment from two sequences.',
      },
    ],
    input: 'Two protein sequences or FASTA records',
    href: '/tools/protein-sequence-alignment',
    action: 'Align sequences',
  },
  {
    id: 'cell-atlas',
    category: 'Cell Biology',
    Preview: ProteinCellAtlasPreview,
    title: 'Interactive Cell Atlas',
    description:
      'Explore an interactive 3D cell model and learn how its structures are organized.',
    capabilities: [
      {
        icon: 'structure',
        title: 'Explore The Cell',
        description:
          'Rotate the model and select structures in 3D or from a list.',
      },
      {
        icon: 'inspect',
        title: 'Understand Each Organelle',
        description:
          'View concise information about structures and their roles.',
      },
      {
        icon: 'share',
        title: 'Move Around Freely',
        description:
          'Search structures, adjust labels, and change the model view.',
      },
    ],
    input: 'A generalized animal cell schematic',
    href: '/tools/cell-atlas',
    action: 'Explore the cell',
  },
] satisfies {
  id: string;
  category: string;
  Preview: typeof AmyloidStructurePreview;
  title: string;
  description: string;
  capabilities: { icon: CapabilityIcon; title: string; description: string }[];
  input: string;
  href: string;
  action: string;
}[];

export default function Tools() {
  return (
    <>
      <Seo
        title="Structural Biology Tools"
        description="Explore protein sequence alignment, amyloid structure analysis, protein annotations, an interactive 3D animal cell atlas, and publication tools from Pramesh Sharma."
        path="/tools"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Tools', path: '/tools' },
        ]}
      />
      <main className={`${ui.page} ${styles.toolsPage}`}>
        <PageIntro
          eyebrow="Tools / Structural Biology"
          title="A Closer Look At"
          accent="Your Structures."
          description="Tools from my ongoing research, built to make structural predictions easier to inspect and question."
          illustration={<ToolsStructureStudy />}
        />
        <div className={styles.toolDeck}>
          {tools.map(
            (
              {
                id,
                category,
                Preview,
                title,
                description,
                capabilities,
                input,
                href,
                action,
              },
              index
            ) => (
              <article
                key={id}
                data-reveal
                data-tool={id}
                aria-labelledby={`${id}-title`}
                className={styles.toolCard}
              >
                <div className={styles.toolVisual}>
                  <Preview />
                </div>
                <div className={styles.toolCopy}>
                  <header className={styles.toolIntroduction}>
                    <p className={styles.toolEyebrow}>
                      <span aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {category}
                    </p>
                    <h2 id={`${id}-title`}>{title}</h2>
                    <p>{description}</p>
                  </header>
                  <ul className={styles.toolCapabilities}>
                    {capabilities.map((capability) => (
                      <li key={capability.title}>
                        <span className={styles.capabilitySymbol}>
                          <CapabilitySymbol name={capability.icon} />
                        </span>
                        <div>
                          <h3>{capability.title}</h3>
                          <p>{capability.description}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <footer className={styles.toolLaunch}>
                    <p>
                      <span>Start with</span>
                      <span>{input}</span>
                    </p>
                    <Link href={href} className={styles.primary}>
                      {action} <span aria-hidden="true">↗</span>
                    </Link>
                  </footer>
                </div>
              </article>
            )
          )}
        </div>
      </main>
    </>
  );
}
