import Image from 'next/image';

/** Static ATP illustration in the same blue palette as the protein artwork. */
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
