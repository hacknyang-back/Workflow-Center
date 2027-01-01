import test from 'node:test';
import assert from 'node:assert/strict';
import { blankDoc, blankNode, blankRun, normalize, progress, walk, needsRetry } from '../src/model.js';
import { parseStructure,appendDraft,structure,scene,mark,indexOfStructure,reviewRefs,firstDifference,structureDiff,wire } from '../src/structure.js';
const build=()=>{
 const d=blankDoc();d.structure=structure();d.nodes.push(blankNode());
 d.nodes[0].blocks.push({id:'q',type:'quiz',options:['A','B'],answer:0});
 return d;
};
test('구조 연결과 왕복은 과제와 탐색을 늘리지 않고 발표 참조는 채점하지 않는다',()=>{
 const d=build(),r=blankRun(),a=d.structure;
 const before=progress(d,r).total;
 appendDraft(a,parseStructure('브라우저 -> 주문 API : 요청\n주문 API -> DB : 읽기\nDB -> 주문 API : 응답').a);
 a.scenes.push({...scene('1'),step:d.nodes[0].id,marks:a.wires.map((w,i)=>mark(w.id,i+1))});
 const after=normalize(d);
 assert.equal(after.v,4);assert.equal(walk(after,r).length,1);assert.equal(progress(after,r).total,before);
 assert.deepEqual(r.answers,{});assert.deepEqual(r.seen,{});
 a.items[1].name='변경';reviewRefs(a,[a.items[1].id]);
 assert.match(indexOfStructure(a).title(a.wires[0].id),/변경/);assert.ok(a.scenes[0].review);
 assert.equal(structureDiff(after.structure,a).length,2);
 const s=structuredClone(a.scenes[0]);s.marks[1].state='fail';assert.equal(firstDifference(s,a.scenes[0]),2);
});
test('초안 오류에 행과 원문을 남기며 기존 구조와 자동 병합하지 않는다',()=>{
 const raw='a -> b : call';const {a}=parseStructure(raw);appendDraft(a,parseStructure(raw).a);
 assert.equal(a.items.length,4);
 assert.deepEqual(parseStructure('~~~\n'+raw+'\n~~~\n글 -> 문장\na -> b -> c : ?').errors.map(x=>x[0]),[1,2,3,4,5]);
 const d=build();d.structure=a;a.wires.push(wire('absent','x',''));assert.throws(()=>normalize(d));a.wires.pop();a.items.push(a.items[0]);assert.throws(()=>normalize(d));
});
test('회신형 자료는 오답을 추측하지 않는다',()=>{
 const d=build();d.nodes[0].blocks[0].deferred=true;
 const n=normalize(d).nodes[0];assert.ok(!('answer' in n.blocks[0]));assert.equal(needsRetry(n,{answers:{q:1}}),false);
});
