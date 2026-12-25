import Image from 'next/image';
import { useState } from 'react';
import type { Book } from '../lib/books';
import styles from '../styles/BookCard.module.css';

export default function BookCard({
  book,
  index,
}: {
  book: Book;
  index: number;
}) {
  const [coverFailed, setCoverFailed] = useState(false);
  return (
    <article
      data-reveal
      data-reveal-delay={(index % 4) * 60}
      data-tilt
      className={styles.card}
    >
      <div className={styles.cover}>
        {coverFailed ? (
          <div className={styles.fallback}>
            <span>The Bookshelf</span>
            <strong>{book.title}</strong>
            <span>{book.author}</span>
          </div>
        ) : (
          <Image
            className={styles.image}
            src={book.cover}
            alt={`${book.title} cover`}
            quality={90}
            sizes="(max-width: 434px) calc(100vw - 88px), (max-width: 540px) 310px, (max-width: 760px) calc(50vw - 73px), (max-width: 1000px) calc(33.33vw - 67px), (max-width: 1100px) calc(25vw - 65px), 210px"
            onError={() => setCoverFailed(true)}
          />
        )}
        {book.status === 'reading' && (
          <span className={styles.badge}>Now Reading</span>
        )}
      </div>
      <div className={styles.body}>
        <div>
          <h2>{book.title}</h2>
          <p className={styles.author}>{book.author}</p>
          {book.rating && (
            <p className={styles.rating}>
              <span
                aria-label={
                  book.ratingSource
                    ? `Goodreads rating: ${book.rating.toFixed(2)} out of 5`
                    : `My rating: ${book.rating} out of 5`
                }
              >
                <span aria-hidden="true">
                  {'★'.repeat(Math.round(book.rating))}
                  {'☆'.repeat(5 - Math.round(book.rating))}
                </span>
              </span>
              {book.ratingSource && (
                <span className={styles.ratingValue} aria-hidden="true">
                  {book.rating.toFixed(1)} Goodreads
                </span>
              )}
            </p>
          )}
        </div>
        {book.description && (
          <details className={styles.details}>
            <summary>
              About This Book <span aria-hidden="true">↗</span>
            </summary>
            <p>{book.description}</p>
          </details>
        )}
      </div>
    </article>
  );
}
