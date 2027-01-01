import test from 'node:test';
import assert from 'node:assert/strict';
import { lesson } from '../src/examples/lessons.js';
import { normalize, blankRun, normalizeRun, sameEdition, moveChoice, progress, activeNodes } from '../src/model.js';
import { studentCopy } from '../src/publication.js';
import { toHtml,readFile,toPlain } from '../src/share.js';
import { toRunFile } from '../src/runfile.js';
import { summarize } from '../src/exercise.js';
import { studentScenes,dimensions } from '../src/material.js';
test('세 수업의 구조와 단계는 편집 파일과 수신자 사본에서 왕복한다',()=>{
 for(let i=0;i<3;i++){
  const d=lesson(i);assert.deepEqual(toPlain(d),d);
  assert.ok(d.structure.scenes.every(s=>d.nodes.some(n=>n.id===s.step)));
  assert.deepEqual(normalize(studentCopy(d)).nodes.map(n=>n.id),d.nodes.map(n=>n.id));
 }
 const d=lesson(2),a=d.nodes[1],choices=d.edges.filter(e=>e.from===a.id);
 for(const e of choices){const path=activeNodes(d,{[a.id]:e.id});assert.equal(path.length,4);assert.equal(path.at(-1).id,d.nodes.at(-1).id);}
});
test('학생 HTML과 편집 사본과 회신에 정답, 메모, 비공개 경로, 첨부, 진도가 없다',()=>{
 const d=lesson(1),q=d.nodes[1].blocks.find(x=>x.type==='quiz');
 d.folder='PRIVATE_FOLDER';d.run={name:'PRIVATE_NAME'};d.vars=[{name:'x',value:'PRIVATE_UNUSED'}];
 q.why='PRIVATE_FEEDBACK';d.nodes[0].private=true;d.nodes[0].title='PRIVATE_STEP';
 d.nodes[1].blocks.push({type:'file',name:'PRIVATE_IMAGE.png',file:'PRIVATE_FILE',id:'u1'});
 d.edges[0].label='PRIVATE_EDGE';d.structure.scenes[1].notes='PRIVATE_NOTE';d.structure.scenes[1].time='PRIVATE_TIME';
 d.structure.scenes[1].conclusion='PRIVATE_SOLUTION';d.structure.scenes[1].evidence='PRIVATE_DATA';
 const copy=studentCopy(d),html=toHtml('<script type="application/json" id="flow-data">__DATA__</script>','',copy);
 const run=toRunFile(copy,null,{...blankRun('PRIVATE_NAME'),answers:{[q.id]:0},observations:{[d.nodes[1].id]:{reason:'PRIVATE_NOTE'}}},{name:false});
 for(const s of [html,JSON.stringify(toPlain(copy)),JSON.stringify(run)])assert.doesNotMatch(s,/PRIVATE_|"answer":/);
 const back=readFile(html);assert.equal(back.doc.nodes[0].blocks.at(-1).deferred,true);
 assert.ok(!back.run&&!back.files.size);assert.equal(studentCopy(d,true).nodes[0].blocks.at(-1).why,'PRIVATE_FEEDBACK');
});
test('응답 ID가 선택지와 함께 이동하고 답을 보내지 않으면 오답으로 보지 않는다',()=>{
 const d=lesson(1),n=d.nodes[1],q=n.blocks.find(x=>x.type==='quiz'),r=blankRun();
 r.answers[q.id]=1;r.attempts={[q.id]:[0,1]};
 assert.equal(sameEdition(r,d),false);
 const sent=toRunFile(d,null,r,{answers:true});
 moveChoice(q,1,0);const a=normalizeRun(sent.run,d);
 assert.ok(sameEdition(sent.run,d));assert.deepEqual(a.attempts[q.id],[1,0]);
 assert.equal(q.answer,0);assert.equal(a.answers[q.id],0);assert.equal(progress(d,a).retry.length,0);
 assert.deepEqual(toRunFile(d,null,a).run.answers,{});
 assert.throws(()=>normalize({...d,nodes:[{...n,blocks:[{...q,keys:['x','x','y']}]}]}));
});
test('중복 제출은 한 번만, 미제출과 미응답은 별도로 센다',()=>{
 const d=lesson(1),n=d.nodes[1],q=n.blocks.find(x=>x.type==='quiz');
 const r={...blankRun(),seen:{[n.id]:'x'},sent:'2027',answers:{[q.id]:1},attempts:{[q.id]:[0,1]}};
 const stats=summarize(d,[r,r,blankRun(),{...r,id:'other',answers:{},attempts:{}}]);
 const row=stats.rows.find(x=>x.n===n);assert.equal(stats.submitted,2);assert.equal(stats.pending,1);
 assert.deepEqual([row.recovered,row.blocked,row.reached,row.missing],[1,1,2,1]);
});
test('SCC 학생 본문의 순서와 명령을 보존하고 다른 경로를 읽지 않는다',()=>{
 const content='# Project\n'+[1,2,3].map(n=>'## '+n+'. 제목\n\n설명\n\n~~~\necho '+n+'\n~~~\n\n![제목](images/00'+n+'.png)\n\n').join('');
 const scenes=studentScenes(content);assert.deepEqual(scenes.map(x=>x.command),['echo 1','echo 2','echo 3']);
 for(const name of ['../001.png','https://host/001.png','images/%2e/001.png','images/001.svg','images/002.png','images/link/001.png'])assert.throws(()=>studentScenes(content.replace('images/001.png',name)));
 assert.throws(()=>dimensions(new Uint8Array(120)));
 assert.throws(()=>studentScenes('x'.repeat(200001)));
});
