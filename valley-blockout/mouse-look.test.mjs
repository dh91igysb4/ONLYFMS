import test from 'node:test'
import assert from 'node:assert/strict'
import {mouseLook} from './mouse-look.mjs'
import {orbitRig} from './view-rig.mjs'

test('relative look uses the same total mouse travel at different event rates, clamps both poles',()=>{
  for(const count of [1,30,144]){
    const eye=orbitRig()
    eye.setFirstPerson(true)
    for(let i=0;i<count;i++)eye.mouse(580/count,-220/count)
    assert.ok(Math.abs(eye.yaw+580*.0026)<1e-9)
    assert.ok(Math.abs(eye.pitch(0)-Math.PI/15+220*.0026)<1e-9)
    eye.mouse(0,-1e5)
    assert.equal(eye.pitch(0),-80*Math.PI/180)
    eye.mouse(0,1e5)
    assert.equal(eye.pitch(0),84*Math.PI/180)
  }
})

test('a late pointer lock after opening a panel releases the mouse and ignores clicks',()=>{
  const doc=Object.assign(new EventTarget(),{defaultView:new EventTarget()})
  const canvas={ownerDocument:doc,requestPointerLock(){}}
  const events=[]
  doc.exitPointerLock=()=>{doc.pointerLockElement=null}
  const mouse=mouseLook(canvas,{move:()=>events.push('move'),button:()=>events.push('button'),change:(...state)=>events.push(state)})
  mouse.request()
  mouse.release()
  doc.pointerLockElement=canvas
  doc.dispatchEvent(new Event('pointerlockchange'))
  doc.dispatchEvent(new Event('mousemove'))
  doc.dispatchEvent(Object.assign(new Event('mousedown'),{button:0}))
  assert.equal(doc.pointerLockElement,null)
  assert.deepEqual(events,[])
  canvas.requestPointerLock=()=>{throw new Error('not available')}
  mouse.request()
  assert.deepEqual(events,[[false,true]])
  mouse.dispose()
})
