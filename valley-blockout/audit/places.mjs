import { area, ids, names, source } from '../areas.mjs'
import { canStep, cells, forecastBoardAt, walkGrid } from '../layout.mjs'
import { exits } from '../travel.mjs'
import { ALL_AREAS_OPEN, TILE, blockedBetween, interactionAt, isWalkable, tileOf } from '../../src/games/fishing/map.ts'
import { CHOP_TREES } from '../../src/games/fishing/chop.ts'
import { UNLOCKS } from '../../src/games/fishing/data.ts'
import { STATUE_TILE } from '../../src/games/fishing/maps/village.ts'

// One reproducible snapshot, independent of the user's save. source(id) uses
// the original constructors, including a seeded, freshly generated mine.
// shore.js loads area(id,true) with scenery and the mine tour path enabled.
const low = { tide:'low', holes:new Set() }
const adjacent = [[1,0],[0,1]]
const directions = { up:[0,-1], down:[0,1], left:[-1,0], right:[1,0] }

function compare(id, map, grid, dynamic = low) {
  const { w:width, h:height } = map
  if (grid.length !== height || grid.some(row => row.length !== width)) {
    throw new Error(names[id]+' 원본과 미리보기의 지도 크기가 다릅니다.')
  }
  const tiles = grid.map((row,y) => row.map((h,x) => {
    const original = isWalkable(map,x,y,ALL_AREAS_OPEN,dynamic)
    return original ? (h == null ? '-' : '.') : (h == null ? '#' : '+')
  }).join(''))
  // Only common walkable endpoints. Count each wall or step once, separately
  // from blocked tiles. Pixel footprints and input handling are out of scope.
  const edges = []
  for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    if (tiles[y][x] !== '.') continue
    for (const [dx,dy] of adjacent) {
      const u=x+dx, v=y+dy
      if (tiles[v]?.[u] !== '.') continue
      const original = !blockedBetween(map,x,y,dx,dy)
      if (original !== canStep(grid,x,y,u,v)) edges.push([x,y,u,v,original])
    }
  }
  return { id, name:names[id], width, height, tiles, edges }
}

export function differences() {
  return ids.map(id => {
    const map=source(id),grid=walkGrid(area(id,true))
    const casts=[]
    fishingRows(null,id,map,grid,casts)
    return {...compare(id,map,grid),casts}
  })
}

const xy = p => '('+[p.tx,p.ty]+')'
const at = (item,p) => item.x === p.tx && item.z === p.ty
const fileOf = map => ({ mine:'mine/floors.ts', home:'home.ts', isle:'isle.ts' })[map.id] || 'maps/'+map.id+'.ts'
const itemAt = (world,x,y) => world.items.find(a => a.x<=x && x<a.x+a.w && a.z<=y && y<a.z+a.d)
const maskStats = ({ tiles, edges }) => {
  const s = tiles.join('')
  const blocked = s.split('-').length-1, opened = s.split('+').length-1
  const shared = s.split('.').length-1
  return {
    same: !blocked && !opened && !edges.length,
    before: shared+blocked, after: shared+opened,
    summary: '막힘 '+blocked+'칸 · 열림 '+opened+'칸 · 경계 차이 '+edges.length+'곳',
  }
}

function walkRow(add, id, map, diff, world) {
  const stats = maskStats(diff)
  const sample = ({
    mine: '고정 시드 · 원본 물체 '+map.nodes.length+'개 → 산책용 '+world.items.filter(a=>a.kind==='ore').length+'개',
    isle: '개간 3단계 · 집 4단계 · 농장 배 있음',
    home: '초승달 섬 · 예시 가구 '+map.props.length+'개',
    tideflat: '썰물', summit: '얼음 구멍 없음',
  })[map.id]
  add('통행 타일과 경계','walk/'+id,names[id],fileOf(map)+' · '+map.w+'×'+map.h+' · 통행 '+stats.before+'칸',
    stats.same?'exact':'partial','layout.mjs#walkGrid · 통행 '+stats.after+'칸',
    [stats.same?'전 지역 개방 시 칸과 인접 경계 일치':stats.summary,sample].filter(Boolean).join(' · '))
}

function villageRows(add, map, world, links) {
  const b=map.building, hall=world.items.find(a=>a.kind==='hall')
  const spawn=tileOf(map.spawn.pos)
  const base='maps/village.ts'
  add('마을 구조물','town/hall','마을회관 외벽',base+' · '+xy(b)+' '+b.w+'×'+b.h,
    hall?'partial':'missing',hall?'layout.mjs · ('+[hall.x,hall.z]+') '+hall.w+'×'+hall.d:'',
    '외벽과 출발 위치는 자유롭게 배치 · 두 출입문의 목적지와 접근은 유지')
  add('마을 구조물','town/spawn','마을 시작 칸',base+' · '+xy(spawn),'partial',
    'shore.js#loadArea · ('+(world.start||[24,19])+')','3D 출발 지점 유지 · 원작 저장 위치는 불러올 때 대응하는 안전한 자리로 변환')
  const piers = world.items.filter(a=>a.kind==='pier')
  for (const [i,ch,name] of [[0,'#','낚시 부두'],[1,'K','선착장']]) {
    const count = map.rows.join('').split(ch).length-1
    const item = piers[i]
    add('마을 구조물','town/pier'+i,name,base+' · '+count+'칸',item?'partial':'missing',
      item?'layout.mjs · '+cells(item).length+'칸':'',i?'배 타는 자리와 낚시 자리를 분리해 판정':'부두에서 바다를 볼 때만 원본 pier 자리 적용')
  }
  const statue = world.items.find(a=>a.kind==='monument')
  add('마을 구조물','town/statue','후원자 동상 받침대',base+'#STATUE_TILE · '+xy(STATUE_TILE),
    !statue?'missing':at(statue,STATUE_TILE)&&cells(statue).length===1?'exact':'partial',
    statue?'layout.mjs · ('+[statue.x,statue.z]+')':'','받침대의 위치와 면적만 비교 · 인물은 후원자 프로필 참조')
  const decor = world.items.filter(a=>['cottage','house','stall','shed'].includes(a.kind))
  add('마을 구조물','town/scenery','장식 건물과 가판대','maps/village.ts · 회관 외 상점 출입구 없음','partial',
    'layout.mjs · '+decor.map(a=>a.name).join(', '),'장식 전용 · 마을 상점은 회관 자판기이며 별도 상인 NPC가 없음')
  const boat=links.find(e=>e.to==='crescent' && e.kind==='boat')
  add('선착장','boat/owner','내 섬과 친구 섬','Game.tsx#openBoat',boat?'partial':'missing',
    boat?'travel.mjs · ('+[boat.x,boat.z]+')':'',
    '원본 선착장 하나에서 목적지 선택 · 산책은 내 섬 전용 승선 지점 추가, 친구 섬 방문 미연결')
}

function travelRows(add,id,map,world,links) {
  const from=names[id], file=fileOf(map)
  // The preview exposes a single trigger per exit, in the order of the map's
  // two hall doors. Match destinations separately from lifts and boats.
  const paths = links.filter(e=>e.kind!=='lift' && e.kind!=='boat')
  for (const [index,e] of [...map.exits,...map.docks].entries()) {
    const boat=!!e.front
    const target=({isle:'crescent',home:'home4'})[e.target] || e.target
    const candidates=boat?links.filter(l=>l.kind==='boat'):paths
    const link=candidates.find(l=>l.to===target)
    if (link && !boat) paths.splice(paths.indexOf(link),1)
    const departure=boat?xy(e.front):e.at?xy(e.at)+' '+e.at.w+'×'+e.at.h:
      ({n:'북',s:'남',e:'동',w:'서'})[e.edge]+' '+e.from+'~'+e.to
    const shifted=link && (link.spawn[0]!==e.entry.tx || link.spawn[1]!==e.entry.ty)
    const note=boat?'근접 버튼으로 이동 · 원본 승선 방향과 목적지 조건 미연결':
      e.edge?'근접 버튼으로 이동 · 원본 지도 가장자리 통과 판정 미연결':'근접 버튼으로 이동 · 원본 출구 진입 판정 미연결'
    add(boat?'선착장':'지역 출구','travel/'+id+'/'+index,from+' → '+names[e.target],
      file+' · '+departure+' → '+xy(e.entry),link?'partial':'missing',
      link?'travel.mjs · ('+[link.x,link.z]+') → ('+link.spawn+')':'',
      link?(shifted?'이동한 도착지 허용 · ':'')+note:'대응하는 이동 지점 없음')
  }
  for (const gate of map.gates) {
    add('지역 개방','gate/'+id+'/'+gate.area,from+' → '+names[gate.area],file+' · '+xy(gate.front),'missing','',
      UNLOCKS[gate.area].name+' · 잠금 장애물과 구매 판정 미연결')
  }
  if (map.teleporter) {
    const pad=world.items.find(a=>a.kind==='pad')
    const {tiles,front}=map.teleporter
    const [dx,dy]=pad?.front||[0,pad?.d]
    add('순간이동기','pad/'+id,from,file+' · '+xy(tiles)+' → '+xy(front),pad?'partial':'missing',
      pad?'shore.js · ('+[pad.x,pad.z]+') → ('+[pad.x+dx,pad.z+dy]+')':'',
      '구조물과 앞 칸 · 산책은 지역 지도를 열며 활성화 조건, 거리 요금, 도착 방향 미연결')
  }
}

const fixtures = { shop:'자판기', fridge:'냉장고', trash:'쓰레기통', fame:'명예의 전당', laptop:'노트북',
  wardrobe:'옷 가게', elevator:'승강기', gallery:'전시대', mineDoor:'폐광 입구', notice:'잠긴 문 안내',
  vault:'등대', workbench:'작업대', farm:'농장 시설', forecast:'일기예보' }
function fixtureRows(add,id,map,world,grid) {
  // Several directions or neighbouring tiles can refer to the same fixture.
  // Count supported positions without claiming the action itself is wired.
  const grouped = new Map()
  for (const {act,front} of map.fixtures) {
    const key=act.id||act.text||act.kind
    const row=grouped.get(key)||{act,front,total:0,matched:0}
    const [dx,dy]=directions[front.facing]
    const a=itemAt(world,front.tx+dx,front.ty+dy)
    row.total++
    if(act.kind==='forecast'){
      if(grid[front.ty][front.tx]!=null && forecastBoardAt(world,front.tx+dx,front.ty+dy)) row.matched++
      grouped.set(key,row)
      continue
    }
    if (grid[front.ty][front.tx]!=null && a &&
      (a.name===fixtures[act.kind] || (act.kind==='gallery'&&a.name==='안내 데스크') ||
      (act.kind==='farm'&&['house','bed','machine'].includes(a.kind)))) {
      row.matched++
      if (act.kind==='farm') row.name=a.name
    }
    grouped.set(key,row)
  }
  for (const {act,front,total,matched,name} of grouped.values()) {
    const label=act.text||name||fixtures[act.kind]||act.kind
    const travel=['elevator','mineDoor'].includes(act.kind)
    const note=travel?'근접 이동만 지원 · 원본 진입 조건과 층 선택 미연결':
      matched?'모형 앞에 설 수 있는 위치 수 · 원본 상호작용 미연결':'원본 안내 또는 대응 모형 없음'
    add('고정물과 앞 칸','fixture/'+id+'/'+(act.id||act.kind)+(act.text?'/'+front.tx:''),
      names[id]+' · '+label,fileOf(map)+' · '+xy(front)+(total>1?' 등 '+total+'곳':''),
      matched?'partial':'missing',matched?(act.kind==='forecast'?'region-interiors.mjs':id==='village'?'layout.mjs':'areas.mjs')+' · '+matched+'/'+total+'곳':'',note)
  }
}

const spots = {
  pier:'부두',shore:'해안',river:'강',pond:'연못',waterfall:'폭포',lake:'호수',
  cave1:'얕은 웅덩이',cave2:'수정 웅덩이',cave3:'용암',sea:'바다',lagoon:'석호',estuary:'하구',creek:'갯골',
  marsh:'늪',bog:'수렁',ice:'얼음 구멍 뚫기',hotspring:'온천',wreck:'난파선',abyss:'심해',
}
// Test original interaction faces. A surviving stance is only a prerequisite,
// since the 3D scenery has no authority over casts or the spot ID.
function fishingRows(add,id,map,grid,casts) {
  if (!Object.keys(map.spots).length) return
  const counts=new Map()
  for (let y=0; y<map.h; y++) for (let x=0; x<map.w; x++) {
    if (!isWalkable(map,x,y,ALL_AREAS_OPEN,low)) continue
    const pos={x:(x+.5)*TILE,y:(y+.5)*TILE}
    for (const facing of Object.keys(directions)) {
      const act=interactionAt(map,pos,facing,ALL_AREAS_OPEN,low)
      if (act?.kind!=='fish' && act?.kind!=='drill') continue
      const key=act.kind==='drill'?map.spots.hole:act.spot
      if(casts){
        casts.push({x,y,facing,spot:key,kind:act.kind,blocked:grid[y][x]==null})
        continue
      }
      const count=counts.get(key)||{before:0,blocked:0}
      count.before++
      if (grid[y][x]==null) count.blocked++
      counts.set(key,count)
    }
  }
  for (const [spot,{before,blocked}] of counts) {
    add('낚시 위치와 방향','cast/'+id+'/'+spot,names[id]+' · '+(spots[spot]||spot),
      'map.ts#interactionAt · '+spot+' · '+before+'개 조합','partial',
      'layout.mjs#walkGrid · '+blocked+'개 차단',
      '썰물에 원본에서 가능한 칸과 방향 중 발 디딜 칸만 비교 · 낚시 판정 미연결')
  }
}

function forestRows(add,world) {
  for (const {id,tx,ty} of CHOP_TREES) {
    const tree=itemAt(world,tx,ty)
    const found=tree?.name==='벌목 나무'
    add('벌목 나무','chop/'+id,'숲 · '+id,'chop.ts#CHOP_TREES · '+xy({tx,ty}),
      found?'partial':'missing',found?'areas.mjs · '+tree.name:'',
      '한국 날짜에 따른 벌목 대상 선정과 그루터기 상태 미연결')
  }
}

function mineRows(add,mines) {
  const count=pred=>mines.filter(pred).length
  const up=count(({links})=>links.some(l=>l.kind==='stairs'&&l.to==='cave'))
  const down=count(({links,id})=>links.some(l=>l.to==='mine'+(Number(id.slice(4))+1)))
  const lifts=count(({map})=>map.fixtures.some(f=>f.act.kind==='mineLift'))
  const returns=count(({links})=>links.some(l=>l.kind==='lift'&&l.to==='cave'))
  add('폐광 이동','mine/up','올라가는 사다리','Game.tsx#leaveMine · '+mines.length+'층 모두 동굴행',
    'partial','travel.mjs#fromMine · 동굴행 '+up+'곳','나머지는 직전 층으로 연결')
  add('폐광 이동','mine/down','내려가는 사다리','mine/gen.ts · 채굴 후 출현',
    'partial','mine-path.mjs#openMinePath · '+down+'곳','산책용 길과 다음 층 사다리가 처음부터 노출됨')
  add('폐광 이동','mine/hole','여러 층을 건너뛰는 구멍','mine/gen.ts','missing','','채굴 뒤 출현하는 구멍과 낙하 연출 미연결')
  add('폐광 이동','mine/lift','폐광 승강기','mine/floors.ts · '+lifts+'개 층',
    'partial','travel.mjs · 동굴행 '+returns+'곳','승강기 층 선택 미연결')
}

export function places() {
  const rows=[], mines=[]
  function add(group,id,name,source,status,target,note) {
    rows.push({group,id,name,source,status,target,note})
  }
  for (const id of ids) {
    const map=source(id), world=area(id,true), grid=walkGrid(world)
    const links=exits(id,world)
    walkRow(add,id,map,compare(id,map,grid),world)
    fishingRows(add,id,map,grid)
    if (map.id==='mine') {
      mines.push({id,map,links})
      continue
    }
    travelRows(add,id,map,world,links)
    fixtureRows(add,id,map,world,grid)
    if (id==='village') villageRows(add,map,world,links)
    if (id==='forest') forestRows(add,world)
    if (map.tidal) {
      const high=walkGrid({...world,lowTide:false})
      const stats=maskStats(compare(id,map,high,{...low,tide:'high'}))
      add('지형 상태','tide/'+id,'갯벌 밀물','map.ts#isWalkable · 통행 '+stats.before+'칸',
        'partial','layout.mjs#walkGrid · 통행 '+stats.after+'칸',stats.summary+' · 산책 배치를 밀물로 가정, 실제 산책은 썰물 고정')
    }
    if (map.spots.hole) add('지형 상태','ice/'+id,'얼음 구멍','map.ts#addHole',
      'missing','','방문 중 얼음 뚫기와 재결빙에 따른 통행 변경 미연결')
  }
  mineRows(add,mines)
  return rows
}
