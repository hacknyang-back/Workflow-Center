import { h, s, btn, modal, put } from './dom.js';
import { t } from './i18n.js';
import { indexOfStructure, firstDifference } from './structure.js';

export const L = k=>t('lab.' + k);
export const action=(k,onclick,props={})=>btn(L(k),{class:'small',onclick,'data-lab':k,...props});
export const choose=(k,values,value,fn)=>h('select',{'aria-label':L(k),onchange:e=>fn(e.target.value)},
  values.map(([v,label])=>h('option',{value:v,selected:v===value},label)));
const short=(name,n)=>name.length>n?name.slice(0,n-1)+'…':name;
const symbols={service:'◇',data:'▤',queue:'≫',person:'♙',external:'↗',device:'▣',zone:'▧'};
const box=items=>{
  if(!items.length)return [0,0,700,450];
  const x=items.map(p=>p.x),y=items.map(p=>p.y);
  return [Math.min(...x)-125,Math.min(...y)-140,Math.max(...x)-Math.min(...x)+250,Math.max(...y)-Math.min(...y)+280];
};

// Geometry stays mounted as the instructor moves between beats.
export function diagram(a,select,move){
  const {parts,title,all}=indexOfStructure(a), nodes=new Map(), lanes=new Map();
  const svg=s('svg',{class:'architecture',role:'group','aria-label':L('map')});
  const visible=p=>parts.get(p?.zone)?.folded?parts.get(p.zone):p;
  const shown=a.items.filter(p=>visible(p)===p);
  const frame=(ids=[])=>{
    const points=ids.flatMap(id=>{const w=all.get(id);return w?.from?[parts.get(w.from),parts.get(w.to)]:[parts.get(id)];}).filter(Boolean).map(visible);
    svg.setAttribute('viewBox',box(points.length?points:shown).join(' '));
  };
  frame();
  function group(p){
    const g=s('g',{'data-ref':p.id,tabindex:0,role:'button','aria-label':title(p.id)},s('title',{},title(p.id)));
    nodes.set(p.id,g);svg.append(g);
    g.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();select(p.id,e);}});
    let drag=false;
    g.addEventListener('click',e=>{if(!drag)select(p.id,e);drag=false;});
    if(move&&!p.from&&!p.fixed)g.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      const scale=svg.getScreenCTM().a;
      g.setPointerCapture(e.pointerId);
      const dx=f=>Math.round((f.clientX-e.clientX)/scale),dy=f=>Math.round((f.clientY-e.clientY)/scale);
      g.onpointermove=f=>{if(Math.abs(dx(f))+Math.abs(dy(f))>4)drag=true;if(drag)g.setAttribute('transform','translate('+dx(f)+' '+dy(f)+')');};
      g.onpointercancel=g.onpointerup=f=>{g.onpointermove=null;g.removeAttribute('transform');if(drag&&f.type==='pointerup')move(p,dx(f),dy(f));g.onpointercancel=g.onpointerup=null;};
    });
    return g;
  }
  for(const z of shown.filter(x=>x.role==='zone'&&!x.folded)){
    const [x,y,w,height]=box([z,...shown.filter(p=>p.zone===z.id)]);
    svg.append(s('rect',{x:x+12,y:y+65,width:w-24,height:height-130,rx:18,class:'boundary'}));
  }
  for(const w of a.wires){
    const p=visible(parts.get(w.from)),q=visible(parts.get(w.to)); if(!p||!q||p===q&&w.from!==w.to)continue;
    const k=[p.id,q.id].sort().join('/'),i=lanes.get(k)||0;lanes.set(k,i+1);
    const g=group(w),dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy)||1;
    const offset=(i%2?-1:1)*(22+Math.floor(i/2)*28)*(p.id<q.id?1:-1);
    const cx=(p.x+q.x)/2-offset*dy/len,cy=(p.y+q.y)/2+offset*dx/len;
    const end=r=>{const x=cx-r.x,y=cy-r.y,scale=Math.max(Math.abs(x)/93,Math.abs(y)/41,1);return [r.x+x/scale,r.y+y/scale];};
    const [x,y]=end(p),[u,v]=end(q),self=p===q;
    const d=self?'M'+p.x+' '+(p.y-40)+' c-125 -110 120 -110 45 0':'M'+x+' '+y+' Q'+cx+' '+cy+' '+u+' '+v;
    const angle=self?125:Math.atan2(v-cy,u-cx)*180/Math.PI;
    g.append(s('path',{d,class:'bridge'}),s('path',{d,class:'shaft','stroke-dasharray':['depends','belongs'].includes(w.role)?'7 4':null}),
      s('path',{d:'M-12 -6L0 0L-12 6Z',transform:'translate('+(self?p.x+45:u)+' '+(self?p.y-40:v)+') rotate('+angle+')'}),
      s('text',{x:self?p.x:(x+2*cx+u)/4,y:self?p.y-110:(y+2*cy+v)/4-6,class:'wiretext'},short(w.name||L(w.role),10)));
  }
  for(const p of shown){
    const g=group(p);
    g.append(s('rect',{x:p.x-90,y:p.y-39,width:180,height:78,rx:p.role==='person'?38:p.role==='data'?22:9}),
      s('text',{x:p.x,y:p.y-9,class:'parttype'},symbols[p.role]+' '+L(p.role)+(p.fixed?' ⌖':'')+(p.folded?' +':'')),
      s('text',{x:p.x,y:p.y+18,class:'partname'},short(p.name,11)));
  }
  function highlight(marks){
    const hot=new Map();
    for(const m of marks){
      const put=k=>{if(hot.get(k)!=='fail')hot.set(k,m.state);};
      put(m.ref);const w=links.get(m.ref);
      for(const k of w?[w.from,w.to]:[m.ref])put(visible(parts.get(k))?.id);
    }
    for(const [k,g] of nodes){
      const cls=hot.has(k)?'hot '+hot.get(k):marks.length?'quiet':'';
      if(g.getAttribute('class')!==cls)g.setAttribute('class',cls);
    }
  }
  const links=new Map(a.wires.map(w=>[w.id,w]));
  return {svg,frame,highlight};
}
export function play(doc,start='',jump){
  const a=doc.structure,{all,title}=indexOfStructure(a),scenes=a.scenes;
  let at=scenes.findIndex(x=>x.id===start),beat=0,inspect='',compare='',zoom=[],probing=false;
  const side=h('article.labside',{'aria-live':'polite'}), nav=h('div.labrow'), top=h('div.labrow');
  const inspectItem=id=>{inspect=id;draw();};
  const map=diagram(a,inspectItem);
  const dlg=modal(doc.title,h('div.labwrap',null,top,h('div.labgrid',null,map.svg,side),nav));
  dlg.classList.add('labdialog');
  const beats=()=>[...new Set(scenes[at]?.marks.map(m=>m.beat))].sort((x,y)=>x-y);
  const go=(i,b=0)=>{at=i;beat=b;inspect='';if(probing){map.frame(zoom);probing=false;}draw();};
  const resume=()=>go(at,beat);
  function next(n){
    if(inspect){resume();return;}
    const b=beats();
    if(n>0&&beat+1<b.length)go(at,beat+1);
    else if(n>0&&at+1<scenes.length)go(at+1);
    else if(n<0&&beat>0)go(at,beat-1);
    else if(n<0&&at>=0){at--;go(at,Math.max(0,beats().length-1));}
  }
  function draw(){
    const cur=scenes[at],times=beats(),now=times[beat],marks=cur?.marks.filter(m=>m.beat===now)||[],other=scenes.find(x=>x.id===compare);
    const diff=other&&cur&&firstDifference(other,cur);
    map.highlight(inspect?[{ref:inspect,state:'unknown'}]:marks);
    const picker=[['',L('all')],...scenes.map((x,i)=>[x.id,(i+1)+' · '+x.name])];
    put(top,choose('scene',picker,cur?.id||'',v=>go(scenes.findIndex(x=>x.id===v))),
      action('focus',()=>{if(inspect){probing=true;return map.frame([inspect]);}zoom=marks.map(m=>m.ref);map.frame(zoom);}),
      action('reset',()=>{zoom=[];map.frame();}),action('all',()=>{zoom=[];map.frame();go(-1);}),
      cur&&choose('compare',[['',L('compare')],...picker.slice(1)],compare,v=>{compare=v;draw();}),
      other&&cur&&action('swap',()=>{compare=cur.id;go(scenes.indexOf(other),Math.min(beat,Math.max(0,new Set(other.marks.map(m=>m.beat)).size-1)));}));
    const list=(rows)=>rows.map(x=>h('button.link',{type:'button',onclick:()=>{inspect=x.id;draw();}},L(x.role)+' · '+title(x.id)));
    const p=all.get(inspect);
    put(side,p?[action('return',resume),h('h2',null,title(p.id)),L(p.role),h('p',null,p.detail),list(a.wires.filter(w=>w.from===inspect||w.to===inspect))]:
      cur?[h('small.dim',null,(at+1)+' / '+scenes.length+' · '+L(cur.source)),h('h2',null,cur.name),cur.review&&h('p.warn',null,L('review')),
        cur.question&&h('h3',null,cur.question),
        other&&h('p.warn',null,L('difference')+' · '+(diff==='evidence'?L('evidence'):diff||'—')),
        times.map((b,i)=>i<=beat&&h('div.beat',{class:i===beat?'active':''},h('b',null,b+' · '+(cur.marks.filter(m=>m.beat===b).length>1?L('parallel'):L('order'))),
          cur.marks.filter(m=>m.beat===b).map(m=>h('button.link',{onclick:()=>{inspect=m.ref;draw();}},L(m.state)+' · '+title(m.ref))))),
        beat+1>=times.length&&(cur.evidence||cur.conclusion)&&h('details',null,h('summary',null,L('reveal')),h('b',null,cur.conclusion),h('p',null,cur.evidence)),
        cur.step&&jump&&action('practice',()=>{dlg.close();jump(cur.step);})]:
      [h('h2',null,L('map')),h('p.dim',null,L(scenes.length?'mapHint':'mapEmpty')),list(a.items),list(a.wires)]);
    if(cur&&!p&&beat>0&&side.scrollHeight>side.clientHeight){
      const active=side.querySelector('.active');
      if(active)side.scrollTop=Math.max(0,active.offsetTop+active.offsetHeight-side.clientHeight+8);
    }else side.scrollTop=0;
    const key=document.activeElement?.dataset.lab;
    put(nav,action('first',()=>go(scenes.length?0:-1)),action('prev',()=>next(-1)),h('b',null,(at+1)+' / '+scenes.length),
      action('next',()=>next(1),{class:'main',disabled:at===scenes.length-1&&beat+1>=times.length&&!inspect}),
      action('list',()=>{const box=modal(L('orderHelp'),scenes.map((x,i)=>h('div.beat',null,btn((i+1)+' · '+x.name,{onclick:()=>{box.close();go(i);}}),x.marks.map((m,j)=>h('button.link',{onclick:()=>{box.close();go(i,[...new Set(x.marks.map(y=>y.beat))].indexOf(m.beat));}},m.beat+(x.marks[j-1]?.beat===m.beat?' '+L('parallel'):'')+' · '+title(m.ref)+' · '+L(m.state))))));}));
    if(key)nav.querySelector('[data-lab="'+key+'"]')?.focus();
  }
  dlg.addEventListener('keydown',e=>{
    if(e.target.matches('input,select,textarea')||e.isComposing)return;
    const k=e.key;if(!['ArrowRight','PageDown','ArrowLeft','PageUp','Home','End'].includes(k))return;
    e.preventDefault();if(k==='Home')go(scenes.length?0:-1);else if(k==='End'){zoom=[];go(-1);}else next(['ArrowRight','PageDown'].includes(k)?1:-1);
  });
  draw();return dlg;
}
