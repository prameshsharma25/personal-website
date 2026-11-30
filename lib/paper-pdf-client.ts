import type * as PdfJs from 'pdfjs-dist';
import { linkedPdbIds, type PaperStructures } from './paper-structures';
import {
  PDF_MAX_CHARACTERS,
  PDF_MAX_PAGES,
  PDF_RUNTIME_VERSION,
  pdfPageParagraphs,
  pdfPaper,
  validateArticlePdf,
  type PdfPageText,
  type PdfTextItem,
} from './paper-pdf';

const base = `/vendor/pdfjs/${PDF_RUNTIME_VERSION}/`;
let runtime: Promise<typeof PdfJs> | undefined;
function loadRuntime() {
  return (runtime ||= (
    import(/* webpackIgnore: true */ `${base}pdf.min.mjs`) as Promise<
      typeof PdfJs
    >
  ).catch(() => {
    runtime = undefined;
    throw new Error(
      'The PDF reader could not load. Check your connection and try again.'
    );
  }));
}

/** PDF bytes and extracted text never leave this device. Only the self hosted
 * parser and font resources are fetched. PDF actions and embedded links are not executed. */
export async function readLocalArticlePdf(
  file: File,
  options: {
    signal: AbortSignal;
    onProgress: (message: string) => void;
  }
): Promise<PaperStructures> {
  validateArticlePdf(file);
  const { signal, onProgress } = options;
  signal.throwIfAborted();
  const signature = await file.slice(0, 1024).text();
  if (!signature.includes('%PDF-'))
    throw new Error(
      'This file is not a readable PDF. Choose the original article PDF.'
    );
  onProgress('Preparing The PDF Reader…');
  const pdfjs = await loadRuntime();
  signal.throwIfAborted();
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const fingerprint = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  pdfjs.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`;
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    cMapUrl: `${base}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${base}standard_fonts/`,
    enableXfa: false,
    disableFontFace: true,
    useWasm: false,
    verbosity: 0,
  });
  let destruction: Promise<void> | undefined;
  const destroy = () => {
    destruction ||= task.destroy();
    void destruction.catch(() => {});
  };
  signal.addEventListener('abort', destroy, { once: true });
  if (signal.aborted) destroy();
  let url = '';
  try {
    const pdf = await task.promise;
    signal.throwIfAborted();
    if (pdf.numPages > PDF_MAX_PAGES)
      throw new Error(
        'This PDF has more than 100 pages. Export the article pages into a smaller PDF.'
      );
    const metadata = await pdf.getMetadata().catch(() => null);
    const info = metadata?.info as
      | { Title?: string; Author?: string }
      | undefined;
    const pages: PdfPageText[] = [];
    let characters = 0,
      truncated = false;
    for (let number = 1; number <= pdf.numPages; number++) {
      signal.throwIfAborted();
      onProgress(`Reading Page ${number} Of ${pdf.numPages}…`);
      const page = await pdf.getPage(number);
      try {
        const items: PdfTextItem[] = [];
        const stream = page.streamTextContent().getReader();
        try {
          while (true) {
            signal.throwIfAborted();
            const { value, done } = await stream.read();
            if (done) break;
            for (const item of value.items) {
              if ('str' in item) {
                items.push(item);
                characters += item.str.length;
              }
            }
            if (items.length > 30000 || characters > PDF_MAX_CHARACTERS) {
              truncated = true;
              await stream.cancel();
              break;
            }
          }
        } finally {
          stream.releaseLock();
        }
        signal.throwIfAborted();
        const annotations: { url?: string }[] = await page
          .getAnnotations()
          .catch(() => []);
        const linkedIds = annotations.flatMap((a) =>
          typeof a.url === 'string'
            ? linkedPdbIds(
                `<ext-link href="${a.url.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"/>`
              )
            : []
        );
        pages.push({
          number,
          paragraphs: pdfPageParagraphs(items, page.view[2] - page.view[0]),
          linkedIds,
        });
      } finally {
        page.cleanup();
      }
      if (truncated) break;
    }
    signal.throwIfAborted();
    url = URL.createObjectURL(file);
    return pdfPaper({
      name: file.name,
      url,
      fingerprint,
      title: typeof info?.Title === 'string' ? info.Title : '',
      author: typeof info?.Author === 'string' ? info.Author : '',
      pages,
      totalPages: pdf.numPages,
      truncated,
    });
  } catch (error) {
    if (url) URL.revokeObjectURL(url);
    signal.throwIfAborted();
    if (error?.name === 'PasswordException')
      throw new Error(
        'This PDF is password protected. Save an unlocked copy and choose it here.'
      );
    if (error?.name === 'InvalidPDFException')
      throw new Error(
        'This PDF is damaged or incomplete. Download a fresh copy and try again.'
      );
    throw error;
  } finally {
    signal.removeEventListener('abort', destroy);
    destroy();
    await destruction.catch(() => {});
  }
}
