/* eslint-disable @next/next/no-img-element -- Source figures use validated archive or publisher URLs at their published dimensions. */
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { PaperBlock } from '../lib/paper-reader-types';
import styles from '../styles/PaperStructures.module.css';

export default function PaperFigure({
  block,
  caption,
}: {
  block: PaperBlock;
  caption: ReactNode;
}) {
  const figure = block.figure!;
  const [active, setActive] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const selected = active === null ? null : figure.images[active];
  useEffect(() => {
    const element = dialog.current;
    if (active === null || !element) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = previous;
    };
  }, [active]);
  function close() {
    dialog.current?.close();
    opener.current?.focus({ preventScroll: true });
    setActive(null);
    setZoom(false);
  }
  function unavailable(url: string) {
    setFailed((current) =>
      current.includes(url) ? current : [...current, url]
    );
  }
  const source = (
    <a
      className={styles.captionSource}
      href={block.sourceUrl}
      target="_blank"
      rel="noreferrer"
    >
      View Figure In Original Publication ↗
    </a>
  );
  return (
    <figure className={styles.paperFigure}>
      <div className={styles.figureImages}>
        {figure.images.map((image, index) =>
          image.url && !failed.includes(image.url) ? (
            <button
              className={styles.figurePreview}
              key={image.file}
              aria-label={`Enlarge ${figure.label}${figure.images.length > 1 ? `, Image ${index + 1}` : ''}`}
              onClick={(event) => {
                opener.current = event.currentTarget;
                setZoom(false);
                setActive(index);
              }}
            >
              <img
                src={image.url}
                alt={image.alt}
                width={image.width}
                height={image.height}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => unavailable(image.url!)}
              />
              <span className={styles.figureEnlarge}>
                Enlarge Figure <span aria-hidden="true">⤢</span>
              </span>
            </button>
          ) : (
            <p key={image.file} className={styles.figureUnavailable}>
              {figure.images.length > 1 ? `Image ${index + 1}: ` : ''}This image
              is unavailable here. View it in the original publication below.
            </p>
          )
        )}
        {!figure.images.length && (
          <p className={styles.figureUnavailable}>
            View this figure in the original publication below.
          </p>
        )}
      </div>
      <figcaption>
        <p>{caption}</p>
        {figure.truncated && (
          <p>More figure panels are available in the original publication.</p>
        )}
        {source}
      </figcaption>
      {selected?.url && (
        <dialog
          ref={dialog}
          className={styles.figureDialog}
          aria-labelledby={titleId}
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
          onClose={close}
        >
          <header className={styles.figureDialogHeader}>
            <h3 id={titleId}>{figure.label}</h3>
            <div className={styles.figureDialogActions}>
              <button
                onClick={() => setZoom((value) => !value)}
                aria-pressed={zoom}
              >
                {zoom ? 'Fit Figure' : 'Zoom In'}
              </button>
              <button onClick={close} aria-label="Close Enlarged Figure">
                Close
              </button>
            </div>
          </header>
          <div
            className={styles.figureCanvas}
            data-zoom={zoom}
            tabIndex={0}
            aria-label="Figure Image. Scroll To Explore When Zoomed."
          >
            {!failed.includes(selected.url) ? (
              <img
                src={selected.url}
                alt={selected.alt}
                referrerPolicy="no-referrer"
                onError={() => unavailable(selected.url!)}
              />
            ) : (
              <p>
                This image is unavailable. Use the original publication link
                below.
              </p>
            )}
          </div>
          <div className={styles.figureDialogCaption}>
            <p>{block.text}</p>
            {source}
          </div>
        </dialog>
      )}
    </figure>
  );
}
