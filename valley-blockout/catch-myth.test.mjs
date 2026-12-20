import {test} from 'node:test'
import assert from 'node:assert/strict'
import {SPECIES} from '../src/games/fishing/data.ts'
import {Vector3} from 'three'
import {kingGirdles} from './catch-king.mjs'
import {myth,mythIds} from './catch-myth.mjs'

test('신화·특수 어종은 각자 다른 입체 형태와 원작 색을 사용한다',()=>{
  assert.equal(mythIds.length,32)
  assert.deepEqual(mythIds.filter(id=>SPECIES.find(s=>s.id===id)?.rarity==='mythic'),
    SPECIES.filter(s=>s.rarity==='mythic').map(s=>s.id))
  const shapes=new Map()
  let triangles=0
  for(const id of mythIds){
    const group=myth(id)
    assert.equal(group.children.length,1,id)
    const {geometry:g,material}=group.children[0]
    try{
      assert.ok(material.isMeshStandardMaterial&&material.vertexColors&&!material.transparent,id)
      const {position,normal,color}=g.attributes
      for(const a of [normal,color,position]){
        assert.equal(a.count,position.count,id)
        assert.ok(a.array.every(Number.isFinite),id)
      }
      assert.ok(g.index.array.every(i=>i<position.count),id)
      const xyz=Buffer.from(position.array.buffer)
      for(const [other,data] of shapes)assert.ok(!data.equals(xyz),id+' and '+other)
      shapes.set(id,xyz)
      g.computeBoundingBox()
      const {max,min}=g.boundingBox
      for(const axis of ['x','y','z']){
        assert.ok(Math.abs(max[axis]+min[axis])<1e-5,id)
        assert.ok(max[axis]>.05,id)
      }
      // Horns, dorsal fins, whiskers and wings all need to fit the catch camera.
      if(id==='sunfish')assert.ok(max.y>max.x)
      if(id==='flyingfish')assert.ok(max.z>max.y)
      if(id==='stingray')assert.ok(max.y>3*max.z)
      if(id==='imugi'||id==='white-dragon')assert.ok(max.y>.75*max.x)
      triangles+=g.index.count/3
    }finally{
      g.dispose()
      material.dispose()
    }
  }
  assert.ok(triangles/mythIds.length<12000)
  assert.throws(()=>myth('unknown'),RangeError)
})

test('신화·전설 여섯 종은 거리별 조형을 구분하고 패치마다 재질을 일정하게 유지한다',()=>{
  const heroes=SPECIES.filter(s=>mythIds.includes(s.id)&&['legend','mythic'].includes(s.rarity))
  assert.equal(heroes.length,6)
  for(const {id} of heroes){
    const base=myth(id).children[0],fine=myth(id,true).children[0]
    try{
      assert.ok(fine.geometry.index.count>base.geometry.index.count*1.5,id)
      assert.ok(fine.geometry.index.count<95000*3,id)
      for(const {geometry:g} of [base,fine]){
        const {finish,position}=g.attributes
        assert.equal(finish.count,position.count,id)
        for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite),id)
        assert.deepEqual(new Set(finish.array),new Set([0,1,2,3,4,5,6]),id)
        const index=g.index.array
        for(let i=0;i<index.length;i+=3){
          const f=finish.array[index[i]]
          assert.ok(f!==undefined&&f===finish.array[index[i+1]]&&f===finish.array[index[i+2]],id)
        }
      }
    }finally{
      for(const part of [base,fine]){
        part.geometry.dispose()
        part.material.dispose()
      }
    }
  }
})

test('용왕의 여의주와 머리, 두 굽이, 꼬리가 고유한 움직임을 유지한다',()=>{
  for(const detail of [false,true]){
    const part=myth('dragon-king',detail).children[0]
    try{
      const g=part.geometry
      g.computeBoundingBox()
      const {max}=g.boundingBox
      assert.ok(max.y>.8*max.x&&max.z>.45*max.x)
      const {position,spine}=g.attributes
      assert.equal(spine.count,position.count)
      assert.ok(spine.array.every(t=>t>=-1&&t<=1))
      assert.deepEqual(new Set(Array.from(spine.array,t=>Math.round(t*4))),new Set([-4,-3,-2,-1,0,1,2,3,4]))
      // A coil has to double back in X; an ordinary fish's tail bends by X.
      const xAt=t=>{
        let total=0,n=0
        for(let i=0;i<spine.count;i++)if(Math.abs(spine.getX(i)-t)<.008){total+=position.getX(i);n++}
        return total/n
      }
      assert.ok(xAt(.95)<xAt(.5))
      assert.ok(xAt(.13)>xAt(.27))
    }finally{part.geometry.dispose();part.material.dispose()}
  }
})

test('용왕의 좌우 다리는 같은 몸통 단면에 붙고 몸을 감아도 관절 간격과 다리 길이가 유지된다',()=>{
  for(const detail of [false,true]){
    const parts=['straight','coiled'].map(pose=>myth('dragon-king',detail,pose).children[0])
    try{
      const [rest,curled]=parts.map(part=>part.geometry.attributes)
      assert.deepEqual(rest.spine.array,curled.spine.array)
      const at=(mesh,i)=>new Vector3().fromBufferAttribute(mesh.position,i)
      // Opposite vertices of the upper limb's first ring bracket its pivot.
      const root=(mesh,i)=>at(mesh,i).lerp(at(mesh,i+(detail?6:4)),.5)
      const close=(a,b)=>assert.ok(Math.abs(a-b)<.001,`${a} ≠ ${b}`)
      let lastX=-Infinity
      for(const station of Object.values(kingGirdles)){
        const t=Math.fround(station),weights=rest.spine.array
        const left=weights.indexOf(t),end=weights.lastIndexOf(t)+1,right=(left+end)/2
        assert.ok(left>=0&&Number.isInteger(right)&&weights.subarray(left,end).every(w=>w===t))
        const a=root(rest,left),b=root(rest,right),c=root(curled,left),d=root(curled,right)
        assert.ok(a.x>lastX&&a.distanceTo(b)>0)
        lastX=a.x
        close(a.distanceTo(b),c.distanceTo(d))
        for(let i=0;i<right-left;i++){
          const p=at(rest,left+i),q=at(rest,right+i)
          close(p.x,q.x)
          close(p.y,q.y)
          close(p.z+q.z,a.z+b.z)
          close(p.distanceTo(a),at(curled,left+i).distanceTo(c))
          close(q.distanceTo(b),at(curled,right+i).distanceTo(d))
        }
      }
    }finally{
      for(const part of parts){part.geometry.dispose();part.material.dispose()}
    }
  }
})
