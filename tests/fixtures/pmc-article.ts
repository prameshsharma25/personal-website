// Synthetic JATS fixture with the identifier and caption formats of PMC12776252.
export const PMC_ID = 'PMC12776252';
export const PMC_DOI = '10.64898/2025.12.30.697132';
export const PMC_URL = `https://pmc.ncbi.nlm.nih.gov/articles/${PMC_ID}/`;
export const PMC_STRUCTURES = ['1J9O', '2JP1', '3WO2', '6SOW', '8FWJ', '8URV'];
export function pmcXml() {
  return `<?xml version="1.0"?>
<!DOCTYPE pmc-articleset PUBLIC "-//NLM//DTD ARTICLE SET 2.0//EN" "https://dtd.nlm.nih.gov/ncbi/pmc/articleset/nlm-articleset-2.0.dtd">
<pmc-articleset><article xmlns:xlink="http://www.w3.org/1999/xlink">
<front><article-meta><article-id pub-id-type="pmcid">${PMC_ID}</article-id><article-id pub-id-type="doi">${PMC_DOI}</article-id>
<permissions><license xlink:href="https://creativecommons.org/publicdomain/zero/1.0/"><license-p>CC0</license-p></license></permissions>
<abstract><p>A synthetic abstract for testing archive recovery.</p></abstract></article-meta></front>
<body><sec id="results"><title>Results</title><p id="states">PDB ID: 1J9O and 2JP1 are discussed here.</p>
<fig id="fig1"><label>Figure 1</label><caption><p>Pro-form PDB ID: 8URV; Mature: 3WO2. Native PDB structure: 6SOW.</p></caption><graphic xlink:href="figure1.webp"/></fig>
<p id="data">A separate entry is <ext-link xlink:href="https://www.rcsb.org/structure/8FWJ">8FWJ</ext-link>.</p>
</sec></body><back><ref-list><ref><p>PDB 1ABC belongs only to a bibliography.</p></ref></ref-list></back>
</article></pmc-articleset>`;
}
