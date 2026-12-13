import Image from 'next/image';
import { useState } from 'react';
import styles from '../styles/Posts.module.css';

interface Props {
  src?: string;
  alt?: string;
  title?: string;
  width?: number;
  height?: number;
}

type Dimensions = { width: number; height: number };

// These photos have no dimensions in their URLs. Reserve their real proportions
// before they load, just as we do for Substack's dimensioned image filenames.
const photoDimensions: Record<string, Dimensions> = {
  'photo-1710074213379-2a9c2653046a': { width: 1080, height: 810 },
  'photo-1630959305606-3123a081dada': { width: 1080, height: 1620 },
  'photo-1541873676-a18131494184': { width: 1080, height: 1500 },
};

function sourceDimensions(src: string): Dimensions | undefined {
  const match = src.match(/_(\d+)x(\d+)\.(?:png|jpe?g|webp|avif|gif)(?:[?#]|$)/i);
  if (match && Number(match[1]) > 0 && Number(match[2]) > 0) {
    return { width: Number(match[1]), height: Number(match[2]) };
  }
  const photo = src.match(/images\.unsplash\.com\/(photo-[^?/#]+)/)?.[1];
  return photo ? photoDimensions[photo] : undefined;
}

// A span keeps Markdown images valid inside paragraphs and linked images.
export default function PostImage({ src, alt = '', title, width, height }: Props) {
  const [loaded, setLoaded] = useState<(Dimensions & { src: string }) | null>(null);
  if (!src) return null;
  const known = width && height && width > 0 && height > 0
    ? { width, height }
    : sourceDimensions(src);
  const dimensions = known || (loaded?.src === src ? loaded : null) || { width: 720, height: 450 };
  const displayWidth = Math.min(720, dimensions.width, 450 * dimensions.width / dimensions.height);

  return (
    <span className={styles.postImage} style={{ maxWidth: displayWidth, aspectRatio: `${dimensions.width} / ${dimensions.height}` }}>
      <Image
        src={src}
        alt={alt}
        title={title}
        width={dimensions.width}
        height={dimensions.height}
        sizes={`(max-width: ${Math.ceil(displayWidth + 48)}px) calc(100vw - 48px), ${Math.ceil(displayWidth)}px`}
        loading="lazy"
        decoding="async"
        onLoad={event => {
          if (known) return;
          const image = event.currentTarget;
          if (image.naturalWidth && image.naturalHeight) {
            setLoaded({ src, width: image.naturalWidth, height: image.naturalHeight });
          }
        }}
      />
    </span>
  );
}
