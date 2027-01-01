import { normalize, MAX, uid, stamp } from './model.js';
import { structure } from './structure.js';
import { resolve } from './vars.js';
import { getFile, toBase64 } from './files.js';
import { cleanImage } from './material.js';
import { h, modal, toast, put } from './dom.js';
import { action, L } from './stage.js';
import { t } from './i18n.js';

// Start from known fields only. No historical changes, folder, child documents or runs.
// Strip unused variables AFTER substitution. File IDs are never accepted from this projection.
export function studentCopy(input,practice=false){
  const d=normalize(resolve(normalize(input)));
  d.folder='';delete d.vars;d.areas=[];
  d.structure ||= {...structure(),edition:'legacy'};
  d.nodes=d.nodes.filter(n=>!n.private&&n.kind!=='note');
  const ids=new Set(d.nodes.map(n=>n.id));
  for(const n of d.nodes){
    n.blocks=n.blocks.filter(b=>['text','tasks','page','quiz'].includes(b.type));
    for(const b of n.blocks)if(b.type==='quiz'&&!practice){delete b.answer;delete b.why;b.deferred=true;}
  }
  d.edges=d.edges.filter(e=>ids.has(e.from)&&ids.has(e.to));
  const a=d.structure;
  a.scenes=a.scenes.filter(s=>!s.step||ids.has(s.step)).map(s=>{
    delete s.notes;delete s.time;
    if(!practice){delete s.evidence;delete s.conclusion;}
    return s;
  });
  return stamp(d);
}
export function publication(input,send){
  const body=h('div.labside'),urls=[],images=[],review=h('div.labside'),info=h('div'),accepted=h('input',{type:'checkbox'});
  const dlg=modal(L('student'),[h('p.warn',null,L('leaks')),info,body,review,h('label.ck',null,accepted,L('approve')),
    h('div.labrow',null,['studentHtml','practiceHtml','studentEdit','sheet'].map(k=>action(k,()=>output(k),{class:k==='studentHtml'?'main':''})))],null,{wide:true});
  let ready=false,busy=false;
  const src=normalize(input),d=studentCopy(src);
  function show(){
    accepted.checked=false;
    put(info,h('p',null,t('lab.includes',{n:d.nodes.length,s:d.structure.scenes.length,f:images.filter(x=>x.check.checked).length})),
      h('p.dim',null,L('excluded')),h('p.warn',null,L('grading')));
    const details=(k,build)=>{
      const box=h('details',null,h('summary',null,L(k)));
      box.ontoggle=()=>{
        if(!box.open||box.childElementCount>1)return;
        box.append(h('pre',{style:{'white-space':'pre-wrap','overflow-wrap':'anywhere'}},JSON.stringify(build(),null,2)));
      };
      return box;
    };
    put(body,h('details',null,h('summary',null,L('contents')),
      d.nodes.map(n=>h('div',null,n.title,' · ',n.blocks.length)),
      d.edges.filter(e=>e.label).map(e=>h('div',null,'→ '+e.label))),
      details('content',()=>d),details('practiceReview',()=>studentCopy(src,true)));
  }
  async function output(k){
    if(busy||!ready||!accepted.checked)return toast(L('approve'));
    busy=true;
    try{
      const copy=studentCopy(src,k==='practiceHtml'),files={},cache=new Map();let total=0;
      for(const {check,blob,node} of images)if(check.checked){
        if((total+=blob.size)>MAX.files)throw Error(t('out.big'));
        const id=uid('f'),name='image-'+(cache.size+1)+'.png';
        copy.nodes.find(n=>n.id===node).blocks.push({id:uid('b'),type:'file',name,file:id,size:blob.size});
        cache.set(id,blob);if(k!=='sheet')files[id]=await toBase64(blob);
      }
      if(!dlg.open)return;
      if(await send(k,copy,files,cache))dlg.close();
    }catch(e){toast(e.message);}finally{busy=false;}
  }
  dlg.addEventListener('close',()=>urls.forEach(x=>URL.revokeObjectURL(x)));
  show();
  (async()=>{
    let bytes=0,count=0;
    for(const n of src.nodes)if(!n.private)for(const b of n.blocks){
      if(b.type!=='file'||!/\.(png|jpe?g)$/i.test(b.name))continue;
      if(!dlg.open)return;
      if(++count>40||bytes>=MAX.files){review.append(L('limit'));ready=true;return;}
      try{
        const blob=await cleanImage(await getFile(b.file));
        if(!dlg.open)return;
        if((bytes+=blob.size)>MAX.files)throw Error();
        const url=URL.createObjectURL(blob);urls.push(url);
        const check=h('input',{type:'checkbox',onchange:show});
        images.push({check,node:n.id,blob});
        review.append(h('label',null,check,' '+n.title+' · '+L('checked'),h('img.labimage',{src:url,alt:n.title})));
      }catch{review.append(h('p.warn',null,n.title+' · '+L('limit')));}
    }
    ready=true;
  })();
}
