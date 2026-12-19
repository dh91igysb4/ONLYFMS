import {CHOP_TREES} from '../../src/games/fishing/chop.ts'
import {forecastBoardAt} from '../layout.mjs'
import {FURNITURE} from '../../src/games/fishing/home.ts'
import {FACILITIES} from '../../src/games/fishing/farm/data.ts'
import {bedOfFixture, siteOfFixture} from '../../src/games/fishing/maps/farm.ts'

const steps = {up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]}
const travel = new Set(['elevator','mineLift','ladder','mineDoor'])
const labels = {shop:'자판기', wardrobe:'옷 가게', laptop:'노트북', fridge:'냉장고', trash:'쓰레기통',
  fame:'명예의 전당', workbench:'작업대', vault:'등대', gallery:'전시대', forecast:'일기예보'}
const records = {biggest:'최대어', total_earned:'누적 수익', dex:'도감', challenges:'도전과제'}
const ores = {rock:'돌', hard:'단단한 돌', iron:'철광석', crystal:'수정', goldOre:'금광석', gem:'보석', weed:'잡초'}
const contains = (a,x,z) => a.x<=x && x<a.x+a.w && a.z<=z && z<a.z+a.d
const edge = (x,z,u,v) => x===u?'h:'+x+','+Math.max(z,v):'v:'+Math.max(x,u)+','+z

function fixtureLabel(act){
  if(act.kind!=='farm') return labels[act.kind]
  if(act.id==='storage') return '농장 창고'
  const bed = bedOfFixture(act.id)
  if(bed!==null) return '이랑 '+(bed+1)
  return FACILITIES.find(f=>f.id===siteOfFixture(act.id))?.label
}

// The walking preview has no save state. Report adjacent reachable places,
// never whether a shop is open, a tree is active or a crop can be harvested.
export function fixtureAccess({id, world, map, reachable}){
  const rows = [], walls = new Set(world.walls)
  const itemIndex = new Map()
  for(const a of world.items){
    for(let z=a.z;z<a.z+a.d;z++) for(let x=a.x;x<a.x+a.w;x++) itemIndex.set(x+','+z,a)
  }
  function add(key,kind,name,points,note,source,partial=false){
    rows.push({key:'fixture/'+id+'/'+key,kind,name,points,note,source,...(partial?{partial:true}:{})})
  }
  function canFace(x,z,dir){
    const [dx,dz] = steps[dir]
    return world.tiles[z]?.[x]!=null && reachable(x,z) && !walls.has(edge(x,z,x+dx,z+dz))
  }
  function perimeter(a){
    const points = []
    for(const [dir,[dx,dz]] of Object.entries(steps)){
      for(let z=a.z;z<a.z+a.d;z++) for(let x=a.x;x<a.x+a.w;x++){
        const u=x-dx,v=z-dz
        if(!contains(a,u,v) && canFace(u,v,dir)) points.push([u,v,dir])
      }
    }
    return points
  }

  // Preserve individual record slots. Multiple fronts of one counter or
  // planting bed belong to the same row. A notice is backed by an actual
  // glazed partition edge in region-interiors.mjs, not a restaurant model.
  const groups = new Map()
  for(const {act,front} of map.fixtures){
    if(travel.has(act.kind)) continue
    const {tx:x,ty:z,facing:dir} = front, [dx,dz] = steps[dir]
    const u=x+dx,v=z+dz
    const notice = act.kind==='notice', farm = act.kind==='farm'
    const label = fixtureLabel(act)
    const match = a => {
      if(act.kind==='gallery') return a.kind==='fixture' && [label,'안내 데스크'].includes(a.name)
      const kind = farm?['house','machine','bed']:act.kind==='vault'?['beacon']:act.kind==='workbench'?['machine']:['fixture']
      return kind.includes(a.kind) && a.name===label
    }
    let a = itemIndex.get(u+','+v)
    if(!a || !match(a)) a = null
    let point = null, alternate = false
    if(notice){
      if(walls.has(edge(x,z,u,v)) && reachable(x,z)) point=[x,z,dir]
    }else if(act.kind==='forecast'){
      if(forecastBoardAt(world,u,v) && canFace(x,z,dir)) point=[x,z,dir]
    }else{
      if(a && canFace(x,z,dir)){
        const offset = act.kind==='vault'?[Math.floor(a.w/2),a.d]:a.front
        if(!offset || a.kind==='bed' || (x===a.x+offset[0] && z===a.z+offset[1])) point=[x,z,dir]
      }
      // Re-anchor a uniquely identified, moved model at its actual front.
      // Never substitute a decorative house or a different record slot.
      if(!point && !act.slot && act.kind!=='gallery'){
        const matches = world.items.filter(match)
        if(matches.length===1){
          a=matches[0]
          const [ox,oz] = a.front || [Math.floor(a.w/2),a.d]
          point=perimeter(a).find(([px,pz,f])=>f===dir && px===a.x+ox && pz===a.z+oz)
          alternate=!!point
        }
      }
    }
    let key=act.kind, name=label, kind='시설', note='모형 앞 접근과 바라보는 방향을 확인.'
    if(act.slot){
      key+='/'+act.slot.group+'/'+(act.slot.key??act.slot.index)
      name+=' · '+(records[act.slot.key]??'게임 액자 '+(act.slot.index+1))
      note='액자 자리만 확인. 게시판과 기록 보유자 표시는 별도.'
    }else if(farm){
      key+='/'+act.id
      kind='농장'
      note='예시 배치. 시설 건설과 이랑 개방 상태는 원작에서 결정.'
    }else if(notice){
      key+='/'+act.text
      name=act.text
      kind='안내'
      note='잠긴 구역의 유리벽 경계만 확인. 안내문 표시와 영업 기능은 없음.'
    }else if(act.kind==='vault'){
      name='마을 금고 · 등대'
      note='마을 등대 앞. 금고 조회와 기부는 원작에서 처리.'
    }else if(act.kind==='gallery' || act.kind==='laptop'){
      key+='/'+u+','+v
      name=a?.name??label
      if(act.kind==='gallery') note='받침대 또는 데스크 앞. 전시관 확장과 기증 상태는 별도.'
    }
    if(!groups.has(key)) groups.set(key,{kind,name,note,points:[],partial:notice||farm||!!act.slot||act.kind==='gallery'})
    const row=groups.get(key)
    if(!point || alternate) row.partial=true
    if(alternate) row.note='이동한 모형의 정면에서 접근 가능한 칸.'
    if(point && !row.points.some(p=>p.every((n,i)=>n===point[i]))) row.points.push(point)
  }
  for(const [key,row] of groups){
    add(key,row.kind,row.name,row.points,row.points.length?row.note:'대응하는 3D 대상 또는 접근 가능한 앞칸 없음.',
      'map.ts#interactionAt',row.partial)
  }
  for(const p of map.props){
    if(!p.id) continue
    const name=FURNITURE.find(f=>f.id===p.id)?.name, a=itemIndex.get(p.tx+','+p.ty)
    const points=a?.kind==='furniture' && a.name===name ? perimeter(a) : []
    add('furn/'+p.id+'/'+p.tx+','+p.ty,'가구',name??p.id,points,'예시 가구의 실제 면적 기준. 저장된 배치와 회전은 별도.', 'home.ts#homeMap',true)
  }
  if(map.id==='forest') for(const tree of CHOP_TREES){
    const a=itemIndex.get(tree.tx+','+tree.ty)
    const points=a?.kind==='pine' && a.name==='벌목 나무' ? perimeter(a) : []
    add('chop/'+tree.id,'벌목','벌목 나무 '+tree.id,points,'벌목 후보. 오늘의 나무와 벌목 가능 여부는 원작에서 결정.', 'chop.ts#CHOP_TREES',true)
  }
  if(map.id==='mine') for(const [kind,nodes] of Object.entries(Object.groupBy(map.nodes,n=>n.kind))){
    const name=ores[kind], points=[]
    let placed=0, reached=0
    for(const n of nodes){
      const a=itemIndex.get(n.tx+','+n.ty)
      if(a?.kind!=='ore' || a.name!==name) continue
      placed++
      const next=perimeter(a)
      if(next.length) reached++
      points.push(...next)
    }
    add('node/'+kind,'채광',name,points,`예시 층 원본 ${nodes.length}개 · 산책 배치 ${placed}개 · 바로 접근 ${reached}개. 채굴 후 변화는 제외.`, 'mine/floors.ts#mineMapOf',true)
  }
  return rows
}
