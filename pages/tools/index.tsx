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
    Preview: AmyloidStructurePreview,
    title: 'Amyloid Structure Analysis',
    description:
      'Bring your predicted assemblies into one analysis, or try generating them from a sequence on a supported GPU. Inspect structures, compare the batch, and find candidates worth a closer look.',
    capabilities: [
      {
        icon: 'inspect',
        title: 'Inspect Each Assembly',
        description:
          'Check geometry, packing, and energetics with warnings tied to each structure.',
      },
      {
        icon: 'compare',
        title: 'Find Diverse Candidates',
        description:
          'Compare conformations with MM-align, explore HDBSCAN clusters, and review ranked representatives.',
      },
      {
        icon: 'export',
        title: 'Keep Your Results',
        description:
          'Download reports and representative structures. Save progress on your device to return to a run.',
      },
    ],
    input: 'PDB, mmCIF, Or A Sequence With GPU',
    href: '/tools/amyloid-inspector',
    action: 'Open Analysis',
  },
  {
    id: 'annotations',
    Preview: ProteinAnnotationPreview,
    title: 'Protein Annotation Explorer',
    description:
      'Explore what is known about a protein region, or compare multiple conformations. Keep the structure, sequence, and supporting evidence together.',
    capabilities: [
      {
        icon: 'inspect',
        title: 'Explore A Region',
        description:
          'Select residues in the sequence or 3D view to see the annotations that map to them.',
      },
      {
        icon: 'compare',
        title: 'Compare Conformations',
        description:
          'Overlay multiple proteins and examine residue differences against your chosen reference.',
      },
      {
        icon: 'export',
        title: 'Follow The Evidence',
        description:
          'Review UniProt features and InterPro domains with their sources, then export your notes and findings.',
      },
    ],
    input: 'Structure, Sequence Or UniProt',
    href: '/tools/protein-annotations',
    action: 'Open Annotation Explorer',
  },
  {
    id: 'papers',
    Preview: PaperStructurePreview,
    title: 'Interactive Publication Viewer',
    description:
      'Read a paper with its structures alongside the text. Move between a passage and its 3D model without losing your place.',
    capabilities: [
      {
        icon: 'read',
        title: 'Read In Context',
        description:
          'Keep article sections, available figures, and captions in view as you read.',
      },
      {
        icon: 'structure',
        title: 'See What The Paper Describes',
        description:
          'Click a highlighted structure reference to open its 3D model beside the authors’ passage.',
      },
      {
        icon: 'share',
        title: 'Return To Any Passage',
        description:
          'Jump from a structure back to its mention in the paper, or share a link to that view.',
      },
    ],
    input: 'DOI, PubMed Or Paper Link',
    href: '/tools/paper-structures',
    action: 'Read A Paper',
  },
  {
    id: 'alignment',
    Preview: ProteinSequenceAlignmentPreview,
    title: 'Protein Sequence Alignment',
    description:
      'Compare two amino acid sequences without wrestling with a dense research interface. Paste FASTA or raw sequence and see how the full sequences line up.',
    capabilities: [
      {
        icon: 'compare',
        title: 'See What Matches',
        description:
          'Read identical positions, similar substitutions, and gaps in a clear alignment.',
      },
      {
        icon: 'inspect',
        title: 'Understand The Score',
        description:
          'See how the scoring works and what an alignment score can tell you.',
      },
      {
        icon: 'share',
        title: 'Keep It Simple',
        description:
          'Compare two sequences in your browser, then copy the formatted alignment.',
      },
    ],
    input: 'Two Protein Sequences Or FASTA Records',
    href: '/tools/protein-sequence-alignment',
    action: 'Align Sequences',
  },
  {
    id: 'cell-atlas',
    Preview: ProteinCellAtlasPreview,
    title: 'Interactive Cell Atlas',
    description:
      'Explore a generalized animal cell in 3D. Select organelles to learn what they do, how they are built, and how they work together.',
    capabilities: [
      {
        icon: 'structure',
        title: 'Explore The Cell',
        description:
          'Rotate a detailed schematic and select organelles in the model or structure list.',
      },
      {
        icon: 'inspect',
        title: 'Understand Each Organelle',
        description:
          'Read concise explanations of structure, function, and useful context.',
      },
      {
        icon: 'share',
        title: 'Move Around Freely',
        description:
          'Search structures, toggle labels, and reset or adjust the 3D view.',
      },
    ],
    input: 'A Generalized Animal Cell Schematic',
    href: '/tools/cell-atlas',
    action: 'Explore The Cell',
  },
] satisfies {
  id: string;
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
          className={styles.workbenchIntro}
          eyebrow="Tools / Structural Biology"
          title="A Closer Look At"
          accent="Your Structures."
          description="Tools from my ongoing research, built to make structural predictions easier to inspect and question."
        >
          <ToolsStructureStudy className={styles.structureStudy} />
        </PageIntro>
        {tools.map(
          ({
            id,
            Preview,
            title,
            description,
            capabilities,
            input,
            href,
            action,
          }) => (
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
                    <span>Start With</span>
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
      </main>
    </>
  );
}
