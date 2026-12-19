import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Color,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {DEFAULT_OUTFIT,WEAR} from '../src/games/fishing/wardrobe.ts'
import {HAIR_COLORS} from '../src/games/fishing/wearArt.ts'
import {preset} from './portrait-settings.mjs'
import {hairFace} from './live-hair.mjs'
import {makeCandidate} from './fitting.mjs'

const ids=slot=>WEAR.filter(w=>w.slot===slot).map(w=>w.id)
const portrait=Object.freeze({...preset('C'),glasses:true,beard:true,irisColor:0x432711,smile:4,hair:'D',hairColor:0x01ff04})
function hairstyle(hair,hat='none',hairColor='brown',quality='game'){
  const outfit=Object.freeze({...DEFAULT_OUTFIT,hair,hairColor,hat})
  const rig=makeCandidate('C',false,quality,'outfit',portrait,outfit)
  try{
    const cut=rig.pivot.getObjectByName('hair:'+hair)
    assert.equal(cut.parent,rig.head)
    const g=cut.geometry
    g.computeBoundingBox()
    return g
  }finally{rig.dispose()}
}

test('each equipped dye supersedes only the portrait hair, retaining custom features',()=>{
  const {hair,hairColor,...features}=portrait
  const dyes=ids('hairColor')
  assert.equal(dyes.length,12)
  for(const dye of dyes){
    const outfit={...DEFAULT_OUTFIT,hairColor:dye,hair:'ponytail'}
    const {hair,hairColor,...kept}=hairFace(portrait,outfit)
    assert.deepEqual(kept,features)
    assert.equal(hair,'F')
    assert.equal(hairColor,new Color(HAIR_COLORS[dye][0]).getHex())
    const colors=hairstyle('ponytail','beanie',dye).attributes.color
    assert.ok(colors.array.some((_,i)=>i%3===0&&new Color().fromBufferAttribute(colors,i/3).getHex()===hairColor),dye)
  }
  assert.deepEqual(hairFace(portrait,{hair:'constructor',hairColor:'not-a-dye'}),hairFace(portrait,DEFAULT_OUTFIT))
})

test('the nine distinct profiles become cropped, gathered or tucked under headwear',()=>{
  const cuts=ids('hair')
  assert.equal(cuts.length,9)
  const bounds={}
  for(const id of cuts){
    const bare=hairstyle(id),covered=hairstyle(id,'beanie')
    for(const g of [bare,covered]){
      const {position,normal}=g.attributes
      assert.ok(position.count>0&&position.array.every(Number.isFinite))
      assert.ok(g.index.count%3===0&&g.index.array.every(i=>i<position.count))
      for(let i=0;i<normal.count;i++)
        assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-5,id)
      // The outer corners of the eyes must still be clear with both
      // the widest gap and the highest allowed eye position.
      const mesh=new Mesh(g,new MeshBasicMaterial())
      const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1),0,7.91)
      for(const y of [3.6,5.03,5.48])for(const side of [-1,1])for(const x of [1.35,2.25,3.3]){
        ray.ray.origin.set(side*x,y,12)
        assert.equal(ray.intersectObject(mesh,false).length,0,id+' obstructed eye')
      }
      mesh.material.dispose()
    }
    assert.ok(covered.boundingBox.max.y<bare.boundingBox.max.y,id)
    assert.ok(covered.boundingBox.max.y<11,id)
    bounds[id]=bare.boundingBox
  }
  assert.ok(bounds.bob.min.y<0&&bounds.long.min.y<bounds.bob.min.y-5)
  assert.ok(bounds.ponytail.min.z<bounds.short.min.z-3)
  assert.ok(bounds.mohawk.max.x<2&&bounds.mohawk.min.x>-2)
  assert.ok(bounds.twin.max.x>8&&bounds.twin.min.x< -8)
  assert.ok(bounds.afro.max.x>8&&bounds.afro.max.y>14)
  assert.ok(bounds.bun.max.y>bounds.short.max.y+2)
  assert.ok(bounds.spiky.max.x>bounds.short.max.x+1)
  assert.ok(hairstyle('afro','frog').boundingBox.max.x<6.5)
  assert.ok(hairstyle('bob','none','red','master').index.count>hairstyle('bob').index.count)
})
