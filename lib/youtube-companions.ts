export type VideoChapter = { start: number; title: string };
export type VideoResource = {
  category: string;
  title: string;
  description: string;
  href: string;
  action: string;
};
export type VideoCompanion = {
  durationSeconds: number;
  trimPosterEdge?: boolean;
  chapters: VideoChapter[];
  resources: VideoResource[];
};

// Editorial content is assigned to a specific video, never inferred for new uploads.
const companions: Record<string, VideoCompanion> = {
  // Scene boundaries from the final 52-second VEILRUN trailer timeline.
  '54DwFhRiLsg': {
    durationSeconds: 52,
    chapters: [
      { start: 0, title: 'Enter The Neon City' },
      { start: 2, title: 'Federal District' },
      { start: 6, title: 'Explore Kabuki' },
      { start: 8, title: 'Courier Jobs' },
      { start: 13, title: 'Grapple Between Buildings' },
      { start: 23, title: 'Katana Combat' },
      { start: 27, title: 'Police Chase & Air Patrol' },
      { start: 33, title: 'Flying Cars' },
      { start: 36, title: 'Elevated City Rail' },
      { start: 38, title: 'Ride The Metro' },
      { start: 43, title: 'Underground Passages' },
      { start: 47, title: 'VEILRUN: Coming Soon' },
    ],
    resources: [],
  },
  oDGqUMBvrpY: {
    durationSeconds: 76,
    // The YouTube thumbnail includes a clipped white mark along its left edge.
    trimPosterEdge: true,
    chapters: [
      { start: 0, title: 'Walking To NIH' },
      { start: 7, title: 'Reading Papers' },
      { start: 14, title: 'Writing And Building Code' },
      { start: 32, title: 'Lunch Break' },
      { start: 37, title: 'Reviewing Protein Structures' },
      { start: 57, title: 'Wrapping Up The Day' },
    ],
    resources: [
      {
        category: 'Ongoing Research',
        title: 'The Research Behind My Day',
        description:
          'Explore my work on protein structures, fold switching, and structural clustering.',
        href: '/experience#projects',
        action: 'Explore Projects',
      },
      {
        category: 'Free Research Tool',
        title: 'Amyloid Structure Analysis',
        description:
          'Compare predicted assemblies, explore structural clusters, and inspect ranked candidates in your browser.',
        href: '/tools/amyloid-inspector',
        action: 'Try The Tool',
      },
      {
        category: 'Research Careers',
        title: 'A Day In My Life At NIH',
        description:
          'The research, scientific questions, and daily work behind this video.',
        href: '/posts/day-in-the-life-nih',
        action: 'Read The Essay',
      },
    ],
  },
};

export function videoCompanion(videoId: string): VideoCompanion | null {
  if (!Object.hasOwn(companions, videoId)) return null;
  return companions[videoId];
}

export function chapterTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = String(seconds % 60).padStart(2, '0');
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${remainder}`
    : `${minutes}:${remainder}`;
}

function validateMoment(videoId: string, seconds: number) {
  if (
    !/^[A-Za-z0-9_-]{11}$/.test(videoId) ||
    !Number.isSafeInteger(seconds) ||
    seconds < 0
  )
    throw new Error('Invalid video timestamp');
}

export function chapterShareUrl(videoId: string, seconds: number): string {
  validateMoment(videoId, seconds);
  return `https://www.youtube.com/watch?v=${videoId}&t=${seconds}s`;
}

export function chapterEmbedUrl(videoId: string, seconds: number): string {
  validateMoment(videoId, seconds);
  return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&playsinline=1&start=${seconds}`;
}
