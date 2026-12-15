import { useEffect, useState } from 'react';
import { recordAction } from './ActionLink';
import {
  biologyLessons,
  readLessonProgress,
  saveLessonProgress,
  type LessonId,
} from '../lib/lesson-progress';

export default function useSavedLessonTopic(lesson: LessonId) {
  const [topic, setTopic] = useState(0);
  useEffect(() => {
    const saved = readLessonProgress()?.lessons[lesson]?.topic ?? 0;
    setTopic(saved);
    saveLessonProgress(lesson, saved);
  }, [lesson]);

  function selectTopic(next: number) {
    if (
      !Number.isInteger(next) ||
      next < 0 ||
      next >= biologyLessons[lesson].topics.length
    )
      return;
    setTopic(next);
    saveLessonProgress(lesson, next);
    recordAction('lesson_topic_open', `${lesson}:${next + 1}`);
  }
  return [topic, selectTopic] as const;
}
