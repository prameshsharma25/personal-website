"""Validate exported predictions against their input, without treating export as biological success."""
import collections
import hashlib
import json
import math
import os
from pathlib import Path
import zipfile

base = Path(os.environ.get('BENCHMARK_OUTPUT', '.local/amyloid-prediction')) / 'results'
aa3 = dict(zip('ALA ARG ASN ASP CYS GLN GLU GLY HIS ILE LEU LYS MET PHE PRO SER THR TRP TYR VAL'.split(), 'ARNDCQEGHILKMFPSTWYV'))
records = []
positions = {}
for engine in ('monomer', 'multimer', 'boltz2'):
    report = json.loads((base / engine / 'report.json').read_text())
    assert not report.get('error'), report.get('error')
    for trial in report['measurements']:
        assert trial['success'], trial
        path = base / engine / (trial['id'] + '.pdb')
        chains = collections.defaultdict(dict)
        atoms = []
        ca = {}
        backbone = collections.defaultdict(set)
        for line in path.read_text().splitlines():
            if not line.startswith('ATOM  '):
                continue
            chain, residue = line[21], int(line[22:26])
            atom = line[12:16].strip()
            chains[chain][residue] = aa3[line[17:20]]
            xyz = tuple(float(line[p:p+8]) for p in (30, 38, 46))
            assert all(math.isfinite(v) for v in xyz)
            backbone[(chain, residue)].add(atom)
            if atom == 'CA':
                assert (chain, residue) not in ca
                ca[(chain, residue)] = xyz
            atoms.append(xyz)
        assert len(chains) == trial['copies']
        assert all(''.join(chain[r] for r in sorted(chain)) == trial['seq'] for chain in chains.values())
        assert len(ca) == len(trial['seq']) * trial['copies']
        assert all({'N', 'CA', 'C', 'O'}.issubset(names) for names in backbone.values())
        assert len(set(atoms)) > 1
        with zipfile.ZipFile(path.with_suffix('.zip')) as archive:
            assert archive.testzip() is None
            pdb_name = next(n for n in archive.namelist() if n.endswith('.pdb'))
            assert archive.read(pdb_name) == path.read_bytes()
            summary_name = next(n for n in archive.namelist() if 'summary_confidences' in n)
            summary = json.loads(archive.read(summary_name))
            confidence = {k: v for k, v in summary.items() if not isinstance(v, (list, dict))}
            assert all(math.isfinite(v) for v in confidence.values() if isinstance(v, (int, float)))
            assert 0 <= confidence['mean_plddt'] <= 100
        distances = [math.dist(point, ca[(chain, res + 1)]) for (chain, res), point in ca.items() if (chain, res + 1) in ca]
        records.append({
            'engine': engine, 'trial': trial['id'], 'input_sequence': trial['seq'],
            'chains': {key: len(value) for key, value in chains.items()},
            'atoms': len(atoms), 'ca_atoms': len(ca), 'finite_coordinates': True,
            'sequence_matches_input': True, 'complete_backbone_atoms': True,
            'archive_pdb_matches_download': True,
            'ca_neighbor_distance_range_A': [min(distances), max(distances)],
            'confidence': confidence, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
        })
        positions[(engine, trial['id'])] = list(ca.values())
seed_checks = []
for engine in ('multimer', 'boltz2'):
    a, b = (positions[(engine, f'ab42-trimer-seed{seed}')] for seed in (0, 1))
    difference = sum((math.dist(a[i], a[j]) - math.dist(b[i], b[j]))**2 for i in range(len(a)) for j in range(i))
    rms = math.sqrt(difference / (len(a) * (len(a)-1) / 2))
    assert rms > 0.01, 'Seed change did not produce distinct geometry'
    seed_checks.append({'engine': engine, 'same_label_pair_distance_rms_difference_A': rms,
                        'note': 'Shows distinct coordinates beyond rigid rotation; not a validated diversity metric.'})
pipeline = json.loads((base / 'pipeline-compatibility.json').read_text())
assert pipeline['complete'] and not pipeline.get('error')
assert pipeline['networkWrites'] == []
assert len(pipeline['results']) == 6
assert all(r['result']['state'] == 'complete' for r in pipeline['results'])
assert {r['result']['source_sha256'] for r in pipeline['results']} == {r['sha256'] for r in records if r['engine'] != 'monomer'}
result = {'passed': True, 'exports': records, 'seed_checks': seed_checks,
          'pipeline_all_six_completed': True, 'pipeline_no_network_writes': True,
          'warning': 'File validity and completed calculations do not establish a correct amyloid structure.'}
(base / 'validation.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps({'passed': True, 'exports': len(records), 'pipeline_inputs': 6, 'seed_checks': seed_checks}, indent=2))
