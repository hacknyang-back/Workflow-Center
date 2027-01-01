import { h, modal } from './dom.js';
import { activeNodes } from './model.js';
import { L, action, play, choose } from './stage.js';
import { t } from './i18n.js';

export const duties=['owner','before','expected','rollback','nextCheck'];
export function exercise(reader,n){
  const scene=reader.doc.structure?.scenes.find(x=>x.step===n.id);
  if(!reader.doc.structure)return null;
  const saved=reader.part.observations?.[n.id]||{};
  const set=(key,v)=>reader.change(r=>{const note=(r.observations ||= {})[n.id] ||= {};note[key]=v;},{quiet:key!=='status'});
  const input=k=>h('label.labfield',null,L(k==='next'?'followup':k),h('textarea',{rows:2,maxlength:k==='reason'?400:300,value:saved[k]||'',oninput:e=>set(k,e.target.value)}));
  return h('section.beat',null,scene&&action('play',()=>{reader.stop();play(reader.doc,scene.id,id=>reader.go(id));}),
    n.handoff&&duties.map(k=>n.handoff[k]&&h('div',null,h('b',null,L(k)),' · '+n.handoff[k])),
    h('details',{open:!!saved.status},h('summary',null,L('observe')),h('p.dim',null,L('selfReport')),input('prediction'),
      choose('state',[['','—'],...['observed','unknown','help'].map(k=>[k,L(k)])],saved.status||'',v=>set('status',v)),
      input('reason'),input('stop'),input('next')));
}

export function summarize(doc,runs){
  const rows=new Map(doc.nodes.filter(n=>n.kind!=='note').map(n=>[n.id,{n,reached:0,blocked:0,recovered:0,missing:0,other:0,unseen:0}]));
  const seen=new Set();let submitted=0,pending=0;
  for(const r of runs){
    if(seen.has(r.id))continue;seen.add(r.id);
    if(!(r.sent>'1971')){pending++;continue;}submitted++;
    const path=new Set(activeNodes(doc,r.picks).map(n=>n.id));
    for(const [id,row] of rows){
      if(!path.has(id)){row.other++;continue;}
      if(!r.seen[id]){row.unseen++;continue;}
      row.reached++;
      const quizzes=row.n.blocks.filter(b=>b.type==='quiz'&&!b.deferred);
      const wrong=quizzes.some(q=>Number.isInteger(r.answers[q.id])&&r.answers[q.id]!==q.answer);
      const retry=quizzes.some(q=>r.attempts?.[q.id]?.some(x=>x!==q.answer)&&r.answers[q.id]===q.answer);
      const unresolved=wrong||r.stuck?.[id]||['unknown','help'].includes(r.observations?.[id]?.status);
      if(unresolved||retry)row.blocked++;
      if(retry&&!unresolved)row.recovered++;
      if(quizzes.some(q=>!Number.isInteger(r.answers[q.id])))row.missing++;
    }
  }
  return {submitted,pending,rows:[...rows.values()].sort((a,b)=>b.blocked-a.blocked)};
}
export function results({doc,runs,archived},app){
  const {submitted,pending,rows}=summarize(doc,runs);
  const dlg=modal(L('analysis'),[h('p',null,L('received')+' '+submitted+' · '+L('pending')+' '+pending+' · '+L('archive')+' '+archived),
    h('p.dim',null,L('denominator')),action('cohort',async e=>{
      const button=e.currentTarget;button.disabled=true;
      try {
        const original=await app.get(doc.id);
        if(!original)return;
        const id=await app.copy(original,false);
        if(id){dlg.close();await app.edit(id);}
      }finally{button.disabled=false;}
    }),
    rows.map(r=>{
      const scene=doc.structure.scenes.find(x=>x.step===r.n.id);
      return h('div.beat',null,h('b',null,r.n.title),t('lab.stats',r),scene&&action('play',()=>play(doc,scene.id)));
    })],null,{wide:true});
}
