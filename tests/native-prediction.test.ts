import test from 'node:test';
import assert from 'node:assert/strict';
import {
  nativeStructureFiles,
  validateNativeHealth,
  type NativeHealth,
} from '../lib/native-prediction';

test('full model availability is independently checked for each CUDA environment', () => {
  const health: NativeHealth = {
    protocol: 1,
    engines: {
      colabfold: { ready: false, reason: 'No CUDA' },
      af3_no_templates: { ready: true },
      af3_templates: { ready: true },
      esmfold2_full: {
        ready: true,
        gpu: { name: 'Simulated GPU', backend: 'test' },
      },
    },
  };
  assert.equal(validateNativeHealth(health).engines.colabfold.ready, false);
  assert.throws(() =>
    validateNativeHealth({ ...health, protocol: 2 } as unknown as NativeHealth)
  );
  assert.throws(() =>
    validateNativeHealth({
      protocol: 1,
      engines: { colabfold: { ready: true } },
    } as NativeHealth)
  );
});

test('native results handoff preserves filenames and coordinates within analysis limits', async () => {
  const values = [
    { name: 'colabfold-model-1-seed-0.pdb', text: 'ATOM  example\n' },
    { name: 'esmfold2_full-model-6b-seed-0.pdb', text: 'ATOM  second\n' },
  ];
  const files = nativeStructureFiles(values);
  assert.equal(files.length, 2);
  assert.equal(files[0].name, values[0].name);
  assert.equal(await files[1].text(), values[1].text);
  assert.throws(() => nativeStructureFiles([]));
  assert.throws(() => nativeStructureFiles([values[0], values[0]]));
  assert.throws(() =>
    nativeStructureFiles([{ name: '../test.pdb', text: 'ATOM  test' }])
  );
  assert.throws(() =>
    nativeStructureFiles([{ name: 'test.pdb', text: '<html>failed</html>' }])
  );
  assert.throws(() =>
    nativeStructureFiles([
      { name: 'test.pdb', text: 'ATOM  ' + 'x'.repeat(10 * 1024 * 1024) },
    ])
  );
});

test('older native runners do not advertise official AF3 and malformed capabilities fail', () => {
  const old = {
    protocol: 1,
    engines: { colabfold: { ready: true }, esmfold2_full: { ready: false } },
  };
  const result = validateNativeHealth(old as NativeHealth);
  assert.equal(result.engines.af3_templates.ready, false);
  assert.match(
    result.engines.af3_no_templates.reason!,
    /Update the local runner/
  );
  assert.throws(() =>
    validateNativeHealth({
      ...old,
      engines: { ...old.engines, af3_templates: { ready: 'yes' } },
    } as unknown as NativeHealth)
  );
});
