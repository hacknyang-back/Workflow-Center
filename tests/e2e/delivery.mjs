// Exercise the actual export UI. Use only generated lessons and private browser profiles.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readJson } from '../../src/share.js';
const dir=resolve('dist','delivery-'+Date.now()),app=new URL('../../dist/guide.html',import.meta.url).href;
mkdirSync(dir,{recursive:true});
console.log(dir);
const browser=await chromium.launch(),errors=[],external=[],times={};
const lab=k=>'[data-lab="'+k+'"]';
const start=async(url=app)=>{
 const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 p.setDefaultTimeout(10000);
 p.on('pageerror',e=>errors.push(String(e)));
 await p.route(/^https?:/,r=>{external.push(r.request().url());return r.abort();});
 await p.goto(url);return p;
};
const record=(k,t)=>(times[k]||=[]).push(Math.round(performance.now()-t));
async function make(i){
 const p=await start(),id=['01-order','02-docker','03-handoff'][i];
 const file=ext=>resolve(dir,id+ext);
 let t=performance.now();
 await p.click('[data-lesson="'+i+'"]');await p.waitForSelector('.editor');record('adopt',t);
 const out=()=>p.click('.bar button:has-text("내보내기")');
 const download=async(q,ext)=>{
   const t=performance.now(),[d]=await Promise.all([p.waitForEvent('download'),p.click(q)]);
   await d.saveAs(file(ext));record('download'+ext,t);
   return readJson(readFileSync(file(ext),'utf8'));
 };
 const render=async(k)=>{
   const t=performance.now();await p.click(lab(k));await p.waitForSelector('.sheets .sheet');
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll('.sheets img')].map(x=>x.decode()));});
   record('preview',t);
   const expected=await p.locator('.sheets .sheet').count();
   await p.emulateMedia({media:'print'});
   const overflow=await p.locator('.sheets .sheet-in').evaluateAll(nodes=>nodes.map(n=>n.scrollHeight-n.clientHeight));
   assert.ok(overflow.every(x=>x<3),id+' '+k+' '+overflow);
   const ms=performance.now(),pdf=await p.pdf({path:file('-'+k+'.pdf'),format:'A4',printBackground:true,preferCSSPageSize:true});
   record('print',ms);
   await p.emulateMedia({media:'screen'});
   const pages=pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length||0;
   console.log(id,k,pages);assert.equal(pages,expected);
   if(k==='poster')assert.equal(pages,1);
   await p.keyboard.press('Escape');await p.waitForSelector('.guide-box',{state:'detached'});
 };
 await out();const master=await download('[data-out=file]','.hnflow');
 assert.ok(master.structure.scenes[0].notes);
 for(const k of ['key','checklist','poster']){await out();await render(k);}
 for(const [k,ext] of [['studentHtml','.html'],['studentEdit','-student.hnflow'],['practiceHtml','-practice.html'],['sheet','']]){
   await out();await p.click(lab('student'));
   if(i===1)await p.waitForFunction(()=>document.querySelectorAll('dialog .labimage').length===3);
   const checks=p.locator('dialog[open]').last().locator('input[type=checkbox]');
   assert.equal(await checks.count(),i===1?4:1);
   for(const check of await checks.all())await check.check();
   if(!ext){await render(k);continue;}
   const copy=await download(lab(k),ext);
   assert.equal(Object.keys(copy.files||{}).length,i===1?3:0);
   assert.ok(!copy.run&&!copy.subs&&!copy.changes);
   const quiz=copy.nodes.flatMap(n=>n.blocks).filter(b=>b.type==='quiz');
   for(const b of quiz)if(k==='practiceHtml')assert.ok('answer' in b);
   else assert.ok(b.deferred&&!('answer' in b)&&!('why' in b));
   for(const s of copy.structure.scenes){
     assert.ok(!s.notes&&!s.time);
     if(k!=='practiceHtml')assert.ok(!s.evidence&&!s.conclusion);
   }
   if(k==='studentEdit')assert.notEqual(master.id,copy.id);
   else {
     const v=await start(pathToFileURL(file(ext)).href);
     await v.waitForSelector('.reader');
     await v.locator(lab('play')).first().click();await v.keyboard.press('ArrowRight');await v.keyboard.press('Escape');
     await v.context().close();
   }
 }
 await p.context().close();
}
try{
 for(let i=0;i<3;i++)await make(i);
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 writeFileSync(resolve(dir,'measure.json'),JSON.stringify({times,external,errors},null,2));
}finally{await browser.close();}
