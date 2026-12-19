import test from 'node:test'
import assert from 'node:assert/strict'
import {village,toggleCottages,walkGrid,route,overlap,stops,cells,W,D} from './layout.mjs'

test('all blocks fit and do not intersect',()=>{
  const s=village()
  for(const a of s.items){
    assert.ok(cells(a).every(([x,z])=>x>=0&&x<W&&z>=0&&z<D))
    assert.ok(!s.items.some(b=>overlap(a,b)))
  }
})
test('hall connects to pier, ferry, lighthouse, river and tidal flats',()=>{
  const s=village(),grid=walkGrid(s),p=stops(s)
  for(const target of p)assert.ok(route(grid,p[0],target).length)
  assert.equal(route(grid,p[0],p[1]).length-1,30)
  for(const a of s.items.filter(a=>a.kind==='house')){
    assert.ok(route(grid,p[0],[a.x+Math.floor(a.w/2),a.z+a.d]).length,a.name)
  }
})
test('severing the piers and removing beach ramps closes routes',()=>{
  const s=village(),p=stops(s)
  s.items.find(a=>a.kind==='pier').z=28
  assert.equal(route(walkGrid(s),p[0],stops(s)[1]).length,0)
  s.tiles=s.tiles.map(row=>row.map(t=>t==='down'?'sand':t))
  assert.equal(route(walkGrid(s),p[0],p[3]).length,0)
})
test('scenery can be hidden without affecting routes or losing moved positions',()=>{
  const s=village(),a=s.items.find(a=>a.kind==='cottage')
  a.x++
  const before=JSON.stringify(s)
  assert.equal(walkGrid(s)[a.z][a.x],null)
  toggleCottages(s)
  assert.equal(s.hiddenCottages.length,3)
  assert.equal(walkGrid(s)[a.z][a.x],1)
  const p=stops(s)
  for(const target of p)assert.ok(route(walkGrid(s),p[0],target).length)
  toggleCottages(s)
  assert.equal(JSON.stringify(s),before)
  toggleCottages(s)
  s.items.push({...a,kind:'tree'})
  assert.equal(toggleCottages(s),a.name)
})

test('both hall doors open onto the same level courtyard',()=>{
  const s=village(),g=walkGrid(s)
  const [east,,,,,,west]=stops(s)
  assert.deepEqual([west,east],[[6,10],[15,10]])
  const path=route(g,west,east)
  assert.equal(path.length,10)
  for(const [x,z] of path)assert.equal(s.tiles[z][x],'court')
})

test('brook continues under the bridge and trees are rooted on dry land',()=>{
  const s=village()
  const wet=(x,z)=>['brook','bridge'].includes(s.tiles[z][x])
  for(let x=0;x<W;x++){
    const channel=s.tiles.map((_,z)=>z).filter(z=>wet(x,z))
    assert.equal(channel.length,2)
    if(x>0)assert.ok(channel.some(z=>wet(x-1,z)))
  }
  for(const a of s.items.filter(a=>a.kind==='tree'||a.kind==='oak')){
    for(const [x,z] of cells(a))assert.ok(['grass','high'].includes(s.tiles[z][x]))
  }
})

test('D hall fits the lot and preserves entrances in saved layouts',async()=>{
  const {makeHall}=await import('./hall.mjs')
  const {updateHall}=await import('./layout.mjs')
  const {min,max}=makeHall().geometry.boundingBox
  for(const d of [5,6]){
    const saved=village(),a=saved.items.find(o=>o.kind==='hall')
    Object.assign(a,{d,z:10-d,h:4.65,x:5})
    const before=stops(saved)
    updateHall(saved)
    assert.deepEqual(stops(saved),before)
    assert.ok(min.x>=0&&min.y>=0&&min.z>=0)
    assert.ok(max.x<=a.w&&max.y<=a.h&&max.z<=d)
    for(const pt of [before[0],before.at(-1)])assert.ok(route(walkGrid(saved),pt,before[1]).length)
  }
})

test('hall uses one mesh with complete paint data and windows on all four elevations',async()=>{
  const {makeHall}=await import('./hall.mjs')
  const {geometry:g,material}=makeHall(),{position,paint}=g.attributes
  assert.equal(Array.isArray(material),false)
  assert.ok(g.index.count/3 < 65820)
  for(const attr of Object.values(g.attributes)){
    assert.equal(attr.count,position.count)
    assert.ok(attr.array.every(Number.isFinite))
  }
  const seen=new Set()
  for(let i=0;i<paint.count;i++){
    if(paint.getX(i)!==1)continue
    const x=position.getX(i),z=position.getZ(i)
    if(z<.36)seen.add('back')
    if(z>3.76)seen.add('front')
    if(x<.31)seen.add('left')
    if(x>12.73&&z<2.6)seen.add('right')
  }
  assert.equal(seen.size,4)
})

test('each village model fits its flat lot and has a reachable approach',async()=>{
  const {buildings,makeBuilding}=await import('./buildings.mjs')
  const s=village(),grid=walkGrid(s)
  const list=s.items.filter(a=>['house','beacon','stall','cottage','shed'].includes(a.kind))
  assert.equal(buildings.length,list.length)
  for(const a of list){
    const model=makeBuilding(a.name)
    assert.ok(model?.isMesh,a.name)
    assert.equal(model.material.transparent,false)
    const {boundingBox:{min,max},attributes}=model.geometry
    const eps=1e-6
    assert.ok(min.x>=-eps&&min.z>=-eps&&Math.abs(min.y)<eps,a.name)
    assert.ok(max.x<=a.w+eps&&max.z<=a.d+eps&&max.y<=a.h+eps,a.name)
    for(const attr of Object.values(attributes)){
      assert.equal(attr.count,attributes.position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    if(a.kind!=='stall')assert.ok(attributes.paint.array.includes(1),a.name)
    const front=[a.x+Math.floor(a.w/2),a.z+a.d]
    assert.ok(route(grid,stops(s)[0],front).length,a.name)
    assert.equal(new Set(cells(a).map(([x,z])=>s.tiles[z][x])).size,1,a.name)
  }
})
test('older saves only add the shed on free sand and keep moved buildings',async()=>{
  const {updateBuildings}=await import('./layout.mjs')
  const fresh=village()
  for(const state of ['free','occupied','painted']){
    const saved=village()
    saved.items=saved.items.filter(a=>a.kind!=='shed')
    const shop=saved.items.find(a=>a.name==='카페')
    shop.x=18
    shop.h=2.65
    if(state==='occupied')saved.items.push({kind:'tree',name:'나무',x:9,z:21,w:1,d:1})
    if(state==='painted')saved.tiles[21][9]='path'
    toggleCottages(saved)
    updateBuildings(saved,fresh)
    updateBuildings(saved,fresh)
    assert.equal(saved.items.filter(a=>a.kind==='shed').length,state==='free'?1:0)
    assert.equal(shop.x,18)
    assert.equal(shop.h,fresh.items.find(a=>a.name===shop.name).h)
    assert.equal(saved.hiddenCottages.length,3)
  }
})

test('every village item has a 3D asset, with the two docks at walking height',async()=>{
  const {scenery,makeProp,propId}=await import('./scenery.mjs')
  const {buildings}=await import('./buildings.mjs')
  const models=new Map(scenery.map(([id])=>[id,makeProp(id)]))
  const s=village()
  for(const a of s.items){
    if(a.kind==='hall'||buildings.some(b=>b[1]===a.name))continue
    assert.ok(models.has(propId(a)),a.name)
  }
  for(const [name,mesh] of models){
    for(const attr of Object.values(mesh.geometry.attributes)){
      assert.ok(attr.array.every(Number.isFinite),name)
    }
  }
  for(const p of s.items.filter(a=>a.kind==='pier')){
    const attr=models.get(propId(p)).geometry.attributes.position
    let count=0
    for(let i=0;i<attr.count;i++)if(Math.abs(attr.getY(i)-p.h)<1e-5)count++
    assert.ok(count>=p.d*4,p.name)
  }
  const boat=models.get('ferry').geometry.boundingBox
  assert.ok(boat.min.y<0&&boat.max.y>1)
})
test('coast, bridge and banks follow the terrain grid and painted cells',async()=>{
  const {makeCoast,makeBanks,dressing}=await import('./coast.mjs')
  const {propLibrary}=await import('./scenery.mjs')
  const s=village(),g=makeCoast(s).geometry
  assert.equal(g.boundingBox.max.x,W)
  assert.equal(g.boundingBox.max.z,D)
  for(const geo of [g,makeBanks(s).geometry])
    for(const attr of Object.values(geo.attributes))assert.ok(attr.array.every(Number.isFinite))
  const middle=(x,z)=>(z*6+3)*(W*6+1)+x*6+3
  const height=(geo,x,z)=>geo.attributes.position.getY(middle(x,z))
  // Curved coastlines and verge details must leave the playable tile centers intact.
  const mask=g.attributes.coast
  s.tiles.forEach((row,z)=>row.forEach((tile,x)=>{
    const i=middle(x,z)
    if(tile==='deep'||tile==='surf')assert.ok(mask.getX(i)>.41,`sea ${x},${z}`)
    if(tile==='sand')assert.ok(mask.getX(i)<=.41&&mask.getZ(i)>.48,`beach ${x},${z}`)
    if(['lane','path','step','down','court'].includes(tile))
      assert.ok(mask.getW(i)>.615,`path ${x},${z}`)
  }))
  assert.ok(Math.abs(height(g,25,1)-1.48)<.01)
  assert.ok(Math.abs(height(g,25,33))<.01)
  assert.ok(Math.abs(height(g,20,15)-1)<.01)
  const layout=dressing(s,propLibrary())
  assert.ok(layout.children.some(a=>a.name==='돌다리'))
  s.tiles[33][25]='sand'
  assert.ok(Math.abs(height(makeCoast(s).geometry,25,33)-.35)<.01)
})
test('scenery migration leaves previously occupied and repainted lots intact',async()=>{
  const {updateScenery}=await import('./layout.mjs')
  const s=village(),fresh=village()
  s.revision=2
  s.items=s.items.filter(a=>!['fence','lantern','blossom'].includes(a.kind))
  s.items.push({kind:'rock',x:18,z:20,w:1,d:1})
  s.tiles[11][4]='path'
  updateScenery(s,fresh)
  const count=s.items.length
  updateScenery(s,fresh)
  assert.equal(s.items.length,count)
  assert.ok(!s.items.some(a=>a.kind==='blossom'||(a.x===4&&a.z===11)))
  assert.ok(s.items.some(a=>a.kind==='fence'))
  assert.ok(!s.items.some(a=>s.items.some(b=>overlap(a,b))))
})

test('walk framing damps consistently and keeps the viewport inside the backdrop',async()=>{
  const {follow,frameView,limitFocus}=await import('./shore-camera.mjs')
  const trail=hz=>{
    let focus=0
    for(let i=1;i<=hz*2;i++)focus=follow(focus,300*i/hz,1/hz)
    return 600-focus
  }
  assert.ok(Math.abs(trail(30)-trail(144))<4.5)
  for(const ratio of [.83,1.12,16/9])for(const zoom of [.74,1,1.72]){
    const pitch=.758
    const {w,h}=frameView(1000*ratio,1000,Math.min(21,15.3*ratio),pitch,zoom)
    for(const [x,z] of [[0,21],[25,0],[47,19],[25,31]]){
      const p=limitFocus(x,z,w,h,pitch)
      assert.ok(p.x-w/2>=-8.001&&p.x+w/2<=56.001)
      assert.ok(p.z-h/2/Math.sin(pitch)>=-8.001&&p.z+h/2/Math.sin(pitch)<=44.001)
    }
  }
})
test('boat rocks about a fixed berth, with the water and trees on the same clock',async()=>{
  const {buildShore}=await import('./shore-world.mjs')
  const time={value:0},s=buildShore(village(),time)
  const hull=s.models.find(m=>m.userData.item.kind==='boat')
  const base=hull.parent.position.clone()
  s.animate(.812)
  assert.equal(time.value,.812)
  assert.ok(Math.abs(hull.parent.rotation.z)>.005)
  assert.equal(hull.parent.position.x,base.x)
  assert.ok(hull.parent.position.distanceTo(base)<.062)
  assert.ok(s.coast.receiveShadow)
  assert.ok(s.scene.children.some(o=>o.isDirectionalLight&&o.castShadow))
  assert.ok(s.scene.children.some(o=>o.isHemisphereLight))
  assert.ok(s.models.every(m=>m.material.transparent===false))
  assert.ok(s.models.filter(m=>m.castShadow).length>30)
})

import {center,motion,moveKey,navigation,speed,walkingHeight} from './free-walk.mjs'
test('the angler remains opaque and grounded in front of shops, behind them and under overhangs',async()=>{
  const {Box3,Vector3,Raycaster}=await import('three')
  const {buildShore}=await import('./shore-world.mjs')
  const s=village(),grid=walkGrid(s),nav=navigation(grid)
  const {scene,player,models}=buildShore(s,{value:0})
  const pitch=.724,dir=new Vector3(0,Math.sin(pitch),Math.cos(pitch)),ray=new Raycaster()
  ray.layers.enable(1)
  function checkDepth(angle){
    player.pose(angle,.5,.82/6)
    scene.updateMatrixWorld(true)
    scene.userData.updateCover(pitch)
    const body=new Box3().setFromObject(player.model,true)
    assert.ok(Math.abs(body.min.y-player.position.y)<1e-6)
    assert.ok(player.model.getWorldPosition(new Vector3()).equals(player.position))
    player.model.traverse(m=>{
      if(!m.isMesh)return
      assert.ok(m.material.depthTest&&m.material.depthWrite&&!m.material.transparent)
      assert.equal(m.material.opacity,1)
      assert.ok(m.castShadow&&m.receiveShadow)
    })
  }
  for(const [x,z] of [[30.5,17],[21.5,17],[15.5,10],[1.5,25],[45.5,25],[20.5,9]]){
    const mesh=models.find(m=>{
      const a=m.userData.item
      return a.z+a.d===z&&a.x<=x&&x<a.x+a.w
    })
    const pos=nav.slide([x,z+.5],0,-.5)
    player.position.set(x,walkingHeight(s,grid,pos),pos[1])
    for(const angle of [0,Math.PI/4,Math.PI]){
      checkDepth(angle)
      // At chest height the body is in front, even beneath a wide canopy.
      ray.set(player.position.clone().addScaledVector(dir,90),dir.clone().negate())
      ray.ray.origin.y+=.93
      const body=ray.intersectObject(player.model)[0],prop=ray.intersectObject(mesh)[0]
      assert.ok(body&&(!prop||body.distance<prop.distance),mesh.name)
    }
  }
  for(const [x,z,kind] of [[21.5,14,'house'],[45.5,24,'rock'],[23.5,17,'lantern']]){
    const pos=nav.slide([x,z-.5],0,.5)
    player.position.set(x,walkingHeight(s,grid,pos),pos[1])
    checkDepth(0)
    // The low rock only crosses the legs at this pitch. Keep it opaque.
    const occluder=models.find(m=>{const a=m.userData.item
      return a.kind===kind&&a.z===z&&a.x<=x&&x<a.x+a.w})
    assert.ok(occluder,kind)
    assert.equal(occluder.layers.mask,kind==='rock'?1:2,kind)
  }
})
test('only the buildings and trees in the sightline fade, including overlapping and instanced trees',async()=>{
  const {buildShore}=await import('./shore-world.mjs')
  const s=village(),g=walkGrid(s),{scene,player}=buildShore(s,{value:0})
  const pines=scene.getObjectByName('pine')
  const before=pines.instanceMatrix.array.slice()
  function check(x,z,count){
    player.position.set(x,walkingHeight(s,g,[x,z]),z)
    player.pose(0,0,0)
    assert.equal(scene.userData.updateCover(.724),count>0)
    const blockers=scene.children.filter(m=>m.isMesh&&m.layers.isEnabled(1))
    assert.equal(blockers.length,count)
    player.model.traverse(m=>{
      if(m.isMesh)assert.ok(!m.material.transparent&&!m.layers.isEnabled(1))
    })
    return blockers.map(m=>m.userData.item?.kind)
  }
  assert.deepEqual(check(21,13.79,1),['house'])
  assert.deepEqual(check(15.5,4.5,1),['hall'])
  assert.deepEqual(check(20.5,7.5,1),['tree'])
  assert.deepEqual(check(37.5,3.6,2).sort(),['oak','tree'])
  // In front of the trunk, the canopy still extends over the wool hat.
  assert.deepEqual(check(20.5,9.21,1),['tree'])
  for(const pos of [[21,17.21],[15.5,10.21],[20.5,10.21],[37.5,7.21],[45.5,25.21]])check(...pos,0)
  check(.5,17.5,1)
  assert.notDeepEqual(pines.instanceMatrix.array,before)
  player.visible=false
  check(.5,17.5,0)
  assert.deepEqual(pines.instanceMatrix.array,before)
  player.visible=true
  check(.5,17.5,1)
  check(24.5,19.5,0)
  assert.deepEqual(pines.instanceMatrix.array,before)
})
test('physical, uppercase, Hangul, and arrow keys work and a short press stops mid-tile',()=>{
  for(const [i,key] of [...'WASD'].entries()){
    const code='Key'+key
    for(const value of [key,key.toLowerCase(),'ㅈㅁㄴㅇ'[i]])assert.equal(moveKey({key:value}),code)
    assert.equal(moveKey({code,key:'Process'}),code)
  }
  assert.equal(moveKey({key:'ArrowLeft'}),'ArrowLeft')
  const m=motion(navigation(walkGrid(village())),[24.5,19.5])
  m.press('KeyW',100)
  m.release('KeyW',130)
  m.tick(160)
  assert.ok(Math.abs(m.pos[1]-(19.5-speed*.03))<1e-10)
  assert.equal(m.active,false)
})
test('diagonal motion is normalized and releasing one key keeps the other axis',()=>{
  const nav=navigation(walkGrid(village()))
  for(const hz of [30,60,144]){
    const m=motion(nav,[24.5,19.5])
    m.press('KeyW',0);m.press('KeyD',0)
    for(let i=1;i<=hz/3;i++)m.tick(1000*i/hz)
    const [x,z]=m.pos
    assert.ok(Math.abs(Math.hypot(x-24.5,z-19.5)-speed/3)<1e-8)
    assert.ok(Math.abs(x-24.5+z-19.5)<1e-8)
    m.release('KeyD',1000/3);m.tick(400)
    assert.equal(m.pos[0],x)
    assert.ok(m.pos[1]<z)
  }
})
test('walls allow sliding, prevent tunneling, and block diagonal corner shortcuts',()=>{
  const nav=navigation([[1,null,1],[1,1,1],[1,1,1]])
  const m=motion(nav,[.5,.5])
  m.press('KeyD',0);m.press('KeyS',0)
  m.tick(120)
  assert.ok(m.pos[0]<.8&&m.pos[1]>.86)
  assert.ok(!nav.clear([.5,.5],[2.5,2.5]))
  assert.ok(nav.path([.5,.5],[2.5,2.5]).length>1)
  assert.ok(!navigation([[1,1.75]]).clear([.5,.5],[1.5,.5]))
  assert.ok(nav.slide([.5,.5],3,0)[0]<1)
})
test('free click destinations, interruption, stairs, pier and all village landmarks',()=>{
  const world=village(),g=walkGrid(world),nav=navigation(g),start=[24.5,19.5]
  assert.deepEqual(nav.path(start,[26.1,18.32]),[[26.1,18.32]])
  const m=motion(nav,start)
  m.go([26.1,18.32],0);m.press('KeyW',30);m.tick(60)
  assert.ok(m.pos[0]<24.66&&m.pos[1]<19.32)
  m.stop();assert.equal(m.active,false)
  assert.ok(walkingHeight(world,g,[24.5,21.2])>walkingHeight(world,g,[24.5,21.8]))
  assert.ok(!nav.path(start,[22,30]).length)
  for(const tile of stops(world)){
    const target=center(tile),m=motion(nav,start)
    assert.ok(m.go(target,0)>0)
    for(let now=30;now<30000&&m.active;now+=30){
      m.tick(now)
      assert.ok(Number.isFinite(walkingHeight(world,g,m.pos)))
    }
    assert.deepEqual(m.pos,target)
  }
})

import {groundVector,joystickVector} from './free-walk.mjs'
import {makeAngler} from './shore-walker.mjs'

test('the sculpted A face keeps two small dark eyes two eye-widths apart, with no whites',async()=>{
  const {Color,Vector3,Raycaster}=await import('three')
  const {pivot,dispose}=makeAngler()
  const face=pivot.getObjectByName('얼굴 A'),ray=new Raycaster()
  pivot.updateMatrixWorld()
  const row=y=>Array.from({length:8},(_,i)=>{
    ray.set(face.localToWorld(new Vector3(i-3.5,y,20)),new Vector3(0,0,-1))
    const [hit]=ray.intersectObject(pivot)
    assert.equal(hit.object.name,face.name)
    const c=new Color().fromBufferAttribute(hit.object.geometry.attributes.color,hit.face.a)
    if(Math.max(c.r,c.g,c.b)<.05)return 'x'
    assert.ok(c.r>c.g+.1&&c.g>c.b,'warm skin around the eyes')
    return '.'
  }).join('')
  assert.equal(row(4.43),'..x..x..')
  for(const y of [3.53,5.24])assert.equal(row(y),'........')
  dispose()
})

test('all four diagonal key pairs rotate the whole model along the actual path',()=>{
  const nav=navigation(walkGrid(village())),angler=makeAngler()
  for(const x of [-1,1])for(const z of [-1,1]){
    const m=motion(nav,[24.5,19.5])
    m.press(x>0?'KeyD':'KeyA',0)
    m.press(z>0?'KeyS':'KeyW',0)
    m.tick(50)
    angler.pose(m.angle,.5)
    assert.ok(Math.abs(angler.pivot.rotation.y-Math.atan2(x,z))<1e-10)
  }
})
test('arbitrary stick directions project onto the drag and preserve pressure and heading on release',()=>{
  const nav=navigation(walkGrid(village())),angler=makeAngler()
  assert.deepEqual(joystickVector(3,1,36),{x:0,y:0})
  for(const r of [18,36,77])for(let i=0;i<73;i++){
    const a=2*Math.PI*i/73,dx=Math.sin(a),dy=Math.cos(a),pitch=.724
    const m=motion(nav,[24.5,19.5])
    const [vx,vz]=groundVector(joystickVector(r*dx,r*dy,36),pitch)
    m.steer(vx,vz,0)
    m.tick(50)
    const [x,z]=m.pos
    assert.ok(Math.abs(Math.hypot(x-24.5,z-19.5)-speed*.05*Math.min(1,r/36))<1e-10)
    assert.ok(Math.abs((x-24.5)*dy-(z-19.5)*Math.sin(pitch)*dx)<1e-10)
    angler.pose(m.angle,.32)
    assert.ok(Math.abs(Math.sin(angler.pivot.rotation.y)-vx/Math.hypot(vx,vz))<1e-10)
    assert.ok(Math.abs(Math.cos(angler.pivot.rotation.y)-vz/Math.hypot(vx,vz))<1e-10)
    const angle=m.angle
    m.steer(0,0,50);m.tick(500)
    assert.equal(m.active,false)
    assert.equal(m.angle,angle)
    assert.deepEqual(m.pos,[x,z])
  }
})
test('slide along walls, stick interruption, focus loss and click heading',()=>{
  const m=motion(navigation([[1,null],[1,null],[1,null]]),[.79,.5])
  m.steer(.7,.7,0);m.tick(70)
  assert.ok(Math.abs(m.angle)<1e-10)
  m.stop();m.tick(900)
  assert.equal(m.active,false)
  const p=motion(navigation(walkGrid(village())),[24.5,19.5])
  p.go([26,19.1],0);p.tick(50)
  assert.ok(Math.abs(p.angle-Math.atan2(1.5,-.4))<1e-10)
  p.steer(-.4,-.2,50);p.tick(100)
  assert.ok(Math.abs(p.angle-Math.atan2(-.4,-.2))<1e-10)
  p.steer(0,0,100)
  assert.equal(p.active,false)
})

test('the bamboo rod stays in the fist and the boots alternate ground contact throughout a stride',async()=>{
  const {Vector3,Box3}=await import('three')
  const {pivot,pose,dispose}=makeAngler()
  const hand=pivot.getObjectByName('낚싯대 든 손'),rod=pivot.getObjectByName('대나무 낚싯대')
  const boots=pivot.getObjectsByProperty('name','갈색 장화')
  assert.equal(boots.length,2)
  const lifted=new Set()
  for(let i=0;i<=72;i++){
    const stride=i*1.64/72
    pose(i*Math.PI/36,Math.sin(Math.PI*stride/.82),stride)
    pivot.updateMatrixWorld()
    const grip=hand.getWorldPosition(new Vector3())
    assert.ok(grip.distanceTo(rod.getWorldPosition(new Vector3()))<1e-6)
    const heights=boots.map(boot=>new Box3().setFromObject(boot,true).min.y)
    assert.ok(Math.abs(Math.min(...heights))<1e-6,'one sole planted, neither below the floor')
    heights.forEach((h,j)=>{if(h>.05)lifted.add(j)})
  }
  assert.equal(lifted.size,2)
  dispose()
})
