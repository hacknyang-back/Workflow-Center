import { h, btn, put, modal, toast } from './dom.js';
import { t } from './i18n.js';
import { uid, blankDoc } from './model.js';
import { structure, scene, item, wire, mark, roles, relations, states, sources, limits, indexOfStructure, reviewRefs, parseStructure, appendDraft } from './structure.js';
import { play, diagram, L, action, choose } from './stage.js';

function renumber(marks){
  let i=0,prev=0;
  for(const m of marks){if(prev!==m.beat)i++;prev=m.beat;m.beat=i;}
}
const row=(...kids)=>h('div.labrow',null,kids);
const options=keys=>keys.map(k=>[k,L(k)]);
const field=(k,el)=>h('label.labfield',null,h('span',null,L(k)),el);
const check=(k,value,f)=>h('label.ck',null,h('input',{type:'checkbox',checked:value,onchange:e=>f(e.target.checked)}),L(k));
const clamp=n=>Math.max(-20000,Math.min(20000,Math.round(n)));

export function draft(onApply,existing=false){
  const text=h('textarea',{rows:7,maxlength:60000,placeholder:L('exampleText'),'aria-label':L('draft')});
  const preview=h('section.labside',{'aria-live':'polite'});
  const dlg=modal(L('draft'),[h('p',null,L('draftHelp')),text,row(action('preview',()=>{
    const {a,rows,errors}=parseStructure(text.value);
    if(errors.length||!rows?.length)return put(preview,h('p.warn',null,L('invalid')),errors.slice(0,50).map(([n,l])=>h('p',null,n+' · '+l)));
    const apply=action('confirm',()=>{try{onApply(a);dlg.close();}catch{toast(t('out.big'));}},{disabled:true,class:'main'});
    put(preview,diagram(a,()=>{}).svg,h('details',null,h('summary',null,L('lines')),rows.map(([n,l])=>h('p',null,n+' · '+l))),
      h('p',null,a.items.map(p=>p.name).join(' / ')),check('identity',false,v=>apply.disabled=!v),apply);
  }),!existing&&action('manual',()=>{dlg.close();onApply(structure());})),preview],null,{wide:true});
  text.oninput=()=>put(preview);text.focus();
}
export async function newMap(app){
  draft(async a=>{const doc=blankDoc(L('map'));doc.structure=a;
    if(await app.store(doc)){await app.edit(doc.id);if(app.view.doc===doc||app.view.doc?.id===doc.id)studio(app.view);}
  });
}
export function studio(editor){
  const doc=editor.doc,canvas=h('div.labcanvas'),side=h('article.labside'),nav=h('div.labrow'),tools=h('div.labrow');
  const dlg=modal(L('studio'),h('div.labwrap',null,tools,h('div.labgrid',null,canvas,side),nav));dlg.classList.add('labdialog');
  let selection=[],current=doc.structure?.scenes[0]?.id,focus=false;
  const select=(id,e)=>{selection=e?.shiftKey||e?.ctrlKey?selection.includes(id)?selection.filter(x=>x!==id):[...selection,id]:[id];draw();};
  function apply(change){
    editor.change(()=>{const a=doc.structure ||= structure();change(a);},{structureOnly:true});
    draw();
  }
  const move=(p,dx,dy)=>apply(a=>{
    const ids=new Set(selection.includes(p.id)?selection:[p.id]);
    for(const x of a.items)if(!x.fixed&&(ids.has(x.id)||ids.has(x.zone)&&!a.items.find(z=>z.id===x.zone)?.fixed)){
      x.x=clamp(x.x+dx);x.y=clamp(x.y+dy);x.fixed=true;
    }
  });
  function draw(){
    const a=doc.structure||structure(),{all,title}=indexOfStructure(a);
    selection=selection.filter(id=>all.has(id));
    const chosen=selection.map(id=>all.get(id)),p=chosen[0],parts=chosen.filter(x=>!x.from);
    const cur=a.scenes.find(s=>s.id===current)||a.scenes[0],i=a.scenes.indexOf(cur);
    const edit=(x,k,v)=>apply(()=>{x[k]=v;if(all.has(x.id))reviewRefs(a,[x.id]);});
    const input=(x,k,max=80,area=false)=>{
      const el=h(area?'textarea':'input',{maxlength:max,value:x[k],rows:3,'aria-label':L(k)});
      el.oninput=()=>editor.change(()=>{x[k]=el.value;if(all.has(x.id))reviewRefs(a,[x.id]);},{key:'map'+x.id+k,typing:true,structureOnly:true});
      el.onblur=()=>{if(!dlg.open)return;requestAnimationFrame(()=>{if(dlg.open&&canvas.firstChild===prior)renderMap();});const prior=canvas.firstChild;};
      return field(k,el);
    };
    const pick=(x,k,values)=>field(k,choose(k,values,x[k],v=>edit(x,k,v)));
    const addScene=(copy=false)=>apply(a=>{
      const next=copy?{...structuredClone(cur),id:uid('s')}:scene(L('scene')+' '+(a.scenes.length+1));
      current=next.id;a.scenes.splice(i+1,0,next);selection=[];
    });
    const pushMarks=parallel=>apply(a=>{
      const target=cur||scene(L('scene')+' 1');if(!cur){a.scenes.push(target);current=target.id;}
      renumber(target.marks);let n=target.marks.at(-1)?.beat||0;
      for(const id of selection)target.marks.push(mark(id,parallel?Math.max(1,n):++n));
      selection=[];
    });
    const arrange=()=>{
      const plan=structuredClone(a),fixed=plan.items.filter(p=>p.fixed);
      let j=0;const width=Math.max(4,Math.ceil(Math.sqrt(plan.items.length)));
      for(const p of plan.items)if(!p.fixed){
        let z;do{z={x:(j%width)*295,y:Math.floor(j++/width)*180};}while(fixed.some(f=>Math.abs(f.x-z.x)<200&&Math.abs(f.y-z.y)<110));
        p.x=z.x;p.y=z.y;
      }
      if(plan.items.some(p=>p.y>20000))return toast(t('out.big'));
      const box=modal(L('arrange'),diagram(plan,()=>{}).svg,[action('confirm',()=>{apply(a=>a.items=plan.items);box.close();})],{wide:true});
    };
    const duplicate=()=>apply(a=>{
      const map=new Map(parts.map(x=>[x.id,uid('p')]));
      const wires=a.wires.filter(w=>map.has(w.from)&&map.has(w.to));
      if(wires.length+a.wires.length>limits.wires)return toast(t('out.big'));
      a.items.push(...parts.map(x=>({...x,id:map.get(x.id),zone:map.get(x.zone)||x.zone,x:clamp(x.x+35),y:clamp(x.y+90)})));
      a.wires.push(...wires.map(w=>({...w,id:uid('w'),from:map.get(w.from),to:map.get(w.to)})));selection=[...map.values()];
    });
    const del=()=>apply(a=>{
      reviewRefs(a,selection);const ids=new Set(selection);
      a.items=a.items.filter(x=>!ids.has(x.id));for(const x of a.items)if(ids.has(x.zone))x.zone='';
      a.wires=a.wires.filter(w=>!ids.has(w.id)&&!ids.has(w.from)&&!ids.has(w.to));
      selection=[];
    });
    const changeOrder=(rows,k,d)=>apply(()=>{rows.splice(k+d,0,rows.splice(k,1)[0]);});
    const bounded=(key,rows,k,d)=>action(key,()=>changeOrder(rows,k,d),{disabled:!rows[k+d]});
    const add=()=>apply(a=>{const x=item(L('part')+' '+(a.items.length+1),a.items.length);a.items.push(x);selection=[x.id];});
    const link=(from,to)=>apply(a=>{const w=wire(from,to,L('request'));a.wires.push(w);selection=[w.id];});
    function renderMap(){
      const map=diagram(a,select,move);
      map.highlight(selection.length?selection.map(ref=>mark(ref)):cur?.marks||[]);
      if(focus&&selection.length)map.frame(selection);put(canvas,map.svg);
    }
    renderMap();
    put(tools,action('draft',()=>draft(b=>apply(a=>appendDraft(a,b)),true)),action('addPart',add,{disabled:a.items.length>=limits.items}),
      action('arrange',arrange),action('focus',()=>{focus=true;renderMap();}),action('reset',()=>{focus=false;renderMap();}),
      btn(t('undo'),{class:'small',disabled:!editor.undo.length,onclick:()=>{editor.back();draw();}}),
      btn(t('ed.redo.tip'),{class:'small',disabled:!editor.redo.length,onclick:()=>{editor.forth();draw();}}),
      action('play',()=>play(doc,cur?.id),{class:'main',disabled:!doc.structure}));
    put(nav,choose('scene',a.scenes.length?a.scenes.map((s,i)=>[s.id,(i+1)+' · '+s.name]):[['',L('scene')]],cur?.id,v=>{current=v;selection=[];draw();}),
      action('addScene',()=>addScene(),{disabled:a.scenes.length>=limits.scenes}),
      cur&&[bounded('up',a.scenes,i,-1),bounded('down',a.scenes,i,1),action('cloneScene',()=>addScene(true),{disabled:a.scenes.length>=limits.scenes}),
        action('delScene',()=>apply(()=>{a.scenes.splice(i,1);current=a.scenes[Math.max(0,i-1)]?.id;}))]);
    const entries=a.items.map((x,i)=>[x.id,(i+1)+' · '+x.name]);
    const room=(cur?.marks.length||0)+selection.length<=limits.marks;
    put(side,choose('select',[['',L('select')],...entries,...a.wires.map(w=>[w.id,title(w.id)])],p?.id||'',v=>select(v)),
      p?[row(action('capture',()=>pushMarks(false),{disabled:!room,class:'main'}),cur&&action('parallel',()=>pushMarks(true),{disabled:!room}),action('clear',()=>{selection=[];draw();})),
        chosen.length===1?[input(p,'name',p.from?120:80),pick(p,'role',options(p.from?relations:p.zone?roles.slice(0,-1):a.items.some(x=>x.zone===p.id)?['zone']:roles)),
          p.from?[pick(p,'from',entries),pick(p,'to',entries),action('reverse',()=>apply(()=>{[p.to,p.from]=[p.from,p.to];reviewRefs(a,[p.id]);}))]:
          [a.wires.length<limits.wires&&choose('connect',[['',L('connect')],...entries],'',v=>v&&link(p.id,v)),
          input(p,'detail',400,true),p.role==='zone'?check('folded',p.folded,v=>edit(p,'folded',v)):pick(p,'zone',[['','—'],...a.items.filter(x=>x.role==='zone').map(x=>[x.id,x.name])]),
          check('fixed',p.fixed,v=>edit(p,'fixed',v)),row(...['x','y'].map(k=>field(k,h('input',{type:'number',value:p[k],onchange:e=>edit(p,k,clamp(+e.target.value))}))))]]:
          [chosen.map(x=>title(x.id)).join(' · '),row(parts.length===2&&a.wires.length<limits.wires&&action('connect',()=>link(parts[0].id,parts[1].id)),
          ...['x','y'].flatMap(k=>['align','space'].map(op=>action(op+k,()=>apply(()=>{
            const l=parts.sort((a,b)=>a[k]-b[k]);const start=l[0][k],span=l.at(-1)[k]-start;
            l.forEach((x,j)=>{if(!x.fixed)x[k]=op==='align'?start:clamp(start+span*j/(l.length-1));});
          }),{disabled:parts.length<2}))))],
        row(parts.length>0&&action('duplicate',duplicate,{disabled:a.items.length+parts.length>limits.items}),action('remove',del))]:
        [h('p.dim',null,L('studioHelp')),cur&&[
          cur.review&&check('review',true,v=>edit(cur,'review',v)),
          input(cur,'name'),input(cur,'question',300),input(cur,'conclusion',400),pick(cur,'source',options(sources)),input(cur,'evidence',2000,true),
          pick(cur,'step',[['','—'],...doc.nodes.filter(x=>x.kind!=='note').map(x=>[x.id,x.title])]),
          h('details',null,h('summary',null,L('teacher')),input(cur,'time',40),input(cur,'notes',2000,true)),
          cur.marks.map((m,j)=>h('div.beat',null,h('b',null,m.beat+' · '+title(m.ref)),row(
            choose('state',options(states),m.state,v=>edit(m,'state',v)),
            action('remove',()=>apply(()=>{cur.marks.splice(j,1);renumber(cur.marks);})),
            j>0&&check('parallel',m.beat===cur.marks[j-1].beat,v=>apply(()=>{renumber(cur.marks);for(const x of cur.marks.slice(j))x.beat+=v?-1:1;})),
            j>0&&action('up',()=>apply(()=>{const prev=cur.marks[j-1];[prev.ref,m.ref]=[m.ref,prev.ref];[prev.state,m.state]=[m.state,prev.state];})))))]]);
  }
  draw();dlg.addEventListener('close',()=>editor.flush());
}
