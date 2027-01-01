// Three synthetic projection cards. No readings are obtained from Docker or Snap.
import { putFile } from '../files.js';
import { uid } from '../model.js';
const cards=[
  ['호스트에서 열기','브라우저','호스트 :8080','web :80','공개 설정  8080 → 80','왼쪽은 호스트에 공개한 포트, 오른쪽은 내부 포트입니다.'],
  ['같은 네트워크 안에서 찾기','worker','같은 네트워크','web','worker → 어느 주소일까요?','서비스 이름과 포트를 각각 적고 선택한 이유를 설명하세요.'],
  ['저장본과 실행 결과 대조','저장 8080','≠','실행 9080','목록  9080 → 80','저장 시각과 적용 시각을 구분하세요.']
];
export async function addCards(doc){
  for(const [i,[title,a,b,c,sample,caption]] of cards.entries()){
    const canvas=document.createElement('canvas');canvas.width=1120;canvas.height=490;
    const g=canvas.getContext('2d');
    const text=(value,x,y,px,color='#18372f')=>{g.font='bold '+px+'px "Malgun Gothic", sans-serif';g.fillStyle=color;g.fillText(value,x,y);};
    g.fillStyle='#edf5f1';g.fillRect(0,0,1120,490);
    text('0'+(i+1)+'    /    DOCKER     ·     플로우 자체 제작 예시',54,60,22,'#126755');
    text(title,54,124,40);
    [a,b,c].forEach((value,k)=>{const x=54+k*355;g.fillStyle=k===1?'#0b725f':'#ffffff';g.beginPath();g.roundRect(x,172,300,110,15);g.fill();g.textAlign='center';text(value,x+150,238,30,k===1?'#fff':'#18372f');g.textAlign='left';if(k<2)text(i===2?'·':'→',x+310,238,30);});
    text(sample,54,367,36,'#0b6556');text(caption,54,429,26);
    const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'));
    doc.nodes[i].blocks.push({id:uid('b'),type:'file',name:'예시-'+(i+1)+'.png',size:blob.size,file:await putFile(blob)});
  }
  return doc;
}
