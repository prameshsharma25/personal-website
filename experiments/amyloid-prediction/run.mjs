import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
const require = createRequire(resolve(process.cwd(), 'package.json'));
const { chromium } = require('@playwright/test');
const base = resolve(process.env.BENCHMARK_OUTPUT || '.local/amyloid-prediction');
const root = resolve(process.env.LOCALFOLD_ROOT || resolve(base, 'localfold'));
const engine = process.argv[2] || 'multimer';
if(!['monomer','multimer','boltz2','nogpu'].includes(engine)) throw new Error('Use monomer, multimer, boltz2 or nogpu');
const upstreamCommit=execFileSync(process.env.GIT_EXECUTABLE || 'git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
if(upstreamCommit!=='f98fc0083d0fe9dc475180a176509d5e16b811f7') throw new Error('Use the documented pinned LocalFold commit');
const out = resolve(base, 'results', engine);
await mkdir(out, {recursive:true});
const server = createServer(async(req,res)=>{
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname.replace(/\/$/, '/index.html'));
  if (!path.startsWith(root+sep) || path.includes('/.git/')) {res.writeHead(404);res.end();return;}
  try {res.setHeader('Content-Type', {'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.wasm':'application/wasm'}[extname(path)] || 'application/octet-stream');res.end(await readFile(path));}
  catch {res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(8719,'127.0.0.1',r));
const context = await chromium.launchPersistentContext(resolve(base,'chrome-profile'),{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,acceptDownloads:true,viewport:{width:1440,height:1100}});
const logs=[]; const measurements=[];
const report={engine,startedAt:new Date().toISOString(),upstreamCommit,hardware:{cpu:os.cpus()[0].model,ramGiB:os.totalmem()/1024**3},settings:{msa:'none',templates:false,af2Model:1,recycles:3},measurements,blockedWrites:[]};
const checkpoint=()=>writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));
try {
  const page=await context.newPage();
  await context.route('**/*',r=>{
    if(!['GET','HEAD'].includes(r.request().method())){report.blockedWrites.push(r.request().url());return r.abort();}
    return r.continue();
  });
  page.on('console',m=>{if(['error','warning'].includes(m.type())) logs.push({type:m.type(),text:m.text()});});
  page.on('pageerror',e=>{logs.push({type:'pageerror',text:e.stack});console.log('PAGEERROR',e.message);});
  await context.route(/https:\/\/(?:api\.)?colabfold\.com\//,r=>{logs.push({type:'blocked-msa',url:r.request().url()});return r.abort();});
  await page.goto('http://127.0.0.1:8719');
  await page.waitForFunction(()=>!document.querySelector('#predict')?.disabled);
  report.gpu=await page.evaluate(async()=>{const a=await navigator.gpu?.requestAdapter();return a?{vendor:a.info.vendor,architecture:a.info.architecture,isFallbackAdapter:a.info.isFallbackAdapter,features:[...a.features],maxBufferSize:a.limits.maxBufferSize}:null;});
  report.browser=await context.browser()?.version();
  console.log('GPU',JSON.stringify(report.gpu));
  if(engine==='nogpu'){
    report.validation=await page.evaluate(async()=>{
      Object.defineProperty(navigator,'gpu',{configurable:true,value:undefined});
      for(const Klass of [HTMLCanvasElement,globalThis.OffscreenCanvas].filter(Boolean)){
        const get=Klass.prototype.getContext;
        Klass.prototype.getContext=function(kind,...args){return /webgl/.test(kind)?null:get.call(this,kind,...args);};
      }
      try{const {foldBackend}=await import('/web/model.js');return {unexpectedBackend:await foldBackend(),passed:false};}
      catch(error){return {passed:/no WebGPU|No compatible WebGPU/.test(error.message),message:error.message};}
    });
    console.log('NO_GPU',JSON.stringify(report.validation));
  }else{
  await page.locator('#model-family').selectOption(engine);
  await page.locator('#msa-mode').selectOption('none');
  await page.locator('#recycles').selectOption('3');
  if(['multimer','monomer'].includes(engine)) await page.locator('#af2Model').selectOption('1');
  if(engine==='boltz2') await page.locator('#af3-count').selectOption('200');
  report.settings.diffusionSteps=engine==='boltz2'?200:undefined;
  const amyloid='DAEFRHDSGYEVHHQKLVFFAEDVGSNKGAIIGLMVGGVVIA';
  const tests=engine==='monomer'?[{id:'control59',seq:'PIAQIHILEGRSDEQKETLIREVSEAISRSLDAPLTSVRVIITEMAKGHFGIGGELASK',copies:1,seed:0}]:[
    {id:'ab42-trimer-seed0',seq:amyloid,copies:3,seed:0},
    {id:'ab42-trimer-seed1',seq:amyloid,copies:3,seed:1},
    {id:'ab42-pentamer-seed2',seq:amyloid,copies:5,seed:2},
  ];
  for(const test of tests){
    await page.locator('textarea.entity-value-protein').fill(test.seq);
    await page.locator('.entity-copies').fill(String(test.copies));
    await page.locator('#random-seed').fill(String(test.seed));
    const m={...test,startedAt:new Date().toISOString()}; measurements.push(m);
    const started=Date.now();
    await page.locator('#predict').click();
    await page.waitForFunction(()=>window.__foldState?.running===true,{},{timeout:10000});
    let last='';
    const poll=setInterval(async()=>{try{const s=await page.locator('#status-message').innerText();if(s!==last){last=s;console.log(test.id,Math.round((Date.now()-started)/1000)+'s',s);}}catch{}},15000);
    try {await page.waitForFunction(()=>window.__foldState?.running===false,{},{timeout:12*60*1000});}
    catch(error){m.timeout=String(error);}
    finally{clearInterval(poll);}
    m.wallSeconds=(Date.now()-started)/1000;
    m.status=await page.locator('#status-message').innerText();
    m.timing=await page.evaluate(async()=>{const {devReport}=await import('/web/dev-log.js');return devReport();});
    m.success=/^(Done|Already folded|Boltz-2 .*pLDDT)/.test(m.status) && !m.timeout && await page.locator('#download-pdb').isEnabled();
    await checkpoint();
    console.log('RESULT',JSON.stringify({id:m.id,wallSeconds:m.wallSeconds,status:m.status,success:m.success}));
    if(m.success){
      for(const [selector,extension] of [['#download-pdb','pdb'],['#download-all','zip']]){
        const downloading=page.waitForEvent('download',{timeout:30000});
        await page.locator(selector).click();
        const download=await downloading;
        await download.saveAs(resolve(out,`${test.id}.${extension}`));
      }
      await page.screenshot({path:resolve(out,`${test.id}.png`),fullPage:false});
    }else break;
    await checkpoint();
  }
  }
} catch(error){report.error=String(error.stack);console.error(error);}
finally{report.finishedAt=new Date().toISOString();await checkpoint();await writeFile(resolve(out,'browser-log.json'),JSON.stringify(logs,null,2));await context.close();await new Promise(r=>server.close(r));}
