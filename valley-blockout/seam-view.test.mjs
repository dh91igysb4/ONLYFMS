import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {ALL_AREAS_OPEN as opened,TILE} from '../src/games/fishing/map.ts'
import {neighboursOf} from '../src/games/fishing/neighbours.ts'
import {mainland,createBorders} from './seam-view.mjs'
import {buildLiveScene} from './live-render.mjs'
import {buildHorizon} from './horizon.mjs'
import {meshBytes} from './render-budget.mjs'

test('the rendered feet on the 66 two-way paths meet, including the four-tile offset at the beach',()=>{
  const places=mainland(),parts=new Map()
  const cond={gameDay:1,gameMinute:720,season:'spring',weather:'sun'}
  try{
    for(const id of places.keys()){
      const map=MAPS[id]
      const part=buildLiveScene({map,opened,cond,player:map.spawn,phase:'idle'})
      parts.set(id,part)
    }
    let checked=0
    for(const [id,p] of places)for(const {map,ox,oy} of neighboursOf(MAPS[id])){
      const q=places.get(map.id)
      assert.deepEqual([q.x-p.x,q.z-p.z],[ox/TILE,oy/TILE])
      const east=q.x===p.x+p.w,south=q.z===p.z+p.d
      if(!east&&!south)continue
      const a=parts.get(id),b=parts.get(map.id)
      const eps=1e-4
      for(let j=.5;j<(east?p.d:p.w);j++){
        const x=east?p.w-eps:j,z=south?p.d-eps:j
        const u=east?eps:x+p.x-q.x,v=south?eps:z+p.z-q.z
        if(a.grid[Math.floor(z)][Math.floor(x)]==null||b.grid[Math.floor(v)]?.[Math.floor(u)]==null)continue
        const here=a.ground(x,z),there=b.ground(u,v)
        there.x+=q.x-p.x;there.z+=q.z-p.z
        assert.ok(here.distanceTo(there)<.003,id+' → '+map.id+' at '+j)
        checked++
      }
    }
    assert.equal(checked,66)
  }finally{for(const b of parts.values())b.dispose()}
})

function fixture(buildFar){
  const made=[],disposed=[]
  const borders=createBorders(id=>{
    const player=new T.Object3D(),scene=new T.Scene(),coast={material:new T.MeshStandardMaterial()}
    const part={id,scene,coast,player,world:{live:true},animate(){},dispose(){
      assert.ok(!disposed.includes(part))
      disposed.push(part)
      coast.material.dispose()
    }}
    made.push(part)
    return part
  },{shadowMap:{}},buildFar)
  return {borders,made,disposed}
}

test('crossing promotes the visible region, preserves real input and eases only the feet gap',()=>{
  const {borders,made,disposed}=fixture()
  const a=borders.enter('village')
  a.player.position.set(25,1.75,.31)
  borders.update([25,.31],12)
  const [b]=a.scene.userData.adjacent
  assert.equal(b.id,'river')
  assert.equal(b.player.visible,false)
  assert.deepEqual(b.offset.toArray(),[0,0,-34])
  assert.equal(borders.enter('river'),b)
  b.player.position.set(25,1.75,33.81)
  borders.update([25,33.81],12.016)
  assert.equal(a.player.visible,false)
  assert.equal(b.player.visible,true)
  assert.equal(a.scene.userData.adjacent.length,0)
  assert.equal(b.scene.userData.adjacent[0],a)
  assert.ok(b.player.position.z>34.2&&b.player.position.z<34.31)
  b.player.position.set(25.35,1.75,33.24)
  borders.update([25.35,33.24],12.18)
  assert.deepEqual(b.player.position.toArray(),[25.35,1.75,33.24])
  assert.equal(made.length,2)
  borders.update([25,16],13)
  assert.deepEqual(disposed,[a])
  borders.clear()
  assert.equal(disposed.length,2)
})

test('corner aprons meet, adjacent state invalidation and transport dispose stale scenes once',()=>{
  const {borders,made,disposed}=fixture()
  const a=borders.enter('village')
  borders.update([.5,4.5],1)
  const parts=new Map([a,...a.scene.userData.adjacent].map(b=>[b.id,b]))
  assert.equal(parts.size,4)
  assert.equal(parts.get('forest').bounds.z,48)
  assert.equal(parts.get('river').bounds.x,0)
  assert.equal(parts.get('tideflat').bounds.y,0)
  assert.equal(a.bounds.y,0)
  const stale=parts.get('tideflat')
  borders.update([.5,4.5],2,b=>b!==stale)
  assert.deepEqual(disposed,[stale])
  assert.ok(a.scene.userData.adjacent.some(b=>b.id==='tideflat'&&b!==stale))
  borders.update(null,3)
  assert.equal(a.edges,0)
  assert.equal(a.scene.userData.adjacent.length,0)
  borders.enter('hall')
  borders.clear()
  assert.equal(disposed.length,made.length)
})

const cond={gameDay:1,gameMinute:720,season:'spring',weather:'sun'}
const landscape=(id,tide='high')=>buildHorizon({map:MAPS[id],opened,cond,dyn:{tide}})

test('all seven areas keep their own terrain, water and instanced woods within the far mesh budget',()=>{
  let bytes=0
  for(const [id,p] of mainland()){
    const part=landscape(id)
    try{
      const {scene,coast}=part
      assert.equal(part.player,undefined)
      assert.ok(scene.children.every(o=>!o.castShadow&&!o.receiveShadow))
      assert.ok(scene.children.some(o=>o.isInstancedMesh&&o.count>10))
      const grid=coast.geometry.userData.sampleGrid
      assert.equal(grid.res,1)
      assert.equal(grid.stride,p.w+2*grid.margin+1)
      for(const a of Object.values(coast.geometry.attributes))assert.ok(a.array.every(Number.isFinite),id)
      const marker={village:'마을회관',cape:'방파제 등대'}[id]
      if(marker)assert.ok(scene.getObjectByName(marker))
      bytes+=meshBytes(scene)
      const prop=scene.children.find(o=>o.isInstancedMesh)
      part.light(cond)
      const daylight=prop.material.color.r
      part.light({...cond,gameMinute:0})
      assert.ok(prop.material.color.r<daylight)
    }finally{part.dispose()}
  }
  assert.ok(bytes<2.25*1048576,'all far buffers: '+bytes)
})

test('distant terrain stays visible, fades at rest, promotes on crossing and releases on transport',()=>{
  const low=[],released=[]
  const {borders,made,disposed}=fixture(id=>{
    const part=landscape(id)
    low.push(part)
    part.coast.geometry.addEventListener('dispose',()=>released.push(part))
    return part
  })
  const a=borders.enter('village')
  const peers=a.scene.userData.adjacent
  const river=()=>peers.filter(p=>p.id==='river')
  borders.update([25,18],1)
  assert.deepEqual(a.scene.userData.mapOrigin.toArray(),[0,34])
  assert.equal(peers.length,6)
  assert.equal(made.length,1)
  assert.ok(peers.every(p=>p.distant&&p.coverage.value===1))
  assert.equal(a.bounds.y,0)
  assert.equal(borders.residents().length,7)
  const [original]=river()
  assert.deepEqual(original.offset.toArray(),[0,0,-34])
  borders.update([25,10.5],2)
  assert.equal(river().length,2)
  assert.equal(river().reduce((sum,p)=>sum+p.coverage.value,0),1)
  assert.ok(river().every(p=>p.coverage.value>0&&p.coverage.value<1))
  borders.update([25,10.5],2.3)
  const [full]=river()
  assert.equal(river().length,1)
  assert.equal(full.player.visible,false)
  assert.equal(full.coverage.value,1)
  assert.deepEqual(original.bounds.toArray(),full.bounds.toArray())
  borders.update([25,13],2.6)
  assert.deepEqual(river(),[original])
  assert.equal(disposed.length,0)
  borders.update([25,10],3)
  assert.equal(river()[0],full)
  borders.update([25,15],3.5)
  assert.deepEqual(disposed,[full])
  assert.equal(river()[0],original)
  borders.update([25,.5],4)
  const [next]=river()
  assert.equal(borders.enter('river'),next)
  assert.equal(next.player.visible,true)
  assert.equal(next.coverage.value,1)
  borders.update([25,33.5],4.1)
  assert.equal(new Set(next.scene.userData.adjacent.map(p=>p.id)).size,6)
  borders.enter('hall')
  assert.equal(borders.residents().length,1)
  assert.equal(released.length,low.length)
  assert.equal(new Set(released).size,low.length)
  borders.clear()
  assert.equal(disposed.length,made.length)
})

test('far tide changes replace only the stale landscape and the editor has no neighbours',()=>{
  let tide='high'
  const {borders}=fixture(id=>landscape(id,tide))
  const a=borders.enter('village')
  const peers=a.scene.userData.adjacent
  const flat=()=>peers.find(p=>p.id==='tideflat')
  borders.update([25,18],1)
  const previous=flat(),others=peers.filter(p=>p!==previous)
  tide='low'
  borders.update([25,18],2,b=>b!==previous)
  assert.notEqual(flat().key,previous.key)
  assert.equal(previous.scene.children.length,0)
  assert.ok(others.every(p=>peers.includes(p)))
  borders.update(null,3)
  assert.equal(peers.length,0)
  assert.equal(borders.residents().length,1)
  assert.equal(a.edges,0)
  borders.clear()
})
