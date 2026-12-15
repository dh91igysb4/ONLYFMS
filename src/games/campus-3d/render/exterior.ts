import type {DetItem} from './data.ts'

// 사진에서 확인되는 외장 부재. 건물별 로컬 좌표, 세부 단면 치수는 추정.
export function exterior(art:string) {
  const out:DetItem[]=[]
  const dark=0x414c50, light=0xb5b9b7, trim=0x8d9898, tile=0x414149
  function box(x:number,y:number,h:number,w:number,d:number,t:number,c:number,m=0) {
    out.push({t:'box',p:[x,y,h,w,d,t,0,0],c,m})
  }
  function bar(x:number,y:number,h:number,X:number,Y:number,H:number,r:number,c:number) {
    out.push({t:'bar',p:[x,y,h,X,Y,H,r],c,m:4})
  }
  function downpipe(x:number,y:number,h:number){
    bar(x,y,.5,x,y,h,.27,trim)
    for(let z=3;z<h;z+=13)bar(x,y,z,x,y,z+.32,.35,dark)
  }
  if(art==='study'){
    // 학습관 기와 박공과 목재 처마, 유리문과 복도 난간
    for(const s of [-1,1]){
      bar(99,98,37,99,98+s*14.6,29,.45,tile)
      for(let i=1;i<=15;i++){
        const z=37-i*8/15
        bar(80,98+s*i*.966,z,99,98+s*i*.966,z,.23,i%2?tile:0x4f5155)
      }
      for(let i=0;i<8;i++) {
        const dy=(i+.5)*1.75
        box(98.56,98+s*dy,29+(14-dy)*.267,.15,1.7,(14-dy)*.534,0x573a2a)
      }
      bar(94.5,98+s*11,26.7,94.5,98+s*11,28,.81,light)
      downpipe(85.5,98+s*89,46)
    }
    // 현관 사진의 서까래, 기와 막새, 기둥 하단 금속띠, 유리문 위 자동문 상자.
    for(const side of [-1,1]){
      const y=98+side*11
      bar(94.5,y,17,94.5,y,17.84,.81,0x655143)
      for(let i=1;i<=15;i++){
        const edge=98+side*i*.966, h=37-i*8/15
        bar(98.96,edge,h,99.28,edge,h,.34,0x55565a)
        bar(99.26,edge,h,99.34,edge,h,.21,0x303137)
      }
      for(let j=0;j<4;j++)box(91,98+side*(11.1+j*.6),19.06,9,.54,.14,0x805743)
    }
    for(let i=-6;i<=6;i++)box(88.3,98+i*1.86,28.37,16,.18,.22,0x32281f)
    box(85.84,98,26.66,.76,17.3,.86,0x8f928b,4)
    box(86.27,98,26.53,.17,1.42,.42,0x242c2b)
    for(let i=1;i<5;i++)box(85.5+i*2.3,98,17.025,.05,21,.04,0x908e84)
    for(let j=-3;j<=3;j++)box(91.25,98+j*3,17.026,11.5,.05,.04,0x908e84)
    box(85.24,98,22.42,.39,17,10.8,0x274448,2)
    for(const y of [89.5,93.5,98,102.5,106.5])box(85.53,y,22.42,.24,.24,10.8,light,4)
    for(const h of [17.25,21.3,26,27.6])box(85.54,98,h,.25,17,.24,light,4)
    for(const y of [97.55,98.45])bar(85.84,y,20.5,85.84,y,22.7,.09,light)
    for(const h of [20,36.8]){
      for(const [start,end] of h===20?[[8,86],[110,212]]:[[8,212]]){
        bar(84.5,start,h+1.8,84.5,end,h+1.8,.16,light)
        for(let y=start;y<=end;y+=4)bar(84.5,y,h,84.5,y,h+1.8,.105,trim)
      }
    }
    bar(44.5,41,62,44.5,179,62,.69,tile)
    for(const x of [1,88])for(const y of [1,219])bar(x,y,47,44.5,y===1?41:179,62,.54,tile)
  }
  if(art==='dining'){
    // 드론 36초의 회색 수직 프레임과 짙은 적갈색 스팬드럴
    for(const x of [5,33,61,89,103]){
      const base=x===61?17:0
      box(x,148.45,(38+base)/2,1.8,.9,38-base,light,4)
    }
    for(const h of [20,37])box(54,148.55,h,100,1.12,1.38,light)
    for(let i=0;i<7;i++){
      const x=13+i*14
      for(const h of [5,24]){
        if(h===5 && Math.abs(x-54)<13)continue
        box(x,148.16,h,11.9,.31,4,0x663e37,1)
        box(x,148.32,h+2.2,12,.64,.34,trim,4)
      }
    }
    // 남문과 위쪽 캐노피. 가운데를 가리던 61번 외장 기둥은 문 위에서 끝낸다.
    for(const x of [44,49,54,59,64])box(x,148.4,7.4,.25,.64,14.8,trim,4)
    for(const h of [.28,4.5,10.6])box(54,148.35,h,20,.36,.25,light,4)
    for(const x of [53.5,54.5])bar(x,148.82,3.7,x,148.82,6.2,.1,light)
    box(54,153.08,15,28,.26,.34,0x686f70,4)
    for(const x of [40.5,63.4]){
      bar(x,162,4.2,x,186,-6.05,.19,trim)
      for(let i=0;i<=4;i++)bar(x,162+6*i,-10.25*i/4,x,162+6*i,4.2-10.25*i/4,.15,trim)
    }
    for(const x of [1,107])for(const y of [31,129])bar(x,y,37, x===1?45:63,y===31?75:85,53,.62,tile)
    downpipe(102,148.9,37)
  }
  if(art==='council'){
    for(const h of [19.8,36.6,53.4,70.2]){
      box(42.5,49.6,h,78,1.25,1,0xb8b39f)
      box(42.5,49.72,h+.5,78,1.48,.19,light,4)
    }
    for(const x of [6,79])downpipe(x,49.9,71)
  }
  if(art==='areum'){
    for(const x of [15,34,53,91])for(const h of [5.6,24.5,41.3]){
      box(x,112.46,h,14,.94,.52,trim,4)
      box(x,112.14,h+5.7,14,.25,.19,dark,4)
    }
    for(const x of [5,97])downpipe(x,112.55,54)
  }
  if(art==='dorm2'){
    // 시계판 둘레의 금속 테, 바늘 축과 분 눈금. 기존 판의 방향과 반지름 유지.
    const a=143*Math.PI/180, u=Math.cos(a),v=Math.sin(a)
    const dial=(i:number,r:number,offset=.42)=>{
      const t=i*Math.PI/30, x=r*Math.sin(t)
      return [229.779+u*offset-v*x,72.456+v*offset+u*x,76+r*Math.cos(t)] as const
    }
    for(let i=0;i<60;i++){
      bar(...dial(i,5.12),...dial(i+1,5.12),.16,0x393a3b)
      if(i%5)bar(...dial(i,4.36),...dial(i,4.69),.064,0x4c4841)
    }
    bar(...dial(0,0,.47),...dial(0,0,.84),.39,0x272829)
    // 복도 바닥 밑 그림자 줄과 창 분할, 운동장 쪽 발코니 수평재
    for(const h of [21,38,55]){
      box(123.5,69.95,h-.4,193,.38,.53,0x55595b)
      bar(27,70.15,h+4.6,220,70.15,h+4.6,.13,light)
      for(let i=0;i<11;i++){
        const x=34.9+17.44*i
        if(i===(h===21?6:h===38?8:4)||i===0||(h===21&&i===1))continue
        box(x,64.15,h+8.7,9.7,.32,.18,0x767b77,4)
        box(x,64.38,h+10.4,11,.82,.35,0xaaa9a4)
      }
    }
    for(const x of [25,222])downpipe(x,64.5,71)
  }
  if(art==='dorm1'){
    for(const y of [7,147])downpipe(88.7,y,69)
    for(const h of [20.5,37.4,54.2,69.2])box(88.2,77.5,h,.52,146,.44,0xc4b4a9)
    for(let i=0;i<8;i++)for(const h of [6,24.5,41.4,58]){
      box(88.43,14.5+18*i,h,.86,12.3,.36,0xc7c0b3)
    }
  }
  if(art==='library'){
    // 주차장 쪽 세 번째 칸, 한 겹 안으로 들어간 유리문과 상부 인방.
    for(const y of [65,68.5,71.5,74.5,78])box(91.23,y,7.4,.38,.27,14.8,trim,4)
    for(const h of [.22,4.6,11.2,14.6])box(91.26,71.5,h,.42,13,.24,light,4)
    for(const y of [71,72])bar(91.64,y,3.8,91.64,y,6,.1,light)
    box(93.06,71.5,15,.22,18,.42,light,4)
    for(let i=0;i<=6;i++)box(92.3,26+109*i/6,27,.6,1,53,0xacb1b1)
    for(const h of [7,23,40])for(let i=0;i<6;i++){
      if(i===2&&h===7)continue
      box(92.35,35+109*i/6,h,.76,13.25,.45,light)
    }
    for(const y of [27,134])downpipe(92.77,y,54)
  }
  if(art==='research'){
    // 사진 03과 33. 사선 벽의 양 끝은 연구센터 평면에서 가져오고 창 폭은 사진 비례로 잡았다.
    function facade(x:number,y:number,X:number,Y:number,side:number,low:number,high:number) {
      const length=Math.hypot(X-x,Y-y), u=(X-x)/length,v=(Y-y)/length
      const angle=Math.atan2(v,u)*180/Math.PI
      function panel(t:number,h:number,w:number,d:number,height:number,offset:number,c:number,m=0){
        out.push({t:'box',p:[x+u*t-v*side*offset,y+v*t+u*side*offset,h,w,d,height,angle,0],c,m})
      }
      panel(length/2,(low+high)/2,length+.6,1.2,high-low,.27,0xe4e3df)
      for(let h=low+3;h<high;h+=3)panel(length/2,h,length,.06,.06,.89,0xb4b4b2)
      return (t:number,h:number,w:number,height:number,n:number,split=false)=>{
        const center=t*length
        panel(center,h,w+.55,.27,height+.55,1,0x999fa0,4)
        panel(center,h,w,.24,height,1.18,0x253f57,2)
        for(let i=1;i<n;i++)panel(center+w*(i/n-.5),h,.24,.15,height,1.35,0xbfc7cb,4)
        if(split)panel(center,h-height*.18,w,.15,.23,1.36,0xbfc7cb,4)
        panel(center,h-height/2-.12,w+.65,.7,.24,1.24,0xbfc7cb,4)
      }
    }
    // 필로티 천장은 사선 연결동 안쪽으로 반복되는 금속 패널.
    for(let j=1;j<=13;j++){
      const dx=22*j/14.53,dy=-19*j/14.53
      bar(112+dx,51+dy,63.85,131+dx,73+dy,63.85,j%3?.09:.24,0x747571)
    }
    const link=facade(112,51,131,73,1,64,123)
    for(const h of [76,93,110])link(.5,h,21,5.5,6,true)
    const east=facade(188,29,170,86,-1,64,102)
    east(.17,79,3,6,1,true)
    for(const h of [77,91])east(.72,h,5.5,5.5,1,true)
    const north=facade(188,29,141,0,1,64,102)
    north(.12,79,3.2,5.4,1,true)
    north(.60,78,21,5,5)
    // 동쪽 화살촉의 남쪽 작은 창 두 개
    for(const y of [107,120]){
      box(172.2,y,76,.5,5.6,5.6,0xbac1c5,4)
      box(172.51,y,76,.18,5,5,0x293e51,2)
      box(172.64,y,76,.12,.24,5,light,4)
    }
    // 관측 돔의 셔터 양쪽 테와 긴 유리동의 세로 멀리언
    for(const s of [-1,1])for(let i=0;i<18;i++){
      const point=(k:number)=>{
        const a=k*Math.PI/18
        return [55+15.94*Math.cos(a)*.94-s,50+15.94*Math.cos(a)*.342+s*2.75,147+15.94*Math.sin(a)] as const
      }
      bar(...point(i),...point(i+1),.24,0x989fa7)
    }
    for(let y=87;y<=256;y+=7)bar(-.14,y,22,-.14,y,125,.16,0x394c5c)
  }
  if(art==='changjo'){
    for(const x of [7,121])downpipe(x,174.58,54)
    for(const h of [20,37,54])box(64,174.28,h,119,.65,.55,light)
  }
  if(art==='greenclub'){
    for(let i=0;i<=112;i+=28)bar(i,0,58,i,145,58,.18,0x23553e)
    for(let i=0;i<146;i+=29)bar(0,i,58,111,i,58,.18,0x23553e)
  }
  return out
}
