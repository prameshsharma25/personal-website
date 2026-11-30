import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  pdfPageParagraphs,
  pdfPaper,
  validateArticlePdf,
  PDF_MAX_BYTES,
  PDF_MAX_CHARACTERS,
} from '../lib/paper-pdf';
import { createPaperService } from '../lib/paper-structures-server';

const page = (text: string, number = 1) => ({
  number,
  paragraphs: [text],
  linkedIds: [],
});
const input = {
  name: 'Article.pdf',
  url: 'blob:local-pdf',
  fingerprint: 'sha256',
  totalPages: 1,
};
test('PDFs open without paper identifiers, fabricated metadata, or claimed archive verification', () => {
  const result = pdfPaper({
    ...input,
    pages: [
      page(
        'RfaH has PDB IDs: 2OUG and 2LCL. See 2OUG again. In 2026 it was studied.'
      ),
    ],
  });
  assert.equal(result.paper.title, 'Article');
  assert.equal(result.paper.doi, null);
  assert.equal(result.paper.openAccess, false);
  assert.equal(result.checks.primary, 'not_available');
  assert.deepEqual(
    result.structures.map((s) => s.id),
    ['2OUG', '2LCL']
  );
  assert.ok(
    result.structures.every(
      (s) => s.referenceStatus === 'pdf_reference' && !s.methods.length
    )
  );
  const block = result.reading!.blocks[1];
  assert.deepEqual(
    block.mentions.map((m) => block.text.slice(m.start, m.end)),
    ['2OUG', '2LCL', '2OUG']
  );
  assert.ok(block.mentions.every((m) => m.evidence === 'pdf_reference'));
  assert.equal(block.sourceUrl, 'blob:local-pdf#page=1');
});
test('PDF archive links and explicit identifiers establish later bare references across pages', () => {
  const result = pdfPaper({
    ...input,
    totalPages: 2,
    pages: [
      page('See https://www.rcsb.org/structure/2OUG and PDB 2LCL.'),
      page('2OUG and 2LCL are discussed here.', 2),
    ],
  });
  assert.deepEqual(
    result.structures.map((s) => s.id),
    ['2OUG', '2LCL']
  );
  assert.deepEqual(
    result.reading!.blocks.at(-1)!.mentions.map((m) => m.id),
    ['2OUG', '2LCL']
  );
  assert.equal(
    result.reading!.blocks.at(-1)!.sourceUrl,
    'blob:local-pdf#page=2'
  );
});
test('PDF links do not identify arbitrary four character words or lookalike domains', () => {
  const result = pdfPaper({
    ...input,
    pages: [
      page(
        'A 2026 paper. 2ABC without a label. https://rcsb.org.evil.test/structure/2OUG.'
      ),
    ],
  });
  assert.equal(result.structures.length, 0);
  assert.ok(result.reading!.notes.some((n) => n.includes('No explicit PDB')));
});
test('bounds PDF file size and extension', () => {
  assert.throws(
    () => validateArticlePdf({ name: 'a.txt', size: 1 }),
    /Choose a PDF/
  );
  assert.throws(() => validateArticlePdf({ name: 'a.pdf', size: 0 }), /empty/);
  assert.throws(
    () => validateArticlePdf({ name: 'a.pdf', size: PDF_MAX_BYTES + 1 }),
    /25 MB/
  );
  assert.doesNotThrow(() =>
    validateArticlePdf({ name: 'a.PDF', size: PDF_MAX_BYTES })
  );
});
test('distinguishes scanned PDFs from pages that contain no text', () => {
  assert.throws(() => pdfPaper({ ...input, pages: [page('')] }), /OCR/);
  const result = pdfPaper({
    ...input,
    pages: [page('A readable first page.'), page('', 2)],
    totalPages: 2,
  });
  assert.match(result.reading!.notes.join(' '), /No selectable text on page 2/);
});
test('extraction limits are explicit and do not silently truncate article text', () => {
  const result = pdfPaper({
    ...input,
    pages: [page('a'.repeat(PDF_MAX_CHARACTERS + 100))],
  });
  assert.equal(result.reading!.truncated, true);
  assert.equal(result.reading!.blocks[1].text.length, PDF_MAX_CHARACTERS);
});
const item = (str: string, x: number, y: number, width = 210) => ({
  str,
  transform: [10, 0, 0, 10, x, y],
  width,
  height: 10,
});
test('reads common two column PDFs in column order beneath a wide heading', () => {
  const text = pdfPageParagraphs(
    [
      item('A Heading Across Both Columns', 50, 780, 490),
      item('Left one.', 50, 740),
      item('Right one.', 320, 740),
      item('Left two.', 50, 728),
      item('Right two.', 320, 728),
      item('Left three.', 50, 716),
      item('Right three.', 320, 716),
    ],
    600
  );
  assert.deepEqual(text, [
    'A Heading Across Both Columns',
    'Left one. Left two. Left three.',
    'Right one. Right two. Right three.',
  ]);
});
test('combines glyph fragments and separates paragraph gaps without stripping scientific punctuation', () => {
  assert.deepEqual(
    pdfPageParagraphs(
      [
        item('PDB ', 50, 700, 25),
        item('2OUG', 75, 700, 25),
        item('fold-', 50, 688, 25),
        item('switching.', 50, 676, 50),
        item('Next paragraph.', 50, 640, 100),
      ],
      600
    ),
    ['PDB 2OUG fold-switching.', 'Next paragraph.']
  );
});
test('preserves column order with a narrow journal gutter and superscript citations', () => {
  const body = (str: string, x: number, y: number, width = 255) => ({
    ...item(str, x, y, width),
    height: 8.2,
  });
  assert.deepEqual(
    pdfPageParagraphs(
      [
        body('Left one.', 39.7, 700, 250),
        { ...body('1', 290, 703.4, 4.9), height: 4.9 },
        body('Right one.', 306.1, 700),
        body('Left two.', 39.7, 689.3),
        body('Right two.', 306.1, 689.3),
        body('Left three.', 39.7, 678.6),
        body('Right three.', 306.1, 678.6),
      ],
      595.3
    ),
    ['Left one.1 Left two. Left three.', 'Right one. Right two. Right three.']
  );
});
test('clicking a PDF reference can retrieve archive metadata without a publication API', async () => {
  const calls: string[] = [];
  const service = createPaperService(async (url) => {
    calls.push(String(url));
    if (String(url).includes('graphql'))
      return Response.json({
        data: {
          entries: [
            {
              rcsb_id: '2OUG',
              struct: { title: 'RfaH' },
              polymer_entities: [],
            },
          ],
        },
      });
    return new Response('data_2OUG\n_atom_site.id 1');
  });
  const result = await service.structure('2OUG', { metadata: true });
  assert.equal(result.record?.title, 'RfaH');
  assert.ok(calls.every((url) => url.includes('rcsb.org')));
});
test('an archive metadata failure does not prevent loading PDF reference coordinates', async () => {
  const service = createPaperService(async (url) =>
    String(url).includes('graphql')
      ? new Response('', { status: 502 })
      : new Response('data_2OUG\n_atom_site.id 1')
  );
  const result = await service.structure('2OUG', { metadata: true });
  assert.equal(result.record, null);
  assert.ok(result.text.includes('_atom_site'));
});
