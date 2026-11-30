import { textMentions } from './paper-mentions';
import {
  linkedPdbIds,
  PAPER_STRUCTURE_LIMIT,
  type PaperStructures,
} from './paper-structures';
import type { PaperBlock, PaperMention } from './paper-reader-types';

export const PDF_MAX_BYTES = 25 * 1024 * 1024;
export const PDF_MAX_PAGES = 100;
export const PDF_MAX_CHARACTERS = 250000;
export const PDF_RUNTIME_VERSION = '6.5.438';

export type PdfTextItem = {
  str: string;
  transform: number[];
  width: number;
  height: number;
};
export type PdfPageText = {
  number: number;
  paragraphs: string[];
  linkedIds: string[];
};

export function validateArticlePdf(file: { name: string; size: number }) {
  if (!/\.pdf$/i.test(file.name)) throw new Error('Choose a PDF article.');
  if (!file.size) throw new Error('This PDF is empty. Choose another file.');
  if (file.size > PDF_MAX_BYTES)
    throw new Error('Choose a PDF smaller than 25 MB.');
}

/** Reconstruct horizontal lines, then read ordinary two column papers column by
 * column. Wide headings separate column bands. This is a reading approximation,
 * not a replacement for the original layout, figures, or equations. */
export function pdfPageParagraphs(
  items: PdfTextItem[],
  pageWidth: number
): string[] {
  const positioned = items
    .filter(
      (item) =>
        item.str.trim() &&
        item.transform.length >= 6 &&
        [item.transform[4], item.transform[5], item.width, item.height].every(
          Number.isFinite
        )
    )
    .map((item) => ({
      text: item.str.replace(/\s+/g, ' '),
      x: item.transform[4],
      y: item.transform[5],
      width: Math.abs(item.width),
      height: Math.max(1, Math.abs(item.height)),
    }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  type Line = {
    text: string;
    x: number;
    y: number;
    right: number;
    height: number;
  };
  const rows: (typeof positioned)[] = [];
  for (const item of positioned) {
    const previous = rows.at(-1);
    if (
      previous &&
      Math.abs(previous[0].y - item.y) <
        Math.max(previous[0].height, item.height) * 0.65
    )
      previous.push(item);
    else rows.push([item]);
  }
  const lines: Line[][] = rows.map((row) => {
    const fragments: Line[] = [];
    for (const item of row.sort((a, b) => a.x - b.x)) {
      const previous = fragments.at(-1);
      const gap = previous ? item.x - previous.right : Infinity;
      // Journal gutters can be narrower than the usual fragment join distance.
      // Keep these apart until the repeated column pattern is checked below.
      const acrossGutter =
        previous &&
        previous.right < pageWidth / 2 + 10 &&
        item.x > pageWidth / 2 - 10 &&
        gap > Math.max(item.height, previous.height) * 0.9;
      if (
        previous &&
        !acrossGutter &&
        gap < Math.max(item.height, previous.height) * 1.8
      ) {
        const space =
          gap > item.height * 0.12 &&
          !previous.text.endsWith(' ') &&
          !item.text.startsWith(' ');
        previous.text += (space ? ' ' : '') + item.text;
        previous.right = Math.max(previous.right, item.x + item.width);
        previous.height = Math.max(previous.height, item.height);
        previous.y = Math.min(previous.y, item.y);
      } else
        fragments.push({
          text: item.text,
          x: item.x,
          y: item.y,
          right: item.x + item.width,
          height: item.height,
        });
    }
    return fragments;
  });
  const middle = pageWidth / 2;
  const pairedRows = lines.filter(
    (row) =>
      row.some((l) => l.right < middle + 8) && row.some((l) => l.x > middle - 8)
  );
  const columns = pairedRows.length >= 3;
  const bands: Line[][] = [];
  let left: Line[] = [],
    right: Line[] = [],
    wide: Line[] = [];
  function flush() {
    if (left.length) bands.push(left);
    if (right.length) bands.push(right);
    if (wide.length) bands.push(wide);
    left = [];
    right = [];
    wide = [];
  }
  for (const row of lines) {
    if (!columns) {
      left.push(...row);
      continue;
    }
    if (row.some((l) => l.x < middle - 8 && l.right > middle + 8)) {
      if (left.length || right.length) flush();
      wide.push(...row);
    } else {
      if (wide.length) flush();
      for (const line of row) (line.x < middle ? left : right).push(line);
    }
  }
  flush();
  const paragraphs: string[] = [];
  for (const band of bands) {
    let text = '',
      previous: Line | undefined;
    for (const line of band) {
      if (
        previous &&
        (previous.y - line.y > Math.max(previous.height, line.height) * 1.8 ||
          text.length + line.text.length > 2400)
      ) {
        if (text.trim()) paragraphs.push(text.trim());
        text = '';
      }
      // Preserve a printed hyphen without inserting whitespace inside a word.
      text += (text && !text.endsWith('-') ? ' ' : '') + line.text.trim();
      previous = line;
    }
    if (text.trim()) paragraphs.push(text.trim());
  }
  return paragraphs;
}

function pdfMentions(text: string, known: string[] = []): PaperMention[] {
  const existing: PaperMention[] = [];
  for (const match of text.matchAll(/https?:\/\/[^\s<>"\[\]]+/gi)) {
    const url = match[0].replace(/[),.;]+$/, '');
    const id = linkedPdbIds(
      `<ext-link href="${url.replace(/&/g, '&amp;')}"/>`
    )[0];
    if (id)
      existing.push({
        id,
        start: match.index!,
        end: match.index! + url.length,
        evidence: 'archive_link',
      });
  }
  return textMentions(text, existing, known).map((m) => ({
    ...m,
    evidence: 'pdf_reference',
  }));
}

export function pdfPaper({
  name,
  url,
  fingerprint,
  title,
  author,
  pages,
  totalPages,
  truncated = false,
}: {
  name: string;
  url: string;
  fingerprint: string;
  title?: string;
  author?: string;
  pages: PdfPageText[];
  totalPages: number;
  truncated?: boolean;
}): PaperStructures {
  const blocks: PaperBlock[] = [];
  const ids = new Set<string>();
  let characters = 0;
  const emptyPages: number[] = [];
  for (const page of pages) {
    const section = `Page ${page.number}`,
      sourceUrl = `${url}#page=${page.number}`;
    for (const id of page.linkedIds) ids.add(id);
    if (!page.paragraphs.some((p) => p.trim())) emptyPages.push(page.number);
    blocks.push({
      id: `pdf-page-${page.number}`,
      kind: 'heading',
      text: section,
      section,
      sourceUrl,
      mentions: [],
    });
    for (const paragraph of page.paragraphs) {
      if (characters >= PDF_MAX_CHARACTERS) {
        truncated = true;
        break;
      }
      const text = paragraph.slice(0, PDF_MAX_CHARACTERS - characters);
      if (text.length !== paragraph.length) truncated = true;
      characters += text.length;
      const mentions = pdfMentions(text);
      for (const mention of mentions) ids.add(mention.id);
      blocks.push({
        id: `passage-${blocks.length + 1}`,
        kind: 'paragraph',
        text,
        section,
        sourceUrl,
        mentions,
      });
    }
    if (characters >= PDF_MAX_CHARACTERS) break;
  }
  if (!characters)
    throw new Error(
      'No selectable text was found in this PDF. Scanned articles need OCR before they can be read here.'
    );
  const accepted = [...ids].slice(0, PAPER_STRUCTURE_LIMIT);
  for (const block of blocks) {
    if (block.kind !== 'heading')
      block.mentions = pdfMentions(block.text, accepted).filter((m) =>
        accepted.includes(m.id)
      );
  }
  const notes = [
    'Read locally from your PDF. Text order and equations may differ from the original. Open Original PDF for figures and page layout.',
  ];
  if (emptyPages.length)
    notes.push(
      `No selectable text on ${emptyPages.length === 1 ? 'page' : 'pages'} ${emptyPages.join(', ')}. Those pages may contain scans or figures; OCR is not included.`
    );
  if (!accepted.length)
    notes.push(
      'No explicit PDB references were found in the extracted text. You can still use Find A Protein to search by name or accession.'
    );
  return {
    localPdf: { name, url, fingerprint, pages: totalPages },
    paper: {
      title: title?.trim().slice(0, 500) || name.replace(/\.pdf$/i, ''),
      authors: author?.trim() ? [author.trim().slice(0, 500)] : [],
      doi: null,
      pmid: null,
      pmcid: null,
      journal: 'Local PDF',
      year: '',
      openAccess: false,
    },
    structures: accepted.map((id) => ({
      id,
      title: `PDB ${id} Referenced In PDF`,
      referenceStatus: 'pdf_reference',
      methods: [],
      resolution: null,
      proteins: [],
      citation: { title: '', doi: null, pmid: null },
      relations: [{ kind: 'mentioned', source: 'Uploaded PDF Reference', url }],
    })),
    totalPrimary: 0,
    totalMentioned: ids.size,
    checks: { primary: 'not_available', mentions: 'not_available' },
    truncated: ids.size > PAPER_STRUCTURE_LIMIT,
    warnings: [],
    unresolved: [],
    retrievedAt: new Date().toISOString(),
    reading: {
      status: 'full_text',
      sourceUrl: url,
      license: null,
      blocks,
      truncated,
      notes,
    },
  };
}
