import {railShelves} from './mine-path.mjs'
import {canStep} from './layout.mjs'
import {terrace} from './relief.mjs'

const closeups={
  river:[['물레방아',14,12,17],['나무다리',31,14,19],['강변',21,20,24]],
  forest:[['폭포',23,5,21],['연못',12,26,21],['동굴길',35,6,17],['벌목터',31,21,17]],
  lake:[['호숫가',29,22,24],['폭포',28,5,21],['고갯길',27,40,23],['야영지',11,20,18]],
  cave:[['지하수',20,26,17],['수정 연못',30,15,19],['폐광 입구',21,5,17]],
  island:[['선착장',24,6,21],['석호',38,19,19],['남쪽 해변',30,28,21],['그늘막',25,13,19]],
  tideflat:[['강 하구',6,11,23],['갯골',23,21,24],['덕장',14,8,17]],
  swamp:[['나무다리',25,14,23],['수렁',14,5,18],['관찰대',7,11,17]],
  summit:[['빙판',23,17,28],['온천',41,11,16],['눈길',32,43,24],['대피소',22,29,18]],
  wreck:[['돛대',23,11,17],['갑판',24,22,18]],
  hall:[['명예의 전당',17,4,21],['옷 가게',28,12,17],['승강기',37,6,15]],
  hall2:[['전시실',15,5,21],['안내 데스크',17,13,18]],
  crescent:[['내 집',22,20,16],['선착장',24,30,17]],
  twin:[['내 집',21,17,16],['선착장',24,30,17]],
  farm:[['이랑',11,16,19],['축사',29,16,24],['가공 시설',17,7,24]]
}
export function regionViews(world,links){
  const {tiles,id}=world
  const h=tiles.length,w=tiles[0].length,inside=/^(hall|home)/.test(id)
  const views=[['전체 보기',w/2,h/2,1.15+terrace(id,h/2),w+(inside?2:0),inside?.823:h>42?.655:.718]]
  const shots=closeups[id]|| (id.startsWith('mine')?links.map((e,i)=>[e.kind==='lift'?'승강기':i?'아래 사다리':'위 사다리',e.x+.5,e.z+.5,15]):[])
  for(const [name,x,z,span] of shots)views.push([name,x,z,1.38+terrace(id,z),span,inside?.66:.615])
  if(id.startsWith('mine')||id==='cave'){
    const lake={mine10:'지하 호수',mine25:'수정 호수',mine40:'용암 호수'}[id]
    if(lake)views.push([lake,18.65,9.31,1.03,30,.801])
    else {
      const shelf=railShelves(world).at(-1)
      if(shelf)views.push(['광차',shelf.x+.5,shelf.z+.5,2.22,8.67,.55])
    }
  }
  return views
}

export function regionFrame(world,index,ratio,span,pitch,zoom,yaw=0){
  const h=world.tiles.length
  // A cutaway should still fit in its entirety with its long side vertical.
  const room=!index&&/^(hall|home)/.test(world.id)
  const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw))
  const depth=room?h*c+world.tiles[0].length*s:h
  if(room)span=Math.max(span,h*s+world.tiles[0].length*c+2)
  const extent=index===0?(depth+1.6)*Math.sin(pitch)+2.2*Math.cos(pitch):span*.524
  const w=Math.max(span,extent*ratio)/zoom
  return {w,h:w/ratio,ratio}
}
export function regionLimit(world,x,z,w,h,pitch){
  const bound=(v,extent,dim,pad)=>Math.max(Math.min(dim/2,extent-pad),Math.min(Math.max(dim/2,dim-extent+pad),v))
  const pad=/^(hall|home)/.test(world.id)?1.7:3.4
  return {x:bound(x,w*.5,world.tiles[0].length,pad),z:bound(z,h*.5/Math.sin(pitch),world.tiles.length,pad)}
}

// Pick an accessible bank when a close-up is over a pond, roof or cliff.
export function nearView(world,grid,[,x,z]){
  let best=Infinity,result=world.start
  const queue=[world.start],seen=new Set([world.start.join()])
  for(const [i,j] of queue){
    const d=(i+.5-x)**2+(j+.5-z)**2
    if(d<best){best=d;result=[i,j]}
    for(const next of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]]){
      if(seen.has(next.join())||!canStep(grid,i,j,...next))continue
      seen.add(next.join());queue.push(next)
    }
  }
  return result
}
