// node tests/e2e/classroom.mjs [minutes]. Isolated pages, no applications or servers.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync,readFileSync,appendFileSync,writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readJson } from '../../src/share.js';
const minutes=+process.argv[2]||0,dir=resolve('dist','lab-'+Date.now());
mkdirSync(dir,{recursive:true});
console.log(dir);
const browser=await chromium.launch(),start=Date.now(),errors=[],requests=[],log=[];
const app=new URL('../../dist/guide.html',import.meta.url).href;
const setup=async(url=app)=>{
 const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});p.on('filechooser',()=>{});
 await p.goto(url);await p.waitForSelector('#app > *');return p;
};
const button=k=>'[data-lab="'+k+'"]';
const download=async(p,q,file)=>{
 const [d]=await Promise.all([p.waitForEvent('download'),p.click(q)]);
 const path=resolve(dir,file);await d.saveAs(path);return path;
};
const imports=[];
const choose=async(p,files,q='.news button:has-text("파일 열기")')=>{
 const [c]=await Promise.all([p.waitForEvent('filechooser'),p.click(q)]);const tick=performance.now();await c.setFiles(files);return tick;
};
const db=(p,store)=>p.evaluate(store=>new Promise((ok,no)=>{
 const req=indexedDB.open('hnflow-docs');req.onsuccess=()=>{const d=req.result,r=d.transaction(store).objectStore(store).getAll();r.onsuccess=()=>{d.close();ok(r.result);};r.onerror=no;};
}),store);
async function workflow(p,cycle){
 await p.click('[data-lesson="1"]');await p.waitForSelector('.editor');
 await p.click(button('studio'));
 await p.fill('.labside input[aria-label="이름"]','외부 경로 '+cycle);
 await p.locator('.labside details summary').click();
 await p.fill('[aria-label="강사 메모"]','PRIVATE_INSTRUCTOR');
 await p.click(button('play'));await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');
 assert.equal(await p.locator('.labdialog').count(),2);
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.waitForSelector('.labdialog',{state:'detached'});
 assert.equal((await db(p,'runs')).length,0);
 await p.click('.bar button:has-text("내보내기")');await p.click(button('student'));
 await p.waitForSelector('dialog .labimage');await p.waitForFunction(()=>document.querySelectorAll('dialog .labimage').length===3);
 await p.locator('dialog[open]').last().locator('input[type=checkbox]').last().check();
 const file=await download(p,button('studentHtml'),'student.html'),text=readFileSync(file,'utf8'),doc=readJson(text);
 assert.ok(!text.includes('PRIVATE_INSTRUCTOR'));
 assert.ok(!doc.run&&!doc.files&&!doc.changes);
 const quiz=doc.nodes[1].blocks.find(b=>b.type==='quiz');assert.ok(quiz.deferred&&!('answer' in quiz)&&!('why' in quiz));
 const runs=[];
 for(let i=0;i<3;i++){
  const v=await setup(pathToFileURL(file).href);
  await v.click('#toc-'+doc.nodes[1].id);await v.waitForSelector('.quiz');
  if(i===1)await v.locator('.quiz button').nth(0).click();
  if(i!==2)await v.locator('.quiz button').nth(1).click();
  else {await v.click('.pane .beat summary');await v.selectOption('.pane .beat select','unknown');}
  assert.equal(await v.locator('.quiz .wrong,.quiz .right').count(),0);
  await v.reload();await v.click('#toc-'+doc.nodes[1].id);
  if(i!==2)assert.equal(await v.locator('.quiz button').nth(1).getAttribute('aria-pressed'),'true');
  await v.click('.toc-acts >> text=진행 보내기');await v.check('#send-answers');
  const run=await download(v,'dialog .btn.main','r'+i+'.hnrun');runs.push(run);
  const response=JSON.parse(readFileSync(run));assert.equal(response.run.name,'');assert.equal(response.run.edition,doc.structure.edition);
  if(i===1)assert.deepEqual(response.run.attempts[quiz.id],[0,1]);
  await v.context().close();
 }
 await p.click('.logo');await p.click('.home-tools >> text=진행 관리');
 for(let i=0;i<2;i++){
  const t=await choose(p,runs,'text=진행 파일 읽기');await p.waitForSelector('dialog .people');
  imports.push(+(performance.now()-t).toFixed(1));await p.keyboard.press('Escape');await p.waitForSelector('dialog',{state:'detached'});
  assert.equal((await db(p,'runs')).find(x=>x.id===doc.id)?.runs.length,3);
 }
 await p.click(button('analysis'));assert.match(await p.textContent('dialog'),/막힘 2\/3 · 재도전 해결 1/);
 await p.locator('dialog '+button('play')).first().click();await p.keyboard.press('Escape');
 await p.click(button('cohort'));await p.waitForSelector('.editor');assert.equal((await db(p,'runs')).length,1);
 const copies=await db(p,'docs');assert.equal(copies.length,2);assert.ok(copies.some(x=>x.id!==doc.id));
 await p.click('.logo');await p.click('.home-tools >> text=백업과 되살리기');
 const back=await download(p,'.bak-box .btn.main','archive.hnback');await p.keyboard.press('Escape');
 const q=await setup();await choose(q,back);await q.waitForSelector('.pickable');await q.click('dialog .btn.main');await q.waitForSelector('.acts.mine');
 assert.equal((await db(q,'runs'))[0].runs.length,3);await q.context().close();
 await p.click('[data-doc="'+doc.id+'"] .acts .btn');
}
let p;
try{
 p=await setup();const session=await p.context().newCDPSession(p);await session.send('Performance.enable');
 await workflow(p,0);
 const until=start+minutes*60000;
 for(let n=0;n<3||Date.now()<until;n++){
  const tick=Date.now();
  await p.click(button('studio'));await p.fill('.labside input[aria-label="이름"]','회차 '+n);
  await p.click(button('play'));await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.waitForSelector('.labdialog',{state:'detached'});
  if(n%20===19){const q=await setup();await workflow(q,n);await q.context().close();}
  await session.send('HeapProfiler.collectGarbage');
  const m=Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
  const r={n,seconds:(Date.now()-start)/1000,ms:Date.now()-tick,heap:m.JSHeapUsedSize,dom:m.Nodes,listeners:m.JSEventListeners,cpu:m.TaskDuration};
  log.push(r);appendFileSync(resolve(dir,'samples.jsonl'),JSON.stringify(r)+'\n');
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  if(minutes)await p.waitForTimeout(Math.max(0,Math.min(until-Date.now(),25000-Date.now()+tick)));
 }
 const summary={runs:log.length,imports,seconds:(Date.now()-start)/1000,errors,requests,first:log[0],last:log.at(-1)};
 console.log(summary);writeFileSync(resolve(dir,'summary.json'),JSON.stringify(summary));
 if(minutes>=60)assert.ok(log.length>=100);
}catch(e){console.log(errors);await p?.screenshot({path:resolve(dir,'failure.png')});throw e;}
finally{await browser.close();}
