import Image from 'next/image';

/** A blue ATP mark: adenosine rings connected to three phosphate groups. */
export default function BiotechMark({ className }: { className?: string }) {
  return (
    <Image
      className={className}
      src="/images/brand/atp-mark.svg"
      alt=""
      aria-hidden="true"
      width={80}
      height={80}
      unoptimized
      priority
      draggable={false}
    />
  );
}
