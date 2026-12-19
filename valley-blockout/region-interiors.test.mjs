import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {area} from './areas.mjs'
import {exits} from './travel.mjs'
import {walkGrid} from './layout.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'

test('eye-level rooms close the cutaway at every entrance and restore it after leaving',()=>{
  const ray=new T.Raycaster(),eye=new T.Vector3(),dir=new T.Vector3()
  for(const id of ['hall','hall2','home1','home2','home3','home4']){
    const world=area(id,true),grid=walkGrid(world),links=exits(id,world)
    const {scene,player}=buildRegion(world,{value:0},links)
    const {orientRoom}=scene.userData,rear=scene.getObjectByName('북쪽 벽')
    orientRoom(Math.PI,.6)
    assert.ok(rear.scale.y<.25)
    assert.equal(scene.getObjectByName('실내 천장과 출입문'),undefined)
    orientRoom(Math.PI,0,true)
    const roof=scene.getObjectByName('실내 천장과 출입문')
    assert.equal(roof.castShadow,false)
    assert.equal(rear.scale.y,1)
    scene.updateMatrixWorld(true)
    // Test the envelope alone. Furniture should never be needed to hide a gap.
    for(const [x,z] of [world.start,...links.map(e=>[e.x,e.z])]){
      eye.set(x+.5,grid[z][x]+1.22,z+.5)
      for(let i=0;i<16;i++)for(let j=0;j<=4;j++){
        dir.setFromSphericalCoords(1,j*Math.PI/8,i*Math.PI/8)
        ray.set(eye,dir)
        const hit=ray.intersectObjects([roof,rear],false)[0]
        assert.ok(hit&&hit.distance>.2,id+' ('+x+','+z+') '+dir.toArray())
      }
    }
    orientRoom(Math.PI,.6)
    assert.equal(roof.visible,false)
    assert.ok(rear.scale.y<.25)
    orientRoom(0,-.7,true)
    assert.equal(roof.visible,true)
    assert.deepEqual(scene.getObjectsByProperty('name',roof.name),[roof])
    disposeRegion(scene,player)
  }
})
