// The terrain under review is the 3D tour, never a mask copied from the
// original map. A row represents one original use for this terrain.
import {area,ids,names,source} from '../areas.mjs'
import {exits} from '../travel.mjs'
import {walkGrid,canStep} from '../layout.mjs'
import {navigation,center} from '../navigation.mjs'
import {MINE_FLOORS} from '../../src/games/fishing/mine/data.ts'
import {UNLOCKS} from '../../src/games/fishing/data.ts'

const steps=[[0,-1,'down'],[1,0,'left'],[0,1,'up'],[-1,0,'right']]
export function accessContext(id,world=area(id,true)){
  const map=source(id),grid=walkGrid(world),start=world.start||[24,19]
  const links=exits(id,world)
  const nav=navigation(grid),width=grid[0].length,height=grid.length
  // The same radius and wall segments as navigation in the walking preview.
  const parent=new Int32Array(width*height).fill(-1)
  const cell=(x,z)=>z*width+x
  const root=cell(...start)
  const queue=[]
  if(grid[start[1]]?.[start[0]]!=null&&nav.clear(center(start),center(start))){
    parent[root]=root
    queue.push(start)
  }
  for(const [x,z] of queue)for(const [dx,dz] of steps){
    const u=x+dx,v=z+dz
    if(!canStep(grid,x,z,u,v)||parent[cell(u,v)]!==-1||!nav.clear(center([x,z]),center([u,v])))continue
    parent[cell(u,v)]=cell(x,z)
    queue.push([u,v])
  }
  const reachable=(x,z)=>grid[z]?.[x]!=null&&parent[cell(x,z)]>=0
  function path(x,z){
    if(!reachable(x,z))return []
    const out=[]
    for(let i=cell(x,z);;i=parent[i]){
      out.push([i%width,Math.floor(i/width)])
      if(i===root)return out.reverse()
    }
  }
  const tiles=grid.map((r,z)=>r.map((h,x)=>h==null?'#':reachable(x,z)?'.':'~').join(''))
  return {id,map,world,grid,links,reachable,start,path,tiles}
}
export function allContexts(){
  return new Map(ids.map(id=>[id,accessContext(id)]))
}
export function travelAccess(ctx,contexts){
  const {id,map,links,world,reachable}=ctx
  const rows=[]
  function add(key,kind,name,link,note,source,extra={}){
    const points=link&&reachable(link.x,link.z)?[[link.x,link.z,extra.facing??null]]:[]
    const dest=link?.to&&contexts.get(link.to)
    const disconnected=link?.to&&(!dest||!dest.reachable(...link.spawn))
    rows.push({key:'travel/'+key,kind,name,source,points,
      note:(disconnected?'도착 지점에서 지역 안쪽으로 갈 수 없음. ':'')+note,
      ...extra,...(disconnected?{issue:'도착 동선'}:{})})
  }
  const remaining=links.filter(l=>l.kind!=='lift')
  for(const [i,e] of [...map.exits,...map.docks].entries()){
    const boat=!!e.front
    const to=({isle:'crescent',home:'home4'})[e.target]||e.target
    const k=remaining.findIndex(l=>l.to===to&&(l.kind==='boat')===boat)
    const link=k<0?null:remaining.splice(k,1)[0]
    const note=boat?'승선 메뉴와 목적지별 개방 조건은 원작을 따른다.':
      '산책 시안은 근접 버튼을 쓴다. 본편에서는 원작의 입장 조건과 전환 방식을 유지한다.'
    add('exit/'+i,boat?'승선':'지역 이동',link?.label??names[e.target]+' 이동',link,note,
      boat?'map.ts#interactionAt':'map.ts#openExitAt',{facing:e.front?.facing})
  }
  if(id==='village'){
    const owner=links.find(l=>l.kind==='boat'&&l.to==='crescent')
    const boat=links.find(l=>l.kind==='boat'&&l.to==='island')
    add('own','승선','내 섬 방문',owner,'산책 시안은 내 섬으로 바로 간다. 본편은 원작 선착장 메뉴에서 선택한다.','Game.tsx#openBoat')
    add('friend','승선','친구 섬 방문',boat,'같은 선착장에 설 수 있다. 친구 선택과 방문은 본편 메뉴 연결이 필요하다.','Game.tsx#openBoat',{partial:true})
  }
  if(map.teleporter){
    const pad=world.items.find(a=>a.kind==='pad')
    const [dx,dz]=pad?.front||[0,pad?.d]
    add('pad','이동기','순간이동기',pad&&{x:pad.x+dx,z:pad.z+dz},
      '산책 시안에서는 지역 지도를 연다. 활성화, 요금과 이동 처리는 원작에 연결해야 한다.','logic.ts#teleporterOpen',{partial:true})
  }
  for(const g of map.gates){
    const gate=links.find(l=>l.to===g.area)
    const front=gate&&steps.map(([dx,dz,facing])=>({x:gate.x+dx,z:gate.z+dz,facing})).find(p=>reachable(p.x,p.z))
    add('gate/'+g.area,'지역 개방',UNLOCKS[g.area].name,front,
      '해당 출구 옆의 후보 자리다. 잠긴 문과 구매 조건은 산책 시안에 연결되지 않았다.','map.ts#interactionAt',{partial:true,facing:front?.facing})
  }
  const has=k=>map.fixtures.some(f=>f.act.kind===k)
  if(has('elevator'))add('lift','지역 이동','회관 승강기',links.find(l=>l.kind==='lift'),
    '산책 시안에서는 다른 층으로 바로 간다. 원작 층 선택과 전시관 개방 조건을 유지한다.','Game.tsx#frame')
  if(has('mineDoor'))add('mine','지역 이동','폐광 입구',links.find(l=>l.to==='mine1'),
    '통로는 열려 있다. 보수 여부와 입장 층 선택은 원작 기준이다.','mine/nav.ts#MINE_DOOR_FRONT',{partial:true})
  if(map.id==='mine'){
    const n=Number(id.slice(4))
    const up=map.fixtures.find(f=>f.act.kind==='ladder'&&f.act.dir==='up')
    const link=up&&links.find(l=>l.kind==='stairs'&&l.to!=='mine'+(n+1))
    const wrong=link&&link.to!=='cave'
    add('up','광산 이동','동굴로 나가기',link,wrong?'원작은 동굴로 나가지만 산책 시안은 '+names[link.to]+'으로 간다.':'원작과 같은 동굴 방향이다.',
      'Game.tsx#leaveMine',wrong?{issue:'목적지 다름'}:{})
    const down=links.find(l=>l.to==='mine'+(n+1))
    if(n<MINE_FLOORS){
      add('down','광산 이동','다음 층 사다리',down,'산책용 길은 열려 있다. 원작은 채굴 후 사다리가 나타난다.','mine/gen.ts',{partial:true})
    }
    if(has('mineLift'))add('mineLift','광산 이동','폐광 승강기',links.find(l=>l.kind==='lift'),
      '산책에서는 동굴로 향한다. 원작의 도달 기록과 층 선택 메뉴가 필요하다.','mine/floors.ts',{partial:true})
  }
  return rows
}
