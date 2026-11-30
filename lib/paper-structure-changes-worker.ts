import { compareProteins } from './protein-comparison';
import { compareResidueEnvironments } from './paper-structure-changes';
import type { ProteinInput } from './protein-annotations';
self.onmessage = (
  event: MessageEvent<{
    primary: ProteinInput;
    comparison: ProteinInput;
    primaryChain: string;
    comparisonChain: string;
    centerKey: string;
    cutoff: number;
  }>
) => {
  try {
    const d = event.data;
    const fit = compareProteins(
      d.primary,
      d.primaryChain,
      d.comparison,
      d.comparisonChain
    );
    const environment = compareResidueEnvironments(
      d.primary,
      d.comparison,
      fit,
      d.centerKey,
      d.cutoff
    );
    self.postMessage({ fit, environment });
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error
          ? error.message
          : 'The comparison could not be calculated.',
    });
  }
};
