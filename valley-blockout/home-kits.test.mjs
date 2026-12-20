import {test} from 'node:test'
import assert from 'node:assert/strict'
import {unzlibSync} from 'three/addons/libs/fflate.module.js'
import {homeIds,shirtPrint} from './home-kits.mjs'
import {crests} from './home-crests.mjs'
import {makeCandidate} from './fitting.mjs'
import {fabric} from './angler-finish.mjs'
import {WEAR,DEFAULT_OUTFIT} from '../src/games/fishing/wardrobe.ts'

test('each 26/27 top has one decodable badge, a printed torso and independent moving sleeves',()=>{
  assert.deepEqual(new Set(homeIds),new Set(WEAR.filter(w=>w.id.startsWith('kit-')).map(w=>w.id)))
  assert.equal(new Set(crests).size,6)
  assert.equal(shirtPrint('windbreaker'),null)
  for(const [i,top] of homeIds.entries()){
    const pixels=unzlibSync(Uint8Array.from(atob(crests[i]),c=>c.charCodeAt(0)))
    assert.equal(pixels.length,96*96*4)
    assert.ok(pixels.some((v,p)=>p%4===3&&v===255))
    const rig=makeCandidate('B',false,'game','outfit',null,{...DEFAULT_OUTFIT,top})
    try{
      const body=rig.pivot.getObjectByName('top:'+top)
      const has=(m,part)=>m.geometry.attributes.fabric.array.includes(part)
      assert.ok(has(body,fabric.jersey))
      for(const sleeve of body.children.slice(1)){
        assert.ok(has(sleeve,fabric.sportSleeve))
        assert.ok(!has(sleeve,fabric.jersey))
      }
    }finally{rig.dispose()}
  }
})
