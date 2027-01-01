// Relationships never enter the task graph. Stages sharing a beat happen together.
import { uid, isId } from './model.js';
import { t } from './i18n.js';

export const roles = ['service','person','device','data','queue','external','zone'];
export const relations = ['request','response','depends','belongs','handoff'];
export const states = ['unknown','ok','fail'];
export const sources = ['example','measurement','imported','estimate','unknown'];
export const limits = { items: 1000, wires: 2000, scenes: 300, marks: 200 };
export const structure = () => ({ edition: uid('v'), items: [], wires: [], scenes: [] });
export const item = (name, i) => ({ id: uid('p'), name, role: 'service', detail: '', x: (i%4+4*Math.floor(i/400))*295, y: Math.floor(i%400/4)*180, zone: '', fixed: false, folded: false });
export const wire = (from,to,name) => ({ id: uid('w'), from, to, name, role:'request' });
export const scene = (name) => ({ id: uid('s'), name, question:'', conclusion:'', evidence:'', source:'example', notes:'', time:'', step:'', marks:[], review:false });
export const mark = (ref,beat=1,state='unknown') => ({ref,beat,state});
function invalid(){ throw Error(t('bad.format')); }
const list = (rows,max) => Array.isArray(rows) && rows.length<=max ? rows : invalid();
const one = (k,choices) => choices.includes(k) ? k : invalid();
const id = k => isId(k) ? k : invalid();
export function readStructure(raw,doc,{str,num}) {
  const ids = new Set(), unique = k => ids.has(id(k)) ? invalid() : (ids.add(k), k);
  const a = {edition:id(raw.edition)};
  a.items = list(raw.items,limits.items).map(x=>({
    id:unique(x?.id), name:str(x.name,80), detail:str(x.detail,400,true), role:one(x.role,roles),
    x:num(x.x,0), y:num(x.y,0), zone:x.zone?id(x.zone):'', fixed:x.fixed===true, folded:x.folded===true
  }));
  const parts = new Map(a.items.map(x=>[x.id,x]));
  for(const x of a.items) if(x.zone && (x.role==='zone'||parts.get(x.zone)?.role!=='zone')) invalid();
  a.wires=list(raw.wires,limits.wires).map(w=>{
    if(!parts.has(w?.from)||!parts.has(w?.to)) invalid();
    return {id:unique(w.id),name:str(w.name,120),from:w.from,to:w.to,role:one(w.role,relations)};
  });
  const refs = new Set(ids), steps=new Set(doc.nodes.map(n=>n.id));
  a.scenes=list(raw.scenes,limits.scenes).map(s=>{
    if(!s)invalid();const marks=list(s?.marks,limits.marks).map(m=>mark(id(m?.ref),Number.isInteger(m.beat)&&m.beat>0&&m.beat<=limits.marks?m.beat:invalid(),one(m.state,states)));
    if(marks.some((m,i)=>i>0&&m.beat<marks[i-1].beat))invalid();
    const step=s.step?id(s.step):'';
    return {id:unique(s.id), name:str(s.name,80),question:str(s.question,300),conclusion:str(s.conclusion,400),
      evidence:str(s.evidence,2000,true),source:one(s.source,sources),notes:str(s.notes,2000,true),time:str(s.time,40),
      step,marks,review:s.review===true || !!step&&!steps.has(step)||marks.some(m=>!refs.has(m.ref))};
  });
  return a;
}

export function indexOfStructure(a){
  const parts=new Map(a.items.map(x=>[x.id,x])), all=new Map([...parts,...a.wires.map(w=>[w.id,w])]);
  const label=k=>parts.get(k)?.name || '?';
  const title=k=>{const w=all.get(k);return w?.from ? label(w.from)+' → '+label(w.to)+' · '+w.name : label(k);};
  return {parts,all,title};
}
export function reviewRefs(a,keys) {
  const changed=new Set(keys);
  for(const x of a.items) if(changed.has(x.zone)) changed.add(x.id);
  for(const w of a.wires) if(changed.has(w.from)||changed.has(w.to)) changed.add(w.id);
  for(const s of a.scenes) if(s.marks.some(m=>changed.has(m.ref))) s.review=true;
}
export function firstDifference(x,y){
  const groups=s=>{const a=[];for(const m of s.marks)(a[m.beat-1]||=[]).push(m.ref+' '+m.state);return a;};
  const a=groups(x),b=groups(y);
  for(let i=0;i<Math.max(a.length,b.length);i++) if(String(a[i]?.sort())!==String(b[i]?.sort()))return i+1;
  return x.evidence!==y.evidence||x.conclusion!==y.conclusion?'evidence':0;
}
export function structureDiff(a=structure(),b=structure()){
  const all=x=>new Map([...x.items,...x.wires,...x.scenes].map(p=>[p.id,p]));
  const from=all(a), to=all(b), result=[];
  for(const [k,v] of from)if(!to.has(k))result.push(['gone',v.name]);
  for(const [k,v] of to)if(!from.has(k))result.push(['new',v.name]);else if(Object.keys({...from.get(k),...v}).some(f=>JSON.stringify(v[f])!==JSON.stringify(from.get(k)[f])))result.push(['changed',v.name]);
  return result;
}

// Explicit draft only. Every repeated name must be confirmed in the identity list.
export function parseStructure(text){
  const a=structure(), names=new Map(), rows=[], errors=[];
  if(text.length>60000) return {errors:[[1,t('out.big')]]};
  let fence='';
  for(const [i,line] of text.replace(/\r\n?/g,'\n').split('\n').entries()){
    const l=line.trim(); if(!l)continue;
    if(/^(\x60{3,}|~{3,})/.test(l)){fence=fence===l[0]?'':fence||l[0];errors.push([i+1,line]);continue;}
    const m=!fence&&/^([^:<>]+?)\s*->\s*([^:<>]+?)\s*:\s*(.+)$/.exec(l);
    if(!m||m.slice(1).some(v=>!v.trim())||m[1].length>80||m[2].length>80||m[3].length>120||
      /[\x60;$|=&\\]|->.*->|^(?:curl|echo|cmd|powershell|sudo|docker|npm|git|ssh|python|node)\s/i.test(l)||
      names.size>=limits.items-1||a.wires.length>=limits.wires){errors.push([i+1,line]);continue;}
    const get=v=>{const name=v.trim().normalize('NFC');if(!names.has(name)){const p=item(name,names.size);names.set(name,p);a.items.push(p);}return names.get(name).id;};
    const w=wire(get(m[1]),get(m[2]),m[3].trim());a.wires.push(w);rows.push([i+1,line]);
  }
  return {a,rows,errors};
}
export function appendDraft(a,b){
  if(a.items.length+b.items.length>limits.items||a.wires.length+b.wires.length>limits.wires)invalid();
  const dy=a.items.length?Math.max(...a.items.map(x=>x.y))+180:0;
  if(b.items.some(x=>x.y+dy>20000))invalid();
  a.items.push(...b.items.map(x=>({...x,y:x.y+dy})));a.wires.push(...b.wires);
}
