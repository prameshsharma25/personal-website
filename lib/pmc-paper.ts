import { DOMParser, XMLSerializer, type Element } from '@xmldom/xmldom';
import { readArticle } from './paper-reader';

/** Read the single requested article from NCBI EFetch, without resolving DTDs. */
export function readPmcArticle(xml: string, pmcid: string, doi: string | null) {
  if (
    !/^PMC\d+$/.test(pmcid) ||
    xml.length > 4 * 1024 * 1024 ||
    /<!ENTITY\b|<!DOCTYPE[^>]*\[/i.test(xml)
  )
    throw new Error('The PMC article XML is not supported.');
  const document = new DOMParser({
    onError: () => {
      throw new Error('The PMC article XML could not be read.');
    },
  }).parseFromString(xml, 'application/xml');
  const root = document.documentElement;
  const articles =
    root?.localName === 'article'
      ? [root]
      : root?.localName === 'pmc-articleset'
        ? Array.from(root.childNodes).filter(
            (node): node is Element =>
              node.nodeType === 1 && (node as Element).localName === 'article'
          )
        : [];
  if (articles.length !== 1)
    throw new Error('PMC did not return a single article.');
  const article = articles[0];
  const front = Array.from(article.childNodes).find(
    (node) => node.nodeType === 1 && (node as Element).localName === 'front'
  ) as Element | undefined;
  const meta =
    front &&
    (Array.from(front.childNodes).find(
      (node) =>
        node.nodeType === 1 && (node as Element).localName === 'article-meta'
    ) as Element | undefined);
  const ids = meta
    ? Array.from(meta.childNodes).filter(
        (node): node is Element =>
          node.nodeType === 1 && (node as Element).localName === 'article-id'
      )
    : [];
  const pmcIds = ids
    .filter((node) =>
      ['pmcid', 'pmc'].includes(node.getAttribute('pub-id-type') || '')
    )
    .map((node) =>
      (node.textContent || '')
        .trim()
        .toUpperCase()
        .replace(/^(?:PMC)?(\d+)$/, 'PMC$1')
    );
  const dois = ids
    .filter((node) => node.getAttribute('pub-id-type') === 'doi')
    .map((node) => (node.textContent || '').trim().toLowerCase());
  if (
    !pmcIds.length ||
    pmcIds.some((id) => id !== pmcid) ||
    (doi && dois.some((id) => id !== doi.toLowerCase()))
  )
    throw new Error('PMC returned a different article.');
  const body = Array.from(article.childNodes).find(
    (node) => node.nodeType === 1 && (node as Element).localName === 'body'
  );
  if (!body?.textContent?.trim()) return null;
  return readArticle(
    new XMLSerializer().serializeToString(article),
    `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/`
  );
}
