import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {meshBytes,renderDensity,useMobileBudget,mobileProfile,withRenderBudget} from './render-budget.mjs'
import {prepareStands} from './mobile-culling.mjs'
import {shoreCover} from './shore-cover.mjs'
import {placeOrbit} from './shore-camera.mjs'
import {area} from './areas.mjs'
import {exits} from './travel.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'

test('phone budget respects native resolution and can be compared at equal sampling',()=>{
  assert.ok(useMobileBudget('',true))
  assert.ok(!useMobileBudget('',false))
  assert.ok(!useMobileBudget('?quality=desktop',true))
  assert.ok(useMobileBudget('?quality=mobile',false))
  assert.equal(renderDensity(390,555,3,true),2)
  assert.equal(renderDensity(390,555,1,true),1)
  const pixels=(phone)=>1536*1024*renderDensity(1536,1024,3,phone)**2
  assert.ok(pixels(true)<1105921&&pixels(false)>2303999)
})

test('live draws isolate quality overrides and restore the original budget on failure',()=>{
  const original=mobileProfile
  const pixels=()=>renderDensity(1600,1000,2)**2*1600*1000
  withRenderBudget(true,()=>{
    assert.ok(pixels()<1105921)
    assert.throws(()=>withRenderBudget(false,()=>{
      assert.ok(pixels()>2303999)
      throw Error('draw failed')
    }),/draw failed/)
    assert.equal(mobileProfile,true)
  })
  assert.equal(mobileProfile,original)
})

function setup(){
  const scene=new T.Scene(),sun=new T.DirectionalLight()
  sun.position.set(-10,10,0);sun.castShadow=true
  const geometry=new T.BoxGeometry(1,2,1)
  geometry.setAttribute('paint',new T.Uint8BufferAttribute(geometry.attributes.position.count,1))
  const batch=new T.InstancedMesh(geometry,new T.MeshStandardMaterial(),4)
  batch.name='pine';batch.castShadow=true
  const matrix=new T.Matrix4()
  ;[-100,-4.5,0,100].forEach((x,i)=>batch.setMatrixAt(i,matrix.makeTranslation(x,1,0)))
  scene.add(sun,batch)
  const camera=new T.OrthographicCamera(-2.5,2.5,5,-5,.1,100)
  camera.position.z=10
  camera.updateMatrixWorld()
  const size=meshBytes(scene)
  prepareStands(scene)
  assert.equal(meshBytes(scene)-size,4*(64+4+1))
  const contents=()=>Array.from({length:batch.count},(_,i)=>batch.instanceMatrix.array[16*i+12])
  return {scene,camera,batch,contents,select:scene.userData.shadowBudget}
}
test('a moving shadow pass includes upstream trees outside the frame and restores them on rotation',()=>{
  const {camera,contents,select,batch}=setup()
  select(camera,true,true)
  assert.deepEqual(contents(),[-100,-4.5,0,100])
  select(camera,true,true)
  assert.deepEqual(contents(),[-4.5,0])
  select(camera,false,true)
  assert.deepEqual(contents(),[0])
  const version=batch.instanceMatrix.version
  assert.equal(select(camera,false,true),false)
  assert.equal(batch.instanceMatrix.version,version)
  camera.rotateY(.25);camera.updateMatrixWorld()
  assert.equal(select(camera,false,true),true)
  assert.deepEqual(contents(),[-100,-4.5,0,100])
  assert.equal(select(camera,false,true),false)
})
test('foreground separation keeps original tree ids through a compacted draw',()=>{
  const {camera,scene,contents,select}=setup()
  const player=new T.Object3D()
  player.position.set(0,0,-1)
  const cover=shoreCover(scene,[],player)
  select(camera,false,true)
  assert.deepEqual(contents(),[0])
  assert.ok(cover(.05,0,camera.position))
  select(camera,false,true)
  assert.deepEqual(contents(),[])
  player.position.z=2
  assert.ok(!cover(.05,0,camera.position))
  select(camera,false,true)
  assert.deepEqual(contents(),[0])
})
test('swamp orbit keeps every instance that intersects the frustum while reducing submitted work',()=>{
  const world=area('swamp',true)
  const {scene,player}=buildRegion(world,{value:0},exits('swamp',world))
  if(!scene.userData.shadowBudget)prepareStands(scene)
  const camera=new T.PerspectiveCamera(29,390/555,.12,140)
  const pivot=new T.Vector3(24,1,11)
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),sphere=new T.Sphere()
  let before=0,after=0
  for(let step=0;step<12;step++){
    placeOrbit(camera,pivot,18,Math.PI*step/6,.61)
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    scene.userData.shadowBudget(camera,false,true)
    for(const mesh of scene.children){
      const stand=mesh.userData.stand
      if(!stand)continue
      const {original,order}=stand
      const drawn=new Set(order.subarray(0,mesh.count))
      for(let i=0;i<original.length/16;i++){
        matrix.fromArray(original,i*16)
        sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(matrix)
        if(frustum.intersectsSphere(sphere))assert.ok(drawn.has(i),mesh.name+' '+i)
      }
      if(frustum.intersectsObject(mesh)){
        before+=original.length/16*mesh.geometry.index.count
        after+=mesh.count*mesh.geometry.index.count
      }
    }
  }
  assert.ok(after<before*.58)
  disposeRegion(scene,player)
})

test('distant trees retain their colour when the camera turns and a batch is compacted',()=>{
  const {scene,camera,batch,contents}=setup()
  const colors=[0xc68164,0x7d965a,0xa8912f,0x456172]
  colors.forEach((hex,i)=>batch.setColorAt(i,new T.Color(hex)))
  prepareStands(scene,true)
  const tint=new T.Color()
  for(const [x,i] of [[0,2],[100,3],[-100,0],[0,2]]){
    camera.position.x=x
    camera.updateMatrixWorld()
    scene.userData.shadowBudget(camera,false,false)
    assert.deepEqual(contents(),[x])
    batch.getColorAt(0,tint)
    assert.equal(tint.getHex(),colors[i])
  }
})
