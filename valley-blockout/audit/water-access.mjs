import { AREAS } from '../../src/games/fishing/data.ts'
import { spotFor } from '../../src/games/fishing/map.ts'
import { cells } from '../layout.mjs'

// Translate the *visible* terrain to the MapDef water vocabulary. In the 3D
// renderer "deep" means ordinary sea. Only "abyss" is the wreck's deep spot.
// A colour transition ("slope") and decorative streams have no spot identity.
const water = {
  surf:'water', shore:'water', deep:'water', abyss:'deep', river:'river',
  pond:'pond', pool:'basin', lake:'lake', cavepool:'cave-pool', crystal:'crystal',
  lava:'lava', lagoon:'lagoon', marsh:'marsh', bog:'bog', spring:'hotspring', creek:'creek',
}
const label = {
  pier:'부두', shore:'해안', river:'강', pond:'연못', waterfall:'폭포', lake:'호수',
  cave1:'얕은 웅덩이', cave2:'수정 웅덩이', cave3:'용암', sea:'바다', lagoon:'석호',
  estuary:'하구', creek:'갯골', marsh:'늪', bog:'수렁', ice:'얼음 구멍',
  hotspring:'온천', wreck:'난파선', abyss:'심해',
}
const faces = [['up',0,-1],['down',0,1],['left',-1,0],['right',1,0]]

function row(map,spot,high) {
  const drill=spot===map.spots.hole
  let condition=''
  if (map.id==='mine') condition='폐광 예시 층 · 원작은 동굴 낚시로 처리'
  else if (drill) condition='앞 칸의 얼음을 뚫은 뒤 낚시'
  else if (spot==='creek') condition='썰물에만 열리는 갯골'
  else if (spot==='estuary') condition=high?'밀물 가정 · 잠긴 진흙도 하구로 계산':'썰물 기준 · 밀물에는 잠긴 진흙도 하구에 포함'
  else if (spot==='pier') condition='낚시 부두에서 바다 방향'
  else if (spot==='shore') condition='선착장 포함 · 낚시 부두 제외'
  return {
    key:'fish/'+spot, kind:drill?'얼음 뚫기':'낚시',
    name:drill?'얼음 뚫기와 낚시':(label[spot]||spot)+' 낚시',
    points:[], note:[condition,'지형상 후보 · 행동 판정 미연결'].filter(Boolean).join(' · '),
    source:drill||map.tidal?'map.ts#interactionAt':'map.ts#spotFor',
  }
}

export function waterAccess(ctx) {
  const {world,map}=ctx
  const high=world.lowTide===false
  const area=AREAS.find(a=>a.id===map.id)
  // Keep expected IDs even if the preview removed every matching water tile.
  // The source uses a special pier rule and assigns mine pools per floor.
  const expected=new Set([...(area?.spots||[]),...Object.values(map.spots)])
  if (high) for (const spot of area?.tideSpots||[]) expected.delete(spot)
  if (!expected.size) return []
  const rows=new Map([...expected].map(spot=>[spot,row(map,spot,high)]))
  const {tiles}=world, width=tiles[0].length
  const covered=new Set(), pier=new Set()
  // Piers, boats, reeds and submerged rocks retain water underneath. Never
  // count that water as an open target. Only the fishing pier changes spot.
  for (const item of world.items||[]) {
    for (const [x,z] of cells(item)) {
      covered.add(z*width+x)
      if (item.kind==='pier' && item.name==='낚시 부두') pier.add(z*width+x)
    }
  }
  for (let z=0;z<tiles.length;z++) for (let x=0;x<width;x++) {
    if (!ctx.reachable(x,z)) continue
    const standing=pier.has(z*width+x)?'pier':null
    for (const [facing,dx,dz] of faces) {
      const u=x+dx,v=z+dz, tile=tiles[v]?.[u]
      if (!tile || covered.has(v*width+u)) continue
      const spot=tile==='ice'?map.spots.hole:
        tile==='mud'?(high?map.spots.mud:null):spotFor(map,standing,water[tile]??null)
      rows.get(spot)?.points.push([x,z,facing])
    }
  }
  return [...rows.values()]
}
