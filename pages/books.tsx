import Link from 'next/link';
import Image from 'next/image';
import Seo from '../components/Seo';
import ChoiceGroup from '../components/ChoiceGroup';
import BookCard from '../components/BookCard';
import useCollectionFilters from '../components/useCollectionFilters';
import RelatedContent from '../components/RelatedContent';
import { pageRelatedLinks } from '../lib/content-links';
import { books } from '../lib/books';
import ui from '../styles/Interface.module.css';
import styles from '../styles/Books.module.css';
import resource from '../styles/Resources.module.css';

export default function Books() {
  const [filters, updateFilters] = useCollectionFilters({
    shelf: 'completed',
    q: '',
  });
  const status = filters.shelf === 'reading' ? 'reading' : 'completed';
  const query = filters.q;
  const setStatus = (value: string) => updateFilters({ shelf: value });
  const setQuery = (value: string) => updateFilters({ q: value });
  const reading = books.filter((book) => book.status === 'reading');
  const completed = books.filter((book) => book.status === 'completed');
  const visible = books.filter(
    (book) =>
      book.status === status &&
      `${book.title} ${book.author}`
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  return (
    <>
      <Seo
        title="Reading List: Science Fiction, Science & Stories"
        description="Explore Pramesh Sharma’s reading list, including science fiction, space exploration, and stories about the human experience."
        path="/books"
      />
      <main className={ui.page}>
        <header className={styles.readingIntro}>
          <div className={styles.readingCopy}>
            <p className={ui.eyebrow}>The Bookshelf</p>
            <h1>
              Other Worlds. <br />
              <span>New Perspectives.</span>
            </h1>
            <p className={ui.description}>
              Science fiction, science, and stories I’m spending time with. A
              few have stayed with me long after the last page.
            </p>
            <div className={styles.shelfCounts}>
              <span>
                <strong>{completed.length}</strong> Completed
              </span>
              <span>
                <strong>{reading.length}</strong> Reading
              </span>
            </div>
          </div>
          <aside className={styles.readingDesk} aria-label="Currently Reading">
            <p className={styles.deskLabel}>On My Desk</p>
            {reading.length ? (
              <>
                <div className={styles.deskBooks}>
                  {reading.slice(0, 2).map((book) => (
                    <Link
                      key={book.id}
                      href={{
                        pathname: '/books',
                        query: { shelf: 'reading', q: book.title },
                        hash: 'bookshelf',
                      }}
                      aria-label={`Find ${book.title} on the reading shelf`}
                      className={styles.deskBook}
                    >
                      <Image
                        src={book.cover}
                        alt={`${book.title} cover`}
                        sizes="(max-width: 700px) 135px, 170px"
                      />
                    </Link>
                  ))}
                </div>
                <Link
                  href="/books?shelf=reading#bookshelf"
                  className={ui.textLink}
                >
                  Explore The Reading Shelf <span aria-hidden="true">↗</span>
                </Link>
              </>
            ) : (
              <>
                <h2>Between Books</h2>
                <p>Explore the books I’ve finished below.</p>
              </>
            )}
          </aside>
        </header>
        <section
          id="bookshelf"
          className={ui.section}
          aria-label="Browse Books"
        >
          <div className={ui.toolbar}>
            <ChoiceGroup
              label="Filter Books By Status"
              value={status}
              onChange={setStatus}
              options={[
                {
                  value: 'completed',
                  label: 'Completed',
                  count: completed.length,
                },
                { value: 'reading', label: 'Reading', count: reading.length },
              ]}
            />
            <label className={ui.search}>
              Search Books
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search By Title Or Author"
              />
            </label>
          </div>
          <p className={ui.results} role="status">
            {visible.length} {visible.length === 1 ? 'Book' : 'Books'} ·{' '}
            {status === 'reading' ? 'Reading' : 'Completed'}
          </p>
          {visible.length ? (
            <div key={status} className={`${styles.shelf} ${ui.listEntrance}`}>
              {visible.map((book, index) => (
                <BookCard key={book.id} book={book} index={index} />
              ))}
            </div>
          ) : (
            <div className={ui.empty}>
              <h2>No Matching Books</h2>
              <p>Try another title or author, or explore the other shelf.</p>
              {query && (
                <button
                  type="button"
                  className={resource.secondaryButton}
                  onClick={() => setQuery('')}
                >
                  Clear Search
                </button>
              )}
            </div>
          )}
        </section>
        <RelatedContent
          links={pageRelatedLinks['/books']}
          source="/books"
          title="Essays On Books And Ideas"
        />
      </main>
    </>
  );
}
