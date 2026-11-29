import { DOMParser, type Element, type Node } from '@xmldom/xmldom';
import type { PaperFigure, PaperReading } from './paper-reader-types';

const RASTER = /\.(?:jpe?g|png|gif|webp)$/i;
const FILE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,239}$/;
const name = (node: Node) =>
  node.nodeType === 1 ? (node as Element).localName : '';
const text = (node?: Node) =>
  (node?.textContent || '').replace(/\s+/g, ' ').trim();

export function articlePmcId(source: string): string | null {
  try {
    const url = new URL(source);
    return url.origin === 'https://pmc.ncbi.nlm.nih.gov'
      ? /^\/articles\/(PMC[1-9]\d*)\/$/.exec(url.pathname)?.[1] || null
      : null;
  } catch {
    return null;
  }
}

/** Only image assets belonging to this exact PMC article can enter the reader. */
function imageUrl(raw: string, pmcid: string): URL | null {
  try {
    const url = new URL(raw);
    const match =
      /^\/pmc\/blobs\/[a-f\d]+\/(\d+)\/[a-f\d]+\/([a-zA-Z0-9_.-]+)$/i.exec(
        url.pathname
      );
    return url.origin === 'https://cdn.ncbi.nlm.nih.gov' &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      match?.[1] === pmcid.slice(3) &&
      RASTER.test(match[2])
      ? url
      : null;
  } catch {
    return null;
  }
}

export function readFigure(element: Element, source: string): PaperFigure {
  const pmcid = articlePmcId(source);
  const nodes = Array.from(element.childNodes);
  const label = text(nodes.find((n) => name(n) === 'label')) || 'Figure';
  const caption = nodes.find((n) => name(n) === 'caption') as
    | Element
    | undefined;
  const title = caption?.getElementsByTagName('title')[0];
  const images: PaperFigure['images'] = [];
  function graphic(node: Element) {
    const raw =
      node.getAttribute('xlink:href') || node.getAttribute('href') || '';
    // Relative names are resolved against the article's published image manifest,
    // never by guessing a URL/extension or fetching a publisher-controlled host.
    const absolute = pmcid ? imageUrl(raw, pmcid) : null;
    const file = absolute?.pathname.split('/').pop() || raw;
    if (
      !FILE.test(file) ||
      file.includes('..') ||
      /^(?:https?|data|javascript):/i.test(file)
    )
      return;
    if (file.includes('.') && !RASTER.test(file)) return;
    if (images.some((i) => i.file === file)) return;
    const alt = node.getElementsByTagName('alt-text')[0];
    images.push({
      file,
      alt: (text(alt) || text(title) || label).slice(0, 1000),
      url: absolute?.href || null,
    });
  }
  function walk(node: Node, depth = 0) {
    if (depth > 32) return;
    const kind = name(node);
    if (kind === 'graphic') {
      graphic(node as Element);
      return;
    }
    if (kind === 'alternatives') {
      const alternatives = Array.from(node.childNodes).filter(
        (n) => name(n) === 'graphic'
      ) as Element[];
      // Alternatives are different renditions of the same image, not extra panels.
      alternatives.sort(
        (a, b) =>
          Number(b.getAttribute('content-type') === 'image') -
          Number(a.getAttribute('content-type') === 'image')
      );
      for (const candidate of alternatives) {
        const before = images.length;
        if (/thumb/i.test(candidate.getAttribute('content-type') || ''))
          continue;
        graphic(candidate);
        if (images.length > before) return;
      }
      if (alternatives[0]) graphic(alternatives[0]);
      return;
    }
    if (node !== element && !['graphic', 'alternatives'].includes(kind)) return;
    for (const child of Array.from(node.childNodes)) walk(child, depth + 1);
  }
  walk(element);
  return { label, images: images.slice(0, 16), truncated: images.length > 16 };
}

/** Read only image metadata from PMC HTML. Never return or render its markup. */
export function resolveFigureImages(
  reading: PaperReading,
  html: string
): PaperReading {
  const pmcid = articlePmcId(reading.sourceUrl);
  if (
    !pmcid ||
    html.length > 2 * 1024 * 1024 ||
    /<!ENTITY\b|<!DOCTYPE[^>]*\[/i.test(html)
  )
    return reading;
  const document = new DOMParser({
    onError: () => {
      /* Tolerate ordinary HTML void tags. */
    },
  }).parseFromString(html, 'text/html');
  const assets = new Map<
    string,
    { url: string; width?: number; height?: number }[]
  >();
  for (const image of Array.from(document.getElementsByTagName('img'))) {
    const url = imageUrl(image.getAttribute('src') || '', pmcid);
    if (!url) continue;
    const file = url.pathname.split('/').pop()!;
    const dimension = (key: string) => {
      const value = Number(image.getAttribute(key));
      return Number.isInteger(value) && value > 0 && value <= 20000
        ? value
        : undefined;
    };
    const asset = {
      url: url.href,
      width: dimension('width'),
      height: dimension('height'),
    };
    for (const key of [file, file.replace(RASTER, '')]) {
      const existing = assets.get(key) || [];
      if (!existing.some((a) => a.url === asset.url)) existing.push(asset);
      assets.set(key, existing);
    }
  }
  return {
    ...reading,
    blocks: reading.blocks.map((block) =>
      !block.figure
        ? block
        : {
            ...block,
            figure: {
              ...block.figure,
              images: block.figure.images.map((image) => {
                const matches = assets.get(image.file);
                // A unique asset name is required; ambiguous variants stay linked to source.
                return matches?.length === 1
                  ? { ...image, ...matches[0] }
                  : image;
              }),
            },
          }
    ),
  };
}
