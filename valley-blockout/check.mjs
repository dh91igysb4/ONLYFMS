import {center,navigation} from './free-walk.mjs'
import {ids,source,area} from './areas.mjs'
import {landscape} from './landscape.js'
import {walkGrid,route,overlap,canStep,surface} from './layout.mjs'
import {isWalkable,ALL_AREAS_OPEN,blockedBetween} from '../src/games/fishing/map.ts'
import assert from 'node:assert/strict'
let n=0
for(const id of ids.slice(1)){
  const s=area(id),m=source(id),g=walkGrid(s)
  let count=0
  landscape(s,(i,x,y,z,w,h,d,c)=>{
    count++
    assert.ok([i,x,y,z,w,h,d,c].every(Number.isFinite)&&Math.min(w,h,d)>0,id+' tile '+i)
  })
  assert.ok(count<=10000,id+' exceeds terrain capacity')
  if(id==='forest')assert.equal(s.items.filter(a=>a.name==='벌목 나무').length,31)
  const diff=[]
  for(const [z,row] of g.entries())for(const [x,h] of row.entries()){
    assert.ok(Number.isFinite(surface(s,x,z)))
    for(const [dx,dz] of [[1,0],[0,1]]){
      const u=x+dx,v=z+dz
      if(h!=null&&g[v]?.[u]!=null)
        assert.equal(canStep(g,x,z,u,v),!blockedBetween(m,x,z,dx,dz),id+' ('+[x,z]+') → ('+[u,v]+')')
    }
    if((h!=null)!==isWalkable(m,x,z,ALL_AREAS_OPEN,{tide:'low',holes:new Set()}))diff.push([x,z,m.rows[z][x]])
  }
  const bad=s.items.filter(a=>s.items.some(b=>overlap(a,b)))
  const links=s.markers.filter(a=>a.name.endsWith('방향')).map(a=>[a.x,a.z])
  for(const a of s.items)if(a.front&&!a.quiet)links.push([a.x+a.front[0],a.z+a.front[1]])
  const nav=navigation(g)
  const lost=links.filter(t=>!route(g,s.start,t).length||!nav.path(center(s.start),center(t)).length)
  if(diff.length||bad.length||lost.length||g[s.start[1]][s.start[0]]==null){
    console.log(id,'diff',diff.length,diff.slice(0,3),'overlap',bad.slice(0,1),'lost',lost.slice(0,5),'spawn',s.start,g[s.start[1]][s.start[0]])
    n++
  }
}
assert.equal(n,0)
console.log('Verified',ids.length-1,'additional layouts')
const flats=area('tideflat')
flats.lowTide=false
const tideMap=source('tideflat')
walkGrid(flats).forEach((row,z)=>row.forEach((h,x)=>{
  assert.equal(h!=null,isWalkable(tideMap,x,z,ALL_AREAS_OPEN))
}))
