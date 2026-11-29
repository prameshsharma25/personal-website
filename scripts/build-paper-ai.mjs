// Install the pinned experiment dependencies before rebuilding this optional worker.
import { build } from '../experiments/paper-mapping/node_modules/esbuild/lib/main.js';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const destination = `${root}public/vendor/paper-ai`;
await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
await build({
  absWorkingDir: root,
  entryPoints: ['workers/paper-ai.mjs'],
  nodePaths: [`${root}experiments/paper-mapping/node_modules`],
  outdir: destination,
  entryNames: '[name]',
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  // Keep vendor code readable for review and secret scanners. Dense minified
  // lines mix model names and unrelated identifiers that resemble API keys.
  minify: false,
  legalComments: 'linked',
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [
    {
      name: 'text-only-model-registry',
      setup(builder) {
        builder.onLoad(
          { filter: /transformers\.web\.js$/ },
          async ({ path }) => {
            const source = await readFile(path, 'utf8');
            // This worker only loads Qwen causal text models. Omit the unused
            // image-to-text registry. Its public model class names trigger GitHub's
            // API-key detector; no secret or protection exemption is involved.
            const registry =
              /var MODEL_FOR_IMAGE_TEXT_TO_TEXT_MAPPING_NAMES = \/\* @__PURE__ \*\/ new Map\(\[[\s\S]*?\n\]\);/;
            if (!registry.test(source))
              throw Error('Unexpected pinned model registry format');
            return {
              contents: source.replace(
                registry,
                'var MODEL_FOR_IMAGE_TEXT_TO_TEXT_MAPPING_NAMES = new Map();'
              ),
              loader: 'js',
            };
          }
        );
      },
    },
  ],
});
const licenses = [];
for (const [name, file] of [
  ['@mlc-ai/web-llm', 'LICENSE'],
  ['@huggingface/transformers', 'LICENSE'],
  ['@huggingface/transformers-structured-output', 'LICENSE'],
  ['@huggingface/jinja', 'LICENSE'],
  ['@huggingface/tokenizers', 'LICENSE'],
  ['loglevel', 'LICENSE-MIT'],
]) {
  licenses.push(
    `${name}\n${await readFile(`${root}experiments/paper-mapping/node_modules/${name}/${file}`, 'utf8')}`
  );
}
licenses.push(
  `onnxruntime-web (MIT)\n${await readFile(`${root}scripts/onnxruntime.LICENSE.txt`, 'utf8')}`
);
for (const name of [
  '@mlc-ai/web-runtime',
  '@mlc-ai/web-tokenizers',
  '@mlc-ai/web-xgrammar',
  'onnxruntime-common',
]) {
  const info = JSON.parse(
    await readFile(
      `${root}experiments/paper-mapping/node_modules/${name}/package.json`,
      'utf8'
    )
  );
  licenses.push(
    `${name} ${info.version}\nLicense: ${info.license}\nSource: ${JSON.stringify(info.repository)}\nThe applicable Apache 2.0 or MIT license text is included above.`
  );
}
await writeFile(
  `${destination}/LICENSES.txt`,
  licenses.join('\n\n').replace(/\r\n/g, '\n')
);
