import Link from 'next/link';
import { useRouter } from 'next/router';
import DnaMark from './DnaMark';
import styles from '../styles/Navbar.module.css';

const links = [
  { href: '/', label: 'Home' },
  { href: '/experience', label: 'About' },
  { href: '/posts', label: 'Posts' },
  { href: '/resources', label: 'Resources' },
  { href: '/mentorship', label: 'Mentorship' },
  { href: '/tools', label: 'Tools' },
  { href: '/books', label: 'Books' },
  { href: '/contact', label: 'Contact' },
];

export default function Navbar() {
  const { pathname } = useRouter();
  const mentorshipResource =
    pathname === '/resources/lab-search-tracker' ||
    pathname.startsWith('/resources/phd-essay-bundle');

  return (
    <nav className={styles.navbar} aria-label="Main Navigation">
      <div className={styles.container}>
        <div className={styles.logo}>
          <Link href="/" className={styles.logoLink}>
            <DnaMark className={styles.dnaMark} />
            <span>Pramesh Sharma</span>
          </Link>
        </div>
        <ul className={styles.navLinks}>
          {links.map(({ href, label }) => {
            const active =
              href === '/resources'
                ? (pathname === '/resources' || pathname.startsWith('/resources/')) && !mentorshipResource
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
                >
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
