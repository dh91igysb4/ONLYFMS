import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {area} from './areas.mjs'
import {exits} from './travel.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'
import {walkGrid,canStep} from './layout.mjs'
import {walkingHeight,navigation} from './free-walk.mjs'
import {regionShape} from './region-shape.mjs'
import {datum,drainage,terrainHeight,channelHeight,footbridges,deckAt} from './watershed.mjs'

const cache=new Map()
function basin(key){
  if(!cache.has(key)){
    const id=key==='flood'?'tideflat':key
    const w=area(id,true)
    if(key==='flood')w.lowTide=false
    const model=buildRegion(w,{value:0},exits(id,w))
    cache.set(key,{...model,w,grid:walkGrid(w),shape:regionShape(id)})
  }
  return cache.get(key)
}
after(()=>{for(const {scene,player} of cache.values())disposeRegion(scene,player)})

function vertex(id,x,z){
  const g=basin(id).coast.geometry
  const k=4*((z+6)*(g.parameters.widthSegments+1)+x+6)
  const {mask,position:p}=g.attributes
  return [p.getX(k),p.getY(k)+(datum[id]??0),p.getZ(k),mask.getX(k)]
}
test('four pairs of maps join on the water, both banks and the walking route',()=>{
  // The river exits west. The others cross the southern boundary.
  for(const [a,b,out,inlet,centre,road,radius] of [
    ['summit','lake',50,0,29,46,1],['lake','river',48,0,21.5,25,1],
    ['river','forest',0,48,17,7,3],['forest','tideflat',38,0,5,2,2]
  ]){
    const point=(id,s,v)=>a==='river'?vertex(id,s,v):vertex(id,v,s)
    const span=(radius+1)*4
    for(const v of [...Array.from({length:2*span+1},(_,i)=>centre+(i-span)/4),road]){
      const p=point(a,out,v),q=point(b,inlet,v)
      const across=a==='river'?2:0
      assert.ok(Math.abs(p[across]-q[across])<.0001)
      assert.ok(Math.abs(p[1]-q[1])<.0001,a+' → '+b+' at '+v+' '+p[1]+' '+q[1])
      assert.ok(Math.abs(p[3]-q[3])<.005,a+' → '+b+' wetness at '+v)
      if(Math.abs(v-centre)<radius)assert.ok(p[3]>.5)
      if(Math.abs(v-centre)>radius)assert.ok(p[3]<.5)
    }
  }
})

test('actual triangles descend along the meltwater, falls, outlet and gorge',t=>{
  let maxRise=0,maxError=0,n=0
  for(const key of ['summit','spill','lake','river']){
    const id=key==='spill'?'lake':key,{w}=basin(id)
    let last=Infinity
    for(const {x,z,dx,dz,d} of drainage[key].segments)for(let v=0;v<d;v+=.05){
      const u=x+dx*v,b=z+dz*v
      if(b<0||b>w.tiles.length)continue
      const h=terrainHeight(w,u,b)
      assert.ok(Number.isFinite(h))
      maxRise=Math.max(maxRise,h-last)
      maxError=Math.max(maxError,Math.abs(h-channelHeight(key,b)))
      last=h;n++
    }
  }
  t.diagnostic(JSON.stringify({n,maxRise,maxError}))
  assert.ok(maxRise<.0001)
  assert.ok(maxError<.04)
})

// Flood fill the baked mask at quarter-tile resolution, including the
// inundated ground under the planks. Separate ponds intentionally remain.
test('mouths are not severed by a dry vertex or a diagonal touch',()=>{
  for(const [key,count] of Object.entries({river:1,lake:1,summit:2,forest:3,swamp:1,tideflat:1,flood:1})){
    const {w,coast}=basin(key),g=coast.geometry,stride=g.parameters.widthSegments+1
    const wet=new Set()
    for(let j=24;j<=24+w.tiles.length*4;j++)for(let i=24;i<=24+w.tiles[0].length*4;i++){
      const k=i+j*stride
      if(g.attributes.mask.getX(k)>.52)wet.add(k)
    }
    const pools=[]
    while(wet.size){
      const region=[wet.values().next().value]
      wet.delete(region[0])
      for(const k of region)for(const d of [-1,1,stride,-stride])if(wet.delete(k+d))region.push(k+d)
      pools.push(region.length)
    }
    assert.equal(pools.length,count,key+' pools '+pools)
  }
})

test('every dry cell in the three upland maps is reachable without wading',()=>{
  for(const id of ['summit','lake','river']){
    const {w,grid}=basin(id),seen=new Set([w.start.join()])
    for(const key of seen){
      const [x,z]=key.split(',').map(Number)
      for(const [a,b] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]){
        if(canStep(grid,x,z,a,b))seen.add([a,b].join())
      }
    }
    grid.forEach((row,z)=>row.forEach((h,x)=>{
      if(h==null)return
      assert.ok(seen.has([x,z].join()),id+' isolated '+[x,z])
      if(['jetty','plank','ice'].includes(w.tiles[z][x])||deckAt(id,x+.5,z+.5)!==null)return
      assert.ok(vertex(id,x+.5,z+.5)[3]<.5,id+' submerged '+[x,z])
    }))
  }
})
test('no vertical snaps on traversable edges or steps through the bridge rails',t=>{
  let maxChange=0,total=0
  for(const id of ['river','lake','summit','swamp','tideflat','gorge','cape','floe']){
    const {w,grid}=basin(id),nav=navigation(grid)
    for(const [name,x,z,width] of footbridges)if(id===name){
      assert.ok(nav.clear([x-width*.5-.25,z],[x+width*.5+.25,z]))
      for(const side of [-1,1])assert.ok(!nav.clear([x,z],[x,z+side]))
    }
    for(let z=0;z<grid.length;z++)for(let x=0;x<grid[z].length;x++)for(const [dx,dz] of [[0,1],[1,0]]){
      if(!canStep(grid,x,z,x+dx,z+dz))continue
      let prev=walkingHeight(w,grid,[x+.5,z+.5])
      for(let i=1;i<=20;i++){
        const h=walkingHeight(w,grid,[x+.5+dx*i/20,z+.5+dz*i/20])
        maxChange=Math.max(maxChange,Math.abs(h-prev))
        total++;prev=h
      }
    }
  }
  t.diagnostic(JSON.stringify({total,maxChange}))
  assert.ok(maxChange<.125)
})
test('packed shore pigment keeps sand and both phases of the mudflat',()=>{
  for(const id of ['island','tideflat','crescent','twin','farm']){
    const a=basin(id).coast.geometry.attributes.ink
    let sand=0
    for(let i=0;i<a.count;i++)if(a.getW(i)<-.8)sand++
    assert.ok(sand>50,id+' lost its beach')
  }
  const low=basin('tideflat'),high=basin('flood')
  assert.ok(low.grid[15][10]>0)
  assert.equal(high.grid[15][10],null)
  assert.ok(vertex('tideflat',10.5,15.5)[3]<.02)
  assert.ok(vertex('flood',10.5,15.5)[3]>.99)
})
