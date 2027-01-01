import { structure } from './structure.js';
import { MAX, blankNode, blankBlock, uid, link } from './model.js';
import { h, put, modal, toast } from './dom.js';
import { L, action, choose } from './stage.js';
import { putFile } from './files.js';
import { t } from './i18n.js';

const invalid=()=>{throw Error(L('badMaterial'));};
const large=()=>{throw Error(t('out.big'));};
export function studentScenes(text){
  if(text.length>200000)large();
  let current=null,fence='',last=0;
  const rows=[],used=new Set();
  for(const raw of text.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').split('\n')){
    const l=raw.trim();
    if(fence){if(l===fence)fence='';else current.command+=raw+'\n';continue;}
    if(/^(\x60{3,}|~{3,})$/.test(l)){if(!current)invalid();fence=l;continue;}
    const header=/^## (\d{1,3})\. (.+)$/.exec(l);
    if(header){
      if(+header[1]<=last||rows.length>=40||header[2].length>60)invalid();
      last=+header[1];current={title:header[2],text:'',command:'',image:''};rows.push(current);continue;
    }
    if(!current){if(l&&!/^# /.test(l))invalid();continue;}
    if(l.startsWith('![')){
      const img=/^!\[.*\]\(images\/([0-9]{3}\.png)\)$/.exec(l);
      if(!img||used.has(img[1])||current.image)invalid();
      current.image=img[1];used.add(img[1]);
    }else current.text+=raw+'\n';
  }
  if(!rows.length||fence)invalid();
  for(const r of rows){
    r.text=r.text.trim();r.command=r.command.trimEnd();
    if(r.text.length>5900||r.command.length>5900)large();
  }
  return rows;
}

// Read dimensions before decoding. Never follow paths embedded in text or reuse original bytes.
export function dimensions(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(v.byteLength<24)invalid();
  if(v.getUint32(0)===0x89504e47 && v.getUint32(4)===0x0d0a1a0a && v.getUint32(8)===13 && v.getUint32(12)===0x49484452)return [v.getUint32(16),v.getUint32(20),'image/png'];
  if(v.getUint16(0)===0xffd8){
    for(let i=2;i+9<v.byteLength&&i<262144;){
      if(bytes[i]!==255)invalid();
      const n=v.getUint16(i+2);
      if(n<2||i+2+n>bytes.length)invalid();
      if([192,193,194].includes(bytes[i+1]))return [v.getUint16(i+7),v.getUint16(i+5),'image/jpeg'];
      i+=2+n;
    }
  }
  invalid();
}
export async function cleanImage(blob){
  if(!blob||blob.size>MAX.file)large();
  const [w,height,type]=dimensions(new Uint8Array(await blob.arrayBuffer()));
  if(!w||!height||w>8192||height>8192||w*height>16000000)large();
  const img=new Image(),url=URL.createObjectURL(new Blob([blob],{type}));
  try{
    img.src=url;await img.decode();
    if(img.naturalWidth*img.naturalHeight!==w*height)invalid();
    const c=h('canvas',{width:img.naturalWidth,height:img.naturalHeight});
    c.getContext('2d').drawImage(img,0,0);
    const out=await new Promise(ok=>c.toBlob(ok,'image/png'));
    if(!out||out.size>MAX.file)large();
    return out;
  }finally{URL.revokeObjectURL(url);}
}
export function material(editor){
  const doc=editor.doc,readme=h('input',{type:'file',accept:'.md,.txt','aria-label':'README.md'}),
    images=h('input',{type:'file',accept:'.png,.jpg,.jpeg',multiple:true,'aria-label':L('images')}),
    target=choose('step',[['',L('newSteps')],...doc.nodes.filter(n=>n.kind!=='note').map(n=>[n.id,n.title])],'',()=>reset()),
    body=h('div.labside'),status=h('p.warn',{role:'status'}),urls=[];
  const dlg=modal(L('import'),[h('p',null,L('snapHint')),readme,images,target,action('preview',preview),status,body],null,{wide:true});
  let token=0;const matches=new Map();
  const clear=()=>{matches.clear();reset();};
  function reset(){token++;put(body);put(status);urls.splice(0).forEach(x=>URL.revokeObjectURL(x));}
  readme.onchange=images.onchange=clear;dlg.addEventListener('close',reset);
  async function preview(){
    reset();const turn=token;
    try{
      const files=[...images.files],raw=readme.files[0],map=new Map();
      if(files.length>40||raw?.size>400000||files.reduce((s,f)=>s+f.size,0)>MAX.files)large();
      for(const f of files){
        if(!/\.(png|jpe?g)$/i.test(f.name)||map.has(f.name))invalid();map.set(f.name,f);
      }
      if(raw&&raw.size>400000)large();
      const rows=raw&&/^README\.md$/i.test(raw.name)?studentScenes(await raw.text()):
        Array.from({length:Math.max(files.length,1)},(_,i)=>({image:files[i]?.name||'',title:files[i]?.name.slice(0,60)||L('part'),text:'',command:''}));
      if(raw&&!/^README\.md$/i.test(raw.name)){
        if(!/\.txt$/i.test(raw.name)||raw.size>5900)invalid();rows[0].text=await raw.text();
      }
      const docs=doc.nodes.filter(n=>n.kind!=='note'),offset=docs.findIndex(n=>n.id===target.value);
      let total=doc.nodes.flatMap(n=>n.blocks).reduce((s,b)=>s+(b.size||0),0);
      for(const [i,r] of rows.entries()){
        if(matches.has(i))r.image=matches.get(i);
        const file=map.get(r.image);
        if(file){r.blob=await cleanImage(file);total+=r.blob.size;if(total>MAX.files)large();}
        if(turn!==token)return;
        r.target=offset<0?'':docs[offset+i]?.id||'';
        const input=(k,max)=>h('label.labfield',null,L(k),h(k==='name'?'input':'textarea',{maxlength:max,value:r[k==='name'?'title':k],oninput:e=>r[k==='name'?'title':k]=e.target.value}));
        if(r.blob)urls.push(URL.createObjectURL(r.blob));
        body.append(h('div.beat',null,h('b',null,String(i+1)),input('name',60),input('description',5900),input('command',5900),
          choose('step',[['',L('newSteps')],...docs.map(n=>[n.id,n.title])],r.target,v=>r.target=v),
          files.length>0&&choose('matching',[['','—'],...files.map(f=>[f.name,f.name])],file?.name||'',v=>{matches.set(i,v);preview();}),
          r.blob?h('img.labimage',{src:urls.at(-1),alt:r.title}):h('p.warn',null,L('missing')+' '+r.image)));
      }
      put(status,L('mask'));
      const save=action('confirm',async()=>{
        save.disabled=true;
        try{
          const draft=structuredClone(doc),staged=[];draft.structure ||= structure();let previous=null;
          for(const r of rows){
            let n=draft.nodes.find(x=>x.id===r.target);
            if(!n){
              if(draft.nodes.length>=MAX.nodes||draft.edges.length>=MAX.edges)large();
              const j=draft.nodes.length;
              n=blankNode('step',150+j%5*320,Math.max(0,...doc.nodes.map(x=>x.y))+180+Math.floor(staged.length/5)*160,r.title);
              if(n.y>20000)large();draft.nodes.push(n);if(previous)link(draft,previous,n.id);previous=n.id;
            }else {previous=null;n.blocks.push({...blankBlock('text'),literal:'description',text:r.title});}
            if(r.text)n.blocks.push({...blankBlock('text'),literal:'description',text:r.text});
            if(r.command)n.blocks.push({...blankBlock('text'),literal:'command',text:r.command});
            if(r.blob)n.blocks.push({id:uid('b'),type:'file',name:'scene-'+(staged.length+1)+'.png',file:await putFile(r.blob),size:r.blob.size});
            if(n.blocks.length>MAX.blocks)large();
            staged.push(n.id);
          }
          if(turn!==token||!dlg.open)return;
          editor.change(()=>editor.assign(draft));editor.pick([staged[0]]);editor.board.fit();dlg.close();
        }catch(e){put(status,e.message);save.disabled=false;}
      },{class:'main',disabled:true});
      body.append(h('label.ck',null,h('input',{type:'checkbox',onchange:e=>save.disabled=!e.target.checked}),L('checked')),save);
    }catch(e){if(turn===token){reset();put(status,e.message||L('badMaterial'));}}
  }
}
