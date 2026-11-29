import Link from 'next/link';
import Seo from '../../components/Seo';
import PageIntro from '../../components/PageIntro';
import ui from '../../styles/Interface.module.css';
import styles from '../../styles/Tools.module.css';

export default function Tools() {
  return (
    <>
      <Seo
        title="Structural Biology Tools"
        description="Explore structural biology tools from Pramesh Sharma. Analyze amyloid structures and connect protein regions to UniProt and InterPro annotations in your browser."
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
        />
        <article data-reveal className={styles.toolCard}>
          <div className={styles.toolVisual} aria-hidden="true">
            <div className={styles.scan} />
            {Array.from({ length: 7 }, (_, i) => (
              <div
                key={i}
                className={styles.strand}
                style={{
                  transform: `translateY(${i * 24}px) rotate(-18deg)`,
                  opacity: 1 - i * 0.07,
                }}
              >
                <i />
                <i />
                <i />
                <i />
                <i />
              </div>
            ))}
            <span>Analyze → Compare → Cluster → Rank</span>
          </div>
          <div className={styles.toolCopy}>
            <p className={styles.kicker}>01 / Free Research Tool</p>
            <h2>Amyloid Structure Analysis</h2>
            <p>
              Bring your predicted assemblies together in one analysis pipeline.
              Calculate structural descriptors, compare conformations, and
              explore clusters and ranked candidates on your own device.
            </p>
            <ul>
              <li>Geometry, packing, energetics, and warning reports</li>
              <li>MM-align comparisons and HDBSCAN clustering</li>
              <li>
                Interactive structures, cluster representatives, and candidate
                ranking
              </li>
            </ul>
            <Link href="/tools/amyloid-inspector" className={styles.primary}>
              Open Analysis <span aria-hidden="true">↗</span>
            </Link>
            <p className={styles.caption}>
              Post-Prediction Analysis & Downloadable Reports
            </p>
          </div>
        </article>
        <article data-reveal className={styles.toolCard}>
          <div className={styles.toolVisual} aria-hidden="true">
            <div className={styles.scan} />
            <svg viewBox="0 0 500 360" width="100%" height="360" fill="none">
              <path d="M70 220C40 100 190 65 210 170S340 300 360 170S465 60 435 235" stroke="#3e668b" strokeWidth="28" strokeLinecap="round" />
              <path d="M70 220C40 100 190 65 210 170S340 300 360 170S465 60 435 235" stroke="#93c7ef" strokeWidth="13" strokeLinecap="round" />
              <path d="M210 170C230 275 330 280 350 210" stroke="#ffc473" strokeWidth="18" strokeLinecap="round" />
              <rect x="184" y="158" width="187" height="133" rx="20" stroke="#60dfd3" strokeWidth="2" strokeDasharray="6 7" />
              <circle cx="277" cy="253" r="10" fill="#ffc473" />
            </svg>
            <span>Select → Map → Annotate → Explore</span>
          </div>
          <div className={styles.toolCopy}>
            <p className={styles.kicker}>02 / Free Research Tool</p>
            <h2>Protein Annotation Explorer</h2>
            <p>Highlight a protein region or compare multiple conformations. Explore structural differences alongside reference annotations and supporting evidence.</p>
            <ul><li>Linked residue selection in sequence and 3D</li><li>Aligned structure overlays and residue difference charts</li><li>UniProt features and InterPro domains</li><li>Reference mapping, research notes, and downloadable reviews</li></ul>
            <Link href="/tools/protein-annotations" className={styles.primary}>Open Annotation Explorer <span aria-hidden="true">↗</span></Link>
            <p className={styles.caption}>Your Protein · Public Annotations · Traceable Evidence</p>
          </div>
        </article>
        <article data-reveal className={styles.toolCard}>
          <div className={styles.toolVisual} aria-hidden="true">
            <div className={styles.scan} />
            <svg viewBox="0 0 500 360" width="100%" height="360" fill="none">
              <rect x="65" y="75" width="150" height="205" rx="16" stroke="#89cfff" strokeWidth="3" fill="#102a42" />
              <path d="M90 115H185M90 142H170M90 168H185M90 195H155M90 222H175" stroke="#7c9fbd" strokeWidth="6" strokeLinecap="round" />
              <path d="M230 175H285M275 165L285 175L275 185" stroke="#cbb3ff" strokeWidth="3" />
              <path d="M315 240C265 150 415 90 410 190S330 275 345 145" stroke="#3c718f" strokeWidth="24" strokeLinecap="round" />
              <path d="M315 240C265 150 415 90 410 190S330 275 345 145" stroke="#83d3f7" strokeWidth="10" strokeLinecap="round" />
              <circle cx="350" cy="221" r="12" fill="#ffc473" />
            </svg>
            <span>Find A Paper → Follow Its Structures → Explore In 3D</span>
          </div>
          <div className={styles.toolCopy}>
            <p className={styles.kicker}>03 / Free Research Tool</p>
            <h2>Paper To Structure Explorer</h2>
            <p>Start with a DOI or PubMed ID. Find linked PDB records, see how each connects to the paper, and open the structures in an interactive workspace.</p>
            <ul><li>Primary citation matches and links from accessible full text</li><li>Residue annotations and comparisons of multiple structures</li><li>A guided exploration of RfaH’s two observed folds</li><li>Shareable views and downloadable source records</li></ul>
            <Link href="/tools/paper-structures" className={styles.primary}>Explore A Paper <span aria-hidden="true">↗</span></Link>
            <p className={styles.caption}>Research Papers · Deposited Coordinates · Credited Sources</p>
          </div>
        </article>
        <p className={styles.footerNote}>
          Developed alongside my{' '}
          <Link href="/experience#projects">ongoing research</Link>. Scientific
          calculations in Amyloid Structure Analysis come from the Amyloid Candidates package.
          The annotation explorer connects your proteins to credited public resources.
        </p>
      </main>
    </>
  );
}
