import { chromium } from 'playwright';
import { strict as assert } from 'node:assert';
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { crc32 } from 'node:zlib';
import { readJson } from '../../src/share.js';
import { lesson } from '../../src/examples/lessons.js';
import { blankNode } from '../../src/model.js';
const dir=resolve('dist','author-'+Date.now()),app=new URL('../../dist/guide.html',import.meta.url).href;
mkdirSync(dir,{recursive:true});console.log(dir);
const browser=await chromium.launch(),errors=[],external=[];
const lab=k=>'[data-lab="'+k+'"]';
const payload=(name,data)=>({name,mimeType:name.endsWith('png')?'image/png':'text/plain',buffer:Buffer.from(data)});
const open=async(width=1440,settings={},forcedColors='none',zoom=1)=>{
 const p=await browser.newPage({viewport:{width:Math.round(width/zoom),height:Math.round(900/zoom)},deviceScaleFactor:zoom,reducedMotion:'reduce',forcedColors});
 p.setDefaultTimeout(7000);p.on('pageerror',e=>errors.push(String(e)));
 await p.route(/^https?:/,r=>{external.push(r.request().url());return r.abort();});
 await p.addInitScript(s=>localStorage.setItem('hnflow.look',JSON.stringify(s)),settings);
 await p.goto(app);await p.waitForSelector('.news');return p;
};
const png=async(p,i)=>{
 const source=Buffer.from(await p.evaluate(i=>{
   const cv=document.createElement('canvas'),g=cv.getContext('2d');
   cv.width=512;cv.height=260;g.fillStyle='white';g.fillRect(0,0,512,260);g.fillStyle='black';g.font='24px sans-serif';g.fillText('직접 만든 그림 '+i,35,100);
   return cv.toDataURL().split(',')[1];
 },i),'base64');
 const d=Buffer.from('tEXtComment\0PRIVATE_METADATA_'+i),length=Buffer.alloc(4),sum=Buffer.alloc(4);
 length.writeUInt32BE(d.length-4);sum.writeUInt32BE(crc32(d));
 return Buffer.concat([source.subarray(0,33),length,d,sum,source.subarray(33)]);
};
const out=async p=>p.click('.bar button:has-text("내보내기")');
const save=async(p,q,name)=>{
 const [d]=await Promise.all([p.waitForEvent('download'),p.click(q)]);
 const file=resolve(dir,name);await d.saveAs(file);return readJson(readFileSync(file,'utf8'));
};
async function author(){
 const p=await open();
 await p.screenshot({path:resolve(dir,'home.png')});
 await p.click('.news button:has-text("구조 설명하기")');
 const input='dialog textarea',example='브라우저 -> 프록시 : HTTPS 요청\n프록시 -> 주문 API : 조회 전달\n주문 API -> DB : 주문 조회\n주문 API -> 재고 서비스 : 재고 확인';
 await p.fill(input,example+'\nnope');await p.click(lab('preview'));
 assert.match(await p.textContent('dialog'),/5 · nope/);assert.equal(await p.locator(lab('confirm')).count(),0);
 await p.fill(input,example);await p.click(lab('preview'));await p.check('dialog input[type=checkbox]');
 await p.click(lab('confirm'));await p.waitForSelector('.labdialog');
 assert.equal(await p.locator('.labcanvas [data-ref]').count(),9);
 const pick=p.locator('.labside select').first();
 await pick.selectOption({index:1});await p.click(lab('capture'));
 await pick.selectOption({index:2});await p.click(lab('parallel'));
 await p.click(lab('cloneScene'));await p.click(lab('up'));await p.click(lab('delScene'));
 const title='.labside input[aria-label="이름"]';
 await p.fill(title,'');const c=await p.context().newCDPSession(p);
 for(const text of ['ㅎ','하','한','한ㄱ','한글'])await c.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
 await c.send('Input.insertText',{text:'한글 입력'});assert.equal(await p.inputValue(title),'한글 입력');
 await p.screenshot({path:resolve(dir,'studio.png')});await p.click(lab('play'));await p.keyboard.press('Home');assert.match(await p.locator('.labdialog article').last().innerText(),/동시에/);
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');
 const snap=async()=>{await p.click('[aria-label="더 보기"]');await p.click('.menu >> text=스냅');};
 const upload=async(name,data,index=0)=>p.locator('dialog input[type=file]').nth(index).setInputFiles(data||payload('README.md',name));
 await snap();await upload('## 1. 위험\n![x](../bad.png)');await p.click(lab('preview'));
 assert.equal(await p.locator(lab('confirm')).count(),0);await p.keyboard.press('Escape');
 const rows=[1,2,3],md='# 자체 합성\n'+rows.map(i=>'## '+i+'. 장면 '+i+'\n설명 '+i+'\n~~~\necho <script>example</script>\n~~~\n![예시](images/00'+i+'.png)').join('\n\n');
 await snap();await upload(md);await p.click(lab('preview'));await p.waitForSelector(lab('confirm'));
 assert.equal(await p.locator('dialog .labimage').count(),0);await p.keyboard.press('Escape');
 await snap();await upload(md);
 await upload('',await Promise.all(rows.map(async i=>payload('00'+i+'.png',await png(p,i)))),1);
 await p.click(lab('preview'));await p.waitForSelector(lab('confirm'));
 assert.equal(await p.locator('dialog .labimage').count(),3);
 await p.check('dialog input[type=checkbox]');await p.click(lab('confirm'));
 await p.waitForSelector('.editor .nd');await out(p);
 const original=await save(p,'[data-out=file]','synthetic.hnflow');
 assert.equal(original.structure.scenes[0].name,'한글 입력');assert.equal(original.nodes.length,3);
 assert.equal(original.nodes[2].blocks.find(b=>b.literal==='command').text,'echo <script>example</script>');
 assert.equal(Object.keys(original.files).length,3);
 for(const image of Object.values(original.files))assert.ok(!Buffer.from(image,'base64').includes('PRIVATE_'));
 await p.context().close();
}
async function canaries(){
 const p=await open(),doc=lesson(1),s=doc.structure.scenes[1],q=doc.nodes[1].blocks.find(b=>b.type==='quiz');
 doc.folder='PRIVATE_FOLDER';doc.vars=[{name:'x',value:'PRIVATE_VAR'}];
 Object.assign(s,{notes:'PRIVATE_NOTE',time:'PRIVATE_TIME',evidence:'PRIVATE_EVIDENCE',conclusion:'PRIVATE_CONCLUSION'});
 q.why='PRIVATE_FEEDBACK';doc.nodes.push({...blankNode('step',0,400,'PRIVATE_STEP'),private:true});
 doc.nodes.push(blankNode('note',30,50,'PRIVATE_STICKY'));
 const images={};
 for(const [i,node] of doc.nodes.slice(0,4).entries()){
   const image=await png(p,i),id='image'+i;images[id]=image.toString('base64');
   node.blocks.push({type:'file',id:'file'+i,name:'PRIVATE_FILENAME_'+i+'.png',file:id,size:image.length});
 }
 const [f]=await Promise.all([p.waitForEvent('filechooser'),p.click('.news button:has-text("파일 열기")')]);
 await f.setFiles(payload('markers.hnflow',JSON.stringify({...doc,files:images})));await p.waitForSelector('.reader');
 for(const [k,name] of [['studentHtml','public.html'],['studentEdit','student.hnflow'],['sheet','student.pdf']]){
   await out(p);await p.click(lab('student'));await p.waitForFunction(()=>document.querySelectorAll('dialog .labimage').length===3);
   const checks=p.locator('dialog[open]').last().locator('input[type=checkbox]');await checks.first().check();await checks.last().check();
   if(k==='sheet'){
     await p.click(lab(k));await p.waitForSelector('.sheets .sheet');assert.doesNotMatch(await p.textContent('.sheets'),/PRIVATE_/);
     await p.pdf({path:resolve(dir,name),format:'A4',printBackground:true,preferCSSPageSize:true});
   }else {
     const safe=await save(p,lab(k),name);assert.doesNotMatch(readFileSync(resolve(dir,name),'utf8'),/PRIVATE_/);
     assert.equal(Object.keys(safe.files).length,1);assert.ok(!Buffer.from(Object.values(safe.files)[0],'base64').includes('PRIVATE_'));
   }
 }
 await p.context().close();
}
async function responsive(){
 for(const [width,size,lang,theme,zoom] of [[360,'x','ko','dark',1],[720,'x','en','light',2],[960,'l','ko','dark',1.25],[1440,'s','en','dark',1.5],[1920,'m','ko','light',2]]){
   const p=await open(width,{size,lang,theme},width===720?'active':'none',zoom);
   await p.locator('[data-lesson="0"]').focus();await p.keyboard.press('Enter');await p.waitForSelector('.editor');
   if(await p.isVisible(lab('studio'))){await p.focus(lab('studio'));await p.keyboard.press('Enter');}
   else {await p.click('.bar .menu-wrap>button');await p.locator('.menu button').filter({hasText:/구조 설명하기|Explain structure/}).click();}
   await p.waitForSelector('.labdialog');await p.focus('.labdialog '+lab('play'));await p.keyboard.press('Enter');
   await p.keyboard.press('Home');await p.keyboard.press('ArrowRight');
   const dlg=p.locator('.labdialog').last();
   assert.ok(await dlg.locator('article h2').count());await p.screenshot({path:resolve(dir,width+'.png')});
   const bounds=await dlg.boundingBox();
   assert.ok(bounds.x>=0&&bounds.x+bounds.width<=p.viewportSize().width+1);
   const over=await dlg.evaluate(d=>[d,...d.querySelectorAll('.modal-body,.labgrid,.labside,.labrow')].map(x=>[x.className,x.scrollWidth-x.clientWidth]));
   console.log(width,over);assert.ok(over.every(x=>x[1]<5));
   await p.context().close();
 }
}
try{
 await author();console.log('author ok');await canaries();console.log('markers ok');await responsive();
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);writeFileSync(resolve(dir,'report.json'),JSON.stringify({errors,external}));
}finally{console.log(errors,external);await browser.close();}
