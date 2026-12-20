import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {SPECIES} from '../src/games/fishing/data.ts'
import {coast,coastIds} from './catch-coast.mjs'

// Find connected components, first by shared vertex, then by contact.
// Catch disconnected gills, antennae and suction cups even when projected
// over the body and invisible in a straight-on render.
function partition(n,connect){
  const parent=Array.from({length:n},(_,i)=>i)
  const root=i=>parent[i]===i?i:(parent[i]=root(parent[i]))
  connect((i,j)=>{parent[root(i)]=root(j)})
  const groups=new Map()
  for(let i=0;i<n;i++){
    const r=root(i)
    if(!groups.has(r))groups.set(r,[])
    groups.get(r).push(i)
  }
  return [...groups.values()].sort((a,b)=>b.length-a.length)
}
function contactGroups(geo){
  const p=geo.attributes.position,index=geo.index.array
  const parts=partition(p.count,join=>{
    for(let i=0;i<index.length;i+=3){
      join(index[i],index[i+1])
      join(index[i],index[i+2])
    }
  })
  const vertices=Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i))
  const owner=new Int32Array(p.count)
  parts.forEach((indices,i)=>indices.forEach(k=>{owner[k]=i}))
  const triangles=parts.map(()=>[])
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2]
    triangles[owner[a]].push(new T.Triangle(vertices[a],vertices[b],vertices[c]))
  }
  const bounds=parts.map(indices=>new T.Box3().setFromPoints(indices.map(i=>vertices[i])))
  const tolerance=.002
  const direction=new T.Vector3(.38,.89,.22).normalize()
  const closest=new T.Vector3(),hit=new T.Vector3()
  function touches(i,j){
    for(const v of parts[i]){
      const point=vertices[v]
      if(bounds[j].distanceToPoint(point)>tolerance)continue
      const ray=new T.Ray(point,direction)
      let cuts=0
      for(const tri of triangles[j]){
        if(tri.closestPointToPoint(point,closest).distanceToSquared(point)<tolerance**2)return true
        if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit))cuts++
      }
      if(cuts%2===1)return true
    }
    return false
  }
  return partition(parts.length,join=>{
    for(let i=0;i<parts.length;i++)for(let j=0;j<i;j++){
      if(bounds[i].intersectsBox(bounds[j])&&(touches(i,j)||touches(j,i)))join(i,j)
    }
  })
}

test('갑각류·연체동물·양서류 등 38종은 색을 지워도 구분되며 각 부속물이 몸에 이어진다',()=>{
  const ids=new Set(SPECIES.map(s=>s.id)),shapes=[]
  assert.equal(coastIds.length,38)
  for(const id of coastIds){
    assert.ok(ids.delete(id),id)
    const group=coast(id)
    assert.equal(group.children.length,1,id)
    const {geometry,material}=group.children[0]
    try{
      assert.ok(material.vertexColors&&material.isMeshStandardMaterial,id)
      const {position,normal,color}=geometry.attributes
      for(const a of [position,normal,color]){
        assert.equal(a.count,position.count,id)
        assert.ok(a.array.every(Number.isFinite),id)
      }
      assert.ok(geometry.index.count<=3*12000,id)
      const shape=Buffer.from(position.array.buffer)
      for(const [other,points] of shapes)assert.ok(!points.equals(shape),id+' / '+other)
      shapes.push([id,shape])
      const detached=contactGroups(geometry).slice(1)
      assert.deepEqual(detached,[],id+' '+JSON.stringify(detached))
    }finally{
      geometry.dispose()
      material.dispose()
    }
  }
  assert.throws(()=>coast('unknown'),RangeError)
})

test('천년 자라의 갑판과 장식은 두 해상도에서 한 몸체에 연결되며 재질 경계를 유지한다',()=>{
  let baseCount=0
  for(const detail of [false,true]){
    const model=coast('thousand-turtle',detail)
    const {geometry:g,material}=model.children[0]
    try{
      const {position,normal,finish}=g.attributes
      assert.equal(finish.count,position.count)
      assert.deepEqual(new Set(finish.array),new Set([0,1,2,4,5,6]))
      assert.ok(normal.array.every(Number.isFinite))
      for(let i=0;i<g.index.count;i+=3){
        const [a,b,c]=g.index.array.subarray(i,i+3)
        assert.equal(finish.getX(a),finish.getX(b))
        assert.equal(finish.getX(a),finish.getX(c))
      }
      if(!detail)baseCount=g.index.count
      else{
        assert.ok(g.index.count>baseCount*2&&g.index.count<50000*3)
        assert.deepEqual(contactGroups(g).slice(1),[])
      }
    }finally{g.dispose();material.dispose()}
  }
})
