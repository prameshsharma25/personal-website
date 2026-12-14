export interface ContentLink {
  label: string;
  href: string;
  description?: string;
}

const research: ContentLink = {
  label: 'The Research Behind The Tools',
  href: '/experience#research',
  description: 'The questions about protein structure that guide my work.',
};
const annotations: ContentLink = {
  label: 'Protein Annotation Explorer',
  href: '/tools/protein-annotations',
  description:
    'Connect protein regions and conformations to reference annotations.',
};
const papers: ContentLink = {
  label: 'Interactive Publication Viewer',
  href: '/tools/paper-structures',
  description: 'Read a paper with its protein structures alongside the text.',
};
const amyloid: ContentLink = {
  label: 'Amyloid Structure Analysis',
  href: '/tools/amyloid-inspector',
  description:
    'Inspect assemblies, compare candidates, and explore structural clusters.',
};

// Editorial recommendations for pages whose content lives outside MDX.
// Essays and guides keep their recommendations in their own frontmatter.
export const pageRelatedLinks: Record<string, ContentLink[]> = {
  '/experience': [amyloid, annotations, papers],
  '/tools': [
    research,
    {
      label: 'A Day In Computational Biology',
      href: '/posts/day-in-the-life-nih',
      description:
        'A look at the research and daily work behind these projects.',
    },
    {
      label: 'From Software Engineering To Research',
      href: '/posts/quitting-100k-software-job',
      description: 'How I found my way back to biological questions.',
    },
  ],
  '/tools/amyloid-inspector': [annotations, papers, research],
  '/tools/protein-annotations': [papers, amyloid, research],
  '/tools/paper-structures': [annotations, amyloid, research],
  '/books': [
    {
      label: 'Snow Crash And Our World',
      href: '/posts/snowcrash-a-parallel-to-our-own-world',
      description:
        'The connections I see between science fiction, technology, and society.',
    },
    {
      label: 'A Vision Of The Future',
      href: '/posts/a-vision-of-the-future',
      description: 'An essay about imagining the world ahead.',
    },
    {
      label: 'How The Big Bang Theory Made Me Want To Do A PhD',
      href: '/posts/how-the-big-bang-theory-made-me-want',
      description:
        'How fictional scientists helped me imagine a life in research.',
    },
  ],
};
