import test from 'node:test'
import assert from 'node:assert/strict'
import {catchModel} from './catch-model.mjs'
import {seasonIds,seasonalFish} from './catch-season.mjs'
import {SEASON_DEX} from '../src/games/fishing/seasonDex.ts'
import {weatherState} from './weather.mjs'
import {MAPS} from '../src/games/fishing/maps/index.ts'

test('six year-round rare catches have distinct low and high detail meshes and no weekly requirements',()=>{
  const signatures=new Set()
  assert.equal(seasonIds.length,6)
  for(const id of seasonIds){
    assert.ok(!Object.values(SEASON_DEX).flat().includes(id))
    const pair=[false,true].map(detail=>catchModel(id,detail))
    try{
      const [game,study]=pair
      assert.equal(game.info.rarity,'rare')
      assert.equal(game.motion,'fish')
      assert.equal(game.model.children.length,1)
      const [a,b]=pair.map(f=>f.model.children[0].geometry)
      assert.ok(a.index.count<15000*3&&b.index.count<34000*3,id)
      assert.ok(b.index.count>a.index.count*1.7)
      assert.ok(game.size.distanceTo(study.size)<.025)
      assert.ok(b.attributes.normal.array.every(Number.isFinite))
      signatures.add(game.size.toArray().map(n=>n.toFixed(3)).join('/'))
    }finally{for(const fish of pair)fish.dispose()}
  }
  assert.equal(signatures.size,6)
  assert.throws(()=>seasonalFish('unknown'),RangeError)
})

test('current rain, storm and snow conditions use the same 3D precipitation channels as the HUD',()=>{
  const sky=(id,weather)=>weatherState(MAPS[id],{weather,season:'autumn',gameMinute:720}).toArray().slice(0,2)
  for(const weather of ['sun','cloudy','rainbow','fog'])assert.deepEqual(sky('village',weather),[0,0])
  for(const weather of ['drizzle','rain','downpour','thunder'])assert.deepEqual(sky('village',weather),[1,0])
  for(const weather of ['snow','blizzard'])assert.deepEqual(sky('village',weather),[0,1])
  assert.deepEqual(sky('summit','downpour'),[0,1])
  assert.deepEqual(sky('summit','thunder'),[1,0])
  assert.deepEqual(sky('hall','downpour'),[0,0])
})
