import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import type { PaperBlock, PaperMention } from '../lib/paper-reader-types';
import type { PaperStructure } from '../lib/paper-structures';
import styles from '../styles/PaperStructureReference.module.css';
import readerStyles from '../styles/PaperStructures.module.css';

export default function PaperStructureReference({
  block,
  mention,
  structure,
  selected,
  onView,
  onInspect,
}: {
  block: PaperBlock;
  mention: Pick<PaperMention, 'id' | 'start' | 'end'>;
  structure?: PaperStructure;
  selected: boolean;
  onView: () => void;
  onInspect: () => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipFocus = useRef(false);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 12, top: 12 });
  const start = Math.max(0, mention.start - 100);
  const end = Math.min(
    block.text.length,
    Math.max(mention.end + 160, start + 280)
  );
  const excerpt =
    block.kind !== 'heading' &&
    block.text.length > mention.end - mention.start + 16
      ? `${start ? '…' : ''}${block.text.slice(start, end).trim()}${end < block.text.length ? '…' : ''}`
      : '';

  function cancelClose() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }
  function close(restoreFocus = false) {
    cancelClose();
    setOpen(false);
    if (restoreFocus && document.activeElement !== trigger.current) {
      skipFocus.current = true;
      trigger.current?.focus({ preventScroll: true });
    }
  }
  function show() {
    cancelClose();
    window.dispatchEvent(
      new CustomEvent('paper-reference-preview', { detail: id })
    );
    setOpen(true);
  }
  function leave() {
    cancelClose();
    timer.current = setTimeout(() => {
      if (
        !popup.current?.contains(document.activeElement) &&
        document.activeElement !== trigger.current
      )
        setOpen(false);
    }, 180);
  }
  useEffect(() => () => cancelClose(), []);
  const place = useCallback(() => {
    if (!trigger.current || !popup.current) return;
    const anchor = trigger.current.getBoundingClientRect();
    const box = popup.current.getBoundingClientRect();
    const below = anchor.bottom + 8;
    setPosition({
      left: Math.max(
        12,
        Math.min(anchor.left, window.innerWidth - box.width - 12)
      ),
      top: Math.max(
        12,
        Math.min(
          below + box.height <= window.innerHeight - 12
            ? below
            : anchor.top - box.height - 8,
          window.innerHeight - box.height - 12
        )
      ),
    });
  }, []);
  useLayoutEffect(() => {
    if (open) place();
  }, [open, place, excerpt, structure?.title]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !popup.current?.contains(event.target) &&
        !trigger.current?.contains(event.target)
      )
        close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      }
    };
    const scroll = (event: Event) => {
      if (event.target instanceof Node && popup.current?.contains(event.target))
        return;
      // Keyboard focus can scroll the reference into view after the preview opens.
      if (
        document.activeElement === trigger.current ||
        popup.current?.contains(document.activeElement)
      )
        place();
      else close();
    };
    const another = (event: Event) => {
      if ((event as CustomEvent).detail !== id) close();
    };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape, true);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', scroll);
    window.addEventListener('paper-reference-preview', another);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', scroll);
      window.removeEventListener('paper-reference-preview', another);
    };
    // The handlers read current refs and only operate on this open preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, id, place]);

  return (
    <>
      <button
        ref={trigger}
        data-mention-start={mention.start}
        className={readerStyles.reference}
        aria-label={`View ${mention.id} In 3D`}
        aria-pressed={selected}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'touch') show();
        }}
        onPointerLeave={leave}
        onFocus={() => {
          if (skipFocus.current) skipFocus.current = false;
          else show();
        }}
        onBlur={(event) => {
          if (!popup.current?.contains(event.relatedTarget)) close();
        }}
        onKeyDown={(event) => {
          if (
            open &&
            (event.key === 'ArrowDown' ||
              (event.key === 'Tab' && !event.shiftKey))
          ) {
            event.preventDefault();
            popup.current?.querySelector('button')?.focus();
          }
        }}
        onClick={() => {
          close();
          onView();
        }}
      >
        {block.text.slice(mention.start, mention.end)}
        <sup aria-hidden="true">3D</sup>
      </button>
      {open &&
        createPortal(
          <div
            ref={popup}
            id={id}
            role="dialog"
            aria-label={`Inspect ${mention.id}`}
            className={styles.popup}
            style={position}
            onPointerEnter={cancelClose}
            onPointerLeave={leave}
            onBlur={(event) => {
              if (
                !event.currentTarget.contains(event.relatedTarget) &&
                event.relatedTarget !== trigger.current
              )
                close();
            }}
          >
            <div className={styles.heading}>
              <strong>{mention.id}</strong>
              <span>{structure?.referenceStatus === 'pdf_reference' ? 'PDB Reference In PDF' : 'Structure In This Paper'}</span>
            </div>
            {structure?.title && (
              <p className={styles.title}>{structure.title}</p>
            )}
            {excerpt ? (
              <>
                <span className={styles.label}>
                  From The Paper · {block.section}
                </span>
                <blockquote>{excerpt}</blockquote>
              </>
            ) : (
              <p>
                No descriptive passage accompanies this reference. You can still
                inspect the structure.
              </p>
            )}
            <button
              className={styles.inspect}
              onClick={() => {
                close();
                onInspect();
              }}
            >
              Inspect This <span aria-hidden="true">↗</span>
            </button>
            <p className={styles.hint}>
              Explore the passage, suggested sites, and a comparison.
            </p>
          </div>,
          document.body
        )}
    </>
  );
}
