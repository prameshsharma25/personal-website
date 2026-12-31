import { useEffect, useRef, useState } from 'react';
import styles from '../styles/GoalsNote.module.css';

const goals2026 = [
  { label: 'Publish a first author paper', completed: true },
  { label: 'Bench press 170 lb', completed: true },
  { label: 'Max out my Roth IRA', completed: true },
  { label: 'Get into graduate school', completed: false },
  { label: 'Reach 1,000 views on YouTube Shorts', completed: false },
  { label: 'Build my VOO investment to $200,000', completed: false },
];

const goals2027 = [
  'Max out my Roth IRA',
  'Present at a research conference',
  'Bench 185 lb',
  'Publish an article in a newsletter',
];

export default function GoalsNote({ className = '' }: { className?: string }) {
  const [peel, setPeel] = useState(0);
  const [isPeeling, setIsPeeling] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef<{ y: number; progress: number } | null>(null);
  const didDrag = useRef(false);
  const peelHandle = useRef<HTMLButtonElement>(null);
  const showGoalsButton = useRef<HTMLButtonElement>(null);
  const previousPeeling = useRef(isPeeling);

  useEffect(() => {
    if (previousPeeling.current === isPeeling) return;
    previousPeeling.current = isPeeling;
    if (isPeeling) {
      showGoalsButton.current?.focus({ preventScroll: true });
    } else if (showGoalsButton.current) {
      peelHandle.current?.focus({ preventScroll: true });
    }
  }, [isPeeling]);

  return (
    <aside className={`${styles.dock} ${className}`} aria-label="Yearly Goals">
      <div className={styles.stack}>
        <div className={styles.paper} inert={!isPeeling} aria-hidden={!isPeeling}>
          <div className={styles.sheet}>
            <div id="yearly-goals-note" className={styles.note}>
              <button
                ref={showGoalsButton}
                type="button"
                className={styles.showGoals}
                aria-label="Show 2027 goals note"
                aria-controls="yearly-goals-2027"
                aria-expanded={!isPeeling}
                onClick={() => {
                  setPeel(0);
                  setIsPeeling(false);
                }}
              >
                <span aria-hidden="true">↘</span>
              </button>
              <p className={styles.eyebrow}>A Note To Myself</p>
              <h2 id="yearly-goals-title">My 2026 Goals</h2>
              <p className={styles.progress}>
                {goals2026.filter((goal) => goal.completed).length} Of{' '}
                {goals2026.length} Complete
              </p>
              {[
                { title: 'Done', completed: true },
                { title: 'Still Working On', completed: false },
              ].map((group) => (
                <div className={styles.group} key={group.title}>
                  <h3>{group.title}</h3>
                  <ul>
                    {goals2026
                      .filter((goal) => goal.completed === group.completed)
                      .map((goal) => (
                        <li
                          key={goal.label}
                          className={goal.completed ? styles.done : undefined}
                        >
                          <span className={styles.check} aria-hidden="true">
                            {goal.completed && (
                              <svg viewBox="0 0 16 16" fill="none">
                                <path
                                  d="m3 8 3 3 7-7"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            )}
                          </span>
                          {goal.completed ? (
                            <s>{goal.label}</s>
                          ) : (
                            <span>{goal.label}</span>
                          )}
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div
          id="yearly-goals-2027"
          className={`${styles.topNote} ${dragging ? styles.dragging : ''}`}
          aria-hidden={isPeeling}
          inert={isPeeling}
          style={{
            transform: `perspective(900px) translate(${peel * 108}%, -${peel * 108}%) rotate(${peel * 14}deg) rotateX(${peel * 42}deg) scale(${1 - peel * 0.14})`,
            opacity: 1 - peel,
          }}
        >
          <div className={`${styles.note} ${styles.note2027}`}>
            <p className={styles.eyebrow}>A Note To Myself</p>
            <h2>My 2027 Goals</h2>
            <p className={styles.dragHint}>
              Peel up and right to tuck this note away
            </p>
            <ul className={styles.goals2027}>
              {goals2027.map((goal) => (
                <li key={goal}>{goal}</li>
              ))}
            </ul>
            <button
              ref={peelHandle}
              type="button"
              className={styles.peelHandle}
              aria-label="Peel the 2027 note up and right to hide it"
              onPointerDown={(event) => {
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                dragStart.current = { y: event.clientY, progress: peel };
                didDrag.current = false;
                setDragging(true);
              }}
              onPointerMove={(event) => {
                if (!dragStart.current) return;
                const distance = dragStart.current.y - event.clientY;
                if (Math.abs(distance) > 4) didDrag.current = true;
                setPeel(
                  Math.max(
                    0,
                    Math.min(1, dragStart.current.progress + distance / 250)
                  )
                );
              }}
              onPointerUp={() => {
                if (!dragStart.current) return;
                setPeel((value) => (value > 0.22 ? 1 : 0));
                setIsPeeling(peel > 0.22);
                dragStart.current = null;
                setDragging(false);
              }}
              onPointerCancel={() => {
                dragStart.current = null;
                setDragging(false);
                setPeel(0);
              }}
              onClick={() => {
                if (didDrag.current) {
                  didDrag.current = false;
                  return;
                }
                setPeel(1);
                setIsPeeling(true);
              }}
            />
          </div>
        </div>
      </div>
    </aside>
  );
}
