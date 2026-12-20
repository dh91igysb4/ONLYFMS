import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {SPECIES} from '../src/games/fishing/data.ts'
import {catchModel,exhibitDepth} from './catch-model.mjs'
import {regalia} from './catch-lustre.mjs'
import {catchAura} from './catch-aura.mjs'
import {catchDisplay} from './live-fishing.mjs'

test('본편 등급표의 신화 3종과 전설 13종에만 고유한 빛과 확대 모델을 쓴다',()=>{
  const records=SPECIES.filter(s=>regalia(s))
  assert.deepEqual(records,SPECIES.filter(s=>s.rarity==='mythic'||s.rarity==='legend'))
  assert.equal(records.filter(s=>s.rarity==='mythic').length,3)
  assert.equal(records.length,16)
  const colours=new Set()
  for(const {id} of records){
    const fish=catchModel(id,true),base=catchModel(id)
    try{
      const part=fish.model.children[0],geo=part.geometry
      colours.add(fish.profile.tint.getHex())
      assert.equal(fish.model.children.length,1)
      assert.equal(geo.attributes.finish.count,geo.attributes.position.count,id)
      assert.ok(geo.index.count>base.model.children[0].geometry.index.count*1.5,id)
      assert.equal(part.castShadow,false)
      exhibitDepth(fish)
      assert.equal(part.castShadow,true)
      if(fish.motion!=='rigid'){
        const shader={uniforms:{},vertexShader:T.ShaderLib.depth.vertexShader}
        part.customDepthMaterial.onBeforeCompile(shader)
        assert.equal(shader.uniforms.swimClock,fish.clock)
        assert.ok(shader.vertexShader.includes('transformed.z+=bend'))
      }
      const aura=catchAura(fish,true)
      assert.equal(aura.group.children.length,2)
      const particles=aura.group.children[1].geometry
      assert.equal(particles.attributes.seed.count,particles.instanceCount)
      aura.dispose()
      assert.equal(aura.group.children.length,0)
    }finally{fish.dispose();base.dispose()}
  }
  assert.equal(colours.size,16)
  const fish=catchModel('clownfish',true)
  assert.equal(catchAura(fish),null)
  fish.dispose()
})

test('자랑 모형은 경량으로 유지하고 어종과 지역이 바뀌면 잔광까지 해제한다',()=>{
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(),feet=new T.Vector3()
  const me=catchDisplay(scene,true),peer=catchDisplay(scene)
  const show=display=>display.update('white-dragon',cam,feet,1,false,null,1,780)
  show(me);show(peer)
  const [mine,halo,theirs]=scene.children
  assert.equal(scene.children.length,4)
  assert.ok(mine.children[0].geometry.index.count>theirs.children[0].geometry.index.count)
  assert.ok(halo.position.equals(mine.position))
  show(me)
  assert.equal(scene.children[1],halo)
  me.update('clownfish',cam,feet,3,true)
  assert.equal(halo.parent,null)
  assert.equal(halo.children.length,0)
  peer.clear();me.clear()
  assert.equal(scene.children.length,0)
})
