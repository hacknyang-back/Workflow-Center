// These factories use only author-facing document features.
import { blankDoc, blankNode, blankBlock, link, normalize } from '../model.js';
import { structure,item,wire,scene,mark } from '../structure.js';

export const lessonNames=['주문 조회가 왜 실패했나','Docker 수업을 다음 기수로 넘기기','강의실 준비와 인수인계'];
export function lesson(index){
  const d=blankDoc(lessonNames[index]),a=d.structure=structure();
  const build=(names,edges)=>{
    a.items=names.map(([name,role,detail],i)=>({...item(name,i),role,detail}));
    a.wires=edges.map(([i,j,label,role='request'])=>({...wire(a.items[i].id,a.items[j].id,label),role}));
  };
  const step=(title,text,task,q,owner='',kind='step')=>{
    const n=blankNode(kind,150+d.nodes.length*320,150,title);
    n.blocks.push({...blankBlock('text'),text});
    if(task){const b=blankBlock('tasks');Object.assign(b.tasks[0],{text:task,who:owner,due:0});n.blocks.push(b);}
    if(q)n.blocks.push({...blankBlock('quiz'),q:q[0],options:q[1],answer:q[2],why:q[3]});
    d.nodes.push(n);return n;
  };
  const show=(name,n,order,question,evidence,conclusion,time,notes)=>{
    const s={...scene(name),step:n.id,question,evidence,conclusion,time,notes};
    s.marks=order.map((x,j)=>{const [k,state='ok',beat=j+1]=Array.isArray(x)?x:[x];return mark((typeof k==='string'?a.items[+k]:a.wires[k]).id,beat,state);});
    a.scenes.push(s);
  };
  const chain=()=>d.nodes.slice(1).forEach((n,i)=>link(d,d.nodes[i].id,n.id));
  if(index===0){
    d.summary='5분 실습 · 합성 자료로 요청 한 건을 끝까지 따라가며 결론을 내릴 수 있는 범위를 가려 봅니다. 서버에 접속하거나 설정을 바꾸지 않습니다.';
    build([['브라우저','device','주문 42 조회'],['Nginx','service','요청을 전달하는 프록시'],['주문 API','service','주문 정보를 조회해 응답'],['DB','data','주문 42의 기대 상태는 배송 준비']],
      [[0,1,'HTTPS 조회'],[1,2,'조회 전달'],[2,3,'주문 42'],[3,2,'조회 결과','response'],[2,1,'주문 정보','response'],[1,0,'응답','response']]);
    const n=step('누구에게 요청할까','주문 42를 조회합니다. 브라우저에서 처음 만나는 대상을 예측하고 근거를 남기세요.','직접 접속하는 대상의 역할을 설명했다');
    const normal=step('정상 왕복 따라가기','요청 세 번과 응답 세 번을 손으로 짚으세요. 성공 기준은 HTTP 200과 주문 42의 배송 준비 상태입니다.','응답 방향과 기대값을 확인했다');
    const fail=step('502에서 멈추기','합성 요청 R42가 502를 받았습니다. 가장 먼저 대조할 구간을 선택하고 아직 모르는 사실을 남기세요.','증상과 가설을 나눴다',['가장 먼저 무엇을 확인할까요?',['DB 중단으로 단정한다','같은 요청의 프록시 기록과 전달 대상을 대조한다','방화벽 장애로 확정한다'],1,'502만으로는 원인이 확정되지 않습니다. 프록시가 어느 주소로 연결했는지 먼저 살펴보세요.']);
    const log=step('기록 대조','합성 기록 ① R42 upstream orders:8081 connect refused, status 502. 거부만으로 서비스 중단과 주소 불일치를 구별할 수 있을까요?','요청 번호와 전달 포트를 적었다');
    const port=step('수신 상태 대조','실습 자료 ② R42 시각의 orders 수신 목록은 8080입니다. 설정과 수신 상태를 나란히 놓으세요.','검증되지 않은 대상을 표시했다',['이 요청으로 DB 상태를 확인했나요?',['확인 불가','정상','중단'],0,'API까지 도달하지 못한 요청으로 DB의 상태를 판정할 수 없습니다.']);
    const end=step('복구 확인','가상 설정을 orders:8080으로 고친 뒤 R43 응답은 200, 주문 42는 배송 준비입니다. 두 값이 모두 맞는지 보고 한 문장으로 설명하세요.','같은 주문의 상태까지 확인했다');
    chain();
    show('첫 접점',n,['0','1'],'브라우저가 직접 만나는 대상은 어디일까요?','브라우저의 HTTPS 대상은 Nginx입니다.','프록시 뒤의 서비스는 별도 구간입니다.','0–1분','답을 듣고 나서 근거를 펼치세요.');
    show('정상 조회',normal,[0,1,2,3,4,5],'돌아오는 순서는 어떻게 될까요?','R41 · 200 · 주문 42 · 배송 준비','세 구간의 응답은 반대 방향입니다.','1–2분','학생에게 반환 경로를 짚게 합니다.');
    show('502 응답',fail,[0,[1,'unknown'],[5,'fail']],'502만으로 원인을 알 수 있을까요?','R42 · 브라우저에서 502 관측','실패 지점은 아직 모릅니다.','2–3분','다음 장면으로 가기 전 예측을 받습니다.');
    show('프록시 기록',log,[0,[1,'fail'],[5,'fail']],'프록시는 어디로 연결했나요?','R42 · orders:8081 · connect refused','설정 대상에서 연결 거부. 서비스 상태를 추가로 확인합니다.','3분','정상 조회와 비교합니다.');
    show('수신 포트 확인',port,[['2','ok'],['3','unknown']],'시도한 포트와 수신 포트가 같나요?','R42 시각 · orders LISTEN 8080 · 설정 8081','포트가 다릅니다. 이 요청으로 DB 상태는 확인할 수 없습니다.','3–4분','원인 후보와 확정한 사실을 구분합니다.');
    show('복구 확인',end,[0,1,2,3,4,5],'응답 코드 외에 무엇이 맞아야 하나요?','가상 설정 8080 · R43 · 200 · 주문 42 · 배송 준비','전달 포트를 맞춘 후 같은 주문의 기대값까지 확인했습니다.','4–5분','한 문장으로 다시 설명하게 합니다.');
  }else if(index===1){
    d.summary='외부와 내부에서 같은 서비스를 찾는 방법을 구분합니다. 모두 가상의 결과이며 실제 Docker를 제어하지 않습니다.';
    build([['브라우저','device','호스트 외부에서 시작'],['호스트','device','공개 포트 8080'],['web','service','컨테이너 내부 80'],['worker','service','web과 같은 네트워크']],
      [[0,1,'공개 8080'],[1,2,'전달 80'],[3,2,'web:80'],[2,3,'응답','response']]);
    const outside=step('외부에서 열기','가상 구성 ports: ["8080:80"]. 브라우저에서 호스트의 공개 포트까지 경로를 표시하세요.','호스트와 내부 포트를 구별했다');
    const inside=step('같은 네트워크에서 찾기','worker에서 web으로 접근한다고 가정하세요. 각 컨테이너의 localhost가 가리키는 곳을 생각하세요.','서비스 이름과 목적지를 적었다',['worker에서 접근할 주소는?',['localhost:8080','web:80','web:8080'],1,'localhost는 worker 자신입니다. 같은 Compose 네트워크에서는 서비스 이름과 내부 포트를 확인하세요.']);
    const actual=step('저장한 값과 실행 상태 대조','저장한 YAML은 8080:80입니다. 배포 기록과 현재 관측이 다를 때 어떤 근거가 더 필요한지 적으세요.','적용 여부와 확인 시점을 남겼다');
    chain();
    show('외부 경로',outside,[0,1],'누가 8080에 접속할까요?','합성 공개 설정 8080:80','호스트 8080에서 내부 80으로 전달합니다.','0–10분','두 포트의 역할을 물어보세요.');
    show('내부 경로',inside,[2,3],'worker의 출발점은 어디인가요?','동일 네트워크의 이름 web과 내부 80','호스트 공개 포트를 거치지 않습니다.','10–25분','재시도 후 이유를 확인합니다.');
    show('적용 상태',actual,[[0,'fail'],[2,'ok',1]],'YAML을 저장하면 곧바로 바뀌나요?','합성 실행 목록 9080→80 · 저장본 8080→80','현재 실행 상태를 별도로 확인해야 합니다.','25–40분','반입한 기록으로 다시 설명할 지점을 고릅니다.');
  }else{
    d.summary='오전 강의 준비 · 인쇄물이 부족해도 학습자가 자료를 받을 수 있게 준비합니다.';
    build([['오전 담당','person','준비물과 참석 인원 확인'],['안내 데스크','person','대체 자료 요청 접수'],['다음 담당','person','배부 결과 확인']],[[0,1,'추가 요청','handoff'],[1,2,'배부 인계','handoff'],[0,2,'직접 인계','handoff']]);
    const prep=step('아침 준비','9시까지 예약표와 좌석, 교재 수량을 대조하세요.','인원과 수량을 대조했다',null,'오전 담당');
    const fork=step('교재가 충분한가요?','참석자는 18명입니다. 인쇄물을 세고 길을 선택하세요.','부족한 수량을 기록했다',null,'오전 담당','branch');
    const enough=step('자리마다 놓기','책상마다 한 부씩 놓고 남은 부수를 적으세요.','배부를 마쳤다',null,'오전 담당');
    const missing=step('부족한 교재 보충','안내 데스크에 부족한 부수를 요청하세요. 늦으면 두 명이 한 부를 함께 보도록 동의를 구하세요.','대체 방법을 안내했다',null,'안내 데스크');
    missing.x=enough.x;missing.y+=200;
    const next=step('다음 담당에게 넘기기','9시 20분에 미수령 인원과 남은 부수를 함께 확인하세요. 중단 사유와 다음 확인 시점을 남기세요.','다음 담당자가 배부 결과를 확인했다',null,'다음 담당');
    next.x-=320;
    for(const [n,before,expected,rollback,check] of [[prep,'예약표 수령','좌석 18석 확보','옆 강의실 예약 문의','9시 교재 수량'],[missing,'수량 부족','모두 자료 열람 가능','공유가 어려우면 강사에게 알리고 인쇄 대기','9시 15분 추가 인쇄'],[next,'오전 담당과 교대','미수령 0명','미수령자에게 별도 전달','9시 30분 출석표와 다시 대조']])n.handoff={owner:n.blocks[1].tasks[0].who,before,expected,rollback,nextCheck:check};
    link(d,prep.id,fork.id);link(d,fork.id,enough.id,'충분해요');link(d,fork.id,missing.id,'부족해요');link(d,enough.id,next.id);link(d,missing.id,next.id);
    show('수량 확인',fork,['0'],'18명에게 나누려면 몇 부가 더 필요한가요?','현재 15부','3부를 더 준비합니다.','9시','다른 상황에서는 충분한 길도 연습하세요.');
    show('도움 요청',missing,[0,1],'늦어지면 어떻게 하나요?','추가 인쇄 전에 함께 볼 수 있는지 확인합니다.','동의를 먼저 구합니다.','9시 15분','기다리기 어려운 사람도 배려합니다.');
    show('인계 확인',next,[2],'다음 담당자가 확인할 한 가지는?','배부 기록과 실제 참석자를 맞춰 봅니다.','미수령 인원을 남깁니다.','9시 20분','누가 언제 확인할지 정합니다.');
  }
  return normalize(d);
}
