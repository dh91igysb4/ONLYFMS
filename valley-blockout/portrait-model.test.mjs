import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { castPatron } from './portrait-model.mjs'
import { encodeFace, preset } from './portrait-settings.mjs'
import { DEFAULT_OUTFIT, WEAR } from '../src/games/fishing/wardrobe.ts'

const data=(face,hat='captain')=>JSON.stringify({...DEFAULT_OUTFIT,hat,faceCode:encodeFace(face)})
function inspect(raw,check){
  const cast=castPatron(raw)
  try{
    const {geometry:g}=cast
    assert.equal(cast.children.length,0)
    assert.equal(g.attributes.normal.count,g.attributes.color.count)
    const {min,max}=new T.Box3().setFromObject(cast,true)
    assert.ok(min.x>=0&&min.z>=0&&max.x<=1&&max.z<=1)
    assert.ok(Math.abs(min.y-.608)<.0001)
    assert.ok(max.y>1.62&&max.y<=2.01)
    assert.ok(max.z-min.z>.4)
    return check?.(g.attributes)
  }finally{
    cast.geometry.dispose()
    cast.material.dispose()
  }
}

test('each hat and body stays planted inside the one-tile plinth, without a held tool',()=>{
  for(const [i,{id}] of WEAR.filter(w=>w.slot==='hat').entries())inspect(data(preset('BCDEF'[i%5]),id))
})
test('face edits change the cast with the same outfit, including the glasses and iris colour',()=>{
  const face=preset('D')
  const count=a=>a.position.count
  assert.ok(inspect(data({...face,glasses:true}),count)>inspect(data(face),count))
  const colors=a=>a.color.array
  const brown=inspect(data(face),colors)
  const blue=inspect(data({...face,irisColor:0x3877fa}),colors)
  assert.ok(brown.some((c,i)=>blue[i]!==c))
  const old=JSON.stringify(DEFAULT_OUTFIT)
  assert.deepEqual(inspect(old,colors),inspect(data(preset(),'beanie'),colors))
  assert.deepEqual(inspect(old,colors),inspect('bad record',colors))
})
