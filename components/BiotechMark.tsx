import Image from 'next/image';

/** A blue biconcave blood cell, rendered from the same surface as the About study. */
export default function BiotechMark({ className }: { className?: string }) {
  return (
    <Image
      className={className}
      src="/images/brand/blood-cell-mark.webp"
      alt=""
      aria-hidden="true"
      width={256}
      height={256}
      unoptimized
      priority
      draggable={false}
    />
  );
}
