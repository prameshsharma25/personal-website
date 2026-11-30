export type PaperIdentifier = { kind: 'doi' | 'pmid' | 'pmcid'; value: string };
export const PAPER_INPUT_MAX_LENGTH = 2048;
const invalid = 'Enter a DOI, PubMed ID, PMCID, or supported paper link.';
const unsupported =
  'This link does not contain a supported paper identifier. Paste the paper’s DOI, PubMed ID, or PMCID instead.';

/** Extract identifiers locally. Submitted URLs are never fetched or redirected. */
function identifierFromLink(url: URL): PaperIdentifier {
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port
  )
    throw new Error(invalid);
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    throw new Error('This paper link has invalid URL encoding.');
  }
  if (['doi.org', 'dx.doi.org'].includes(host))
    return parseIdentifier(path.slice(1), 'doi');
  path = path.replace(/\/$/, '');

  if (host === 'pubmed.ncbi.nlm.nih.gov') {
    const id = path.match(/^\/([1-9]\d{0,8})\/?$/)?.[1];
    if (id) return parseIdentifier(id, 'pmid');
  }
  if (['pmc.ncbi.nlm.nih.gov', 'ncbi.nlm.nih.gov'].includes(host)) {
    const pmcPath =
      host === 'pmc.ncbi.nlm.nih.gov'
        ? path
        : path.replace(/^\/pmc(?=\/)/i, '');
    const id = pmcPath.match(
      /^\/articles\/(?:PMC)?([1-9]\d{0,9})(?:\/(?:pdf\/[^/]+\.pdf)?)?$/i
    )?.[1];
    if (id && (host === 'pmc.ncbi.nlm.nih.gov' || /^\/pmc\//i.test(path)))
      return parseIdentifier(`PMC${id}`, 'pmcid');
    if (host === 'ncbi.nlm.nih.gov') {
      const pmid = path.match(/^\/pubmed\/([1-9]\d{0,8})\/?$/)?.[1];
      if (pmid) return parseIdentifier(pmid, 'pmid');
    }
  }
  if (host === 'europepmc.org') {
    const pmcid = path.match(
      /^\/(?:articles\/(PMC[1-9]\d{0,9})|(?:article|abstract)\/PMC\/(PMC[1-9]\d{0,9}))\/?$/i
    );
    if (pmcid) return parseIdentifier(pmcid[1] || pmcid[2], 'pmcid');
    const pmid = path.match(
      /^\/(?:article|abstract)\/MED\/([1-9]\d{0,8})\/?$/i
    )?.[1];
    if (pmid) return parseIdentifier(pmid, 'pmid');
  }
  if (host === 'nature.com') {
    const id =
      path.match(
        /^\/articles\/([a-z0-9][a-z0-9.-]*?)(?:\.pdf|\/(?:figures|tables)\/[1-9]\d*)?\/?$/i
      )?.[1] ||
      path.match(
        /^\/[a-z0-9-]+\/journal\/v\d+\/n[a-z0-9]+\/(?:full|abs|pdf)\/([a-z0-9][a-z0-9.-]*)\.(?:html|pdf)$/i
      )?.[1];
    if (id) return parseIdentifier(`10.1038/${id}`, 'doi');
  }
  if (['biorxiv.org', 'medrxiv.org'].includes(host)) {
    // Version/view suffixes are not part of the registered preprint DOI.
    const doi = path.match(
      /^\/content\/(10\.(?:1101|64898)\/\d+(?:\.\d+)*)(?:v\d+)?(?:\.(?:full(?:-text)?(?:\.pdf)?|abstract))?\/?$/i
    )?.[1];
    if (doi) return parseIdentifier(doi, 'doi');
  }
  if (
    host === 'journals.plos.org' &&
    /^\/[a-z]+\/article(?:\/file)?\/?$/i.test(path)
  ) {
    const values = url.searchParams.getAll('id');
    if (values.length === 1) return parseIdentifier(values[0], 'doi');
  }
  const doiPublishers = [
    'science.org',
    'pnas.org',
    'onlinelibrary.wiley.com',
    'pubs.acs.org',
    'journals.asm.org',
    'tandfonline.com',
    'royalsocietypublishing.org',
  ];
  if (
    doiPublishers.includes(host) ||
    /^[a-z0-9-]+\.onlinelibrary\.wiley\.com$/.test(host)
  ) {
    const doi = path.match(
      /^\/doi\/(?:(?:full|abs|pdf|epdf|pdfdirect)\/)?(10\.\d{4,9}\/.+)$/i
    )?.[1];
    if (doi) return parseIdentifier(doi, 'doi');
  }
  if (
    ['link.springer.com', 'link.springeropen.com'].includes(host) ||
    /^[a-z0-9-]+\.(?:biomedcentral|springeropen)\.com$/.test(host)
  ) {
    const article = path.match(/^\/articles?\/(10\.\d{4,9}\/.+)$/i)?.[1];
    const pdf = path.match(/^\/content\/pdf\/(10\.\d{4,9}\/.+)\.pdf$/i)?.[1];
    if (article || pdf) return parseIdentifier(article || pdf!, 'doi');
  }
  if (host === 'elifesciences.org') {
    const id = path.match(/^\/articles\/(\d{4,6})\/?$/)?.[1];
    if (id) return parseIdentifier(`10.7554/eLife.${id}`, 'doi');
  }
  throw new Error(unsupported);
}

export function paperIdentifier(input: string): PaperIdentifier {
  let value = input.trim();
  if (
    !value ||
    value.length > PAPER_INPUT_MAX_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(value)
  )
    throw new Error(invalid);
  // Also accept a pasted domain/path without its https scheme.
  if (/^(?:www\.)?[a-z][a-z0-9.-]+\.[a-z]{2,}\//i.test(value))
    value = `https://${value}`;
  if (/^https?:\/\//i.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error('Enter a valid paper link.');
    }
    return identifierFromLink(url);
  }
  const prefix = value.match(/^(doi|pmid|pmcid)\s*:\s*/i);
  const kind = prefix?.[1].toLowerCase() as PaperIdentifier['kind'] | undefined;
  if (prefix) value = value.slice(prefix[0].length).trim();
  return parseIdentifier(value, kind);
}
function parseIdentifier(
  value: string,
  expected?: PaperIdentifier['kind']
): PaperIdentifier {
  if ((!expected || expected === 'pmid') && /^[1-9]\d{0,8}$/.test(value))
    return { kind: 'pmid', value };
  if ((!expected || expected === 'pmcid') && /^PMC[1-9]\d{0,9}$/i.test(value))
    return { kind: 'pmcid', value: value.toUpperCase() };
  // Quotes and control characters must never become provider search syntax.
  if (
    (!expected || expected === 'doi') &&
    /^10\.\d{4,9}\/[^\s<>"\\#?\u0000-\u001f\u007f]+$/i.test(value) &&
    value.length <= 200
  )
    return { kind: 'doi', value: value.toLowerCase() };
  throw new Error(invalid);
}
