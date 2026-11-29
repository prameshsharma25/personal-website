import { readFigure } from './paper-figures';
import { DOMParser, type Node, type Element } from '@xmldom/xmldom';
import { linkedPdbIds, pdbIdentifier } from './paper-structures';
import type {
  PaperBlock,
  PaperMention,
  PaperReading,
} from './paper-reader-types';

const LIMIT = 250000;
const SKIP = new Set([
  'ref-list',
  'script',
  'style',
  'iframe',
  'object',
  'graphic',
  'media',
  'supplementary-material',
  'sub-article',
]);
const tag = (node: Node) =>
  node.nodeType === 1 ? (node as Element).localName : '';
function children(node: Node): Node[] {
  return Array.from(node.childNodes || []);
}
function safeLink(raw: string): string | null {
  try {
    const url = new URL(raw);
    return ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
function archiveLink(node: Element) {
  const href =
    node.getAttribute('xlink:href') || node.getAttribute('href') || '';
  return linkedPdbIds(
    `<ext-link href="${href.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"/>`
  )[0];
}
/** Plain React text only. No publisher HTML, scripts, external entities, or embeds. */
function flatten(root: Node) {
  let text = '';
  const mentions: PaperMention[] = [];
  function append(value: string) {
    let normalized = value.replace(/\s+/g, ' ');
    if (text.endsWith(' ') && normalized.startsWith(' '))
      normalized = normalized.slice(1);
    text += normalized;
  }
  function walk(node: Node, depth: number) {
    if (depth > 64)
      throw new Error('The article nesting exceeds the reader limit.');
    if (node.nodeType === 3 || node.nodeType === 4) {
      append(node.nodeValue || '');
      return;
    }
    const name = tag(node);
    if (SKIP.has(name)) return;
    if (node !== root && ['fig', 'table-wrap'].includes(name)) return;
    if (
      name === 'xref' &&
      (node as Element).getAttribute('ref-type') === 'bibr'
    ) {
      append(`[${node.textContent || ''}]`);
      return;
    }
    if (name === 'inline-formula' || name === 'disp-formula') {
      append(' [Equation: See Original Publication] ');
      return;
    }
    const id =
      name === 'ext-link' || name === 'uri'
        ? archiveLink(node as Element)
        : null;
    const notation =
      ['sup', 'sub'].includes(name) &&
      !(node as Element).getElementsByTagName('xref').length;
    if (notation) append(name === 'sup' ? '^(' : '_(');
    const start = text.length;
    for (const child of children(node)) walk(child, depth + 1);
    if (notation) append(')');
    if (id && text.length > start)
      mentions.push({ id, start, end: text.length, evidence: 'archive_link' });
    if (['p', 'title', 'label', 'tr', 'td', 'th', 'break'].includes(name))
      append(' ');
  }
  walk(root, 0);
  const leading = text.length - text.trimStart().length;
  text = text.trim();
  return {
    text,
    mentions: mentions
      .map((m) => ({
        ...m,
        start: Math.max(0, m.start - leading),
        end: Math.min(text.length, m.end - leading),
      }))
      .filter((m) => m.end > m.start),
  };
}
export function textMentions(
  text: string,
  existing: PaperMention[] = [],
  verified: string[] = []
): PaperMention[] {
  const found = [...existing];
  function add(raw: string, start: number, evidence: PaperMention['evidence']) {
    const id = pdbIdentifier(raw);
    if (
      id &&
      /[a-z]/i.test(raw) &&
      !found.some((m) => start < m.end && start + raw.length > m.start)
    )
      found.push({ id, start, end: start + raw.length, evidence });
  }
  for (const match of text.matchAll(
    /\b10\.2210\/pdb([a-z0-9]{4}|_[a-z0-9]{8})\/pdb\b/gi
  )) {
    const raw = match[1].startsWith('_') ? `pdb${match[1]}` : match[1];
    const id = pdbIdentifier(raw);
    if (
      id &&
      !found.some(
        (m) => match.index! < m.end && match.index! + match[0].length > m.start
      )
    )
      found.push({
        id,
        start: match.index!,
        end: match.index! + match[0].length,
        evidence: 'archive_link',
      });
  }
  for (const match of text.matchAll(
    /\bPDB\s*(?:(?:ID|code|accession|entry|entries)s?\s*)?[:#=]?\s*((?:[1-9][a-z0-9]{3}|pdb_[a-z0-9]{8})(?:(?:\s*[,;/]\s*|\s+and\s+)(?:[1-9][a-z0-9]{3}|pdb_[a-z0-9]{8}))*)/gi
  )) {
    const start = match.index! + match[0].lastIndexOf(match[1]);
    for (const id of match[1].matchAll(
      /\b(?:[1-9][a-z0-9]{3}|pdb_[a-z0-9]{8})\b/gi
    ))
      add(id[0], start + id.index!, 'pdb_label');
  }
  const known = new Set(verified.map((id) => id.toUpperCase()));
  for (const match of text.matchAll(
    /\b(?:[1-9][a-z0-9]{3}|pdb_[a-z0-9]{8})\b/gi
  )) {
    const id = pdbIdentifier(match[0]);
    if (id && known.has(id.toUpperCase()))
      add(match[0], match.index!, 'verified_id');
  }
  return found.sort((a, b) => a.start - b.start);
}
export function readArticle(xml: string, sourceUrl: string): PaperReading {
  if (xml.length > 4 * 1024 * 1024 || /<!ENTITY\b|<!DOCTYPE[^>]*\[/i.test(xml))
    throw new Error('The article XML is not supported.');
  const document = new DOMParser({
    onError: () => {
      throw new Error('The article XML could not be read.');
    },
  }).parseFromString(xml, 'application/xml');
  const article = document.documentElement;
  if (
    !article ||
    article.localName !== 'article' ||
    !article.getElementsByTagName('body').length
  )
    throw new Error('The article body is unavailable.');
  const blocks: PaperBlock[] = [];
  const visitedFigures = new Set<Node>();
  let size = 0,
    truncated = false;
  function add(
    node: Node,
    kind: PaperBlock['kind'],
    section: string,
    prefix = ''
  ) {
    if (blocks.length >= 600 || size >= LIMIT) {
      truncated = true;
      return;
    }
    const value = flatten(node);
    if (!value.text) return;
    if (value.text.length > 16000 || size + value.text.length > LIMIT) {
      truncated = true;
      return;
    }
    let ancestor: Node | null = node;
    let anchor = '';
    while (ancestor && !anchor) {
      if (ancestor.nodeType === 1)
        anchor = (ancestor as Element).getAttribute('id') || '';
      ancestor = ancestor.parentNode;
    }
    const text = prefix + value.text;
    blocks.push({
      id: `passage-${blocks.length + 1}`,
      kind,
      section,
      text,
      sourceUrl: sourceUrl + (anchor ? `#${encodeURIComponent(anchor)}` : ''),
      mentions: textMentions(
        text,
        value.mentions.map((m) => ({
          ...m,
          start: m.start + prefix.length,
          end: m.end + prefix.length,
        }))
      ),
    });
    size += text.length;
    return blocks[blocks.length - 1];
  }
  function walk(node: Node, section: string, depth = 0) {
    if (depth > 64)
      throw new Error('The article nesting exceeds the reader limit.');
    const name = tag(node);
    if (
      SKIP.has(name) ||
      (name === 'sec' && children(node).some((n) => tag(n) === 'ref-list'))
    )
      return;
    if (name === 'sec') {
      const title = children(node).find((n) => tag(n) === 'title');
      const heading = title ? flatten(title).text : section;
      if (title) add(title, 'heading', heading);
      for (const child of children(node))
        if (child !== title) walk(child, heading, depth + 1);
      return;
    }
    if (name === 'fig' || name === 'table-wrap') {
      if (visitedFigures.has(node)) return;
      visitedFigures.add(node);
      const label = children(node).find((n) => tag(n) === 'label');
      const caption = children(node).find((n) => tag(n) === 'caption');
      let block: PaperBlock | undefined;
      if (caption)
        block = add(
          caption,
          'caption',
          section,
          label ? `${flatten(label).text}: ` : ''
        );
      if (name === 'fig') {
        const figure = readFigure(node as Element, sourceUrl);
        if (!block && !caption) {
          const fallback = document.createElement('caption');
          fallback.appendChild(document.createTextNode(figure.label));
          block = add(fallback, 'caption', section);
          if (block)
            block.sourceUrl =
              sourceUrl +
              ((node as Element).getAttribute('id')
                ? `#${encodeURIComponent((node as Element).getAttribute('id')!)}`
                : '');
        }
        if (block) block.figure = figure;
      }
      if (name === 'table-wrap')
        for (const child of children(node))
          if (tag(child) === 'table') add(child, 'table', section);
      return;
    }
    if (name === 'p' || name === 'list-item') {
      add(node, 'paragraph', section);
      // JATS sometimes nests figures inside paragraphs. Keep captions separate
      // without repeating their text in the prose block.
      const embedded = (node as Element).getElementsByTagName('*');
      for (const child of Array.from(embedded))
        if (['fig', 'table-wrap'].includes(child.localName))
          walk(child, section, depth + 1);
      return;
    }
    for (const child of children(node)) walk(child, section, depth + 1);
  }
  const meta = article.getElementsByTagName('article-meta')[0];
  if (meta)
    for (const node of children(meta))
      if (tag(node) === 'abstract') {
        const title = children(node).find((n) => tag(n) === 'title');
        if (title) add(title, 'heading', 'Abstract');
        else {
          const heading = document.createElement('title');
          heading.appendChild(document.createTextNode('Abstract'));
          add(heading, 'heading', 'Abstract');
        }
        for (const child of children(node))
          if (child !== title) walk(child, 'Abstract');
      }
  walk(article.getElementsByTagName('body')[0], 'Introduction');
  const back = children(article).find((n) => tag(n) === 'back');
  if (back) walk(back, 'Additional Information');
  for (const node of children(article))
    if (tag(node) === 'floats-group') walk(node, 'Figures');
  const licenseNode = meta?.getElementsByTagName('permissions')[0];
  let license: PaperReading['license'] = null;
  if (licenseNode) {
    const link = Array.from(licenseNode.getElementsByTagName('ext-link'))
      .map((n) =>
        safeLink(n.getAttribute('xlink:href') || n.getAttribute('href') || '')
      )
      .find(Boolean);
    const direct = licenseNode.getElementsByTagName('license')[0];
    license = {
      text: flatten(licenseNode).text.slice(0, 6000),
      url: link || safeLink(direct?.getAttribute('xlink:href') || ''),
    };
  }
  if (!blocks.length)
    throw new Error('The article contains no readable passages.');
  const conflicting = new Set<string>(),
    notes = new Set<string>();
  for (const block of blocks)
    for (const match of block.text.matchAll(
      /\b([1-9][a-z0-9]{3})\b[\s,\[\]()]*10\.2210\/pdb([1-9][a-z0-9]{3})\/pdb\b/gi
    )) {
      const printed = match[1].toUpperCase(),
        linked = match[2].toUpperCase();
      if (printed !== linked) {
        conflicting.add(printed);
        notes.add(
          `The paper prints ${printed} beside a DOI for ${linked}. The printed identifier is left unlinked; use the explicit DOI link to inspect ${linked}.`
        );
      }
    }
  for (const block of blocks)
    block.mentions = block.mentions.filter((m) => !conflicting.has(m.id));
  return {
    status: 'full_text',
    sourceUrl,
    license,
    blocks,
    truncated,
    notes: [...notes],
    withheldIds: [...conflicting],
  };
}
export function abstractReading(
  abstract: string | undefined,
  sourceUrl: string
): PaperReading {
  let text = '';
  try {
    if (
      abstract &&
      abstract.length < 100000 &&
      !/<!DOCTYPE|<!ENTITY/i.test(abstract)
    ) {
      const doc = new DOMParser({
        onError: () => {
          throw new Error('Invalid abstract');
        },
      }).parseFromString(`<abstract>${abstract}</abstract>`, 'application/xml');
      text = flatten(doc.documentElement).text;
    }
  } catch {
    /* An invalid abstract must not become unsafe markup or a full article. */
  }
  return {
    status: text ? 'abstract' : 'unavailable',
    sourceUrl,
    license: null,
    truncated: false,
    notes: [],
    blocks: text
      ? [
          {
            id: 'abstract',
            kind: 'paragraph',
            section: 'Abstract',
            text,
            sourceUrl,
            mentions: textMentions(text),
          },
        ]
      : [],
  };
}
export function verifyReading(
  reading: PaperReading,
  ids: string[]
): PaperReading {
  const known = new Set(ids.filter((id) => !reading.withheldIds?.includes(id)));
  return {
    ...reading,
    blocks: reading.blocks.map((block) => ({
      ...block,
      mentions: textMentions(block.text, block.mentions, [...known]).filter(
        (m) => known.has(m.id)
      ),
    })),
  };
}
