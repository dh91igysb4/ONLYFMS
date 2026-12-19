import test from 'node:test'
import assert from 'node:assert/strict'
import {OrthographicCamera,Scene,Vector3} from 'three'
import {DECOS,DECO_MAX,decoWalkable} from '../src/games/fishing/deco.ts'
import {FURNITURE,homeMap} from '../src/games/fishing/home.ts'
import {isleMap,isleDoorFront,canDecorate} from '../src/games/fishing/isle.ts'
import {ISLE_ZONES} from '../src/games/fishing/isleEcon.ts'
import {newlyCleared,clearanceFrame,CLEAR_MS} from '../src/games/fishing/isleArt.ts'
import {buildGhost,moveGhost,targetAt,select,moveTo} from '../src/games/fishing/placing.ts'
import {isWalkable} from '../src/games/fishing/map.ts'
import {garden,islandFrame,zoneCells} from './audit/isle-sample.mjs'
import {liveWorld,sceneKey} from './live-world.mjs'
import {buildLiveScene} from './live-render.mjs'
import {regionShape} from './region-shape.mjs'
import {editProjection,isleEditor} from './isle-edit.mjs'
import {ground} from './region-ground.mjs'
import {dressIsland} from './isle-garden.mjs'

const layouts=['crescent','twin']
test('each opening matches the original clearing zones including former resource nodes',()=>{
  for(const layout of layouts){
    const opened=new Set()
    for(let n=1;n<=ISLE_ZONES;n++){
      const before=isleMap(layout,n-1),after=isleMap(layout,n)
      const cells=newlyCleared(before,after)
      assert.deepEqual(cells.map(c=>[c.tx,c.ty]).sort(),zoneCells(layout,n).sort())
      for(const {tx,ty} of cells){
        const key=tx+','+ty
        assert.ok(!opened.has(key))
        opened.add(key)
      }
      const cue={map:after,cells}
      assert.equal(clearanceFrame(cue,before,0),undefined)
      assert.equal(clearanceFrame(cue,after,400).t,0)
      assert.equal(clearanceFrame(cue,after,400+CLEAR_MS/2).t,.5)
      assert.equal(clearanceFrame(cue,after,400+CLEAR_MS),undefined)
    }
    assert.equal(opened.size,layout==='crescent'?121:96)
  }
})

test('every warped island and indoor cell projects back to its own tile in a panned editor',()=>{
  const camera=new OrthographicCamera(-1,1,1,-1,.05,88)
  for(const id of [...layouts,'home4']){
    const shape=regionShape(id),map=shape?isleMap(id,8):homeMap('twin',4)
    for(const size of [{w:704,h:371},{w:191,h:364}]){
      const pick=editProjection(camera,id,{x:53.45,y:81.5},size,new Vector3())
      for(let ty=0;ty<map.h;ty++)for(let tx=0;tx<map.w;tx++){
        const [u,v]=shape?.point(tx+.5,ty+.5)??[tx+.5,ty+.5]
        const p=new Vector3(u,.74,v).project(camera)
        assert.deepEqual(pick((p.x+1)*size.w/2,(1-p.y)*size.h/2),{tx,ty})
      }
    }
  }
})

test('both gardens use legal placements, including walkable surfaces, with the original collisions',()=>{
  for(const layout of layouts){
    const shape=garden(layout,8,4),frame=islandFrame(shape)
    const {world,grid}=liveWorld(frame)
    const deco=[]
    for(const d of shape.deco){
      assert.ok(canDecorate({...shape,deco},d.tx,d.ty,d.id,d.rot),d.id)
      deco.push(d)
      assert.equal(grid[d.ty][d.tx]!=null,isWalkable(frame.map,d.tx,d.ty,frame.opened))
    }
    const props=world.items.filter(a=>a.deco).map(a=>a.deco)
    assert.deepEqual(world.garden,deco.filter(d=>decoWalkable(d.id)))
    assert.deepEqual(new Set([...props,...world.garden.map(d=>d.id)]),new Set(DECOS.map(d=>d.id)))
    assert.ok(props.every(id=>!decoWalkable(id)))
  }
})

test('house ghost and visitor model share the moved door and owner-only dock remains separate',()=>{
  const shape=garden('twin',8,4),place={where:'isle',shape}
  const sel=moveTo(select(targetAt(place,18,15)),26,17)
  const g=moveGhost(place,sel,isleDoorFront(shape))
  assert.ok(g.ok)
  const f=islandFrame(shape),part=buildLiveScene(f)
  try{
    const edit={ghosts:[{...g,tone:'ok',model:'house'}]}
    part.update({...f,edit})
    const layer=part.scene.getObjectByName('꾸미기 도면')
    const ghost=layer.children.at(-1)
    const home=part.scene.children.find(m=>m.userData.item?.kind==='house')
    assert.notEqual(ghost.geometry,home.geometry)
    assert.deepEqual(ghost.geometry.attributes.color.array,home.geometry.attributes.color.array)
    const door=part.ground(26.5,17.5)
    assert.ok(Math.abs(ghost.position.x+2.5-door.x)<1e-6)
    assert.ok(Math.abs(ghost.position.z+2.5-door.z)<1e-6)
    const moved={...shape,housePos:g.at}
    const guest=liveWorld(islandFrame(moved,{guest:true})).world
    const house=guest.items.find(a=>a.kind==='house')
    assert.deepEqual([house.x,house.z],[24,15])
    assert.equal(guest.items.filter(a=>a.kind==='skiff').length,1)
    assert.equal(part.world.items.filter(a=>a.kind==='skiff').length,2)
    part.update(f)
    assert.equal(layer.visible,false)
  }finally{part.dispose()}
})

test('all original building and furniture brushes have finite meshes including rotated and rejected previews',()=>{
  const shape=garden('crescent',8,4),isle=islandFrame(shape)
  for(const indoor of [false,true]){
    const frame=indoor?{...isle,map:homeMap('crescent',4),island:undefined}:isle
    const {world}=liveWorld(frame),scene=new Scene()
    const edit=isleEditor(scene,world,(x,z)=>new Vector3(x,0,z))
    const layer=scene.getObjectByName('꾸미기 도면')
    const p=indoor?{where:'home',level:4,placed:[]}:{where:'isle',shape}
    const ghosts=[]
    for(const {id} of indoor?FURNITURE:DECOS)for(const rot of [0,1]){
      const g=buildGhost(p,{kind:indoor?'furn':'deco',id,rot},indoor?{tx:2,ty:3}:{tx:21,ty:21})
      ghosts.push({...g,tone:g.ok?'ok':'bad',model:g.sprite??'deco-'+id})
    }
    if(!indoor)ghosts.push({at:{tx:17,ty:21},span:[1,1],model:'bench',tone:'ok'})
    for(const g of ghosts){
      edit({ghosts:[g]})
      const model=layer.children.find(m=>m.renderOrder===103)
      assert.ok(model?.visible,g.model)
      assert.ok(model.geometry.attributes.position.array.every(Number.isFinite))
      edit({ghosts:[]})
      assert.ok(!model.visible)
    }
  }
})

test('opening animation uses a shared batch, does not rebuild terrain and ends on cue',()=>{
  const f=islandFrame(garden('crescent',1,0,false)),part=buildLiveScene(f)
  try{
    const cells=newlyCleared(isleMap('crescent',0),f.map)
    const s={...f,island:{...f.island,opening:{cells,t:.33}}}
    assert.equal(sceneKey(f),sceneKey(s))
    part.update(s)
    const leaves=part.scene.getObjectByName('개간한 땅의 잎')
    assert.equal(leaves.count,5*cells.length)
    assert.ok(leaves.instanceMatrix.array.every(Number.isFinite))
    part.update(f)
    assert.equal(leaves.visible,false)
  }finally{part.dispose()}
})

test('the 150-decoration limit fits in one garden floor mesh',()=>{
  const shape=garden('crescent',8,4,false)
  const {w,h}=isleMap('crescent',8)
  for(let ty=0;ty<h&&shape.deco.length<DECO_MAX;ty++)for(let tx=0;tx<w&&shape.deco.length<DECO_MAX;tx++){
    if(canDecorate(shape,tx,ty,'flowers'))shape.deco.push({id:'flowers',tx,ty})
  }
  const {world}=liveWorld(islandFrame(shape)),scene=new Scene()
  assert.equal(world.garden.length,DECO_MAX)
  dressIsland(world,scene)
  assert.equal(scene.children.length,1)
  const floor=scene.getObjectByName('정원 바닥')
  assert.ok(floor.geometry.attributes.position.array.every(Number.isFinite))
})

test('wild plants leave garden tiles clear and keep their distant positions after an edit',()=>{
  function meadow(shape){
    const {world,links}=liveWorld(islandFrame(shape)),scene=new Scene()
    ground(world,scene,{value:0},links)
    const distant=[]
    for(const m of scene.children)if(m.isInstancedMesh){
      const a=m.instanceMatrix.array
      for(let i=0;i<m.count;i++){
        const x=a[16*i+12],z=a[16*i+14]
        assert.ok(!shape.deco.some(d=>d.tx===Math.floor(x)&&d.ty===Math.floor(z)))
        if(x<12||x>30||z<12||z>30)distant.push([m.name,x,z].join('/'))
      }
    }
    assert.ok(distant.length>10)
    return distant.sort()
  }
  for(const layout of layouts){
    const empty=garden(layout,8,4,false)
    assert.deepEqual(meadow(empty),meadow(garden(layout,8,4)))
  }
})
