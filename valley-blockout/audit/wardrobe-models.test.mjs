import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Color, Vector3 } from 'three'
import { WEAR, wearKey } from '../../src/games/fishing/wardrobe.ts'
import { POSES } from '../../src/games/fishing/outfit.ts'
import { HAT_ART, ROD_ART } from '../../src/games/fishing/wearArt.ts'
import { SPRITES } from '../../src/games/fishing/sprites.ts'
import { wardrobe } from './wardrobe.mjs'
import { makeWearable } from './wardrobe-models.mjs'
import { makeEquipment } from './equipment.mjs'

test('original wardrobe keys remain slot-specific and all pose aliases exist', () => {
  const ids = wardrobe().map(row=>row.id)
  assert.equal(new Set(ids).size,ids.length)
  for(const {slot,id} of WEAR) assert.ok(ids.includes(wearKey(slot,id)))
  for(const pose of POSES) assert.ok(ids.includes(pose))
})

test('each hat and rod skin resolves to a finite preview in its source colours', () => {
  const defaults = SPRITES['player-idle'].palette
  const rows = wardrobe()
  for(const {slot,id} of WEAR){
    const key = wearKey(slot,id), rod = slot==='rodSkin'
    if(!rod && (slot!=='hat'||id==='none')) continue
    const group = rod ? makeEquipment('rod',id) : makeWearable(key)
    assert.equal(group.userData.id,key)
    assert.equal(rows.find(row=>row.id===key).status,'exact')
    const size = new Box3().setFromObject(group).getSize(new Vector3())
    assert.ok(size.toArray().every(n=>Number.isFinite(n)&&n>0))
    const seen = new Set()
    group.traverse(m=>{
      if (!m.isMesh) return
      const {position,normal,color} = m.geometry.attributes
      for(const attr of [position,normal])assert.ok(attr.array.every(Number.isFinite))
      if(color) {
        const rgb = new Color()
        for(let i=0;i<color.count;i++) seen.add(rgb.fromBufferAttribute(color,i).getHexString())
      } else seen.add(m.material.color.getHexString())
    })
    const art = rod ? ROD_ART[id] : HAT_ART[id].palette
    const expected = art ? Object.values(art).flat() :
      (rod?['r','R','g']:['h','H','p','c']).map(k=>defaults[k])
    for(const hex of expected) assert.ok(seen.has(hex.slice(1)),key+' '+hex)
  }
  for(const key of ['hat:none','top:tee','hat:unknown','beanie']) assert.equal(makeWearable(key),null)
  assert.equal(makeEquipment('rod','unknown'),null)
})
