import Link from 'next/link';
import ActionLink from './ActionLink';
import { SUBSTACK_URL } from '../lib/site';
import { YOUTUBE_CHANNEL_URL } from '../lib/youtube';
import styles from '../styles/Footer.module.css';

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        <div className={styles.content}>
          <p>&copy; 2026 Pramesh Sharma. All rights reserved.</p>
          <div className={styles.links}>
            <ActionLink href={SUBSTACK_URL} event="substack_visit" source="footer" className={styles.link}>Substack ↗</ActionLink>
            <ActionLink href={YOUTUBE_CHANNEL_URL} event="youtube_channel_visit" source="footer" className={styles.link}>YouTube ↗</ActionLink>
            <Link href="/road-to-10000" className={styles.link}>Road To $10,000</Link>
            <Link href="/research-opportunities" className={styles.link}>Lab Directory</Link>
            <Link href="/games/neon-district" className={styles.link}>Neon District</Link>
            <Link href="/feed.xml" prefetch={false} className={styles.link}>RSS</Link>
            <Link href="/privacy" className={styles.link}>
              Privacy Policy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
