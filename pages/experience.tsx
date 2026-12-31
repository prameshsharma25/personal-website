import Image from 'next/image';
import PageIntro from '../components/PageIntro';
import ui from '../styles/Interface.module.css';
import Link from 'next/link';
import Seo from '../components/Seo';
import styles from '../styles/Experience.module.css';
import ResearchProjects from '../components/ResearchProjects';
import AboutBackdrop from '../components/AboutBackdrop';

const publications = [
  {
    title:
      'AMMPER-2: A spatially explicit agent-based model of microbial radiobiology with redox dye simulation',
    source: 'bioRxiv version · 2026',
    authors:
      'Daniel Palacios, Pramesh Sharma, Madeline Marous, Danny Mejia, Lauren Liddell, Diana Gentry, Sergio Santa Maria, Jessica Lee',
    url: 'https://www.biorxiv.org/content/10.64898/2026.10.08.757403v1',
  },
  {
    title:
      'AlphaFold reveals but sometimes distorts an organizational principle of protein folding',
    source: 'bioRxiv version · 2026',
    authors:
      'Madeleine F. Clore, Joseph F. Thole, Suchetan Dontha, Pramesh Sharma, Naomi Greenberg, Marie-Paule Strub, Mary Starich, Carolyn Ott, Davin Jensen, Brian F. Volkman, Matthew Coudron, Dr. Lauren L. Porter',
    url: 'https://www.biorxiv.org/content/10.64898/2025.12.30.697132v4',
  },
  {
    title:
      'EasyDIVER+: An advanced tool for analyzing high throughput sequencing data from in vitro evolution of nucleic acids or amino acids',
    source: 'Journal of Molecular Evolution · 2025',
    authors:
      'Celia Blanco, Allison Tee, Pramesh Sharma, Matilda S. Newton, Kun-Hwa Lee, Samuel E. Erickson, Burckhard Seelig, Irene A. Chen',
    url: 'https://link.springer.com/article/10.1007/s00239-025-10244-w',
  },
];

function Authors({ names }: { names: string }) {
  const [before, after] = names.split('Pramesh Sharma');
  return (
    <>
      {before}
      <strong>Pramesh Sharma</strong>
      {after}
    </>
  );
}

export default function Experience() {
  return (
    <>
      <Seo
        title="About: Computational Biologist"
        description="Meet Pramesh Sharma, a computational biologist. Explore his background, protein structure research, NASA’s AMMPER project, and papers, or download his CV."
        path="/experience"
        schema={{
          '@type': 'ProfilePage',
          mainEntity: {
            '@type': 'Person',
            name: 'Pramesh Sharma',
            jobTitle: 'Computational Biologist',
            url: 'https://prameshsharma.com/experience',
            sameAs: ['https://github.com/prameshsharma25'],
            alumniOf: {
              '@type': 'CollegeOrUniversity',
              name: 'University of California, Davis',
            },
          },
        }}
      />
      <main className={styles.page}>
        <AboutBackdrop />
        <PageIntro
          className={styles.aboutIntro}
          eyebrow="About / Computational Biologist"
          title="The Questions Behind The Work"
          description={
            <>
              I develop computational tools to study protein structure and
              conformational change. I’m currently a postbaccalaureate fellow in{' '}
              <a
                href="https://irp.nih.gov/pi/lauren-porter"
                target="_blank"
                rel="noopener noreferrer"
              >
                Dr. Lauren Porter
              </a>
              ’s lab at the National Institutes of Health.
            </>
          }
          aside={
            <>
              <figure className={styles.cellPortrait}>
                <Image
                  unoptimized
                  src="/images/biology/cell-interior.webp"
                  alt="Three-dimensional cutaway of a nucleus and surrounding cellular structures in blue"
                  width="1200"
                  height="1000"
                />
                <figcaption>
                  Inside a living system <span>3D cellular study</span>
                </figcaption>
              </figure>
              <p className={ui.miniLabel}>Current Research</p>
              <h2>Protein Structure &amp; Fold Switching</h2>
              <p>
                Dr. Lauren Porter’s Lab
                <br />
                National Institutes of Health
              </p>
              <div className={styles.researchSignals}>
                <span>Sequence</span>
                <i aria-hidden="true">→</i>
                <span>Structure</span>
                <i aria-hidden="true">→</i>
                <span>Change</span>
              </div>
              <a href="#research" className={ui.textLink}>
                Explore My Research <span aria-hidden="true">↗</span>
              </a>
            </>
          }
        >
          <div className={styles.links}>
            <a
              href="/resume.pdf"
              className={styles.resumeLink}
              target="_blank"
              rel="noopener noreferrer"
            >
              Download CV <span>PDF ↗</span>
            </a>
            <a
              href="https://github.com/prameshsharma25"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub ↗
            </a>
            <Link href="/contact">Contact</Link>
          </div>
        </PageIntro>
        <nav className={styles.sectionNav} aria-label="About Page Sections">
          <a href="#background">Background</a>
          <a href="#research">Research</a>
          <a href="#projects">Projects</a>
          <a href="#publications">Papers</a>
        </nav>
        <section
          id="background"
          className={styles.storySection}
          aria-labelledby="background-heading"
        >
          <header className={styles.gridHeading}>
            <p className={styles.eyebrow}>01 / A path into biology</p>
            <h2 id="background-heading">Background</h2>
          </header>
          <div className={styles.storyGrid}>
            <article
              data-reveal
              className={`${styles.storyCard} ${styles.originCard}`}
            >
              <span className={styles.cardNumber}>The starting question</span>
              <div className={styles.molecularScale} aria-hidden="true">
                <span>A molecule</span>
                <i />
                <span>A cell</span>
                <i />
                <span>A person</span>
              </div>
              <h3>Biology was personal first.</h3>
              <p>
                I was born with Pyruvate Kinase Deficiency. Living with a rare
                genetic disease made me curious about how a small molecular
                change can affect an entire person.
              </p>
              <p>
                That question stayed with me, even when I took a different path.
              </p>
            </article>
            <article data-reveal className={styles.storyCard}>
              <span className={styles.cardNumber}>Learning a way to think</span>
              <div className={styles.computationStudy} aria-hidden="true">
                <span>Observe</span>
                <span>Model</span>
                <span>Test</span>
                <svg viewBox="0 0 320 64">
                  <path
                    d="M0 48C35 48 30 16 64 16S93 48 126 48 160 16 194 16 225 48 258 48 290 16 320 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => (
                    <circle
                      key={i}
                      cx={12 + i * 27}
                      cy={32 + Math.sin(i * 0.68) * 15}
                      r="2.5"
                      fill="currentColor"
                    />
                  ))}
                </svg>
              </div>
              <h3>A foundation in computation.</h3>
              <p>
                Community college led me to UC Davis, where I earned my B.S. in
                Computer Science in 2024. A year in software engineering taught
                me how to turn a question into something I could build and test.
              </p>
            </article>
            <article
              data-reveal
              className={`${styles.storyCard} ${styles.bridgeCard}`}
            >
              <div>
                <span className={styles.cardNumber}>
                  Following the question back
                </span>
                <h3>From software to living systems.</h3>
                <p>
                  Internships at Genentech and NASA introduced me to biological
                  research. Today, in Dr. Lauren Porter’s lab at NIH, I bring
                  that engineering background to the study of proteins.
                </p>
                <Link
                  href="/posts/quitting-100k-software-job"
                  className={styles.textLink}
                >
                  Why I moved from software to research →
                </Link>
              </div>
              <ol className={styles.pathMap} aria-label="My path into research">
                <li>Community college</li>
                <li>UC Davis · Computer science</li>
                <li>Genentech &amp; NASA · Research</li>
                <li>Software engineering</li>
                <li>NIH · Protein science</li>
              </ol>
            </article>
          </div>
        </section>
        <section
          id="research"
          className={styles.storySection}
          aria-labelledby="research-heading"
        >
          <header className={styles.gridHeading}>
            <p className={styles.eyebrow}>02 / Questions I’m working on</p>
            <h2 id="research-heading">Research</h2>
          </header>
          <div className={styles.researchGrid}>
            <article
              data-reveal
              className={`${styles.storyCard} ${styles.questionCard}`}
            >
              <span className={styles.cardNumber}>
                One sequence. More than one possibility.
              </span>
              <figure className={styles.researchVisual}>
                <div className={styles.structurePair}>
                  <div>
                    <Image
                      unoptimized
                      src="/images/projects/rfah-alpha.webp"
                      alt="RfaH C-terminal domain in its alpha-helical state"
                      width="1200"
                      height="1200"
                      loading="lazy"
                    />
                    <span>α-helical state</span>
                  </div>
                  <div>
                    <Image
                      unoptimized
                      src="/images/projects/rfah-beta.webp"
                      alt="RfaH C-terminal domain in its beta-barrel state"
                      width="1200"
                      height="1200"
                      loading="lazy"
                    />
                    <span>β-barrel state</span>
                  </div>
                </div>
                <figcaption>
                  RfaH · One sequence, two structures.
                  <br />
                  Rendered from experimental coordinates.
                </figcaption>
              </figure>
              <h3>
                How can the same protein sequence support different structures?
              </h3>
              <p>
                I study fold-switching proteins: proteins that can adopt
                different structures. I want to understand how their sequences
                support those changes.
              </p>
              <Link
                href="/resources/biology/fold-switching"
                className={styles.textLink}
              >
                Explore a protein with two shapes →
              </Link>
            </article>
            <article data-reveal className={styles.storyCard}>
              <span className={styles.cardNumber}>The prediction</span>
              <h3>What does a model see?</h3>
              <p>
                I’m interested in what models such as AlphaFold capture about
                these proteins—and what they miss.
              </p>
              <ul className={styles.topics} aria-label="Research Interests">
                <li>Protein Structure</li>
                <li>Fold Switching</li>
                <li>Interpretable Machine Learning</li>
              </ul>
            </article>
            <article data-reveal className={styles.storyCard}>
              <span className={styles.cardNumber}>The experiment in code</span>
              <h3>Build tools to ask better questions.</h3>
              <p>
                I develop analysis pipelines and research software that help
                researchers inspect structures, compare predictions, and look
                more closely at unexpected results.
              </p>
              <Link href="/tools" className={styles.textLink}>
                Open the research tools →
              </Link>
            </article>
          </div>
        </section>
        <ResearchProjects />
        <section
          data-reveal
          id="publications"
          className={styles.section}
          aria-labelledby="papers-heading"
        >
          <div className={styles.sectionLabel}>
            <p className={styles.eyebrow}>04</p>
            <h2 id="papers-heading">Papers &amp; Preprints</h2>
          </div>
          <div className={styles.sectionBody}>
            <ol className={styles.publicationList}>
              {publications.map((paper) => (
                <li data-reveal key={paper.url}>
                  <p className={styles.publicationSource}>{paper.source}</p>
                  <h3>
                    <a
                      href={paper.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {paper.title} <span aria-hidden="true">↗</span>
                    </a>
                  </h3>
                  <p className={styles.authors}>
                    <Authors names={paper.authors} />
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>
    </>
  );
}
