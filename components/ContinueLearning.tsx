import { useEffect, useState } from 'react';
import ActionLink from './ActionLink';
import {
  biologyLessons,
  LESSON_PROGRESS_KEY,
  readLessonProgress,
  type LessonProgress,
} from '../lib/lesson-progress';
import styles from '../styles/BiologyResources.module.css';

export default function ContinueLearning() {
  const [progress, setProgress] = useState<LessonProgress | null>(null);
  useEffect(() => {
    const refresh = () => setProgress(readLessonProgress());
    refresh();
    const changed = (event: StorageEvent) => {
      if (event.key === LESSON_PROGRESS_KEY || event.key === null) refresh();
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);
  if (!progress) return null;
  const lesson = biologyLessons[progress.lastLesson];
  const saved = progress.lessons[progress.lastLesson]!;
  return (
    <aside className={styles.continueLearning} aria-label="Continue learning">
      <div>
        <p className={styles.eyebrow}>
          Continue Learning · Lesson {lesson.number}
        </p>
        <h2>{lesson.title}</h2>
        <p>
          Return to “{lesson.topics[saved.topic]}” · {saved.visited.length} of{' '}
          {lesson.topics.length} topics explored
        </p>
        <small>Saved on this device.</small>
      </div>
      <ActionLink
        href={`/resources/biology/${progress.lastLesson}#lesson`}
        event="lesson_resume"
        source={progress.lastLesson}
        className={styles.startLink}
      >
        Resume Lesson →
      </ActionLink>
    </aside>
  );
}
