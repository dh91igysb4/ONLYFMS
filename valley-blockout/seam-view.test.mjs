import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {ALL_AREAS_OPEN as opened,TILE} from '../src/games/fishing/map.ts'
import {neighboursOf} from '../src/games/fishing/neighbours.ts'
import {mainland,createBorders} from './seam-view.mjs'
import {buildLiveScene} from './live-render.mjs'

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

function fixture(){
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
  },{shadowMap:{}})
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
