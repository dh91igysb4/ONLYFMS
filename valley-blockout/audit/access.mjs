import {accessContext,allContexts,travelAccess} from './access-context.mjs'
import {waterAccess} from './water-access.mjs'
import {fixtureAccess} from './fixture-access.mjs'

const byFace={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]}
export const accessLabels={ready:'접근 가능',conditional:'선행 채굴',check:'자리 미확인',different:'동선 다름'}

// A route may pass through a removable rock only in this second, explicitly
// hypothetical check. Reject routes that require destroying the target first.
function afterMining(ctx,rows){
  if(!rows.some(r=>r.kind==='채광'&&!r.points.length))return
  const items=ctx.world.items.filter(a=>a.kind!=='ore')
  const open=accessContext(ctx.id,{...ctx.world,items})
  const possible=fixtureAccess({...ctx,reachable:open.reachable})
  for(const row of rows){
    if(row.points.length||row.kind!=='채광')continue
    const candidates=possible.find(r=>r.key===row.key)?.points||[]
    const valid=candidates.filter(([x,z,f])=>{
      const [dx,dz]=byFace[f]
      return !open.path(x,z).some(([u,v])=>x+dx===u&&z+dz===v)
    })
    if(valid.length){
      row.points=valid
      row.later=true
      row.note='앞을 막는 채굴 대상을 제거할 수 있다고 가정한 경로. 실제 채굴 순서는 미검증. '+row.note
    }
  }
  return open
}
export function inspectAccess(ctx,contexts){
  const entries=[...waterAccess(ctx),...fixtureAccess(ctx),...travelAccess(ctx,contexts)]
  const opened=ctx.map.id==='mine'&&afterMining(ctx,entries)
  const keys=new Set(),byName=new Map()
  for(const row of entries){
    if(keys.has(row.key))throw new Error(ctx.id+' 중복 기능 '+row.key)
    keys.add(row.key)
    byName.set(row.name,1+(byName.get(row.name)||0))
  }
  const labels=new Map()
  for(const row of entries){
    if(byName.get(row.name)>1){
      const next=(labels.get(row.name)||0)+1
      labels.set(row.name,next)
      row.name+=' '+next
    }
    row.state=row.issue?'different':row.later?'conditional':row.points.length?'ready':'check'
    // Choose the nearest legal stance for the line. All alternatives remain
    // available for inspection, including several directions at the same tile.
    const graph=row.later?opened:ctx
    let route=[]
    for(const p of row.points){
      const candidate=graph.path(...p)
      if(!candidate.length)throw Error(ctx.id+' 경로 없음 '+row.key)
      if(!route.length||candidate.length<route.length){
        route=candidate
        row.front=p
      }
    }
    row.route=route
  }
  return {start:ctx.start,terrain:ctx.tiles,entries}
}
export function accessReport(){
  const contexts=allContexts(),maps={}
  for(const [id,ctx] of contexts){
    maps[id]=inspectAccess(ctx,contexts)
    if(ctx.map.tidal){
      const high=accessContext(id,{...ctx.world,lowTide:false})
      maps[id].high=inspectAccess(high,contexts)
    }
  }
  return maps
}

// Coordinate comparisons remain available as a diagnostic. They cannot fail
// a gameplay access check. Do not add the same inspection to two asset rows.
export function placeInventory(raw,maps){
  return raw.map(row=>{
    if(row.id.startsWith('walk/')){
      const map=maps[row.id.slice(5)]
      const counts=Object.fromEntries(Object.keys(accessLabels).map(k=>[k,map.entries.filter(r=>r.state===k).length]))
      return {...row,group:'기능별 접근 경로',source:'원작 지형 기능 '+map.entries.length+'항목',
        status:counts.check||counts.different||counts.conditional?'partial':'exact',
        target:Object.entries(counts).filter(([,n])=>n).map(([k,n])=>accessLabels[k]+' '+n).join(' · '),
        note:'현재 3D 출발점에서 실제 대상까지의 동선만 확인. 원작 동작과 해금 조건은 별도.'}
    }
    if(row.id.startsWith('cast/')){
      const [,id,spot]=row.id.split('/')
      const entry=maps[id].entries.find(r=>r.key==='fish/'+spot)
      return {...row,source:'map.ts#spotFor · '+spot,status:entry?.points.length?'partial':'missing',
        target:'3D 위치와 방향 '+(entry?.points.length??0)+'개 조합',note:entry?.note??'자리 확인 필요'}
    }
    return row
  })
}
