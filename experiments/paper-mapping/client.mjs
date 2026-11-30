const events = [];
let worker;
let callback;
let expected = performance.now() + 100;
let peakDelay = 0;
setInterval(() => {
  const n = performance.now();
  peakDelay = Math.max(peakDelay, n - expected);
  expected = n + 100;
}, 100);
window.benchmark = {
  events,
  async environment() {
    let adapter = null;
    if (navigator.gpu) {
      const a = await navigator.gpu.requestAdapter().catch(() => null);
      if (a)
        adapter = {
          vendor: a.info?.vendor,
          architecture: a.info?.architecture,
          device: a.info?.device,
          description: a.info?.description,
          isFallbackAdapter: a.info?.isFallbackAdapter ?? a.isFallbackAdapter,
          features: [...a.features],
        };
    }
    return {
      userAgent: navigator.userAgent,
      logicalCores: navigator.hardwareConcurrency,
      deviceMemoryGiB: navigator.deviceMemory ?? null,
      crossOriginIsolated,
      adapter,
    };
  },
  async load(runtime, size = '0.5B') {
    callback?.reject(Error('Previous Model Unloaded'));
    callback = null;
    worker?.terminate();
    worker = new Worker('/worker.js', { type: 'module' });
    const activeWorker = worker;
    worker.onmessage = ({ data }) => {
      if (worker !== activeWorker) return;
      if (data.type === 'progress') {
        events.push(data);
        document.getElementById('status').textContent = data.text;
      } else if (data.type === 'error') {
        const pending = callback;
        callback = null;
        pending?.reject(Error(data.error));
      } else {
        const pending = callback;
        callback = null;
        pending?.resolve(data);
      }
    };
    worker.onerror = (e) => {
      if (worker !== activeWorker) return;
      const pending = callback;
      callback = null;
      pending?.reject(Error(e.message));
    };
    peakDelay = 0;
    return new Promise((resolve, reject) => {
      callback = { resolve, reject };
      worker.postMessage({ type: 'load', runtime, size });
    });
  },
  async infer(id, messages) {
    if (!worker) throw Error('Load A Model First');
    if (callback) throw Error('Another Request Is Still Running');
    peakDelay = 0;
    const result = await new Promise((resolve, reject) => {
      callback = { resolve, reject };
      worker.postMessage({ type: 'infer', id, messages });
    });
    return { ...result, mainThreadMaxDelayMs: peakDelay };
  },
  stop() {
    worker?.terminate();
    worker = null;
    const pending = callback;
    callback = null;
    pending?.reject(Error('Stopped'));
  },
};

// Optional interactive prototype. The automated runner never loads the 3D demo.
import { messages, parseMentions, resolveExplicitSite } from './mapping.mjs';
const $ = (id) => document.getElementById(id);
let ready = false,
  working = false,
  viewer = null,
  viewerLoading = null,
  coordinateMap = [];
const controls = () => {
  $('passage').disabled = working;
  $('examples').disabled = working;
  $('load').disabled = working;
  $('runtime').disabled = working;
  $('size').disabled = working;
  $('extract').disabled = working || !ready;
  $('stop').disabled = !working && !ready;
};
const status = (text) => {
  $('status').textContent = text;
};
const resetHighlights = () => {
  if (viewer) {
    viewer.setStyle({}, { cartoon: { color: '#8ed3ff' } });
    viewer.render();
  }
};
$('load')?.addEventListener('click', async () => {
  working = true;
  ready = false;
  controls();
  status('Loading Local Model…');
  try {
    const r = await window.benchmark.load($('runtime').value, $('size').value);
    ready = true;
    status(`Ready · Loaded In ${(r.loadMs / 1000).toFixed(1)} Seconds`);
  } catch (e) {
    window.benchmark.stop();
    status(e.message);
  } finally {
    working = false;
    controls();
  }
});
$('stop')?.addEventListener('click', () => {
  window.benchmark.stop();
  ready = false;
  working = false;
  controls();
  status('Stopped. Model Worker Unloaded.');
});
$('runtime')?.addEventListener('change', () => {
  window.benchmark.stop();
  ready = false;
  controls();
  status('No Model Loaded. Click Load Local Model To Continue.');
});
$('size')?.addEventListener('change', () => {
  window.benchmark.stop();
  ready = false;
  controls();
  status('No Model Loaded. Click Load Local Model To Continue.');
});
$('extract')?.addEventListener('click', async () => {
  const text = $('passage').value.trim();
  if (!text || text.length > 3000) {
    status('Use A Passage Between 1 And 3,000 Characters.');
    return;
  }
  working = true;
  controls();
  resetHighlights();
  $('mentions').replaceChildren();
  status('Reading The Passage Locally…');
  try {
    const result = await window.benchmark.infer('custom', messages(text));
    $('raw').textContent = result.text;
    $('metrics').textContent =
      `${$('runtime').selectedOptions[0].textContent} · ${$('size').value} · ${(result.wallMs / 1000).toFixed(2)} Seconds · First Text ${result.firstTextMs === null ? 'Unavailable' : `${(result.firstTextMs / 1000).toFixed(2)} Seconds`}`;
    const mentions = parseMentions(result.text, text);
    for (const m of mentions) {
      const box = document.createElement('div');
      box.className = 'mention';
      const title = document.createElement('strong');
      title.textContent = `${m.protein} · ${m.site}`;
      const evidence = document.createElement('p');
      evidence.textContent = m.evidenceSupported
        ? `Evidence: “${m.evidence}”`
        : 'Unsupported Model Output. No Highlight Applied.';
      box.append(title, evidence);
      if (m.evidenceSupported) {
        const button = document.createElement('button');
        button.textContent = 'Check Against RfaH Structure';
        button.onclick = async () => {
          try {
            await openViewer();
            resetHighlights();
            const mapped = resolveExplicitSite(m, text, 'RfaH', coordinateMap);
            if (mapped.status === 'mapped') {
              viewer.setStyle(
                {
                  chain: 'A',
                  resi: mapped.residues.map((r) => r.viewerPosition),
                },
                {
                  cartoon: { color: '#ffd166' },
                  stick: { color: '#ffd166', radius: 0.15 },
                }
              );
              viewer.render();
              $('mapping-status').textContent =
                `${mapped.residues.length} Observed Residues Highlighted. ${mapped.missing.length} Positions Have No Coordinates. This Locates The Site; It Does Not Verify The Paper’s Functional Claim.`;
            } else
              $('mapping-status').textContent =
                `Unresolved: ${mapped.reason || 'No observed coordinates.'}`;
          } catch (e) {
            $('mapping-status').textContent = e.message;
          }
        };
        box.append(button);
      }
      $('mentions').append(box);
    }
    status(
      mentions.length
        ? 'Extraction Finished. Review Evidence Before Highlighting.'
        : 'No Supported Site Mentions Returned.'
    );
  } catch (e) {
    status(`Output Could Not Be Used: ${e.message}`);
  } finally {
    working = false;
    controls();
  }
});
function clearExtraction() {
  resetHighlights();
  $('mentions').replaceChildren();
  $('raw').textContent = '';
  $('metrics').textContent = '';
  $('mapping-status').textContent = '';
}
$('passage').addEventListener('input', clearExtraction);
async function openViewer() {
  if (viewer) return;
  if (viewerLoading) return viewerLoading;
  viewerLoading = createViewer().finally(() => {
    viewerLoading = null;
  });
  return viewerLoading;
}
async function createViewer() {
  const script = document.createElement('script');
  script.src = '/3dmol.js';
  await new Promise((resolve, reject) => {
    script.onload = resolve;
    script.onerror = () => reject(Error('Could not load structure viewer'));
    document.head.append(script);
  });
  const response = await fetch('/fixture.pdb');
  if (!response.ok) throw Error('Coordinates unavailable');
  const pdb = await response.text();
  const letters = {
    ALA: 'A',
    ARG: 'R',
    ASN: 'N',
    ASP: 'D',
    CYS: 'C',
    GLN: 'Q',
    GLU: 'E',
    GLY: 'G',
    HIS: 'H',
    ILE: 'I',
    LEU: 'L',
    LYS: 'K',
    MET: 'M',
    PHE: 'F',
    PRO: 'P',
    SER: 'S',
    THR: 'T',
    TRP: 'W',
    TYR: 'Y',
    VAL: 'V',
  };
  coordinateMap = pdb
    .split(/\r?\n/)
    .filter(
      (l) =>
        l.startsWith('ATOM') && l.slice(12, 16).trim() === 'CA' && l[21] === 'A'
    )
    .map((l) => ({
      referencePosition: Number(l.slice(22, 26)),
      viewerChain: 'A',
      viewerPosition: Number(l.slice(22, 26)),
      letter: letters[l.slice(17, 20)] || 'X',
    }));
  $('viewer').hidden = false;
  viewer = window.$3Dmol.createViewer($('viewer'), {
    backgroundColor: '#05111c',
  });
  viewer.addModel(pdb, 'pdb');
  viewer.setStyle({}, { cartoon: { color: '#8ed3ff' } });
  viewer.zoomTo();
  viewer.render();
  $('open-viewer').disabled = true;
  new ResizeObserver(() => {
    viewer.resize();
    viewer.render();
  }).observe($('viewer'));
}
$('open-viewer')?.addEventListener('click', () =>
  openViewer().catch((e) => {
    $('mapping-status').textContent = e.message;
  })
);
fetch('/cases.json')
  .then((r) => r.json())
  .then((suite) => {
    suite.cases.forEach((c) => {
      const option = document.createElement('option');
      option.value = c.id;
      option.textContent = c.id.replaceAll('-', ' ');
      $('examples').append(option);
    });
    $('examples').onchange = () => {
      const c = suite.cases.find((c) => c.id === $('examples').value);
      if (c) {
        clearExtraction();
        $('passage').value = c.text;
        $('source').textContent = c.source
          ? `Source: ${c.source}`
          : 'Authored Benchmark Control';
      }
    };
  });
