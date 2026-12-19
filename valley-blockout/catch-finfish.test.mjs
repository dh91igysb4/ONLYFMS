import {test} from 'node:test'
import assert from 'node:assert/strict'
import {SPECIES} from '../src/games/fishing/data.ts'
import {finfishIds,finfish} from './catch-finfish.mjs'

test('일반 어종은 색을 제외한 조형도 서로 다르며 한 번에 그려진다',()=>{
  const allowed=new Set(SPECIES.map(s=>s.id))
  const surfaces=[]
  let triangles=0
  for(const id of finfishIds){
    assert.ok(allowed.delete(id),id)
    const model=finfish(id)
    assert.equal(model.children.length,1,id)
    const mesh=model.children[0],geometry=mesh.geometry
    try{
      assert.ok(mesh.material.isMeshStandardMaterial&&mesh.material.vertexColors,id)
      const {position,normal,color}=geometry.attributes
      for(const attribute of [position,normal,color]){
        assert.equal(attribute.count,position.count,id)
        assert.ok(attribute.array.every(Number.isFinite),id)
      }
      const shape=Buffer.from(position.array.buffer)
      for(const [other,previous] of surfaces){
        assert.ok(!shape.equals(previous),id+' / '+other)
      }
      surfaces.push([id,shape])
      geometry.computeBoundingBox()
      const {min,max}=geometry.boundingBox
      assert.ok(min.x<-.44&&max.x>.435,id)
      assert.ok(min.z<-.03&&max.z>.03,id)
      triangles+=geometry.index.count/3
    }finally{
      geometry.dispose()
      mesh.material.dispose()
    }
  }
  assert.ok(triangles/finfishIds.length<9000)
  assert.throws(()=>finfish('unknown'),RangeError)
})

test('전설 여섯 종의 확대 조형과 게임 조형이 같은 체형과 마감 구분을 유지한다',()=>{
  const legends=SPECIES.filter(s=>s.rarity==='legend'&&finfishIds.includes(s.id))
  assert.equal(legends.length,6)
  for(const {id} of legends){
    const meshes=[false,true].map(quality=>finfish(id,quality).children[0])
    try{
      const [game,detail]=meshes.map(m=>m.geometry)
      for(const g of [game,detail]){
        const {position,finish}=g.attributes
        assert.equal(position.count,finish.count,id)
        assert.deepEqual(new Set(finish.array),new Set([0,1,2,3,4,5,6]),id)
        for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite),id)
        g.computeBoundingBox()
      }
      for(const end of ['min','max'])assert.ok(game.boundingBox[end].distanceTo(detail.boundingBox[end])<.012,id)
      assert.ok(detail.index.count>game.index.count*2,id)
      assert.ok(detail.index.count<=65000*3,id)
    }finally{
      for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose()}
    }
  }
})
