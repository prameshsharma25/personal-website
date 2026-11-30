import { readFile } from 'node:fs/promises';
import { score, summarize } from './mapping.mjs';
const suite = JSON.parse(
  await readFile(new URL('./cases.json', import.meta.url), 'utf8')
);
for (const file of process.argv.slice(2)) {
  const record = JSON.parse(await readFile(file, 'utf8'));
  console.log('\n' + file);
  for (const run of record.runs) {
    const results = run.cases.map((c) => {
      const expected = suite.cases.find((x) => x.id === c.id);
      if (!expected) throw Error('Unknown case: ' + c.id);
      return { ...c, ...score(c.text, expected.expected, expected.text) };
    });
    console.log(
      JSON.stringify(
        {
          runtime: run.runtime,
          state: run.state,
          loads: run.loads,
          rssMiB: run.rssMiB,
          ...(results.length
            ? {
                summary: summarize(results),
                byKind: Object.fromEntries(
                  ['synthetic', 'paper'].map((kind) => {
                    const rows = results.filter(
                      (r) =>
                        suite.cases.find((c) => c.id === r.id).kind === kind
                    );
                    return [
                      kind,
                      {
                        correct: rows.filter((r) => r.exact).length,
                        total: rows.length,
                      },
                    ];
                  })
                ),
                cases: results
                  .filter((c) => c.round === 1)
                  .map((c) => ({ id: c.id, exact: c.exact, text: c.text })),
              }
            : {}),
          failure: run.failure,
        },
        null,
        2
      )
    );
  }
}
