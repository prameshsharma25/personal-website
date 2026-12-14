import ActionLink from './ActionLink';
import { SUBSTACK_URL } from '../lib/site';
import styles from '../styles/ReadingLinks.module.css';

export default function SubstackInvitation({ source }: { source: string }) {
  return (
    <aside className={styles.substack} aria-label="Follow On Substack">
      <div>
        <h2>More Essays On Substack</h2>
        <p>
          I write about research, books, and finding my way. Read along or
          subscribe to receive new essays.
        </p>
      </div>
      <ActionLink
        href={SUBSTACK_URL}
        event="substack_visit"
        source={source}
        className={styles.substackLink}
      >
        Read And Subscribe On Substack <span aria-hidden="true">↗</span>
      </ActionLink>
    </aside>
  );
}
