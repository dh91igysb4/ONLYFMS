import {CAPE_LIGHTHOUSE} from '../src/games/fishing/maps/cape.ts'
import {shorelines} from './relief.mjs'
import {scenicLots} from './region-lots.mjs'
// Import pure map constructors only. No account, save file, or game server is involved.
import { MAPS } from '../src/games/fishing/maps/index.ts'
import { AREAS, ISLE_LAYOUTS } from '../src/games/fishing/data.ts'
import { isleMap } from '../src/games/fishing/isle.ts'
import { homeMap, FURNITURE } from '../src/games/fishing/home.ts'
import { genFloor } from '../src/games/fishing/mine/gen.ts'
import { openMinePath } from './mine-path.mjs'
import { mineMapOf } from '../src/games/fishing/mine/floors.ts'
import { FARM_BEDS, FARM_SITES, FARM_SITE_IDS, FARM_STORAGE } from '../src/games/fishing/maps/farm.ts'
import { FACILITIES } from '../src/games/fishing/farm/data.ts'
import { FOREST_CHOP_SPOTS } from '../src/games/fishing/maps/forest.ts'
import { village, materials, cells } from './layout.mjs'

export const names=Object.fromEntries(AREAS.map(a=>[a.id,a.name]))
export const groups={
  '낚시 지역':['village','river','forest','lake','cave','island','tideflat','swamp','summit','wreck','gorge','cape','floe'].filter(id=>MAPS[id]),
  '회관과 생활 공간':['hall','hall2','crescent','twin','farm','home1','home2','home3','home4'],
  '폐광 · 예시 배치':Array.from({length:40},(_,i)=>'mine'+(i+1))
}
for(const a of ISLE_LAYOUTS) names[a.id]=a.name
for(let i=1;i<=4;i++)names['home'+i]='집 내부 '+i+'단계'
for(let i=1;i<=40;i++)names['mine'+i]='폐광 '+i+'층'
export const ids=Object.values(groups).flat()
export function mineFloor(id,preview=false){
  const floor=Number(id.slice(4))
  let seed=12739+floor
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const generated=genFloor(floor,rng)
  return preview?openMinePath(generated):generated
}
export function source(id,preview=false){
  if(MAPS[id])return MAPS[id]
  if(id.startsWith('mine'))return mineMapOf(mineFloor(id,preview))
  if(id.startsWith('home')){
    const n=Number(id.slice(4))
    return homeMap('crescent',n,[{id:'bed',tx:1,ty:2},{id:'table',tx:4,ty:2},{id:'plant',tx:6,ty:2},{id:'chair',tx:4,ty:3}])
  }
  return isleMap(id,3,4,[],true)
}

// Non-village routes use the original passability mask. Waterways and cliffs
// are painted terrain; movable obstacles have a separate underlying tile.
Object.assign(materials,{
  breakwater:['방파제 구조물',.64,0x948e80,true],basalt:['갯바위',.61,0x827f79],quay:['방파제',.64,0xbbafa0],
  reef:['해안 바위',.24,0xbbac8c,true],
  packed:['눈길',.8,0xd1e2ed],slope:['깊은 바다',0,0x296687],
  lawn:['풀밭',.74,0x98c872],trail:['흙길',.74,0xeac387],beach:['모래',.52,0xffd79a],
  plank:['다리',.7,0xb8794c],jetty:['선착장',.59,0xae7955],deck:['갑판',.71,0xcc955c],
  river:['강',0,0x3b9ac5],pond:['연못',0,0x55ad99],pool:['폭포 웅덩이',0,0x38b7bb],
  falls:['폭포',1.65,0x94ecf6,true],ridge:['절벽',2.28,0x998775,true],
  lake:['호수',0,0x428fb9],stone:['동굴 바닥',.68,0x898193],cavern:['암벽',1.75,0x4b475e,true],
  cavepool:['지하수',0,0x376e99],crystal:['수정 웅덩이',0,0x9160ce],lava:['용암',0,0xf86c34],
  lagoon:['석호',0,0x4ad2bd],mud:['갯벌',.38,0xb09273],creek:['갯골',0,0x397e92],
  marsh:['늪',0,0x4e8981],bog:['수렁',0,0x365862],moss:['이끼 땅',.7,0x859e55],
  snow:['눈밭',.8,0xf0f8ff],ice:['얼음',.54,0xa1d7ed],spring:['온천',0,0x4acabb],
  frost:['설벽',2.1,0xabc4d7,true],abyss:['심해',0,0x204570],
  floor:['실내',.65,0xecd3ad],wall:['벽',1.85,0x748699,true],wood:['마루',.65,0xd8a773],
  flowers:['꽃밭',.74,0xb1cf69],shore:['물가',0,0x5ebec4]
})
const tilesByChar={
  G:'basalt','#':'quay','~':'deep','.':'beach',',':'lawn','=':'trail',f:'flowers',r:'river',p:'pond',b:'pool',w:'falls',
  H:'plank',c:'ridge',k:'lake',_:'stone',W:'cavern',u:'cavepool',q:'crystal',L:'lava',E:'trail',
  l:'lagoon',K:'jetty',m:'mud',i:'ice',g:'creek',z:'marsh',Q:'bog',d:'plank',s:'snow',
  h:'spring',e:'deck',v:'abyss',F:'floor',Y:'wall'
}
const ore={
  rock:['돌',0x797584],hard:['단단한 돌',0x49465c],iron:['철광석',0xc67649],
  goldOre:['금광석',0xf7b839],crystal:['수정',0x56d6d0],gem:['보석',0xb884ff],weed:['잡초',0x81ac54]
}
const fixtures={shop:'자판기',fridge:'냉장고',trash:'쓰레기통',fame:'명예의 전당',laptop:'노트북',wardrobe:'옷 가게',
  elevator:'승강기',gallery:'전시대',mineDoor:'폐광 입구',ladder:'사다리',mineLift:'승강기'}
function exitTile(e,m){
  if(e.at)return [e.at.tx,e.at.ty+Math.floor(e.at.h/2)]
  return {n:[e.from,0],s:[e.from,m.h-1],e:[m.w-1,e.from],w:[0,e.from]}[e.edge]
}
const steps={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}
// The walking demo has fixed examples. The game already resolved the owner's
// layout, the current mine floor, furniture, visitors and today's tree.
export function area(id,preview=false,frame=null){
  if(id==='village')return frame?{...village(),live:frame}:village()
  const m=frame?.map??source(id,preview), items=[], markers=[]
  const indoor=['home','hall','hall2'].includes(m.id),cave=['mine','cave'].includes(m.id)
  const base=indoor?'floor':cave?'stone':['summit','floe'].includes(id)?'snow':id==='swamp'?'moss':'lawn'
  const tiles=m.rows.map((row,z)=>[...row].map((ch,x)=>{
    if(id==='cape'&&ch==='o'&&z>=30&&x>=43)return 'breakwater'
    if(id==='cape'&&ch==='o'){
      if(row[x-1]==='~'&&row[x+1]==='~')return 'deep'
      return x<14?'beach':'basalt'
    }
    if(id==='gorge'&&ch==='o'&&row[x-1]==='r'&&row[x+1]==='r')return 'river'
    if(ch==='c'&&id==='summit')return 'frost'
    if(ch===','&&id==='swamp')return 'moss'
    if(ch==='F'&&m.id==='home')return 'wood'
    if(ch==='~'&&[-1,1].some(n=>m.rows[z+n]?.[x]==='.'||row[x+n]==='.'))return 'shore'
    return tilesByChar[ch]||base
  }))
  function put(kind,name,x,z,w,d,h,color,extra={}){
    const a={kind,name,x,z,w,d,h,color,...extra}
    items.push(a)
    return a
  }
  function mark(name,x,z){markers.push({name,x,z})}
  for(const e of m.exits){
    if(e.target!=='home')mark(names[e.target]+' 방향',...exitTile(e,m))
  }
  for(const dock of m.docks){
    const {tx:x,ty:z}=dock.boat
    put('skiff',names[dock.target]+'행',x,z,1,1,.95,0x32638c,{front:[dock.front.tx-x,dock.front.ty-z]})
  }
  if(m.teleporter){
    const {tiles:r,front:f}=m.teleporter
    put('pad','순간이동기',r.tx,r.ty,r.w,r.h,.16,0x4decde,{front:[f.tx-r.tx,f.ty-r.ty]})
  }
  if(m.building){
    const b=m.building
    put('house','내 집',b.tx,b.ty,b.w,b.h,2.5,0xd76c42,{door:true,front:[2,2]})
  }
  if(id==='farm'){
    for(const k of FARM_SITE_IDS){
      const r=FARM_SITES[k],big=r.w>3
      put(big?'house':'machine',FACILITIES.find(f=>f.id===k).label,r.tx,r.ty,r.w,r.h,big?2.7:1.4,
        ({coop:0xc66646,barn:0x478688,pen:0x5577a6})[k]||0xbd734e,{front:[Math.floor((r.w-1)/2),r.h]})
    }
    FARM_BEDS.forEach((r,i)=>put('bed','이랑 '+(i+1),r.tx,r.ty,r.w,r.h,.32,0x986542,{front:[0,1],quiet:i>0}))
    const r=FARM_STORAGE
    put('house','농장 창고',r.tx,r.ty,r.w,r.h,2.2,0x67739d,{front:[1,3]})
  }
  for(const p of frame&&(m.id==='isle'||m.id==='home')?[]:m.props){
    const [w,d]=p.span||[1,1]
    put('furniture',FURNITURE.find(f=>f.id===p.id)?.name||'가구',p.tx,p.ty,w,d,.68,
      ({bed:0x608eac,table:0xb1744b,plant:0x6c9e48,chair:0x8e6146})[p.id])
    for(const [x,z] of cells(items.at(-1)))tiles[z][x]='wood'
  }
  const used=new Set(),seen=new Set()
  for(const {front:f,act} of m.fixtures){
    if(act.kind==='fame'&&f.ty===1)continue // Wall-mounted frame, no floor fixture.
    if(!fixtures[act.kind])continue
    const [dx,dz]=steps[f.facing],x=f.tx+dx,z=f.ty+dz
    const ladder=m.mineExit?.tx===x&&m.mineExit.ty===z
    if((!ladder&&!'YW'.includes(m.rows[z]?.[x]))||used.has(z*m.w+x))continue
    used.add(z*m.w+x)
    const special=['mineDoor','ladder','mineLift'].includes(act.kind)
    const desk=act.kind==='gallery'&&x===17&&z===12
    const name=desk?'안내 데스크':fixtures[act.kind]
    put(special?'gate':'fixture',name,x,z,1,1,special?1.65:1.05,
      desk?0xd5864c:act.kind==='gallery'?(z===3?0xbd80dc:0x409aaf):special?0xe29744:0x50848a,
      {quiet:seen.has(name),front:[-dx,-dz],...(frame?{act,exit:ladder?m.mineExit:null}:{})})
    tiles[z][x]=base
    seen.add(name)
  }
  const nodes=new Map(m.nodes.map(n=>[n.ty*m.w+n.tx,n]))
  const logging=new Set(FOREST_CHOP_SPOTS.map(([x,z])=>z*m.w+x))
  m.rows.forEach((row,z)=>[...row].forEach((ch,x)=>{
    const seed=(x*37+z*61+x*z*13)%11, node=nodes.get(z*m.w+x)
    const block=(kind,name,h,c,quiet=true)=>put(kind,name,x,z,1,1,h,c,{quiet})
    if(node&&ore[node.kind]){
      const [name,c]=ore[node.kind]
      const item=block('ore',name,.52+seed*.043,c)
      if(frame)item.node=node
    }else if(ch==='T'){
      const cut=id==='forest'&&logging.has(z*m.w+x)
      block('pine',cut?'벌목 나무':'나무',1.7+seed*.095,cut?0x89ad40:[0x558f4c,0x36765c,0x457f42][seed%3])
    }else if(ch==='A')block('pine','눈 소나무',2+seed*.08,0xe3f3ff)
    else if(ch==='P'){tiles[z][x]='beach';block('palm','야자수',2.3+seed*.07,0x519553)}
    else if(ch==='R')block('reed','갈대',.65+seed*.06,id==='summit'?0xbfcace:0xc7ae63)
    else if(ch==='X')block('snag','고사목',1.8+seed*.06,0x6a5648)
    else if(ch==='M'){tiles[z][x]='deck';block('mast','돛대',3.7,0x664234)}
    else if(ch==='n'){tiles[z][x]='deck';block('rail','선체',.55,0x7a4837)}
    else if(ch==='|')block('rail','울타리',.62,0xa26a42)
    else if(ch==='j')put('machine','작업대',x,z,1,1,1,0x975334,{front:[0,1]})
    else if(ch==='o'&&!used.has(z*m.w+x)){
      if(id==='cape'&&x>=43&&z>=30)return
      if(['island','wreck','crescent','twin','tideflat'].includes(id)){
        tiles[z][x]=[-1,1].some(n=>row[x+n]==='~'||m.rows[z+n]?.[x]==='~')?'deep':'beach'
      }
      block('rock','바위',.52+seed*.06,id==='summit'?0x88a1b9:0x697782)
    }
  }))
  if(id==='tideflat')mark('갯골',...first('g'))
  if(id==='summit')mark('온천',...first('h'))
  if(id==='forest'){mark('폭포',...first('w'));mark('연못',...first('p'))}
  if(id==='cave')for(const [ch,n] of [['u','지하수'],['q','수정 웅덩이'],['L','용암']])mark(n,...first(ch))
  if(id==='island')mark('석호',...first('l'))
  if(id==='swamp')mark('수렁',...first('Q'))
  if(id==='wreck')mark('심해',24,32)
  function first(ch){const z=m.rows.findIndex(r=>r.includes(ch));return [m.rows[z].indexOf(ch),z]}
  if(id==='cape')mark('등대',CAPE_LIGHTHOUSE.tx,CAPE_LIGHTHOUSE.ty)
  const start=({gorge:[2,7],cape:[2,20],floe:[38,29],forest:[45,7],lake:[24,45],river:[24,31],cave:[24,31],swamp:[45,11],
    tideflat:[45,16],summit:[45,48],island:[24,5],wreck:[23,4],farm:[20,25],hall:[4,16],hall2:[37,12],
    isle:[24,32],home:[Math.floor(m.w/2),m.h-2]})[m.id]||[m.fixtures[0].front.tx,m.fixtures[0].front.ty]
  const world=shorelines({id,tiles,items,markers,start,walls:[...m.walls],lowTide:!frame||frame.dyn?.tide==='low',revision:2})
  if(frame){
    world.live=frame
    world.mineExit=m.mineExit
    return world
  }
  return preview?scenicLots(world):world
}
