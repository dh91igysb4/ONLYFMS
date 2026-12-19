import assert from 'node:assert/strict'
import {test} from 'node:test'
import {ALL_AREAS_OPEN} from '../../src/games/fishing/map.ts'
import {MAPS} from '../../src/games/fishing/maps/index.ts'
import {DEFAULT_OUTFIT} from '../../src/games/fishing/wardrobe.ts'
import {buildLiveScene} from '../live-render.mjs'
import {sceneKey} from '../live-world.mjs'
import {encodeFace,preset} from '../portrait-settings.mjs'
import {shoreWalker} from '../shore-walker.mjs'
import {sceneAvatar} from './scene-avatar.mjs'

const frozen=Object.freeze
const player=frozen({pos:frozen({x:168,y:184}),facing:'left',moving:true,walkMs:97})
const outfit=frozen({...DEFAULT_OUTFIT,top:'flannel',bottom:'check',hair:'bob',hairColor:'rain'})
const frame=frozen({player,outfit,faceCode:encodeFace(preset('C')),phase:'idle',held:'rod'})
function layers(pivot){
  pivot.traverse(part=>{
    if(!part.isMesh)return
    assert.ok(part.layers.isEnabled(0),part.name)
    assert.equal(part.layers.mask,1,part.name)
  })
}
function disposed(resource){
  let count=0
  resource.addEventListener('dispose',()=>count++)
  return ()=>count
}

test('동일한 외형의 새 프레임은 장면과 메시를 재사용하고 이동·표정은 독립적으로 갱신한다',()=>{
  const rig=sceneAvatar(),walker=shoreWalker(rig)
  try{
    rig.draw(frame,.71)
    const {pivot,revision,tool,hat}=rig
    const face=pivot.getObjectByName('얼굴 C'),hair=pivot.getObjectByName('hair:bob')
    const original=face.geometry,retired=disposed(original)
    const body=pivot.getObjectByName('top:flannel')
    const parts=pivot.getObjectsByProperty('isMesh',true).map(o=>o.geometry.uuid)
    const next=frozen({...frame,player:frozen({...player,walkMs:174}),outfit:frozen({...outfit}),tMs:3000})
    rig.draw(next,.71)
    assert.equal(rig.revision,revision)
    assert.deepEqual(pivot.getObjectsByProperty('isMesh',true).map(o=>o.geometry.uuid),parts)
    assert.equal(retired(),0)
    const transform=pivot.position.toArray(),yaw=pivot.rotation.y
    const code=encodeFace({...preset('C'),glasses:true,eyeGap:3,smile:5})
    rig.draw(frozen({...next,faceCode:code}),.71)
    assert.equal(retired(),1)
    assert.notEqual(face.geometry,original)
    assert.equal(face.parent,body)
    assert.equal(pivot.getObjectByName('hair:bob'),hair)
    assert.equal(rig.tool,tool)
    assert.equal(rig.hat,hat)
    assert.ok(rig.revision>revision)
    assert.equal(walker.model,pivot)
    assert.equal(pivot.parent,walker)
    assert.deepEqual(pivot.position.toArray(),transform)
    assert.equal(pivot.rotation.y,yaw)
    layers(pivot)
  }finally{walker.dispose()}
})

test('옷·체형·머리·모자 교체 후에도 같은 위치와 손잡이, 가림 레이어를 유지한다',()=>{
  const rig=sceneAvatar(),walker=shoreWalker(rig)
  try{
    walker.position.set(4,1,7)
    rig.draw(frame)
    const {pivot,tool,hat}=rig
    const height=pivot.userData.eyeHeight
    const removed=disposed(hat.children[0].geometry),rod=disposed(tool.children[0].geometry)
    const gear=frozen({...outfit,top:'suit',bottom:'suit-pants',hair:'long',hairColor:'pink',hat:'none'})
    const dressed=frozen({...frame,outfit:gear,faceCode:encodeFace(preset('F'))})
    rig.draw(dressed)
    assert.equal(walker.model,pivot)
    assert.equal(pivot.parent,walker)
    assert.deepEqual(walker.position.toArray(),[4,1,7])
    assert.notEqual(pivot.userData.eyeHeight,height)
    assert.ok(pivot.getObjectByName('top:suit'))
    assert.equal(pivot.getObjectsByProperty('name','bottom:suit-pants').length,2)
    assert.equal(pivot.getObjectByName('hair:long').parent,pivot.getObjectByName('얼굴 F'))
    assert.equal(pivot.getObjectByName('top:flannel'),undefined)
    assert.equal(rig.hat,null)
    assert.equal(removed(),1)
    assert.equal(rig.tool,tool)
    assert.equal(rod(),0)
    assert.equal(tool.parent,pivot.getObjectByName('손잡이'))
    layers(pivot)

    const newHat=frozen({...dressed,outfit:frozen({...gear,hat:'cap'})})
    rig.draw(newHat)
    const jacket=pivot.getObjectByName('top:suit'),cap=rig.hat
    assert.equal(cap.name,'hat:cap')
    assert.equal(cap.parent,pivot.getObjectByName('얼굴 F'))
    rig.draw(frozen({...newHat,held:'axe'}))
    assert.equal(rod(),1)
    assert.equal(rig.tool.userData.id,'axe')
    const pole=frozen({...newHat,outfit:frozen({...newHat.outfit,rodSkin:'ice'})})
    rig.draw(pole)
    assert.equal(rig.tool.userData.id,'rodSkin:ice')
    assert.equal(rig.tool.parent,pivot.getObjectByName('손잡이'))
    assert.equal(rig.hat,cap)
    assert.equal(pivot.getObjectByName('top:suit'),jacket)
    layers(pivot)
  }finally{walker.dispose()}
})

test('한 부위만 바꿔도 화면에 반영되고 다른 부위의 선택은 그대로 유지한다',()=>{
  const rig=sceneAvatar('game',preset('E'))
  let worn=outfit
  try{
    rig.draw(frame)
    for(const [slot,value] of Object.entries({top:'marine',bottom:'cargo',hair:'twin',hairColor:'red',hat:'bucket',rodSkin:'coral'})){
      const {revision,tool,pivot}=rig
      const before=pivot.getObjectByName('hair:'+worn.hair).geometry.attributes.color.array
      worn=frozen({...worn,[slot]:value})
      rig.draw(frozen({...frame,outfit:worn}))
      assert.ok(rig.revision>revision,slot)
      assert.ok(pivot.getObjectByName('top:'+worn.top))
      assert.equal(pivot.getObjectsByProperty('name','bottom:'+worn.bottom).length,2)
      const hair=pivot.getObjectByName('hair:'+worn.hair)
      assert.equal(hair.parent,pivot.getObjectByName('얼굴 C'))
      if(slot==='hairColor')assert.ok(hair.geometry.attributes.color.array.some((c,i)=>c!==before[i]))
      assert.equal(rig.hat.name,'hat:'+worn.hat)
      assert.equal(rig.tool.userData.id,'rodSkin:'+worn.rodSkin)
      if(slot!=='rodSkin')assert.equal(rig.tool,tool)
    }
    rig.draw(frozen({...frame,outfit:worn,faceCode:'invalid'}))
    assert.ok(rig.pivot.getObjectByName('얼굴 E'))
    layers(rig.pivot)
  }finally{rig.dispose()}
})

test('본편에서 친구의 옷과 기본 외형은 나와 분리되고, 재접속해도 이전 외형이 남지 않는다',()=>{
  const map=MAPS.hall,guest=frozen({...map.spawn,act:'idle',held:'rod'})
  const scene=frozen({...frame,player:map.spawn,map,opened:ALL_AREAS_OPEN,tMs:1800,
    cond:frozen({gameMinute:720,gameDay:1,season:'spring',weather:'sun'}),
    others:frozen([frozen({...guest,outfit:frozen({...DEFAULT_OUTFIT,top:'marine',hair:'twin',hat:'none'})})])})
  const area=buildLiveScene(scene)
  try{
    area.update(scene)
    const revision=area.rig.revision,peer=area.scene.children.find(o=>o.getObjectByName('top:marine'))
    assert.ok(peer.getObjectByName('hair:twin'))
    assert.ok(area.player.model.getObjectByName('top:flannel'))
    assert.ok(area.player.model.getObjectByName('얼굴 C'))
    layers(peer)
    const next=frozen({...scene,others:frozen([guest])})
    assert.equal(sceneKey(next),sceneKey(scene))
    area.update(next)
    assert.ok(peer.getObjectByName('top:'+DEFAULT_OUTFIT.top))
    assert.ok(peer.getObjectByName('hair:'+DEFAULT_OUTFIT.hair))
    assert.equal(peer.getObjectByName('top:marine'),undefined)
    assert.equal(area.rig.revision,revision)
    layers(peer)
    area.update(frozen({...scene,others:frozen([])}))
    assert.equal(peer.parent,null)
    assert.equal(peer.children.length,0)
    area.update(scene)
    assert.ok(area.scene.getObjectByName('hair:twin'))
    assert.equal(area.rig.revision,revision)
  }finally{area.dispose()}
})
