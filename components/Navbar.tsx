import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useRef } from 'react';
import BiotechMark from './BiotechMark';
import styles from '../styles/Navbar.module.css';

const links = [
  { href: '/', label: 'Home' },
  { href: '/experience', label: 'About' },
  { href: '/posts', label: 'Posts' },
  { href: '/resources', label: 'Resources' },
  { href: '/mentorship', label: 'Mentorship' },
  { href: '/tools', label: 'Tools' },
  { href: '/games/neon-district', label: 'Games' },
  { href: '/books', label: 'Books' },
  { href: '/contact', label: 'Contact' },
];

export default function Navbar() {
  const { pathname, asPath } = useRouter();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    menu.current?.removeAttribute('open');
  }, [asPath]);
  const mentorshipResource =
    pathname === '/resources/lab-search-tracker' ||
    pathname.startsWith('/resources/phd-essay-bundle');

  const navigationLinks = links.map(({ href, label }) => {
    const active =
      href === '/resources'
        ? pathname.startsWith('/resources') && !mentorshipResource
        : href === '/mentorship'
          ? pathname.startsWith('/mentorship') || mentorshipResource
          : pathname === href ||
            (href !== '/' && pathname.startsWith(`${href}/`));
    return (
      <li key={href}>
        <Link
          href={href}
          className={`${styles.navLink} ${active ? styles.active : ''}`}
          aria-current={active ? 'page' : undefined}
          onClick={() => menu.current?.removeAttribute('open')}
        >
          {label}
        </Link>
      </li>
    );
  });
  return (
    <nav className={styles.navbar} aria-label="Main Navigation">
      <div className={styles.container}>
        <div className={styles.logo}>
          <Link href="/" className={styles.logoLink}>
            <BiotechMark className={styles.scienceMark} />
            <span>Pramesh Sharma</span>
          </Link>
        </div>
        <ul className={`${styles.navLinks} ${styles.desktopLinks}`}>
          {navigationLinks}
        </ul>
        <details
          ref={menu}
          className={styles.mobileMenu}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              menu.current?.removeAttribute('open');
              menu.current?.querySelector('summary')?.focus();
            }
          }}
        >
          <summary>
            Menu <span aria-hidden="true">☰</span>
          </summary>
          <ul className={styles.navLinks}>{navigationLinks}</ul>
        </details>
      </div>
    </nav>
  );
}
