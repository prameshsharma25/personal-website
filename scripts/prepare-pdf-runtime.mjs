import { createRequire } from 'node:module';
import { cp, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const source = dirname(require.resolve('pdfjs-dist/package.json'));
const { version } = JSON.parse(
  await readFile(join(source, 'package.json'), 'utf8')
);
// Versioned URLs keep the main module and its worker in sync across deployments.
const destination = join(process.cwd(), 'public', 'vendor', 'pdfjs', version);
await mkdir(destination, { recursive: true });
for (const name of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
  await cp(join(source, 'build', name), join(destination, name));
}
for (const name of ['cmaps', 'standard_fonts', 'LICENSE']) {
  await cp(join(source, name), join(destination, name), { recursive: true });
}
console.log(`Local PDF reader ready (${version}).`);
