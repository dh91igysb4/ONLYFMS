import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {SPECIAL_IDS,THEMES} from '../src/games/fishing/gallery.ts'
import {HALL2_PEDESTALS} from '../src/games/fishing/maps/hall2.ts'
import {galleryScene} from '../src/games/fishing/scene.ts'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {ALL_AREAS_OPEN} from '../src/games/fishing/map.ts'
import {liveWorld,sceneKey} from './live-world.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'
import {catchModel} from './catch-model.mjs'
import {meshBytes} from './render-budget.mjs'

const frame=(exhibits,expansions=0,theme=null,projects=[])=>({
  map:MAPS.hall2,opened:ALL_AREAS_OPEN,gallery:galleryScene({exhibits,expansions,theme,projects})
})
function visit(s,check){
  const {world,links}=liveWorld(s)
  const room=buildRegion(world,{value:0},links)
  try{
    const plinths=room.models.filter(o=>o.name==='전시대')
    assert.equal(plinths.length,16)
    check(room,plinths)
  }finally{disposeRegion(room.scene,room.player)}
}

test('전시료 납부 전과 빈 전시관에는 전시물과 입자가 없고, 지정석에만 해당 어종을 올린다',()=>{
  const newcomers=['moon-eoreumchi','storm-kingfish','glacier-king']
  assert.deepEqual(newcomers.map(id=>HALL2_PEDESTALS[id]),[{tx:11,ty:7},{tx:23,ty:7},{tx:14,ty:10}])
  for(const ids of [[],newcomers,SPECIAL_IDS.filter(id=>!newcomers.includes(id)),['dragon-king','oarfish','thousand-turtle'],SPECIAL_IDS]){
    const s=frame(ids)
    visit(s,({animate},plinths)=>{
      const seen=[]
      for(const p of plinths){
        const {x,z}=p.userData.item
        const id=ids.find(id=>HALL2_PEDESTALS[id].tx===x&&HALL2_PEDESTALS[id].ty===z)
        if(!id){assert.equal(p.children.length,0);continue}
        const fish=catchModel(id)
        const group=p.getObjectByName(fish.model.name)
        assert.ok(group,id)
        assert.equal(group.parent,p)
        if(fish.profile.mythic){
          p.geometry.computeBoundingBox()
          assert.ok(p.geometry.boundingBox.max.y<group.position.y-.58,'신화 받침대 위는 비워 둔다')
        }
        assert.ok(p.children.some(o=>o.isPoints))
        const mesh=group.children[0]
        assert.deepEqual(mesh.geometry.attributes.position.array,fish.model.children[0].geometry.attributes.position.array)
        assert.deepEqual(mesh.geometry.attributes.color.array,fish.model.children[0].geometry.attributes.color.array)
        fish.dispose()
        animate(1)
        const pos=group.position.clone()
        animate(1.46)
        assert.notEqual(group.position.y,pos.y)
        assert.ok(Math.abs(pos.x-.5)<.01&&Math.abs(pos.z-.5)<.025)
        assert.ok(pos.y>1&&pos.y<2)
        seen.push(id)
      }
      assert.deepEqual(seen.sort(),[...ids].sort())
    })
  }
})

test('한 받침대의 전시 색만 바꾸면 근접 모델도 그 색을 유지한다',()=>{
  const ids=['dragon-king','imugi']
  const mixed=frame(ids)
  mixed.gallery=galleryScene({exhibits:ids,shinyExhibits:['dragon-king','grouper'],expansions:0,theme:null,projects:[]})
  assert.notEqual(sceneKey(mixed),sceneKey(frame(ids)))
  assert.equal(mixed.gallery.exhibits.length,2)
  visit(mixed,({scene},plinths)=>{
    const king=plinths.find(p=>p.userData.item.exhibit==='dragon-king')
    const {x,z}=king.userData.item
    const mesh=king.getObjectByName('이로치 · 용왕').children[0]
    assert.ok(scene.getObjectByName('어획 · 이무기'))
    assert.equal(plinths.filter(p=>p.userData.item.shiny).length,1)
    const camera=new PerspectiveCamera(29,1,.05,120)
    camera.position.set(x+.5,2.2,z+3.5)
    camera.updateMatrixWorld()
    for(const detail of [false,true]){
      if(detail)scene.userData.galleryDetail(camera,720)
      const expected=catchModel('dragon-king',detail,true)
      assert.deepEqual(mesh.geometry.attributes.color.array,expected.model.children[0].geometry.attributes.color.array)
      expected.dispose()
    }
  })
})

test('확장 5단계와 테마 6종은 보유한 부품만 반영하며 시간만으로 장면을 교체하지 않는다',()=>{
  const keys=new Set()
  for(let n=0;n<=5;n++){
    const s=frame(SPECIAL_IDS,n)
    assert.equal(s.gallery.tape.length,5-n)
    keys.add(sceneKey(s))
    assert.equal(sceneKey(s),sceneKey({...s,tMs:1993}))
  }
  assert.equal(keys.size,6)
  for(const {id} of THEMES){
    const bg=id+'-bg',floor=id+'-floor',light=id+'-light'
    assert.equal(frame(SPECIAL_IDS,5,id,[light]).gallery.theme,null)
    for(const parts of [[bg],[bg,floor],[bg,light],[bg,light,floor]]){
      const s=frame(SPECIAL_IDS,5,id,parts)
      assert.deepEqual(s.gallery.theme,{id,floor:parts.includes(floor),light:parts.includes(light)})
      keys.add(sceneKey(s))
    }
  }
  assert.equal(keys.size,6+4*THEMES.length)
})

test('근접 모델은 제한된 수만 보존하며 퇴장 시 모든 형상을 해제한다',()=>{
  const retained=new Set()
  let peak=0
  visit(frame(SPECIAL_IDS,5),({scene},plinths)=>{
    const {galleryDetail,detailResources}=scene.userData
    const camera=new PerspectiveCamera(29,1,.05,120)
    const base=meshBytes(scene)
    for(const p of plinths){
      const {x,z}=p.userData.item
      camera.position.set(x+.5,2.2,z+3.5)
      camera.updateMatrixWorld()
      const mesh=p.children.find(o=>o.isGroup).children[0]
      const count=mesh.geometry.index.count
      galleryDetail(camera,720)
      assert.ok(mesh.geometry.index.count>count)
      assert.ok(detailResources.size<=3)
      peak=Math.max(peak,meshBytes(scene))
      for(const [low,{far}] of detailResources)for(const g of [low,far]){
        if(retained.has(g))continue
        retained.add(g)
        g.addEventListener('dispose',()=>retained.delete(g))
      }
    }
    assert.ok(peak>base&&peak<base+10*1024*1024)
    camera.position.set(17.5,2,48)
    camera.updateMatrixWorld()
    galleryDetail(camera,390)
    for(const p of plinths){
      const mesh=p.children.find(o=>o.isGroup).children[0]
      assert.ok(mesh.geometry.index.count/3<33000)
    }
  })
  assert.equal(retained.size,0)
})
