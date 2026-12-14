import ActionLink from './ActionLink';
import type { ContentLink } from '../lib/content-links';
import { labelCase } from '../lib/labels';
import styles from '../styles/ReadingLinks.module.css';

interface Props {
  links: ContentLink[];
  source: string;
  title?: string;
}

export default function RelatedContent({
  links,
  source,
  title = 'Continue Exploring',
}: Props) {
  if (!links.length) return null;
  return (
    <nav className={styles.related} aria-label="Related Reading">
      <h2>{title}</h2>
      <ul className={styles.links}>
        {links.map((link) => (
          <li key={link.href}>
            <ActionLink
              href={link.href}
              event="related_content_click"
              source={source}
              className={styles.card}
            >
              <span className={styles.label}>
                {labelCase(link.label)}
                <span aria-hidden="true"> →</span>
              </span>
              {link.description && (
                <span className={styles.description}>{link.description}</span>
              )}
            </ActionLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
