// Export a real batch using the same archive builder as the website.
// node --import tsx experiments/amyloid-prediction/export-batch.ts <batch-directory>
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import {
  predictionArchiveEntries,
  type PredictionSnapshot,
  type PredictionRecord,
} from '../../lib/amyloid-prediction';
import {
  validatePdb,
  plannedJobs,
} from '../../public/tools/amyloid-prediction/v1/protocol.mjs';
import { writeZip } from '../../public/tools/amyloid-prediction/v1/zip.mjs';

async function main() {
  if (!process.argv[2])
    throw new Error('Provide the directory containing batch.json.');
  const root = resolve(process.argv[2]);
  const report = JSON.parse(
    await readFile(resolve(root, 'batch.json'), 'utf8')
  );
  const records: PredictionRecord[] = [];
  for (const entry of report.records) {
    const pdb = await readFile(
      resolve(root, entry.engine, entry.id + '.pdb'),
      'utf8'
    );
    const scores = JSON.parse(
      await readFile(
        resolve(root, entry.engine, entry.id + '.scores.json'),
        'utf8'
      )
    );
    validatePdb(pdb, report.config);
    records.push({ ...entry, pdb, scores });
  }
  const jobs = plannedJobs(report.config);
  if (
    !report.complete ||
    report.errors.length ||
    records.length !== jobs.length ||
    new Set(records.map((record) => record.id)).size !== jobs.length ||
    jobs.some(
      (job) =>
        !records.some(
          (record) => record.id === job.id && record.seed === job.seed
        )
    )
  )
    throw new Error(
      'The benchmark did not return exactly the requested complete batch.'
    );
  const snapshot: PredictionSnapshot = {
    state: 'complete',
    config: report.config,
    records,
    message: 'Prediction Completed',
    error: '',
    fraction: 1,
    current: '',
  };
  const exports: {
    filename: string;
    samples: number;
    bytes: number;
    sha256: string;
  }[] = [];
  for (const engine of ['all', ...report.config.engines]) {
    const selected =
      engine === 'all'
        ? snapshot
        : {
            ...snapshot,
            config: { ...snapshot.config!, engines: [engine] },
            records: records.filter((record) => record.engine === engine),
          };
    const bytes = await writeZip(
      predictionArchiveEntries(selected, report.runtime)
    );
    const filename = `2beg-${engine}-${selected.records.length}-predictions.zip`;
    await writeFile(resolve(root, filename), bytes);
    exports.push({
      filename,
      samples: selected.records.length,
      bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    });
  }
  const summary = {
    validatedAt: new Date().toISOString(),
    config: report.config,
    totalResidues: report.config.sequence.length * report.config.copies,
    runtime: report.runtime,
    browser: report.browser,
    gpu: records[0].gpu,
    wallSeconds:
      (Date.parse(report.finishedAt) - Date.parse(report.startedAt)) / 1000,
    networkWrites: report.networkWrites,
    errors: report.errors,
    engines: Object.fromEntries(
      report.config.engines.map((engine) => {
        const samples = records.filter((record) => record.engine === engine);
        const times = samples.map((record) => record.elapsedMs / 1000);
        const confidence = samples.map((record) => record.scores.meanPlddt);
        const average = (values: number[]) =>
          values.reduce((sum, value) => sum + value, 0) / values.length;
        return [
          engine,
          {
            samples: samples.length,
            seeds: samples.map((record) => record.seed),
            distinctCoordinateFiles: new Set(
              samples.map((record) =>
                createHash('sha256')
                  .update(
                    record.pdb
                      .split('\n')
                      .filter((line) => line.startsWith('ATOM  '))
                      .map((line) => line.slice(0, 54))
                      .join('\n')
                  )
                  .digest('hex')
              )
            ).size,
            setupSeconds: samples[0].setupMs / 1000,
            seconds: {
              total: times.reduce((sum, value) => sum + value, 0),
              mean: average(times),
              min: Math.min(...times),
              max: Math.max(...times),
            },
            meanPlddt: {
              average: average(confidence),
              min: Math.min(...confidence),
              max: Math.max(...confidence),
            },
          },
        ];
      })
    ),
    exports,
    interpretation:
      'Successful GPU generation and valid files do not establish biological accuracy. Seeds produce separate samples, not guaranteed distinct folds. Browser ports use quantized weights, no MSA or templates, and have not been validated for native implementation parity.',
  };
  await writeFile(
    resolve(root, 'validation.json'),
    JSON.stringify(summary, null, 2) + '\n'
  );
  console.log(JSON.stringify(summary, null, 2));
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
