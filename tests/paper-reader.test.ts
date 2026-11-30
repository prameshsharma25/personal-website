import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readArticle,
  abstractReading,
  textMentions,
  verifyReading,
} from '../lib/paper-reader';
import { createPaperService } from '../lib/paper-structures-server';
const SOURCE = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC123/';
const XML = `<article xmlns:xlink="http://www.w3.org/1999/xlink"><front><article-meta><permissions><license xlink:href="https://creativecommons.org/licenses/by/4.0/"><license-p>Creative Commons Attribution</license-p></license></permissions><abstract><p>We study alternative folds.</p></abstract></article-meta></front><body><sec id="results"><title>Results</title><p id="p1">The <italic>RfaH</italic> domain (<ext-link xlink:href="https://www.rcsb.org/structure/2LCL">2LCL</ext-link>) adopts a different fold<xref ref-type="bibr">1</xref>.</p><p>PDB ID 2OUG shows the earlier state. The year is 2023.</p><p>The second view of 2LCL is discussed here.</p><p>Prose before a figure.<fig id="fig1"><label>Figure 1</label><caption><p>We display PDB 2LCL.</p></caption><graphic xlink:href="https://evil.example/image"/></fig></p></sec></body><back><ref-list><ref><p>PDB 1ABC belongs to the bibliography.</p></ref></ref-list><sec><title>Data Availability</title><p>The coordinates are archived.</p></sec></back></article>`;
test('reader preserves prose, section order, citations and nested figure captions without duplication', () => {
  const r = readArticle(XML, SOURCE);
  assert.equal(r.status, 'full_text');
  assert.ok(
    r.blocks.some(
      (b) => b.text === 'The RfaH domain (2LCL) adopts a different fold[1].'
    )
  );
  assert.equal(r.blocks.filter((b) => b.kind === 'caption').length, 1);
  assert.equal(r.blocks.filter((b) => b.text.includes('We display')).length, 1);
  assert.ok(!r.blocks.some((b) => b.text.includes('bibliography')));
  assert.equal(
    r.blocks.find((b) => b.kind === 'caption')?.sourceUrl,
    `${SOURCE}#fig1`
  );
  assert.equal(r.license?.url, 'https://creativecommons.org/licenses/by/4.0/');
  assert.deepEqual(
    r.blocks.filter((b) => b.kind === 'heading').map((b) => b.text),
    ['Abstract', 'Results', 'Data Availability']
  );
});
test('only archive verified references become interactive, including repeated IDs in prose', () => {
  const r = verifyReading(readArticle(XML, SOURCE), ['2LCL']);
  const mentions = r.blocks.flatMap((b) => b.mentions);
  assert.ok(mentions.length >= 3);
  assert.ok(mentions.every((m) => m.id === '2LCL'));
  for (const b of r.blocks)
    for (const m of b.mentions) {
      assert.ok(m.start >= 0 && m.end <= b.text.length);
      assert.match(b.text.slice(m.start, m.end), /2LCL/);
    }
  assert.deepEqual(
    textMentions('We compared 2023 samples. PDB 2023 was mentioned.'),
    []
  );
  assert.deepEqual(textMentions('1ABC is an arbitrary code here.'), []);
});
test('PDB structure labels and explicit state lists preserve exact offsets without accepting arbitrary codes', () => {
  const text =
    'Pro-form PDB ID: 8URV; Mature: 3WO2. Native PDB structure: 6SOW. Samples: 2026. Dataset: 1ABC.';
  const mentions = textMentions(text);
  assert.deepEqual(
    mentions.map((m) => m.id),
    ['8URV', '3WO2', '6SOW']
  );
  for (const mention of mentions)
    assert.equal(text.slice(mention.start, mention.end), mention.id);
  for (const value of [
    'Mature: 3WO2',
    'PDB 8URV. Mature: 3WO2',
    'PDB 8URV; unrelated: 1ABC',
    'PDB 8URVX',
  ])
    assert.ok(
      !textMentions(value).some((m) => ['3WO2', '1ABC'].includes(m.id)),
      value
    );
  assert.deepEqual(textMentions('PDB 8URVX'), []);
});
test('conflicting printed identifiers are not silently corrected or opened as another protein', () => {
  const r = readArticle(
    '<article><body><p>PDB ID 5XSO was studied.</p><p>5XSO, [10.2210/pdb5SXO/pdb] supplies the coordinates.</p></body></article>',
    SOURCE
  );
  assert.ok(r.notes[0].includes('5XSO'));
  assert.ok(!r.blocks.flatMap((b) => b.mentions).some((m) => m.id === '5XSO'));
  assert.ok(r.blocks.flatMap((b) => b.mentions).some((m) => m.id === '5SXO'));
  assert.ok(r.blocks[0].text.includes('5XSO'));
  assert.ok(
    verifyReading(r, ['5XSO', '5SXO']).blocks.every((b) =>
      b.mentions.every((m) => m.id !== '5XSO')
    )
  );
});
test('plain reader text omits executable elements, equations are explicit, and dangerous license URLs are not links', () => {
  const xml =
    '<article><front><article-meta><permissions><license xlink:href="javascript:alert(1)" xmlns:xlink="http://www.w3.org/1999/xlink">License text</license></permissions></article-meta></front><body><p>Safe &amp; readable<script>alert(1)</script><inline-formula><tex-math>evil formula</tex-math></inline-formula><ext-link xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="javascript:alert(2)">caption</ext-link></p></body></article>';
  const r = readArticle(xml, SOURCE);
  assert.ok(r.blocks[0].text.includes('Safe & readable'));
  assert.ok(!r.blocks[0].text.includes('alert'));
  assert.match(r.blocks[0].text, /Equation: See Original/);
  assert.equal(r.license?.url, null);
});
test('malformed XML, entity expansion, deep nesting and oversized documents are rejected', () => {
  for (const xml of [
    '<article><body><p>unclosed</body></article>',
    '<!DOCTYPE article [<!ENTITY x "secret">]><article><body><p>&x;</p></body></article>',
    '<article><body>' +
      '<sec>'.repeat(70) +
      '<p>x</p>' +
      '</sec>'.repeat(70) +
      '</body></article>',
    'x'.repeat(4 * 1024 * 1024 + 1),
  ])
    assert.throws(() => readArticle(xml, SOURCE));
});
test('reader limits are visible and never silently label a partial body as complete', () => {
  const r = readArticle(
    '<article><body>' +
      Array.from({ length: 650 }, () => '<p>Paragraph</p>').join('') +
      '</body></article>',
    SOURCE
  );
  assert.equal(r.blocks.length, 600);
  assert.equal(r.truncated, true);
});
test('abstract fallback remains separate from full text and decodes safe markup', () => {
  const r = abstractReading(
    '<p>Alpha &amp; beta <italic>folds</italic>.</p>',
    SOURCE
  );
  assert.equal(r.status, 'abstract');
  assert.equal(r.blocks[0].text, 'Alpha & beta folds.');
  assert.equal(abstractReading(undefined, SOURCE).status, 'unavailable');
  assert.equal(
    abstractReading('<!DOCTYPE x>unsafe', SOURCE).status,
    'unavailable'
  );
});
test('archive DOI labels retain their original text and their canonical structure identity', () => {
  const r = readArticle(
    '<article xmlns:xlink="http://www.w3.org/1999/xlink"><body><p>Read <ext-link xlink:href="https://doi.org/10.2210/pdb2LCL/pdb">these coordinates</ext-link> here.</p></body></article>',
    SOURCE
  );
  const m = r.blocks[0].mentions[0];
  assert.equal(m.id, '2LCL');
  assert.equal(r.blocks[0].text.slice(m.start, m.end), 'these coordinates');
});
test('service returns article text with only verified model references and exact source provenance', async () => {
  const service = createPaperService((async (url: string) => {
    if (url.includes('/search?'))
      return Response.json({
        resultList: {
          result: [
            {
              doi: '10.1234/reader',
              id: '123',
              source: 'MED',
              pmcid: 'PMC123',
              title: 'Reader Fixture',
              isOpenAccess: 'Y',
              abstractText: 'Available abstract',
            },
          ],
        },
      });
    if (url.endsWith('/fullTextXML')) return new Response(XML);
    if (url.includes('search.rcsb')) return new Response(null, { status: 204 });
    if (url.includes('graphql'))
      return Response.json({
        data: {
          entries: [{ rcsb_id: '2LCL', struct: { title: 'RfaH domain' } }],
        },
      });
    throw new Error('Unexpected URL');
  }) as typeof fetch);
  const data = await service.paper('PMC123');
  assert.equal(data.reading?.status, 'full_text');
  assert.ok(
    data.reading?.blocks.some((b) => b.mentions.some((m) => m.id === '2LCL'))
  );
  assert.ok(
    data.reading?.blocks.every((b) => b.mentions.every((m) => m.id !== '2OUG'))
  );
  assert.ok(data.unresolved.includes('2OUG'));
  assert.equal(data.reading?.sourceUrl, SOURCE);
});

test('scientific superscripts and subscripts retain their meaning in the plain reading layout', () => {
  const r = readArticle(
    '<article><body><p>A concentration of 10<sup>8</sup> with H<sub>2</sub>O.</p></body></article>',
    SOURCE
  );
  assert.equal(r.blocks[0].text, 'A concentration of 10^(8) with H_(2)O.');
});
