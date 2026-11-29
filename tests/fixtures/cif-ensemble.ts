/** Synthetic ensemble matching the row/column scale of the 20-model 2JP1 record.
 * Distinct later-model coordinates detect accidental model merging.
 */
export function cifEnsemble(models = 20, schemeAfter = false): string {
  const columns = [
    'group_PDB',
    'id',
    'type_symbol',
    'label_atom_id',
    'label_alt_id',
    'label_comp_id',
    'label_asym_id',
    'label_entity_id',
    'label_seq_id',
    'pdbx_PDB_ins_code',
    'Cartn_x',
    'Cartn_y',
    'Cartn_z',
    'occupancy',
    'B_iso_or_equiv',
    'pdbx_formal_charge',
    'auth_seq_id',
    'auth_comp_id',
    'auth_asym_id',
    'auth_atom_id',
    'pdbx_PDB_model_num',
  ];
  const names = [
    'N',
    'CA',
    'C',
    'O',
    'CB',
    ...Array.from({ length: 11 }, (_, i) => `H${i + 1}`),
  ];
  const lines = ['data_ensemble'];
  const scheme = [
    'loop_',
    ...['seq_id', 'mon_id', 'pdb_strand_id', 'pdb_seq_num', 'pdb_ins_code'].map(
      (c) => `_pdbx_poly_seq_scheme.${c}`
    ),
  ];
  for (const chain of ['A', 'B'])
    for (let residue = 1; residue <= 60; residue++)
      scheme.push(`${residue} ALA ${chain} ${residue} .`);
  scheme.push('#');
  if (!schemeAfter) lines.push(...scheme);
  lines.push('loop_', ...columns.map((c) => `_atom_site.${c}`));
  let serial = 0;
  for (let model = 1; model <= models; model++)
    for (const chain of ['A', 'B'])
      for (let residue = 1; residue <= 60; residue++)
        for (const atom of names) {
          lines.push(
            [
              'ATOM',
              ++serial,
              atom[0],
              atom,
              '.',
              'ALA',
              chain,
              chain === 'A' ? 1 : 2,
              residue,
              '?',
              model === 1 ? residue : 1000 + residue,
              chain === 'A' ? 0 : 10,
              0,
              1,
              0,
              '?',
              residue,
              'ALA',
              chain,
              atom,
              model,
            ].join(' ')
          );
        }
  lines.push('#');
  if (schemeAfter) lines.push(...scheme);
  return lines.join('\n') + '\n';
}
