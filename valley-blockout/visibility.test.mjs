import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {makePainter} from './shore-look.mjs'
import {shoreCover} from './shore-cover.mjs'

test('scenery and people share one depth pass, even while a tool is visible in first person',()=>{
  const scene=new T.Scene(),player=new T.Group(),camera=new T.PerspectiveCamera(29,1,.1,90)
  const tree=new T.Mesh(new T.BoxGeometry(1,5,1),new T.MeshBasicMaterial())
  tree.userData.item={kind:'tree'}
  tree.position.set(0,2.5,1.5)
  scene.add(tree,player)
  scene.userData.updateCover=shoreCover(scene,[tree],player)
  const passes=[],pivot=new T.Vector3(0,1,0)
  const paint=makePainter({extensions:{has:()=>false},capabilities:{maxSamples:1},shadowMap:{},
    domElement:{width:320,height:180},setRenderTarget(){},
    render(world,cam){
      if(world===scene)passes.push(cam.layers.mask)
      else{
        const u=world.children[0].material.uniforms
        assert.equal(u.covered.value,passes.includes(2))
        assert.ok(!u.actor)
      }
    }},{value:0})
  const frame=(z,first,layers)=>{
    passes.length=0
    camera.position.set(0,2,z)
    camera.lookAt(pivot)
    camera.updateMatrixWorld()
    paint(scene,camera,.18,z>0?0:Math.PI,pivot,player,first)
    assert.deepEqual(passes,layers)
    assert.equal(camera.layers.mask,1)
    assert.equal(tree.layers.mask,layers.length===2?2:1)
  }
  try{
    frame(8,false,[1,2])
    frame(8,true,[1])
    frame(8,false,[1,2])
    frame(-8,false,[1])
  }finally{paint.dispose();tree.geometry.dispose();tree.material.dispose()}
})

test('low rocks cover the body normally, taller boulders fade only in the sightline',()=>{
  const scene=new T.Scene(),player=new T.Group()
  const rocks=[1.15,2.5].map(h=>{
    const mesh=new T.Mesh(new T.BoxGeometry(.96,h,1),new T.MeshBasicMaterial())
    mesh.position.set(h>2?3:0,h/2,1.5)
    mesh.userData.item={kind:'rock'}
    scene.add(mesh)
    return mesh
  })
  const cover=shoreCover(scene,rocks,player)
  assert.equal(cover(.05),false)
  player.position.x=3
  assert.equal(cover(.05),true)
  assert.equal(rocks[1].layers.mask,2)
  player.position.z=2.5
  assert.equal(cover(.05),false)
  for(const rock of rocks){
    assert.equal(rock.layers.mask,1)
    rock.geometry.dispose();rock.material.dispose()
  }
})
