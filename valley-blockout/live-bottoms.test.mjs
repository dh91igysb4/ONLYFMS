import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {WEAR,DEFAULT_OUTFIT} from '../src/games/fishing/wardrobe.ts'
import {BOTTOM_ART} from '../src/games/fishing/wearArt.ts'
import {SPRITES} from '../src/games/fishing/sprites.ts'
import {castIds,makeCandidate} from './fitting.mjs'
import {preset} from './portrait-settings.mjs'
import {tones} from './fitting-face.mjs'

const items=WEAR.filter(w=>w.slot==='bottom')
const base=SPRITES['player-idle'].palette
function colours(mesh){
  const {position,normal,color}=mesh.geometry.attributes
  assert.equal(color.count,position.count)
  assert.ok(position.array.every(Number.isFinite))
  const palette=new Set(),c=new T.Color(),v=new T.Vector3()
  for(let i=0;i<color.count;i++){
    palette.add(c.fromBufferAttribute(color,i).getHex())
    assert.ok(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<1e-5)
  }
  return palette
}
const hex=s=>new T.Color(s).getHex()

test('every lower outfit has the original dyes, shoe colour and short or long cut',()=>{
  assert.equal(items.length,14)
  const variants=new Set()
  for(const {id:bottom} of items){
    const art=BOTTOM_ART[bottom]??{main:base.l,shade:base.L}
    const face={...preset('B'),skin:'D'}
    const rig=makeCandidate('B',false,'game','outfit',face,Object.freeze({...DEFAULT_OUTFIT,bottom}))
    try{
      const legs=rig.pivot.getObjectsByProperty('name','bottom:'+bottom)
      assert.equal(legs.length,2)
      for(const thigh of legs){
        const calf=thigh.children[0]
        const upper=colours(thigh),lower=colours(calf),foot=colours(calf.children[0])
        for(const tone of [art.main,art.shade,...art.alt??[]])assert.ok(upper.has(hex(tone)),bottom+' '+tone)
        assert.equal(lower.has(tones.D[0]),!!art.shorts,bottom+' skin tone')
        assert.ok(foot.has(hex(art.shoes??base.b)),bottom+' shoes')
        variants.add([...upper,...lower,...foot].join(','))
      }
    }finally{rig.dispose()}
  }
  assert.equal(variants.size,items.length)
})

test('all trouser and shoe cuts keep the loaded foot on the original ground plane',()=>{
  const bounds=new T.Box3()
  for(const [index,{id:bottom}] of items.entries()){
    const body=castIds[index%castIds.length]
    const rig=makeCandidate(body,true,'game','outfit',preset(body),{...DEFAULT_OUTFIT,bottom})
    try{
      const feet=rig.pivot.getObjectsByProperty('name','bottom:'+bottom).map(leg=>leg.children[0].children[0])
      for(const mode of ['walk','run','cast','tool'])for(let step=0;step<=8;step++){
        const t=step/8,stride=mode==='walk'||mode==='run'?1.64*(1+t):0
        rig.pose(2*Math.PI*t,Math.sin(Math.PI*stride/.82),stride,{mode,t})
        rig.pivot.updateMatrixWorld(true)
        const y=feet.map(foot=>bounds.setFromObject(foot,true).min.y)
        assert.ok(Math.abs(Math.min(...y))<1e-6,bottom+' '+mode+' '+step)
        if(!stride)assert.ok(y.every(h=>Math.abs(h)<1e-6))
      }
    }finally{rig.dispose()}
  }
})
