onmessage = async ({data: inputs}) => {
  try {
    const base='/engine/';
    const read=async name=>{const r=await fetch(base+name);if(!r.ok)throw new Error(name+': '+r.status);return r;};
    const engine=await (await read('engine.json')).json();
    const {loadPyodide}=await import('https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs');
    postMessage({kind:'log',message:'Loading the existing analysis runtime'});
    const python=await loadPyodide({indexURL:'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/',stdout(){},stderr(){}});
    await python.loadPackage(['numpy','biopython','freesasa'],{checkIntegrity:true});
    python.unpackArchive(new Uint8Array(await (await read('package.zip')).arrayBuffer()),'zip',{extractDir:'/research'});
    python.globals.set('_engine_json',JSON.stringify(engine));
    python.globals.set('_settings_json','{}');
    python.globals.set('_batch_enabled',false);
    python.registerJsModule('device_progress',{report(){}});
    await python.runPythonAsync("import sys\nsys.path.insert(0, '/research')");
    await python.runPythonAsync(await (await read('analysis.py')).text());
    await python.runPythonAsync('validate_versions()');
    python.FS.mkdirTree('/device/inputs');
    postMessage({kind:'metadata',engine});
    for(const input of inputs){
      python.FS.writeFile(`/device/inputs/${input.id}.pdb`,input.pdb);
      python.globals.set('_entry_json',JSON.stringify({id:input.id,stored_name:input.id+'.pdb',filename:input.id+'.pdb'}));
      postMessage({kind:'log',message:'Scoring '+input.id});
      const start=performance.now();
      const result=JSON.parse(await python.runPythonAsync('analyze_entry(_entry_json)'));
      const record={id:input.id,elapsedMs:performance.now()-start,result};
      if(result.state==='complete')record.gates=JSON.parse(python.FS.readFile('/device/artifacts/'+result.files.report,{encoding:'utf8'}));
      postMessage({kind:'result',record});
      await python.runPythonAsync('release_descriptor(_entry_json)');
    }
    postMessage({kind:'done'});
  } catch(e){postMessage({kind:'error',message:e.stack||String(e)});}
};
