// Pass one or more guide.html paths. Playwright uses isolated profiles with reduced motion.
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { writeFileSync, mkdirSync,statSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { lesson } from '../../src/examples/lessons.js';
import { blankNode, blankRun, progress, normalize, link } from '../../src/model.js';

const files=process.argv.slice(2),root=resolve('dist','timing-'+Date.now()),runs=+(process.env.REPEATS||6);
if(!files.length)throw Error('guide.html required');
mkdirSync(root,{recursive:true});console.log(root);
const b=await chromium.launch(),stats=files.map(()=>({}));
const frame=p=>p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>setTimeout(ok,0))));
const delay=()=>performance.now();
const pct=(l,n)=>l[Math.ceil(l.length*n)-1];
const summary=a=>Object.fromEntries(Object.entries(a).map(([k,v])=>{
 const l=[...v].sort((a,b)=>a-b);
 return [k,[l.length,pct(l,.5),pct(l,.95),l.at(-1)].map(x=>+x.toFixed(1))];
}));
const store=(a,k,t)=>(a[k]||=[]).push(t);
function data(n,id){
 const doc=lesson(1);doc.id=id;
 for(let i=3;i<n;i++){
  const v=blankNode(i===3?'branch':'step',150+(i%20)*320,150+Math.floor(i/20)*180,'단계 '+i);
  doc.nodes.push(v);link(doc,doc.nodes[i-1].id,v.id);
 }
 link(doc,doc.nodes[3].id,doc.nodes[6].id,'생략');
 delete doc.structure;doc.v=3;
 for(const n of doc.nodes)for(const block of n.blocks)delete block.keys;
 if(n===1000){
   for(let i=0;doc.edges.length<2000;i++)link(doc,doc.nodes[i%1000].id,doc.nodes[(i+2+Math.floor(i/1000))%1000].id);
   assert.equal(doc.edges.length,2000);
 }
 return doc;
}
const send=async(p,doc)=>{
 const [f]=await Promise.all([p.waitForEvent('filechooser'),p.click('.news button:has-text("파일 열기")')]);
 const buf=Buffer.from(JSON.stringify(doc)),t=delay();
 await f.setFiles({name:'test.hnflow',mimeType:'application/json',buffer:buf});
 await p.waitForSelector('.reader .nd');await frame(p);return delay()-t;
};
async function open(index){
 const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});p.setDefaultTimeout(25000);
 p.on('filechooser',()=>{});p.on('pageerror',e=>{throw e;});
 const start=delay();await p.goto(pathToFileURL(files[index]).href);await p.waitForSelector('.home');await frame(p);
 store(stats[index],'start',delay()-start);return p;
}
async function common(i,n){
 const a=stats[i],p=await open(i);
 try{
  const doc=data(n,'timing'+n);store(a,'open'+n,await send(p,doc));
  if(n===200){
   const quiz=doc.nodes[1],br=doc.nodes[3];
   await p.click('#toc-'+quiz.id);
   for(const j of [0,1,0,1]){
    const ms=await p.evaluate(async j=>{const button=document.querySelectorAll('.quiz button')[j],start=performance.now();button.click();await new Promise(ok=>requestAnimationFrame(()=>setTimeout(ok,0)));return performance.now()-start;},j);
    store(a,'quiz',ms);store(a,j?'retry':'wrong',ms);
   }
   await p.click('#toc-'+br.id);const t=delay();await p.click('.ways button >> nth=1');await p.waitForSelector('#toc-'+doc.nodes[6].id+'.cur');await frame(p);store(a,'branch',delay()-t);
   await p.click('.bar button:has-text("내보내기")');
   const t0=delay();const [d]=await Promise.all([p.waitForEvent('download'),p.click('[data-out=html]')]);await d.path();store(a,'export',delay()-t0);
   store(a,'readerBytes',statSync(await d.path()).size);
   await p.click('.bar button:has-text("내보내기")');
   const t1=delay();await p.click('[data-out=guide]');await p.waitForSelector('.sheets .sheet');await frame(p);store(a,'preview',delay()-t1);
   await p.keyboard.press('Escape');
  }
  await p.click('.seg button >> nth=1');await p.waitForSelector('.editor .nd');
  const c=await p.context().newCDPSession(p);await c.send('Performance.enable');
  await p.evaluate(()=>document.querySelector('.nd').click());
  if(!await p.locator('#n-title').count()){await p.evaluate(()=>document.querySelector('.nd').focus());await p.keyboard.press('Enter');}
  await p.focus('#n-title');
  for(let j=0;j<8;j++){
    const ts=delay();await p.keyboard.type('a');await frame(p);store(a,'key'+n,delay()-ts);
  }
  await p.keyboard.press('Escape');
  const point=await p.evaluate(()=>{for(const el of document.querySelectorAll('.nd')){const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(x>160&&x<840&&y>120&&y<650&&document.elementFromPoint(x,y)?.closest('.nd')===el)return [x,y];}});
  if(point){
    await p.mouse.move(...point);await p.mouse.down();
    for(let j=1;j<=8;j++){const ts=delay();await p.mouse.move(point[0]+j*2,point[1]+j*3);await frame(p);store(a,'drag'+n,delay()-ts);}
    await p.mouse.up();
  }
  const wheel=await p.evaluate(async()=>{
   const el=document.querySelector('.board'),q=[];
   for(let j=0;j<8;j++){
    const ts=performance.now();el.dispatchEvent(new WheelEvent('wheel',{deltaY:j%2?60:-60,clientX:460,clientY:420,ctrlKey:true,bubbles:true,cancelable:true}));
    await new Promise(ok=>requestAnimationFrame(()=>setTimeout(ok,0)));q.push(performance.now()-ts);
   }
   return q;
  });
  wheel.forEach(x=>store(a,'zoom'+n,x));
  await c.send('HeapProfiler.collectGarbage');
  const m=Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
  store(a,'heapMiB'+n,m.JSHeapUsedSize/1048576);store(a,'dom'+n,m.Nodes);store(a,'listeners'+n,m.JSEventListeners);
 }finally{await p.context().close();}
}
async function grouped(i){
 const p=await open(i),a=stats[i];
 try{
  const doc=data(200,'parent'),kid=data(20,'inner');
  doc.subs={inner:kid};kid.title='하위 절차';
  for(const n of doc.nodes.slice(0,2))n.blocks.push({id:'child'+n.id,type:'flow',flow:'inner'});
  doc.areas.push({id:'box',title:'묶음',x:3120,y:90,w:2930,h:400,folded:true});
  store(a,'foldOpen',await send(p,doc));
  assert.equal(await p.locator('.k-fold.nd').count(),1);
  for(const n of doc.nodes.slice(0,2)){
   await p.click('#toc-'+n.id);
   const t=delay();await p.click('[data-flow=inner]');await p.waitForSelector('.crumbs');await frame(p);
   store(a,'subflow',delay()-t);
   await p.click('#toc-'+kid.nodes[0].id);
   const now=delay();await p.click('.crumbs button');await p.waitForSelector('[data-flow=inner]');await frame(p);store(a,'return',delay()-now);
  }
  await p.click('.logo');await p.waitForSelector('.home');
  const runs=Array.from({length:500},(_,j)=>({...blankRun('회차 '+j),sent:'2026-01-01T00:00:00.000Z'}));
  await p.evaluate(({id,runs})=>new Promise((ok,no)=>{
    const q=indexedDB.open('hnflow-docs');q.onsuccess=()=>{
      const d=q.result,t=d.transaction('runs','readwrite');t.objectStore('runs').put({id,runs});
      t.oncomplete=()=>{d.close();ok();};t.onerror=no;
    };
  }),{id:doc.id,runs});
  const t=delay();await p.click('.home-tools >> text=진행 관리');await p.waitForSelector('tr[data-run]');await frame(p);
  store(a,'table500',delay()-t);
  assert.equal(await p.locator('tr[data-run]').count(),500);
 }finally{await p.context().close();}
}
async function special(){
 const index=files.length-1,a=stats[index],p=await open(index);
 try{
  const doc=data(200,'lesson200'),tpl=lesson(1);doc.v=4;doc.structure=tpl.structure;
  doc.structure.scenes.forEach((s,i)=>s.step=doc.nodes[i].id);
  for(let i=0;i<196;i++)doc.structure.items.push({...doc.structure.items[i%4],id:'extra'+i,x:Math.floor(i/10)*220,y:200+i%10*130});
  await send(p,doc);
  await p.locator('[data-lab=play]').first().click();
  const l=await p.evaluate(async()=>{
   const out=[];
   for(let i=0;i<100;i++){
    const el=document.querySelector('[data-lab='+(i%2?'prev':'next')+']'),now=performance.now();el.click();
    await new Promise(ok=>requestAnimationFrame(()=>setTimeout(ok,0)));out.push(performance.now()-now);
   }
   return out;
  });
  l.forEach(x=>store(a,'beat200',x));await p.keyboard.press('Escape');
  const d=normalize(doc);assert.equal(d.structure.items.length,200);
  for(let i=0;i<8;i++){
   const rs=Array.from({length:500},()=>blankRun());const now=delay();for(const r of rs)progress(d,r);store(a,'model500',delay()-now);
  }
 }finally{await p.context().close();}
}
try{
 for(let step=0;step<runs;step++){
   for(const n of (process.env.GROUP_TEST?[0]:[20,200,1000,0]))for(let j=0;j<files.length;j++){
    const i=(step+j)%files.length;if(n)await common(i,n);else await grouped(i);
    writeFileSync(resolve(root,'raw.json'),JSON.stringify(stats));
   }
   console.log('round',step+1);
 }
 if(!process.env.GROUP_TEST)await special();
 console.log(JSON.stringify(stats.map(summary)));writeFileSync(resolve(root,'summary.json'),JSON.stringify(stats.map(summary),null,2));
}finally{await b.close();}
