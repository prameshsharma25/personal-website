import type { ReactNode } from 'react';
import styles from '../styles/Interface.module.css';

export default function PageIntro({
  eyebrow,
  title,
  accent,
  description,
  children,
  illustration,
  aside,
  asideAfter,
  className = '',
}: {
  eyebrow: string;
  title: string;
  accent?: string;
  description: ReactNode;
  children?: ReactNode;
  illustration?: ReactNode;
  aside?: ReactNode;
  asideAfter?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`${styles.intro} ${aside || illustration ? styles.splitIntro : ''} ${asideAfter ? styles.stackedIntro : ''} ${className}`}>
      <div>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1 className={styles.title}>
          <span>{title}</span>
          {accent && (
            <>
              {' '}
              <span className={styles.accent}>{accent}</span>
            </>
          )}
        </h1>
        <div className={styles.description}>{description}</div>
        {children}
      </div>
      {illustration && <div className={styles.introIllustration}>{illustration}</div>}
      {aside && (asideAfter ? (
        <div className={styles.asideStack}>
          <aside className={styles.aside}>{aside}</aside>
          {asideAfter}
        </div>
      ) : <aside className={styles.aside}>{aside}</aside>)}
    </header>
  );
}
