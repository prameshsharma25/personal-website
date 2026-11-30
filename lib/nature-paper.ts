import { parse, type DefaultTreeAdapterMap } from 'parse5';
import { readArticle } from './paper-reader';
import type { PaperFigure, PaperReading } from './paper-reader-types';

type Node = DefaultTreeAdapterMap['node'];
type Element = DefaultTreeAdapterMap['element'];
const tag = (node: Node) => ('tagName' in node ? node.tagName : '');
const children = (node: Node): Node[] =>
  'childNodes' in node ? node.childNodes : [];
const attr = (node: Node, key: string) =>
  'attrs' in node ? node.attrs.find((a) => a.name === key)?.value || '' : '';
const hasClass = (node: Node, name: string) =>
  attr(node, 'class').split(/\s+/).includes(name);
const escape = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const OMIT = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'template',
  'noscript',
  'button',
  'nav',
]);

function descendants(root: Node): Element[] {
  const result: Element[] = [];
  const stack = [...children(root)]
    .reverse()
    .map((node) => ({ node, depth: 0 }));
  while (stack.length) {
    const { node, depth } = stack.pop()!;
    if (depth > 128 || result.length > 100000)
      throw new Error('The Nature article exceeds the reader limit.');
    if (!tag(node) || OMIT.has(tag(node))) continue;
    result.push(node as Element);
    stack.push(
      ...[...children(node)]
        .reverse()
        .map((child) => ({ node: child, depth: depth + 1 }))
    );
  }
  return result;
}
function content(node: Node, depth = 0): string {
  if (depth > 128)
    throw new Error('The Nature article exceeds the reader limit.');
  if (node.nodeName === '#text')
    return (node as DefaultTreeAdapterMap['textNode']).value;
  if (OMIT.has(tag(node))) return '';
  return children(node)
    .map((n) => content(n, depth + 1))
    .join('');
}
const plain = (node: Node) => content(node).replace(/\s+/g, ' ').trim();

export function natureArticleUrl(
  doi: string | null | undefined
): string | null {
  const id = /^10\.1038\/([a-z0-9][a-z0-9.-]*)$/i.exec(doi || '')?.[1];
  return id ? `https://www.nature.com/articles/${id.toLowerCase()}` : null;
}

/** Nature's public cookie check can redirect via its own identity host. Never
 * follow arbitrary destinations, account sign-in, or a different article. */
export function natureRedirectAllowed(next: URL, articleUrl: string): boolean {
  if (next.username || next.password || next.port || next.hash) return false;
  const article = new URL(articleUrl);
  if (next.origin === article.origin && next.pathname === article.pathname)
    return [...next.searchParams.keys()].every((key) =>
      ['error', 'code'].includes(key)
    );
  if (
    next.origin !== 'https://idp.nature.com' ||
    !['/authorize', '/transit'].includes(next.pathname)
  )
    return false;
  if (
    next.searchParams.getAll('redirect_uri').length !== 1 ||
    next.searchParams.get('redirect_uri') !== articleUrl
  )
    return false;
  const keys =
    next.pathname === '/authorize'
      ? ['response_type', 'client_id', 'redirect_uri']
      : ['redirect_uri', 'code'];
  return (
    [...next.searchParams.keys()].every((key) => keys.includes(key)) &&
    (next.pathname !== '/authorize' ||
      (next.searchParams.get('response_type') === 'cookie' &&
        next.searchParams.get('client_id') === 'grover'))
  );
}

function figureImage(
  node: Node,
  doi: string
): PaperFigure['images'][number] | null {
  try {
    const url = new URL(attr(node, 'src'), 'https://www.nature.com');
    const path = decodeURIComponent(url.pathname);
    const match =
      /^\/(?:lw\d+|full)\/springer-static\/image\/art:(10\.1038\/[^/]+)\/MediaObjects\/([a-z0-9_.-]+\.(?:png|jpe?g|gif|webp))$/i.exec(
        path
      );
    if (
      url.origin !== 'https://media.springernature.com' ||
      url.username ||
      url.password ||
      url.hash ||
      url.search ||
      !match ||
      match[1].toLowerCase() !== doi.toLowerCase() ||
      match[2].includes('..')
    )
      return null;
    const dimension = (key: string) => {
      const value = Number(attr(node, key));
      return Number.isInteger(value) && value > 0 && value <= 20000
        ? value
        : undefined;
    };
    return {
      file: match[2],
      url: url.href,
      alt: attr(node, 'alt').slice(0, 1000),
      width: dimension('width'),
      height: dimension('height'),
    };
  } catch {
    return null;
  }
}

/** Convert only publicly readable Nature article sections into the same safe
 * text blocks as the JATS reader. Publisher markup and scripts never reach React. */
export function readNatureArticle(
  html: string,
  doi: string
): PaperReading | null {
  const sourceUrl = natureArticleUrl(doi);
  if (
    !sourceUrl ||
    html.length > 4 * 1024 * 1024 ||
    /<!ENTITY\b|<!DOCTYPE[^>]*\[/i.test(html)
  )
    throw new Error('The Nature article is not supported.');
  const document = parse(html);
  const nodes = descendants(document);
  const meta = nodes.filter((n) => tag(n) === 'meta');
  const identities = meta
    .filter((n) =>
      ['citation_doi', 'prism.doi', 'dc.identifier'].includes(
        attr(n, 'name').toLowerCase()
      )
    )
    .map((n) =>
      attr(n, 'content')
        .replace(/^doi:\s*/i, '')
        .toLowerCase()
    )
    .filter((value) => value.startsWith('10.'));
  if (
    !identities.length ||
    identities.some((value) => value !== doi.toLowerCase())
  )
    throw new Error('The Nature page does not match the requested DOI.');
  const article = nodes.find((n) => tag(n) === 'article');
  if (!article) return null;
  const articleNodes = descendants(article);
  const rights = articleNodes.find(
    (n) => attr(n, 'id') === 'rightslink-content'
  );
  const license =
    rights &&
    descendants(rights).find((n) => {
      try {
        const url = new URL(attr(n, 'href'));
        return (
          tag(n) === 'a' &&
          ['http:', 'https:'].includes(url.protocol) &&
          ['creativecommons.org', 'www.creativecommons.org'].includes(
            url.hostname
          ) &&
          !url.username &&
          !url.password &&
          !url.port &&
          /^\/(?:licenses|publicdomain)\//.test(url.pathname)
        );
      } catch {
        return false;
      }
    });
  const publiclyReadable = meta.some(
    (n) =>
      attr(n, 'name') === 'citation_fulltext_world_readable' &&
      !/^(?:false|0|no)$/i.test(attr(n, 'content'))
  );
  if (
    (!publiclyReadable && !license) ||
    articleNodes.some((n) => hasClass(n, 'c-article-paywall'))
  )
    return null;
  const excluded =
    /^(?:References|Rights and permissions|About this article|Author information|Supplementary information|Source data)$/i;
  const sections = articleNodes.filter(
    (n) =>
      tag(n) === 'section' &&
      attr(n, 'data-title') &&
      !excluded.test(attr(n, 'data-title'))
  );
  const figures = new Map<string, PaperFigure>();
  function inline(node: Node, depth = 0): string {
    if (depth > 64)
      throw new Error('The Nature article nesting exceeds the reader limit.');
    if (node.nodeName === '#text')
      return escape((node as DefaultTreeAdapterMap['textNode']).value);
    const name = tag(node);
    if (
      OMIT.has(name) ||
      name === 'img' ||
      hasClass(node, 'c-article-section__figure')
    )
      return '';
    if (name === 'math') return '<inline-formula/>';
    const value = children(node)
      .map((child) => inline(child, depth + 1))
      .join('');
    if (name === 'a')
      return `<ext-link href="${escape(attr(node, 'href'))}">${value}</ext-link>`;
    if (['sup', 'sub', 'tr', 'td', 'th', 'p'].includes(name))
      return `<${name}>${value}</${name}>`;
    return name === 'br' ? '<break/>' : value;
  }
  function body(node: Node, depth = 0): string {
    if (depth > 64)
      throw new Error('The Nature article nesting exceeds the reader limit.');
    const name = tag(node);
    if (OMIT.has(name)) return '';
    const id = attr(node, 'id');
    const anchor = id ? ` id="${escape(id)}"` : '';
    if (hasClass(node, 'c-article-section__figure')) {
      const parts = descendants(node);
      const heading = parts.find(
        (n) => attr(n, 'data-test') === 'figure-caption-text'
      );
      const description = parts.find((n) =>
        hasClass(n, 'c-article-section__figure-description')
      );
      const title = heading ? plain(heading) : attr(node, 'data-title');
      const label = title.match(/^(?:Fig(?:ure)?\.?\s*\d+)/i)?.[0] || 'Figure';
      const images = parts
        .filter((n) => tag(n) === 'img')
        .flatMap((n) => figureImage(n, doi) || []);
      const figureId = id || `nature-figure-${figures.size + 1}`;
      figures.set(figureId, {
        label,
        images: [
          ...new Map(images.map((image) => [image.url, image])).values(),
        ].slice(0, 16),
        truncated: images.length > 16,
      });
      return `<fig id="${escape(figureId)}"><label>${escape(label)}</label><caption><title>${escape(title.replace(/^(?:Fig(?:ure)?\.?\s*\d+)\s*:\s*/i, ''))}</title>${description ? inline(description) : ''}</caption></fig>`;
    }
    if (/^h[2-6]$/.test(name))
      return `<sec${anchor}><title>${inline(node)}</title></sec>`;
    if (name === 'p' || name === 'li') return `<p${anchor}>${inline(node)}</p>`;
    if (name === 'table')
      return `<table-wrap${anchor}><table>${inline(node)}</table></table-wrap>`;
    return children(node)
      .map((child) => body(child, depth + 1))
      .join('');
  }
  const parts = sections.flatMap((section) => {
    const contents = descendants(section).find((n) =>
      hasClass(n, 'c-article-section__content')
    );
    if (!contents) return [];
    const title = attr(section, 'data-title');
    return [
      {
        title,
        xml: `<sec id="${escape(attr(contents, 'id').replace(/-content$/, ''))}"><title>${escape(title)}</title>${body(contents)}</sec>`,
      },
    ];
  });
  // Abstracts, figure previews and purchase pages must never appear as full text.
  if (
    !parts.some(
      (p) =>
        !/^(?:Abstract|Acknowledgements|Funding|Ethics declarations|Peer review|Additional information)$/i.test(
          p.title
        ) && /<p\b/.test(p.xml)
    )
  )
    return null;
  const reading = readArticle(
    `<article><body>${parts.map((p) => p.xml).join('')}</body></article>`,
    sourceUrl
  );
  return {
    ...reading,
    license: rights
      ? {
          text: plain(rights).slice(0, 6000),
          url: license ? attr(license, 'href') : null,
        }
      : null,
    blocks: reading.blocks.map((block) => {
      if (!block.figure) return block;
      const figure = figures.get(
        decodeURIComponent(new URL(block.sourceUrl).hash.slice(1))
      );
      return figure ? { ...block, figure } : block;
    }),
    notes: [
      ...reading.notes,
      'Article text and figures are provided by Nature. Formatting is adapted for this reader.',
    ],
  };
}
