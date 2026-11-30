"""Native AF3 contracts with simulated upstream files, never fabricated GPU validation."""
import copy
import hashlib
import io
import json
import os
import subprocess
import sys
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch
import zipfile

import af3
import protocol
import server
from test_prediction import coordinates


def config(**changes):
    return protocol.validate_request(dict(dict(engine="af3_no_templates", sequence="ACD", copies=2,
                                              seed_count=2, seed=4, diffusion_samples=2), **changes))


def prepared(cfg):
    value = af3.fold_input(cfg)
    chain = value["sequences"][0]["protein"]
    chain.update(unpairedMsa=">query\nACD\n>UniRef90_original\nAcCD\n",
                 pairedMsa=">query\nACD\n>sp|native|entry OS=Species OX=9606\nACD\n", templates=[])
    return value


class Af3Tests(unittest.TestCase):
    def test_native_search_fields_and_template_modes(self):
        for engine in protocol.AF3_ENGINES:
            cfg = config(engine=engine)
            chain = af3.fold_input(cfg)["sequences"][0]["protein"]
            self.assertEqual(chain["id"], ["A", "B"])
            self.assertNotIn("unpairedMsa", chain)
            self.assertNotIn("pairedMsa", chain)
            if engine == "af3_templates":
                self.assertNotIn("templates", chain)
            else:
                self.assertEqual(chain["templates"], [])
            self.assertEqual(len(protocol.planned(cfg)), 4)
        self.assertEqual(config()["recycles"], 10)
        self.assertFalse(config()["allow_search"])

    def test_never_reuses_colabfold_inputs_or_contradictory_template_modes(self):
        for change in (dict(msa="search", allow_search=True), dict(msa="upload"),
                       dict(msa="single"), dict(a3m=">q\nACD\n"), dict(templates="search"),
                       dict(template_files=[{"text": coordinates()}]), dict(diffusion_samples=0),
                       dict(diffusion_samples=6), dict(diffusion_samples=True), dict(recycles=21)):
            with self.subTest(change=change), self.assertRaises(ValueError):
                config(**change)
        request = dict(engine="colabfold", sequence="ACD", copies=2, seed_count=5, seed=0)
        with self.assertRaisesRegex(ValueError, "Allow sending"):
            protocol.validate_request(request)
        cf = protocol.validate_request(dict(request, allow_search=True))
        self.assertEqual(cf["msa"], "search")
        self.assertEqual(len(protocol.planned(cf)), 25)
        self.assertEqual(len(protocol.planned(config(seed_count=5, diffusion_samples=5))), 25)

    def test_cli_separates_official_preparation_from_inference(self):
        paths = dict(source=Path('/source'), model=Path('/weights'), db=Path('/db'))
        for search in (True, False):
            with self.subTest(search=search), patch.object(af3.subprocess, 'Popen') as launch:
                launch.return_value.poll.return_value = 0
                launch.return_value.returncode = 0
                af3.run_process(Path('/job'), paths, config(), Path('/input.json'), Path('/out'),
                                data_pipeline=search, lock_fd=17)
                args = launch.call_args.args[0]
                options = launch.call_args.kwargs
                self.assertEqual(args[:2], [sys.executable, '/source/run_alphafold.py'])
                self.assertIn('--run_data_pipeline=' + str(search).lower(), args)
                self.assertIn('--run_inference=' + str(not search).lower(), args)
                self.assertIn('--db_dir=/db', args)
                self.assertIn('--num_recycles=10', args)
                self.assertIn('--num_diffusion_samples=2', args)
                self.assertNotIn('mmseqs', ' '.join(args))
                self.assertIs(options['shell'], False)
                self.assertEqual(options['pass_fds'], (17,))
                self.assertEqual(options['env']['JAX_PLATFORMS'], 'cpu' if search else 'cuda')

    def test_launcher_rejects_invalid_options_before_spawning(self):
        paths = dict(source=Path('/source'), model=Path('/weights'), db=Path('/db'))
        invalid = [('diffusion_samples', value) for value in (0, 6, True, '2; touch injected')]
        invalid += [('recycles', value) for value in (0, 21, False, '10 --help')]
        with patch.object(af3.subprocess, 'Popen') as launch:
            for key, value in invalid:
                with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                    af3.run_process(Path('/job'), paths, dict(config(), **{key: value}),
                                    Path('/input.json'), Path('/out'), data_pipeline=True)
            for stage in ('true', 1, None):
                with self.subTest(stage=stage), self.assertRaises(ValueError):
                    af3.run_process(Path('/job'), paths, config(), Path('/input.json'),
                                    Path('/out'), data_pipeline=stage)
            launch.assert_not_called()

    def test_real_launch_keeps_shell_characters_literal_and_inherits_lock(self):
        # Exercise the OS process boundary with a harmless fake upstream script.
        # These names would run commands if a shell interpolated the arguments.
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / 'source with spaces; touch source_marker; #'
            source.mkdir()
            paths = dict(source=source, model=root / 'weights$(touch model_marker)',
                         db=root / 'db`touch db_marker`')
            (source / 'run_alphafold.py').write_text(
                'import json, os, pathlib, sys\n'
                'data = {"args": sys.argv[1:], "platform": os.environ["JAX_PLATFORMS"], '
                '"lockBytes": os.fstat(int(os.environ["AF3_TEST_LOCK_FD"])).st_size}\n'
                'pathlib.Path("observed.json").write_text(json.dumps(data))\n')
            input_path = root / 'input; touch input_marker; #.json'
            output_path = root / 'out$(touch output_marker) --help'
            with (root / 'lock').open('w+') as lock:
                lock.write('lock'); lock.flush()
                with patch.dict(os.environ, {'AF3_TEST_LOCK_FD': str(lock.fileno())}):
                    for search in (True, False):
                        af3.run_process(root, paths, config(), input_path, output_path,
                                        data_pipeline=search, lock_fd=lock.fileno())
                        seen = json.loads((source / 'observed.json').read_text())
                        self.assertEqual(seen['args'], [
                            '--json_path=' + str(input_path), '--output_dir=' + str(output_path),
                            '--model_dir=' + str(paths['model']), '--db_dir=' + str(paths['db']),
                            '--run_data_pipeline=' + str(search).lower(),
                            '--run_inference=' + str(not search).lower(),
                            '--num_diffusion_samples=2', '--num_recycles=10'])
                        self.assertEqual(seen['platform'], 'cpu' if search else 'cuda')
                        self.assertEqual(seen['lockBytes'], 4)
            self.assertEqual(list(root.rglob('*_marker')), [])

    def test_launcher_reports_failure_and_cleans_up_on_interruption(self):
        paths = dict(source=Path('/source'), model=Path('/weights'), db=Path('/db'))
        with patch.object(af3.subprocess, 'Popen') as launch:
            child = launch.return_value
            child.poll.return_value = 7
            child.returncode = 7
            child.args = [sys.executable, '/source/run_alphafold.py']
            with self.assertRaises(subprocess.CalledProcessError) as failure:
                af3.run_process(Path('/job'), paths, config(), Path('/in'), Path('/out'),
                                data_pipeline=True)
            self.assertEqual(failure.exception.returncode, 7)
            self.assertEqual(failure.exception.cmd, child.args)
            self.assertEqual(launch.call_args.kwargs['pass_fds'], ())
        with patch.object(af3.subprocess, 'Popen') as launch:
            child = launch.return_value
            child.poll.return_value = None
            child.wait.side_effect = [subprocess.TimeoutExpired('AF3', 5), 0]
            poll = Mock(side_effect=[RuntimeError('interrupted'), None])
            with self.assertRaisesRegex(RuntimeError, 'interrupted'):
                af3.run_process(Path('/job'), paths, config(), Path('/in'), Path('/out'),
                                data_pipeline=False, poll=poll)
            child.terminate.assert_called_once()
            child.kill.assert_called_once()
            self.assertEqual(child.wait.call_count, 2)

    def test_prepared_inputs_reject_missing_chain_msa_and_unexpected_templates(self):
        cfg = config()
        good = prepared(cfg)
        for change in ({"sequence": "ADC"}, {"id": ["A"]}, {"pairedMsa": ""},
                       {"unpairedMsa": None}, {"templates": None}, {"templates": [{}]}):
            bad = copy.deepcopy(good)
            bad["sequences"][0]["protein"].update(change)
            with self.subTest(change=change), self.assertRaises(ValueError):
                af3.checked_prepared(bad, cfg)
        self.assertEqual(af3.checked_prepared(good, cfg), good)

    def test_preparation_is_checkpointed_and_preserves_pairing_headers(self):
        cfg = config()
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            calls = []
            def simulate(directory, paths, config, input_path, output, **options):
                calls.append(options)
                (output / 'amyloid').mkdir()
                protocol.atomic_json(output / 'amyloid/amyloid_data.json', prepared(cfg))
            with patch.object(af3, 'run_process', side_effect=simulate):
                first = af3.prepare(root, cfg, dict(source=root, model=root, db=root), None)
                second = af3.prepare(root, cfg, dict(source=root, model=root, db=root), None)
                self.assertEqual(first, second)
                self.assertEqual(len(calls), 1)
                self.assertIn('OX=9606', second['sequences'][0]['protein']['pairedMsa'])
                (root / 'af3-data.json').write_text('{}')
                with self.assertRaisesRegex(ValueError, 'damaged'):
                    af3.prepare(root, cfg, {}, None)
                self.assertEqual(len(calls), 1)

    def test_partial_outputs_resume_native_artifacts_and_export(self):
        cfg = config()
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            paths = dict(source=root, db=root / 'db', model=root / 'weights')
            paths['db'].mkdir(); paths['model'].mkdir()
            for name in af3.DATABASE_FILES:
                (paths['db'] / name).write_text('test database')
            (paths['model'] / 'af3.bin').write_text('test weights')
            run_dir = root / ('a' * 32); run_dir.mkdir()
            protocol.atomic_json(run_dir / 'provenance.json', protocol.provenance(cfg))
            protocol.atomic_json(run_dir / 'config.json', cfg)
            calls = []
            def simulate(directory, _paths, _config, input_path, output_path, *, data_pipeline, lock_fd=None, poll=None):
                search = data_pipeline
                calls.append(search)
                output = output_path / 'amyloid'
                output.mkdir()
                if search:
                    protocol.atomic_json(output / 'amyloid_data.json', prepared(cfg)); return
                data = json.loads(input_path.read_text())
                self.assertEqual(data['sequences'], prepared(cfg)['sequences'])
                seed = data['modelSeeds'][0]
                for sample in range(cfg['diffusion_samples']):
                    folder = output / f'seed-{seed}_sample-{sample}'; folder.mkdir()
                    stem = f'amyloid_seed-{seed}_sample-{sample}'
                    (folder / f'{stem}_model.cif').write_text('data_simulated')
                    if poll: poll()  # A coordinate file alone is not complete.
                    self.assertFalse((run_dir / 'records' / f'{cfg["engine"]}-model-{sample}-seed-{seed}.json').exists())
                    protocol.atomic_json(folder / f'{stem}_confidences.json', {'atom_plddts': [80] * 24})
                    protocol.atomic_json(folder / f'{stem}_summary_confidences.json', {'iptm': 0.8, 'ranking_score': 0.9})
                (output / 'amyloid_ranking_scores.csv').write_text('seed,sample,ranking_score\n4,0,0.9\n')
                (output / 'TERMS_OF_USE.md').write_text('simulated terms')
                if poll: poll()
            with patch.object(af3, 'installation', return_value=paths), \
                 patch.object(af3, 'run_process', side_effect=simulate), \
                 patch.object(af3, 'convert_structure', return_value=(coordinates(), [80] * 6)):
                af3.run(run_dir, cfg, {'name': 'SIMULATED'})
                records = protocol.read_records(run_dir, cfg)
                self.assertEqual(len(records), 4)
                self.assertEqual(calls, [True, False, False])
                af3.run(run_dir, cfg, {'name': 'SIMULATED'})
                self.assertEqual(calls, [True, False, False])
            protocol.atomic_json(run_dir / 'state.json', {'status': 'completed', 'createdAt': 0, 'elapsedSeconds': 0})
            protocol.atomic_json(run_dir / 'finished.json', {'completedAt': 1})
            runner = server.Runner(root, {})
            with zipfile.ZipFile(io.BytesIO(runner.export(run_dir.name))) as archive:
                names = archive.namelist()
                self.assertIn('af3-data.json', names)
                self.assertEqual(sum(n.startswith('structures/') and n.endswith('.cif') for n in names), 4)
                self.assertTrue(any(n.endswith('ranking_scores.csv') for n in names))
                self.assertTrue(any(n.endswith('TERMS_OF_USE.md') for n in names))
                self.assertIn('OX=9606', archive.read('af3-data.json').decode())
            key = records[0]['id']
            (run_dir / 'structures' / f'{key}.cif').write_text('corrupted')
            with self.assertRaisesRegex(ValueError, 'mmCIF'):
                protocol.read_records(run_dir, cfg)

    def test_bridge_passes_native_environment_only_to_af3(self):
        with tempfile.TemporaryDirectory() as temp:
            runner = server.Runner(Path(temp), {key: '/test/bin/python' for key in protocol.ENGINES}, {'db': Path('/db')})
            with patch.dict('os.environ', {}, clear=True):
                self.assertEqual(runner.environment('af3_templates')['AMYLOID_AF3_DB_DIR'], '/db')
                self.assertNotIn('AMYLOID_AF3_DB_DIR', runner.environment('colabfold'))


if __name__ == '__main__':
    unittest.main()
