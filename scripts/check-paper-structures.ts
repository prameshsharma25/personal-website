/** Optional live integration check. Public providers only; no account keys needed.
 * Run: node --import tsx scripts/check-paper-structures.ts [paper link, DOI, PMID, or PMCID ...]
 * Timeouts and partial results fail this check instead of reporting a false zero.
 */
import { createPaperService } from '../lib/paper-structures-server';
const examples = [
  { name: 'RfaH', id: '22817892', expected: ['2LCL'] },
  {
    name: 'Porter Lab 2023',
    id: '10.1038/s41467-023-38519-0',
    expected: ['1H0M', '4HF1', '4KFC', '5SXO'],
  },
  {
    name: 'CAAT 2025',
    id: '10.1038/s41467-025-60759-5',
    expected: [
      '1GJS',
      '1J9O',
      '1QB3',
      '1REP',
      '2FS1',
      '2JP1',
      '2MH8',
      '2MVX',
      '2P3V',
      '2Z9O',
      '4TSY',
      '5F3K',
      '5F5R',
      '6RHY',
      '8E6Y',
    ],
  },
  {
    name: 'ACE2',
    id: '10.1126/science.abb2762',
    expected: ['6M17', '6M18', '6M1D'],
  },
  { name: 'Oceanography Negative Control', id: '37666864', expected: [] },
];
async function main() {
  const service = createPaperService();
  const inputs =
    process.argv.length > 2
      ? process.argv
          .slice(2)
          .map((id) => ({ name: id, id, expected: null as string[] | null }))
      : examples;
  for (const input of inputs) {
    const start = Date.now();
    try {
      const data = await service.paper(input.id);
      const ids = data.structures.map((s) => s.id);
      const matches =
        input.expected === null ||
        (input.expected.length
          ? input.expected.every((id) => ids.includes(id))
          : ids.length === 0);
      const complete =
        !data.warnings.length &&
        !data.unresolved.length &&
        data.checks.primary === 'complete' &&
        data.checks.mentions !== 'unavailable';
      console.log(
        JSON.stringify({
          name: input.name,
          identifier: input.id,
          passed: matches && complete,
          milliseconds: Date.now() - start,
          title: data.paper.title,
          primary: data.structures
            .filter((s) => s.relations.some((r) => r.kind === 'primary'))
            .map((s) => s.id),
          mentioned: data.structures
            .filter((s) => s.relations.some((r) => r.kind === 'mentioned'))
            .map((s) => s.id),
          checks: data.checks,
          warnings: data.warnings,
          unresolved: data.unresolved,
        })
      );
      if (!matches || !complete) process.exitCode = 1;
    } catch (error) {
      console.error(
        JSON.stringify({
          name: input.name,
          identifier: input.id,
          passed: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        })
      );
      process.exitCode = 1;
    }
  }
}
void main();
