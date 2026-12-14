import { useRef, useState } from 'react';
import styles from '../styles/GoalsNote.module.css';

const goals = [
  { label: 'Publish a first author paper', completed: true },
  { label: 'Bench press 170 lb', completed: true },
  { label: 'Max out my Roth IRA', completed: true },
  { label: 'Get into graduate school', completed: false },
  { label: 'Reach 1,000 views on YouTube Shorts', completed: false },
  { label: 'Build my VOO investment to $200,000', completed: false },
];

export default function GoalsNote({ className = '' }: { className?: string }) {
  const [hidden, setHidden] = useState(false);
  const dismissButton = useRef<HTMLButtonElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);

  function toggleNote(hide: boolean) {
    setHidden(hide);
    requestAnimationFrame(() => {
      (hide ? restoreButton : dismissButton).current?.focus({
        preventScroll: true,
      });
    });
  }

  return (
    <aside className={`${styles.dock} ${className}`} aria-label="2026 Goals">
      <button
        ref={restoreButton}
        type="button"
        className={styles.restore}
        hidden={!hidden}
        aria-expanded={!hidden}
        aria-controls="yearly-goals-note"
        onClick={() => toggleNote(false)}
      >
        <span aria-hidden="true">↖</span> My 2026 Goals
      </button>
      <div
        className={`${styles.paper} ${hidden ? styles.tucked : ''}`}
        aria-hidden={hidden}
        inert={hidden}
      >
        <div className={styles.sheet}>
          <div id="yearly-goals-note" className={styles.note}>
            <button
              ref={dismissButton}
              type="button"
              className={styles.dismiss}
              aria-label="Hide Goals Note"
              onClick={() => toggleNote(true)}
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M6 18 18 6M7 6h11v11"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <p className={styles.eyebrow}>A Note To Myself</p>
            <h2 id="yearly-goals-title">My 2026 Goals</h2>
            <p className={styles.progress}>
              {goals.filter((goal) => goal.completed).length} Of {goals.length}{' '}
              Complete
            </p>
            {[
              { title: 'Done', completed: true },
              { title: 'Still Working On', completed: false },
            ].map((group) => (
              <div className={styles.group} key={group.title}>
                <h3>{group.title}</h3>
                <ul>
                  {goals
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
    </aside>
  );
}
