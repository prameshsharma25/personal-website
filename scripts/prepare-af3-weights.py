#!/usr/bin/env python3
"""Convert an authorized local AF3 checkpoint into a private browser bundle.

No weights are downloaded or published. Run this outside the website's public
folder, using a Python environment with numpy, zstandard, ml_dtypes and jax.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

REVISION = 'f98fc0083d0fe9dc475180a176509d5e16b811f7'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--localfold', type=Path, required=True)
    parser.add_argument('--alphafold3', type=Path, required=True,
                        help='AF3 source checkout supplying the frozen noise embedding')
    parser.add_argument('--weights', type=Path, required=True,
                        help='Your authorized af3.bin.zst file')
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    root, reference, weights, output = (p.expanduser().resolve() for p in
        (args.localfold, args.alphafold3, args.weights, args.output))
    git = os.environ.get('GIT_EXECUTABLE', 'git')
    head = subprocess.check_output([git, '-C', str(root), 'rev-parse', 'HEAD'], text=True).strip()
    dirty = subprocess.check_output([git, '-C', str(root), 'status', '--porcelain', '--untracked-files=no'], text=True).strip()
    if head != REVISION or dirty:
        parser.error('Use the clean pinned LocalFold revision: ' + REVISION)
    if not weights.is_file() or not reference.is_dir():
        parser.error('Provide an existing local checkpoint and AF3 source checkout.')
    if output.exists():
        parser.error('Output already exists. Choose a new private directory.')
    public = Path(__file__).resolve().parent.parent / 'public'
    if output == public or public in output.parents:
        parser.error('AF3 weights must not be written into the website public directory.')
    digest = hashlib.sha256()
    with weights.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(block)
    env = dict(os.environ, LOCALFOLD_AF3_REFERENCE=str(reference))
    with tempfile.TemporaryDirectory(prefix='private-af3-export-') as temporary:
        full = Path(temporary) / 'float32'
        subprocess.run([sys.executable, str(root / 'tools/export_af3_model.py'),
                        '--model', 'alphafold3', '--blob', str(weights),
                        '--include', 'diffuser', '--out', str(full)], env=env, check=True)
        subprocess.run([sys.executable, str(root / 'tools/quantize_af3.py'),
                        '--source', str(full), '--out', str(output)], env=env, check=True)
    manifest_file = output / 'manifest.json'
    manifest = json.loads(manifest_file.read_text())
    manifest['conversion'] = {'localfoldRevision': REVISION,
                              'sourceCheckpointSha256': digest.hexdigest(),
                              'model': 'alphafold3', 'encoding': 'int5 group 32'}
    manifest_file.write_text(json.dumps(manifest, indent=2) + '\n')
    print('Private AF3 bundle ready:', output)
    print('In the website, select manifest.json and all .bin files together. Do not publish this directory.')


if __name__ == '__main__':
    main()
