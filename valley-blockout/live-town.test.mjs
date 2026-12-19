import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {area} from './areas.mjs'
import {walkGrid} from './layout.mjs'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {ALL_AREAS_OPEN} from '../src/games/fishing/map.ts'
import {galleryScene} from '../src/games/fishing/scene.ts'
import {SPECIAL_IDS,THEMES} from '../src/games/fishing/gallery.ts'
import {fameFrames} from '../src/games/fishing/fame.ts'
import {SPECIES} from '../src/games/fishing/data.ts'
import {DEFAULT_OUTFIT,WEAR} from '../src/games/fishing/wardrobe.ts'
import {buildRegion,disposeRegion} from './region-world.mjs'
import {buildShore} from './shore-world.mjs'
import {drawTown,applyTown} from './live-town.mjs'
import {mountedFish} from './fame-display.mjs'
import {guests} from './audit/profile-sample.ts'

function sample(id,params,check){
  const time={value:0},frame={map:MAPS[id],opened:ALL_AREAS_OPEN,...params}
  const world=area(id,false,frame),before=walkGrid(world)
  applyTown(world,frame)
  const {scene,player,models}=(id==='village'?buildShore:buildRegion)(world,time,[])
  try{
    drawTown(world,scene,time,frame)?.(2)
    assert.deepEqual(walkGrid(world),before)
    check(scene,models)
  }finally{
    disposeRegion(scene,player)
  }
}
const avatar=JSON.stringify(DEFAULT_OUTFIT)

test('village construction keeps all six stages, sponsor and pad visible at distant LOD',()=>{
  const shapes=new Set(),sizes=[]
  for(let stage=0;stage<=5;stage++){
    sample('village',{vault:{stage,top:stage===0?null:{handle:'test',avatar}},teleporterOn:stage>0},(scene,models)=>{
      const tower=models.find(m=>m.userData.item.kind==='beacon'),old=tower.geometry
      const statue=models.find(m=>m.userData.item.kind==='monument')
      assert.equal(!!statue.getObjectByName('후원자 동상'),stage!==0)
      const glow=old.attributes.paint.array.filter(p=>p===4).length
      shapes.add(old.index.count+':'+glow)
      assert.equal(!!scene.getObjectByName('등실 불빛'),stage===5)
      assert.equal(!!scene.getObjectByName('순간이동기 불빛'),stage!==0)
      sizes.push(statue.geometry.index.count)
      scene.userData.chooseDetail(playerPosition,3,false)
      assert.equal(tower.geometry,old)
    })
  }
  assert.equal(shapes.size,6)
  assert.ok(sizes[0]<sizes[1])
})
const playerPosition={x:0,z:0}

test('record mount and frame use supplied records, no trophy on empty boards',()=>{
  const data=[]
  for(const hof of [null,{site:[],records:['biggest','dex'].map(key=>({gameId:'fishing',key,rows:[{avatar,detail:SPECIES[0].name}]}))}]){
    sample('hall',{fame:fameFrames(hof,'fishing'),teleporterOn:true},(scene,models)=>{
      data.push(models.filter(m=>m.name==='명예의 전당').map(m=>m.geometry.index.count))
      assert.ok(scene.getObjectByName('순간이동기 불빛'))
      assert.equal(!!scene.getObjectByName('기록 보유자 흉상'),!!hof)
      assert.equal(!!scene.getObjectByName('어획 · '+SPECIES[0].name),!!hof)
    })
  }
  assert.equal(data[0].length,19)
  assert.deepEqual(data[0].flatMap((n,i)=>data[1][i]>n?[i+16]:[]),[16,19])
})

test('all 175 mounted catches fit between the plaque, shelf posts and cornice',()=>{
  assert.equal(SPECIES.length,175)
  assert.equal(mountedFish('missing'),null)
  const clearance=new T.Box3(new T.Vector3(-.82,1.2,-.1),new T.Vector3(.82,1.87,.41))
  for(const species of SPECIES){
    const model=mountedFish(species.id)
    assert.equal(model.name,'어획 · '+species.name)
    const bounds=new T.Box3().setFromObject(model,true)
    assert.ok(!bounds.isEmpty()&&clearance.containsBox(bounds),species.id)
    assert.ok(Math.abs(bounds.min.z+.099)<.0001,species.id)
    model.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
  }
})

test('bust geometry follows the public face, shares duplicates and restores full detail up close',()=>{
  const different=JSON.stringify({...JSON.parse(guests[0].avatar),faceCode:JSON.parse(guests[1].avatar).faceCode})
  const site=[guests[0].avatar,different,guests[0].avatar,null].map((avatar,i)=>({
    gameId:'game'+i,group:'free',rows:[{avatar,handle:'rank'+i}],
  }))
  sample('hall',{fame:fameFrames({site,records:[]},'fishing')},scene=>{
    const busts=scene.getObjectsByProperty('name','기록 보유자 흉상')
    assert.equal(busts.length,3)
    const full=busts[0].geometry
    assert.equal(busts[2].geometry,full)
    assert.notDeepEqual(busts[1].geometry.attributes.position.array,full.attributes.position.array)
    const camera=new T.OrthographicCamera(-8,8,8,-8,.1,100)
    scene.userData.galleryDetail(camera,480)
    assert.ok(busts[0].geometry.index.count<full.index.count*.6)
    assert.equal(busts[0].geometry.attributes.position,full.attributes.position)
    camera.zoom=9
    camera.updateProjectionMatrix()
    scene.userData.galleryDetail(camera,480)
    assert.equal(busts[0].geometry,full)
    assert.equal(scene.userData.detailResources.size,2)
  })
})

test('all wardrobe hats, including the crown and fish hat, fit above the shelf',()=>{
  const site=WEAR.filter(w=>w.slot==='hat').map(({id},i)=>({
    gameId:'game'+i,group:'free',rows:[{avatar:JSON.stringify({...DEFAULT_OUTFIT,hat:id})}],
  }))
  sample('hall',{fame:fameFrames({site,records:[]},'fishing')},scene=>{
    const busts=scene.getObjectsByProperty('name','기록 보유자 흉상')
    assert.equal(busts.length,site.length)
    const clearance=new T.Box3(new T.Vector3(-.35,1.18,-.114),new T.Vector3(.35,1.87,.37))
    for(const bust of busts){
      bust.updateMatrix()
      assert.ok(clearance.containsBox(bust.geometry.boundingBox.clone().applyMatrix4(bust.matrix)))
    }
  })
})

test('the last game frame is mounted on the north wall without occupying the approach',()=>{
  const site=Array.from({length:15},(_,i)=>({gameId:'game'+i,group:'free',rows:[{avatar}]}))
  const wall=[]
  for(const n of [14,15]){
    sample('hall',{fame:fameFrames({site:site.slice(0,n),records:[]},'fishing')},(scene,models)=>{
      assert.equal(models.filter(m=>m.name==='명예의 전당').length,19)
      const rear=scene.getObjectByName('북쪽 벽')
      wall.push(rear.geometry.index.count)
      const last=rear.getObjectByName('기록 보유자 흉상')
      assert.equal(!!last,n===15)
      if(last){
        const bounds=()=>{
          last.updateWorldMatrix(true,false)
          return new T.Box3().setFromObject(last,true)
        }
        assert.ok(bounds().max.z<1.2)
        scene.userData.orientRoom(Math.PI,.6)
        assert.ok(bounds().max.y<1)
        scene.userData.orientRoom(Math.PI,0,true)
        assert.ok(bounds().max.y>2.2)
      }
    })
  }
  assert.ok(wall[1]>wall[0])
})

test('empty exhibits, all 13 species, expansion tape, and independently purchased theme parts',()=>{
  const shapes=[],tileCounts=[]
  for(const step of [0,1,5]){
    const gallery=galleryScene({projects:[],theme:null,exhibits:step?SPECIAL_IDS:[],expansions:step})
    sample('hall2',{gallery},(scene,models)=>{
      shapes.push(models.filter(m=>m.name==='전시대').map(m=>m.geometry.index.count))
      tileCounts.push(scene.getObjectByName('전시관').geometry.index.count)
    })
  }
  assert.equal(shapes[0].length,13)
  assert.ok(shapes[0].every((n,i)=>n<shapes[1][i]))
  assert.ok(tileCounts[0]>tileCounts[1]&&tileCounts[1]>tileCounts[2])
  const effects=new Set()
  for(const {id} of THEMES){
    const gallery=galleryScene({theme:id,exhibits:SPECIAL_IDS,expansions:5,projects:[id+'-bg',id+'-floor',id+'-light']})
    sample('hall2',{gallery},scene=>{
      assert.ok(scene.getObjectByName('전시관').geometry.index.count>tileCounts[2])
      effects.add(scene.children.find(m=>m.name.startsWith('전시관 환경')).name)
    })
  }
  assert.equal(effects.size,6)
})

test('all 11 pad states come from the original frame and leave paths untouched',()=>{
  const maps=Object.values(MAPS).filter(m=>m.teleporter)
  assert.equal(maps.length,11)
  for(const map of maps)for(const teleporterOn of [false,true]){
    const frame={map,opened:ALL_AREAS_OPEN,teleporterOn}
    const world=area(map.id,false,frame)
    const before=walkGrid(world)
    applyTown(world,frame)
    assert.equal(world.items.find(a=>a.kind==='pad').active,teleporterOn)
    assert.deepEqual(walkGrid(world),before)
  }
})
