import {test} from 'node:test'
import assert from 'node:assert/strict'
import {liveWorld,sceneKey,liveId} from './live-world.mjs'
import {cases} from './audit/change-scenes.mjs'
import {ALL_AREAS_OPEN,isWalkable} from '../src/games/fishing/map.ts'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {AREAS} from '../src/games/fishing/data.ts'

const cond={gameDay:1,gameMinute:720,season:'spring',weather:'sun'}
const frame=(c,s)=>({layout:c.title.includes('쌍둥이')?'twin':'crescent',floor:1,cond,...s})

test('all 16 maps retain the original movement mask, including both sides of every progression example',()=>{
  const examined=new Set()
  function check(s){
    const {map,opened,dyn}=s
    const {grid}=liveWorld(s)
    examined.add(map.id)
    assert.equal(grid.length,map.h)
    for(let y=0;y<map.h;y++){
      assert.equal(grid[y].length,map.w)
      for(let x=0;x<map.w;x++){
        const height=grid[y][x]
        assert.equal(Number.isFinite(height),isWalkable(map,x,y,opened,dyn),map.id+' '+x+','+y)
      }
    }
  }
  for(const c of cases)for(const s of [c.before,c.after])check(frame(c,s))
  for(const map of Object.values(MAPS))if(!examined.has(map.id))check({map,opened:ALL_AREAS_OPEN,cond})
  assert.deepEqual(examined,new Set(AREAS.map(a=>a.id)))
})

test('each structural change invalidates the scene, movement and live weather use the existing scene',()=>{
  for(const c of cases){
    const a=frame(c,c.before),b=frame(c,c.after)
    const rebuild=a.map!==b.map||sceneKey(a)!==sceneKey(b)
    assert.equal(rebuild,!['swamp','summit'].includes(a.map.id),c.title)
    assert.equal(sceneKey(a),sceneKey({...a,tMs:10999,player:a.map.spawn,others:[a.map.spawn]}))
  }
})

test('unknown island layouts and absent floors never silently select a preview map',()=>{
  assert.throws(()=>liveId({map:{id:'isle'}}),/layout/)
  assert.throws(()=>liveId({map:{id:'mine'},floor:0}),/floor/)
  assert.equal(liveId({map:{id:'mine'},floor:40}),'mine40')
})

test('village hall stays off the walkable side streets and both door tiles stay open',()=>{
  const map=MAPS.village
  const {world,grid}=liveWorld({map,opened:ALL_AREAS_OPEN,cond})
  const h=world.items.find(a=>a.kind==='hall')
  for(let z=h.z;z<h.z+h.d;z++)for(let x=h.x;x<h.x+h.w;x++){
    assert.ok('BD'.includes(map.rows[z][x]),'walkway under the building at '+x+','+z)
    assert.equal(world.tiles[z][x],'high')
  }
  const doors=map.exits.filter(e=>e.target==='hall')
  assert.equal(doors.length,2)
  for(const {at:{tx,ty}} of doors){
    assert.equal(ty,h.z+h.d-1)
    assert.ok(Number.isFinite(grid[ty][tx])&&Number.isFinite(grid[ty+1][tx]))
  }
})
