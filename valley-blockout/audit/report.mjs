import {accessReport,accessLabels,placeInventory} from './access.mjs'
import {catalogue} from './catalogue.mjs'
import {places,differences} from './places.mjs'
import {wardrobe} from './wardrobe.mjs'
import {mechanics} from './mechanics.mjs'
import {AREAS} from '../../src/games/fishing/data.ts'
import {groups} from '../areas.mjs'

export const labels={exact:'대응 확인',partial:'일부 대응',missing:'미연결',ui:'원작 화면 유지'}
export function report(){
  const access=accessReport()
  const rows=[...placeInventory(places(),access),...mechanics(),...wardrobe(),...catalogue()]
  const counts=Object.fromEntries(Object.keys(labels).map(s=>[s,0]))
  const keys=new Set()
  for(const row of rows){
    const key=JSON.stringify([row.group,row.id])
    if(keys.has(key)||!Object.hasOwn(labels,row.status)||['group','id','name','source','note','status','target']
      .some(k=>typeof row[k]!=='string'||(!row[k]&&k!=='target')))throw new Error(key)
    keys.add(key);counts[row.status]++
  }
  const maps=differences().map(m=>{
    const cells=m.tiles.join(''),count=c=>cells.split(c).length-1
    const blocked=count('-'),opened=count('+'),fish=m.casts.filter(c=>c.kind==='fish')
    return {...m,blocked,opened,fishing:fish.length,lost:fish.filter(c=>c.blocked).length,
      changed:!!(blocked+opened+m.edges.length),size:m.width*m.height}
  })
  const sum=f=>maps.reduce((n,a)=>n+f(a),0)
  const totals={areas:AREAS.length,layouts:maps.length,tiles:sum(m=>m.size),changed:sum(m=>Number(m.changed)),
    blocked:sum(m=>m.blocked),opened:sum(m=>m.opened),edges:sum(m=>m.edges.length),
    fishing:sum(m=>m.fishing),lost:sum(m=>m.lost)}
  const entries=Object.values(access).flatMap(m=>m.entries)
  // A mine pool cannot compensate for a missing pool inside the cave.
  const spots=AREAS.flatMap(a=>a.spots.map(spot=>[a.id,'fish/'+spot]))
  const reached=spots.filter(([id,key])=>access[id]?.entries.some(e=>e.key===key&&e.points.length))
  totals.access={spots:spots.length,reached:reached.length,
    ...Object.fromEntries(Object.keys(accessLabels).map(k=>[k,entries.filter(r=>r.state===k).length]))}
  return {rows,counts,labels,maps,groups,totals,access,accessLabels}
}
