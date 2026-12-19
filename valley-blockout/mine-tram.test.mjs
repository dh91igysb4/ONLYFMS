import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {area} from './areas.mjs'
import {exits} from './travel.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'

test('projected cave tram stays square, clear of the exit and on the cart gauge',()=>{
  const world=area('cave',true)
  const {scene,coast,player}=buildRegion(world,{value:0},exits(world.id,world))
  try{
    scene.updateMatrixWorld(true)
    const track=scene.getObjectByName('동굴 폐선')
    const {position,normal,paint}=track.geometry.attributes
    const obstacles=scene.children.filter(m=>m!==track&&m.isMesh&&m.material.isMeshStandardMaterial)
    const ray=new T.Raycaster()
    const top=[]
    for(let i=0;i<position.count;i++){
      if(paint.getX(i)===3&&normal.getY(i)>.999)
        top.push(new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(track.matrixWorld))
    }
    // Get the sleeper centres and their long axes from the timber top faces
    // after map projection. Check both edges of the tread at each crossing.
    assert.equal(top.length,39*4)
    let last,across,turn=0
    for(let i=0;i<top.length;i+=4){
      const p=new T.Box3().setFromPoints(top.slice(i,i+4)).getCenter(new T.Vector3())
      const axis=top[i+1].clone().sub(top[i]).normalize()
      if(last){
        const tangent=p.clone().sub(last)
        const angle=across.angleTo(axis)
        turn+=angle
        assert.ok(angle<.075)
        assert.ok(tangent.length()>.38&&tangent.length()<.42)
        assert.ok(Math.abs(tangent.dot(across.clone().add(axis).normalize()))<.005)
      }
      across=axis
      last=p
      for(const side of [-1,1]){
        for(const x of [.328,.392,.404]){
          ray.ray.origin.copy(p).addScaledVector(axis,side*x).setY(1)
          ray.ray.direction.set(0,-1,0)
          const y=ray.intersectObject(track)[0].point.y
          assert.equal(y>.76,x<.4)
        }
        ray.ray.origin.copy(p).addScaledVector(axis,side*.36).setY(1)
        assert.ok(Math.abs(ray.intersectObject(coast)[0].point.y-.68)<.01,'bed '+ray.ray.origin.toArray())
        assert.ok(ray.intersectObjects(obstacles,false)[0].point.y<.739)
      }
    }
    assert.ok(turn>.85&&turn<.92)
  }finally{
    disposeRegion(scene,player)
  }
})
