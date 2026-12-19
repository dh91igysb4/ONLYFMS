import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {cast,castIds,makeCandidate} from './fitting.mjs'
import {makeAngler,shoreWalker} from './shore-walker.mjs'
import {fabric} from './angler-finish.mjs'

const finishes=new Set(Object.values(fabric))
function checkGeometry(pivot){
  let triangles=0
  pivot.traverse(node=>{
    if(!node.isMesh)return
    const {index,attributes:a}=node.geometry
    const n=a.position.count
    assert.ok(n>0&&index.count>0&&index.count%3===0,node.name)
    assert.ok(index.array.every(i=>i<n),node.name)
    for(const key of ['position','normal','color','fabric']){
      assert.equal(a[key].count,n,node.name+' '+key)
      assert.ok(a[key].array.every(Number.isFinite),node.name+' '+key)
    }
    assert.ok(a.fabric.array.every(t=>finishes.has(t)),node.name)
    assert.ok(a.color.array.every(c=>c>=0&&c<=1),node.name)
    const normals=a.normal.array
    for(let i=0;i<normals.length;i+=3){
      const lengthSq=normals[i]**2+normals[i+1]**2+normals[i+2]**2
      assert.ok(Math.abs(lengthSq-1)<1e-5,node.name)
    }
    triangles+=index.count/3
  })
  return triangles
}

test('the existing character stays the default and the fitting room only accepts B–F',()=>{
  assert.deepEqual(castIds,['B','C','D','E','F'])
  for(const id of ['A','G',undefined])assert.throws(()=>makeCandidate(id),RangeError)
  const player=shoreWalker()
  try{
    const face=player.model.getObjectByName('얼굴 A')
    assert.equal(face.getObjectByName('산호색 방울').parent.name,'골지 비니')
    assert.equal(face.material.customProgramCacheKey(),'angler')
  }finally{player.dispose()}
})

test('faces, hats and coats are distinct sculptures even without their colours',()=>{
  const initial=makeAngler()
  const shapes=['얼굴 A','골지 비니','방수 재킷'].map(name=>[
    initial.pivot.getObjectByName(name).geometry.attributes.position.array
  ])
  initial.dispose()
  for(const id of castIds){
    const {pivot,dispose}=makeCandidate(id,false,'game','outfit')
    try{
      const body=pivot.getObjectByName('방수 재킷'),face=pivot.getObjectByName('얼굴 '+id)
      const hat=pivot.getObjectByName(cast[id].hatName)
      assert.equal(face.parent,body)
      assert.equal(hat.parent,face)
      for(const [i,obj] of [face,hat,body].entries()){
        const p=obj.geometry.attributes.position.array
        for(const other of shapes[i]){
          assert.ok(other.length!==p.length||p.some((x,j)=>x!==other[j]),id+' '+obj.name)
        }
        shapes[i].push(p)
      }
    }finally{dispose()}
  }
})

for(const id of castIds)for(const look of ['base','outfit']){
  test(id+' '+look+' has valid game and high-resolution geometry',()=>{
    const game=makeCandidate(id,false,'game',look),master=makeCandidate(id,false,'master',look)
    try{
      const a=checkGeometry(game.pivot),b=checkGeometry(master.pivot)
      assert.ok(b>a)
      assert.equal(game.pivot.children[0].material.userData.master,false)
      assert.equal(master.pivot.children[0].material.userData.master,true)
    }finally{game.dispose();master.dispose()}
  })

  test(id+' '+look+' keeps its stance, heading and grip with the game rig',()=>{
    const player=shoreWalker(makeCandidate(id,true,'game',look)),pivot=player.model
    const boots=pivot.getObjectsByProperty('name','갈색 장화')
    const rod=pivot.getObjectByName('대나무 낚싯대'),hand=pivot.getObjectByName('낚싯대 든 손')
    const box=new T.Box3(),grip=new T.Vector3(),palm=new T.Vector3()
    try{
      assert.equal(boots.length,2)
      assert.equal(boots[0].material.customProgramCacheKey(),'angler-mask')
      if(look==='outfit')assert.equal(rod.parent,hand)
      else{
        assert.equal(rod,undefined)
        assert.ok(pivot.getObjectByName('머리카락 '+id))
        assert.ok(pivot.getObjectByName('면 셔츠'))
        assert.equal(pivot.getObjectByName(cast[id].hatName),undefined)
      }
      for(const mode of ['walk','run','cast','tool'])for(let i=0;i<=24;i++){
        const t=i/24,yaw=t*2*Math.PI,stride=mode==='walk'||mode==='run'?1.64*(1+t):0
        player.pose(yaw,Math.sin(Math.PI*stride/.82),stride,{mode,t})
        player.updateMatrixWorld(true)
        assert.equal(pivot.rotation.y,yaw)
        const y=boots.map(boot=>box.setFromObject(boot,true).min.y)
        assert.ok(Math.abs(Math.min(...y))<1e-6,mode+' '+i+' sole heights '+y)
        if(!stride)assert.ok(y.every(h=>Math.abs(h)<1e-6),mode+' should plant both feet')
        if(rod)assert.ok(rod.getWorldPosition(grip).distanceTo(hand.getWorldPosition(palm))<1e-6)
        pivot.traverse(obj=>assert.ok(obj.matrixWorld.elements.every(Number.isFinite),obj.name))
      }
      player.pose(0)
      if(!rod)return
      const elbow=hand.parent.rotation.x
      rod.visible=false
      player.pose(0)
      assert.ok(elbow<hand.parent.rotation.x,'the elbow bends to carry the rod')
    }finally{player.dispose()}
  })
}

test('every sculpting control changes the custom head without replacing its rig',async()=>{
  const {preset}=await import('./portrait-settings.mjs')
  const initial=preset('B'),rig=makeCandidate('B',false,'game','base',initial)
  const head=rig.pivot.getObjectByName('얼굴 B')
  const torso=head.parent.geometry,crown=head.children[0].geometry
  try{
    const geometry=head.geometry
    for(const [key,val] of Object.entries({
      shape:'E',eyes:'C',brows:'D',nose:'F',mouth:'C',beard:true,glasses:true,freckles:true,
      eyeSize:4,eyeGap:-3,eyeY:4,eyeTilt:-5,browY:-3,browTilt:5,noseSize:4,noseY:-4,mouthSize:3,mouthY:5,smile:4
    })){
      let disposed=false
      head.geometry.addEventListener('dispose',()=>{disposed=true})
      rig.editFeatures({...initial,[key]:val})
      assert.ok(disposed)
      assert.equal(head.parent.geometry,torso)
      assert.equal(head.children[0].geometry,crown)
      assert.notDeepEqual(head.geometry.attributes.position.array,geometry.attributes.position.array,key)
    }
    rig.editFeatures({...initial,irisColor:0x276998})
    assert.notDeepEqual(head.geometry.attributes.color.array,geometry.attributes.color.array)
    rig.editFeatures(initial)
    assert.deepEqual(head.geometry.attributes.position.array,geometry.attributes.position.array)
    assert.deepEqual(head.geometry.attributes.color.array,geometry.attributes.color.array)
  }finally{rig.dispose()}
})

test('a mixed portrait survives the town link in both outfits and exports animated GLBs',async()=>{
  const {preset,encodeFace,decodeFace}=await import('./portrait-settings.mjs')
  const {exportRig}=await import('./export-fittings.mjs')
  const original={...preset('F'),eyes:'C',eyeTilt:5,skin:'D',shape:'E',hair:'B',brows:'F',nose:'D',mouth:'C',smile:-4,
    browTilt:-5,eyeGap:-5,eyeSize:5,eyeY:5,mouthSize:5,mouthY:5,beard:true,glasses:true}
  const face=decodeFace(encodeFace(original))
  for(const look of ['base','outfit']){
    const live=makeCandidate('F',false,'game',look,original)
    const walk=makeCandidate(face.body,true,'game',look,face)
    try{
      checkGeometry(live.pivot)
      const a=live.pivot.getObjectByName('얼굴 F')
      const b=walk.pivot.getObjectByName('얼굴 F')
      assert.equal(b.material.customProgramCacheKey(),'angler-mask')
      for(const attr of ['position','color','normal'])assert.deepEqual(a.geometry.attributes[attr].array,b.geometry.attributes[attr].array)
      const output=await exportRig(live,'custom',look)
      assert.equal(Buffer.from(output.slice(0,4)).toString(),'glTF')
    }finally{live.dispose();walk.dispose()}
  }
})
