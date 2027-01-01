// Supply paths to reference builds to include round trips from their actual exports.
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { readJson } from '../../src/share.js';
const dir=resolve('dist','offline-'+Date.now()),app=resolve('dist/guide.html');
mkdirSync(dir,{recursive:true});console.log(dir);
const b=await chromium.launch(),external=[],errors=[],timings={};
const page=async(file=app)=>{
 const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 p.setDefaultTimeout(10000);p.on('filechooser',()=>{});p.on('pageerror',e=>errors.push(String(e)));
 await p.route(/^https?:/,r=>{external.push(r.request().url());return r.abort();});
 await p.goto(pathToFileURL(file).href);await p.waitForSelector('#app > *');return p;
};
const lab=k=>'[data-lab="'+k+'"]';
const out=p=>p.click('.bar button:has-text("내보내기")');
const download=async(p,q,name)=>{
 const [d]=await Promise.all([p.waitForEvent('download'),p.click(q)]);
 const file=resolve(dir,name);await d.saveAs(file);return file;
};
const load=async(p,file)=>{
 const [c]=await Promise.all([p.waitForEvent('filechooser'),p.click('.news button:has-text("파일 열기")')]);await c.setFiles(file);await p.waitForSelector('.reader');
};
const record=(k,t)=>(timings[k]||=[]).push(Math.round(performance.now()-t));
async function original(path,i){
 const a=await page(path);await a.click('[data-doc=ex-onboard] .face');await a.waitForSelector('.reader');
 await out(a);const file=await download(a,'[data-out=file]','older'+i+'.hnflow');
 const data=readJson(readFileSync(file,'utf8'));await a.context().close();
 const p=await page();await load(p,file);await out(p);
 const back=readJson(readFileSync(await download(p,'[data-out=file]','return'+i+'.hnflow'),'utf8'));
 for(const k of ['v','nodes','edges','areas','summary'])assert.deepEqual(back[k],data[k],k);
 assert.equal(back.title,back.id===data.id?data.title:data.title+' (받은 것)');
 console.log('export',i,data.v,data.nodes.length,data.edges.length);
 await p.context().close();
 // Create a v3 source in the earlier build, export it, then read the export in this one.
 const draft=structuredClone(data);draft.id='folded'+i;draft.v=3;
 draft.areas.push({id:'z',title:'묶음',x:-100,y:-100,w:800,h:500,folded:true});
 const seed=resolve(dir,'draft'+i+'.hnflow');writeFileSync(seed,JSON.stringify(draft));
 const old=await page(path);await load(old,seed);await out(old);
 const folded=await download(old,'[data-out=file]','v3-'+i+'.hnflow');await old.context().close();
 const current=await page();await load(current,folded);await out(current);
 const second=await download(current,'[data-out=file]','v3-return'+i+'.hnflow');
 const previous=readJson(readFileSync(folded,'utf8')),latest=readJson(readFileSync(second,'utf8'));
 assert.equal(previous.v,3);assert.equal(latest.v,3);assert.ok(latest.areas[0].folded);
 for(const k of ['id','nodes','edges','areas','title','summary'])assert.deepEqual(latest[k],previous[k],k);
 await current.context().close();
}
async function response(){
 const p=await page();let t=performance.now();
 await p.click('[data-lesson="0"]');await p.click(lab('studio'));await p.click(lab('play'));
 await p.waitForSelector('.labdialog article h2');record('firstPresentation',t);
 const stage=p.locator('.labdialog').last();
 await stage.locator('select').first().selectOption({index:4});await stage.locator('select').last().selectOption({index:2});
 await stage.locator(lab('swap')).click();
 assert.match(await stage.innerText(),/정상 조회/);
 await stage.locator(lab('focus')).click();const orig=await stage.locator('svg.architecture').getAttribute('viewBox');
 await stage.locator('[data-ref]').last().evaluate(x=>x.dispatchEvent(new MouseEvent('click',{bubbles:true})));
 await stage.locator(lab('focus')).click();await stage.locator(lab('return')).click();
 assert.equal(await stage.locator('svg.architecture').getAttribute('viewBox'),orig);
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');await out(p);await p.click(lab('student'));
 await p.locator('dialog[open]').last().locator('input[type=checkbox]').last().check();
 const html=await download(p,lab('studentHtml'),'offline.html'),doc=readJson(readFileSync(html,'utf8'));await p.context().close();
 const v=await page(html),node=doc.nodes[2],q=node.blocks.find(x=>x.type==='quiz');
 await v.click('#toc-'+node.id);await v.locator('.quiz button').nth(1).click();
 await v.click('.pane .beat summary');await v.locator('.pane .beat textarea').first().fill('PRIVATE_PREDICTION');
 await v.click('.toc-acts >> text=진행 보내기');await v.fill('#send-who','PRIVATE_IDENTITY');
 const clean=readFileSync(await download(v,'dialog .btn.main','default.hnrun'),'utf8');assert.doesNotMatch(clean,/PRIVATE_/);
 await v.click('.toc-acts >> text=진행 보내기');await v.check('#send-answers');
 const file=await download(v,'dialog .btn.main','with-answers.hnrun'),reply=JSON.parse(readFileSync(file));
 assert.equal(reply.run.name,'');assert.equal(reply.run.answers[q.id],1);assert.match(JSON.stringify(reply.run),/PRIVATE_PREDICTION/);
 await v.context().close();
 for(let i=0;i<10;i++){
   const r=await page(html);await r.click('[aria-label="더 보기"]');await r.click('.menu >> text=내 회신으로 이어서 하기');
   const f=r.locator('dialog input[type=file]');
   if(!i){
     const bad=structuredClone(reply);bad.run.edition='other';
     await f.setInputFiles({name:'other.hnrun',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});
     await r.waitForSelector('.toast:has-text("다른 판")');assert.ok(await f.isVisible());
   }
   t=performance.now();await f.setInputFiles(file);await r.waitForSelector('dialog[open]',{state:'detached'});record('resume',t);
   await r.click('#toc-'+node.id);assert.equal(await r.locator('.quiz button').nth(1).getAttribute('aria-pressed'),'true');
   await r.click('.toc-acts >> text=진행 보내기');const next=JSON.parse(readFileSync(await download(r,'dialog .btn.main','from-copy.hnrun')));
   assert.notEqual(next.run.id,reply.run.id);await r.context().close();
 }
}
try{
 for(const [i,path] of process.argv.slice(2).entries())await original(path,i);
 await response();assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 console.log(timings);writeFileSync(resolve(dir,'report.json'),JSON.stringify({external,errors,timings}));
}finally{console.log(errors,external);await b.close();}
