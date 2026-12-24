export const LESSON_PROGRESS_KEY = 'biology-learning-progress:v1';

export const biologyLessons = {
  'amino-acids': {
    title: 'How Do Tiny Building Blocks Shape A Protein?',
    number: '01',
    topics: ['A chain of parts', 'Different side chains', 'A protein’s job'],
  },
  'protein-folding': {
    title: 'What Helps A Protein Fold?',
    number: '02',
    topics: [
      'The chain',
      'Water',
      'Hydrogen bonds',
      'Charges',
      'Close contacts',
      'Sulfur bridges',
    ],
  },
  'fold-switching': {
    title: 'How Can One Protein Have Two Shapes?',
    number: '03',
    topics: ['Tiny parts', 'One shape', 'Another shape', 'Compare both'],
  },
  'protein-structure': {
    title: 'What Are The Four Levels Of Protein Structure?',
    number: '04',
    topics: [
      'Primary structure',
      'Secondary structure',
      'Tertiary structure',
      'Quaternary structure',
    ],
  },
} as const;

export type LessonId = keyof typeof biologyLessons;
export type LessonProgress = {
  version: 1;
  lastLesson: LessonId;
  lessons: Partial<Record<LessonId, { topic: number; visited: number[] }>>;
};

function isLessonId(value: unknown): value is LessonId {
  return typeof value === 'string' && Object.hasOwn(biologyLessons, value);
}

export function parseLessonProgress(raw: string | null): LessonProgress | null {
  if (!raw || raw.length > 10000) return null;
  try {
    const data = JSON.parse(raw);
    if (
      data?.version !== 1 ||
      !isLessonId(data.lastLesson) ||
      !data.lessons ||
      typeof data.lessons !== 'object'
    )
      return null;
    const lessons: LessonProgress['lessons'] = {};
    for (const id of Object.keys(biologyLessons) as LessonId[]) {
      const entry = data.lessons[id];
      const validTopic = (value: unknown): value is number =>
        typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= 0 &&
        value < biologyLessons[id].topics.length;
      if (!entry || !validTopic(entry.topic) || !Array.isArray(entry.visited))
        continue;
      lessons[id] = {
        topic: entry.topic,
        visited: [...new Set<number>(entry.visited.filter(validTopic))],
      };
    }
    if (!lessons[data.lastLesson]) return null;
    return { version: 1, lastLesson: data.lastLesson, lessons };
  } catch {
    return null;
  }
}

export function updateLessonProgress(
  previous: LessonProgress | null,
  lesson: LessonId,
  topic: number
): LessonProgress {
  const index =
    Number.isInteger(topic) &&
    topic >= 0 &&
    topic < biologyLessons[lesson].topics.length
      ? topic
      : 0;
  return {
    version: 1,
    lastLesson: lesson,
    lessons: {
      ...previous?.lessons,
      [lesson]: {
        topic: index,
        visited: [
          ...new Set([...(previous?.lessons[lesson]?.visited ?? []), index]),
        ],
      },
    },
  };
}

export function readLessonProgress(): LessonProgress | null {
  try {
    return parseLessonProgress(
      window.localStorage.getItem(LESSON_PROGRESS_KEY)
    );
  } catch {
    return null;
  }
}

export function saveLessonProgress(lesson: LessonId, topic: number) {
  try {
    const progress = updateLessonProgress(readLessonProgress(), lesson, topic);
    window.localStorage.setItem(LESSON_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* Lessons stay usable when browser storage is unavailable. */
  }
}
