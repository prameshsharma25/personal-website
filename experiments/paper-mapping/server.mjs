import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
export async function startServer(port = 3904) {
  await build({
    absWorkingDir: root,
    entryPoints: ['client.mjs', 'worker.mjs'],
    outdir: '.local/build',
    entryNames: '[name]',
    bundle: true,
    splitting: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    logLevel: 'warning',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const mime = {
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.wasm': 'application/wasm',
    '.html': 'text/html',
    '.pdb': 'text/plain',
    '.json': 'application/json',
  };
  const fixed = {
    '/': path.join(root, 'index.html'),
    '/fixture.pdb': path.resolve(
      root,
      '../../public/structures/rfah/2OUG-chainA.pdb'
    ),
    '/3dmol.js': path.resolve(
      root,
      '../../public/vendor/3dmol/3Dmol-3.0.0.min.js'
    ),
    '/cases.json': path.join(root, 'cases.json'),
  };
  const server = createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url, 'http://localhost').pathname;
      if (pathname === '/favicon.ico') {
        res.writeHead(204).end();
        return;
      }
      let file = fixed[pathname];
      if (!file && /^\/ort\/[\w.-]+$/.test(pathname))
        file = path.join(
          root,
          'node_modules/onnxruntime-web/dist',
          path.basename(pathname)
        );
      if (!file && /^\/[\w.-]+\.js$/.test(pathname))
        file = path.join(root, '.local/build', path.basename(pathname));
      if (!file) {
        res.writeHead(404).end();
        return;
      }
      const body = await readFile(file);
      res.writeHead(200, {
        'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cache-Control': 'no-cache',
      });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return server;
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const server = await startServer();
  console.log('Prototype: http://127.0.0.1:3904');
  process.on('SIGINT', () => server.close(() => process.exit(0)));
}
