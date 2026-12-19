import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {area,ids} from './areas.mjs'
import {walkGrid} from './layout.mjs'
import {regionShape} from './region-shape.mjs'
import {footprint,groundAxes,orbitRig,placeEye,arrivalYaw,mapBounds,overheadFrame,panExtent,placeOrbit,frameView} from './shore-camera.mjs'
import {cameraGestures} from './shore-gestures.mjs'
import {center,motion,navigation,speed} from './free-walk.mjs'
import {regionFrame,regionLimit} from './region-views.mjs'
import {shoreWalker,eyeHeight} from './shore-walker.mjs'
import {shoreCover} from './shore-cover.mjs'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b)
const rad=Math.PI/180
test('full turns, tilt stops, bookmarks and frame-rate independent button easing',()=>{
  const rig=orbitRig()
  rig.drag(-750,-1000,1000,520,.72)
  assert.equal(rig.heading,270)
  close(rig.pitch(.72),22*rad)
  rig.turn(1,false)
  const params=new URLSearchParams()
  rig.save(params)
  rig.reset(params)
  assert.equal(rig.heading,315)
  close(rig.pitch(.72),22*rad)
  rig.turn(1,true)
  assert.equal(rig.heading,0)
  rig.drag(2000,1000,1000,520,.72)
  close(rig.pitch(.72),90*rad)
  rig.reset()
  close(rig.pitch(.72),.72)
  const angles=[30,60,144].map(hz=>{
    const r=orbitRig()
    r.turn(-1,false)
    for(let i=0;i<hz/6;i++)r.advance(1/hz)
    return r.yaw
  })
  close(angles[0],angles[1]);close(angles[1],angles[2])
})

test('top view restores the previous elevation, preserves yaw and leaves first person alone',()=>{
  const rig=orbitRig()
  rig.reset(new URLSearchParams('yaw=281&tilt=34'))
  rig.toggleTop()
  close(rig.pitch(.72),Math.PI/2)
  const params=new URLSearchParams()
  rig.save(params)
  assert.equal(params.toString(),'yaw=281&tilt=90')
  rig.turn(-1,true)
  rig.toggleTop()
  close(rig.pitch(.72),34*rad)
  assert.equal(rig.heading,236)
  rig.reset(params)
  close(rig.pitch(.72),Math.PI/2)
  rig.setFirstPerson(true)
  rig.toggleTop()
  close(rig.pitch(.72),12*rad)
  rig.setFirstPerson(false)
  close(rig.pitch(.72),Math.PI/2)
  rig.toggleTop()
  close(rig.pitch(.72),.72)
})

test('the vertical map fits the entire boundary and keeps camera, pan and ray axes aligned',()=>{
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,180),ray=new T.Raycaster()
  for(const id of ['village','swamp','river','summit','lake','island','hall','mine1']){
    const world=area(id,true),shape=regionShape(id),bounds=mapBounds(world,shape)
    const W=world.tiles[0].length,D=world.tiles.length
    const pivot=new T.Vector3(W/2,1,D/2)
    for(const ratio of [1.15,16/9])for(let i=0;i<360;i+=15){
      const yaw=i*rad,pitch=Math.PI/2
      const base=world.id?regionFrame(world,0,ratio,W,.655,1,yaw):frameView(1600,1600/ratio,W,.572,1)
      assert.equal(overheadFrame(base,bounds,68*rad,yaw,1),base)
      const {w,h}=overheadFrame(base,bounds,pitch,yaw,1)
      close(overheadFrame(base,bounds,pitch-1e-6,yaw,1).w,w)
      Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2})
      camera.updateProjectionMatrix()
      placeOrbit(camera,pivot,90,yaw,pitch)
      const dir=camera.getWorldDirection(new T.Vector3())
      close(dir.x,0);close(dir.y,-1);close(dir.z,0)
      for(const x of [0,W])for(const z of [0,D]){
        const [u,v]=shape?shape.point(x,z):[x,z]
        const p=new T.Vector3(u,0,v).project(camera)
        assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1,id+' clipped')
        const [dx,dz]=groundAxes(p.x*w/2,-p.y*h/2,yaw)
        close(dx,u-pivot.x);close(dz,v-pivot.z)
        ray.setFromCamera(p,camera)
        close(ray.ray.origin.x,u);close(ray.ray.origin.z,v)
      }
    }
  }
})

test('zooming in from above still allows panning to every corner at any heading',()=>{
  const world=area('river',true),pitch=Math.PI/2,frame={w:32,h:18}
  const normal=panExtent(frame,.718,68*rad,0)
  close(normal[0],32);close(normal[1],18/Math.sin(.718))
  for(let i=0;i<360;i+=5){
    const yaw=i*rad,[width,depth]=panExtent(frame,.718,pitch,yaw)
    for(const u of [0,48])for(const v of [0,34]){
      const {x,z}=regionLimit(world,u,v,width,depth,pitch)
      const [right,down]=groundAxes(u-x,v-z,-yaw)
      assert.ok(Math.abs(right)<frame.w/2&&Math.abs(down)<frame.h/2)
    }
  }
})

test('drag, pinch, right pan and cancellation are distinct from walking taps',()=>{
  const canvas={setPointerCapture(){},hasPointerCapture(){return false}},events=[]
  const handlers=Object.fromEntries(['rotate','pan','scale','tap','finish'].map(name=>[name,(...args)=>events.push([name,...args])]))
  const cancel=cameraGestures(canvas,handlers)
  const send=(type,id,x,y,button=0)=>canvas['on'+type]({type,pointerId:id,clientX:x,clientY:y,button,pointerType:'touch',preventDefault(){}})
  send('pointerdown',1,10,5);send('pointermove',1,13,5)
  assert.equal(events.length,0)
  send('pointerup',1,13,5)
  assert.equal(events.shift()[0],'tap')
  send('pointerdown',1,10,5);send('pointermove',1,20,15);send('pointerup',1,20,15)
  send('pointerdown',1,10,5,2);send('pointermove',1,30,5,2);send('pointerup',1,30,5,2)
  assert.deepEqual(events.splice(0),[['rotate',10,10],['finish'],['pan',20,0],['finish']])
  send('pointerdown',1,0,10);send('pointerdown',2,40,10);send('pointermove',2,60,10)
  send('pointerup',2,60,10);send('pointerup',1,0,10)
  assert.deepEqual(events.splice(0),[['scale',1.5],['pan',10,0,true],['finish']])
  send('pointerdown',1,10,10);send('pointercancel',1,10,10)
  send('pointerdown',1,10,10);cancel();send('pointerup',1,10,10)
  assert.equal(events.length,0)
})

test('held WASD and proportional stick track the screen mid-orbit, paths stay in world space',()=>{
  const nav=navigation(Array.from({length:24},()=>Array(24).fill(1)))
  const keys=motion(nav,[12,12]),stick=motion(nav,[12,12])
  keys.press('KeyW',0);keys.press('KeyD',0)
  stick.steer(-.3,.4,0)
  for(let i=1;i<=72;i++){
    const yaw=i*5*rad,pitch=(22+i%47)*rad
    for(const [m,x,y,strength] of [[keys,1,-1,1],[stick,-.3,.4,.5]]){
      const start=m.pos
      m.setView(yaw,pitch);m.tick(i*20)
      const dx=m.pos[0]-start[0],dz=m.pos[1]-start[1]
      const right=dx*Math.cos(yaw)-dz*Math.sin(yaw)
      const down=(dx*Math.sin(yaw)+dz*Math.cos(yaw))*Math.sin(pitch)
      close(right*y,down*x)
      assert.ok(right*x+down*y>0)
      close(Math.hypot(dx,dz),speed*.02*strength)
      close(Math.cos(m.angle-Math.atan2(dx,dz)),1)
      const ground=groundAxes(right,down/Math.sin(pitch),yaw)
      close(dx,ground[0]);close(dz,ground[1])
    }
  }
  const goal=[11.4,13.1]
  keys.go(goal,1500)
  for(let i=1;i<=50;i++){keys.setView(i*.18,.7);keys.tick(1500+i*100)}
  assert.deepEqual(keys.pos,goal)
})

test('the rotating footprint encloses all corners, and the hall still fits sideways',()=>{
  const world={id:'hall',tiles:Array.from({length:17},()=>Array(41))}
  for(let i=0;i<360;i+=5){
    const yaw=i*rad,pitch=.823
    for(const ratio of [1.15,16/9]){
      const {w,h}=regionFrame(world,0,ratio,43,pitch,1,yaw)
      const [sx,sz]=footprint(w,h,pitch,yaw)
      for(const sign of [-1,1]){
        const [x,z]=groundAxes(w,h*sign/Math.sin(pitch),yaw)
        assert.ok(Math.abs(x)<=sx+1e-7&&Math.abs(z)<=sz+1e-7)
        const [u,v]=groundAxes(41,17*sign,-yaw)
        assert.ok(Math.abs(u)<w&&Math.abs(v)*Math.sin(pitch)<h)
      }
    }
  }
})

test('orbiting a stationary walker changes the occluder, never the standing model or its world heading',()=>{
  const scene=new T.Scene(),player=shoreWalker()
  const box=new T.Mesh(new T.BoxGeometry(1,5,1),new T.MeshBasicMaterial())
  box.position.set(0,2.5,1)
  box.userData.item={kind:'tree'}
  scene.add(box,player)
  const cover=shoreCover(scene,[box],player)
  const crown=player.model.getObjectByName('산호색 방울')
  player.pose(.4,0,0)
  const top=crown.getWorldPosition(new T.Vector3())
  assert.ok(top.y>1.6&&Math.hypot(top.x,top.z)<.25)
  assert.ok(crown.material.isMeshStandardMaterial&&!crown.material.transparent)
  const camera=new T.PerspectiveCamera(29,1,.1,180)
  for(const pitch of [22*rad,.724,68*rad])for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5,2*Math.PI]){
    const c=Math.cos(pitch),s=Math.sin(pitch)
    camera.position.set(Math.sin(yaw)*c,s,Math.cos(yaw)*c).multiplyScalar(8)
    camera.position.y+=1
    camera.lookAt(0,1,0)
    camera.updateMatrixWorld()
    scene.updateMatrixWorld(true)
    const hidden=Math.cos(yaw)>.99
    assert.equal(cover(pitch,yaw),hidden)
    assert.equal(cover(pitch,yaw,camera.position),hidden)
    assert.equal(box.layers.mask,hidden?2:1)
    close(player.model.rotation.y,.4)
    close(crown.getWorldPosition(new T.Vector3()).distanceTo(top),0)
    const axis=new T.Vector3(0,1,0).transformDirection(player.model.matrixWorld)
    const up=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1)
    close(axis.dot(up),c)
    const hat=top.clone().project(camera),feet=player.position.clone().project(camera)
    assert.ok(hat.y>feet.y&&hat.y<1&&feet.y>-1)
    const ray=new T.Raycaster()
    ray.setFromCamera(hat,camera)
    assert.equal(ray.intersectObject(player.model)[0].object.name,crown.name)
  }
  player.visible=false;cover(.724,0)
  assert.equal(box.layers.mask,1)
  player.dispose();box.geometry.dispose();box.material.dispose()
})

test('eye height, horizon and pitch limits are independent of the orbit’s tilt',()=>{
  const rig=orbitRig(),feet=new T.Vector3(3,.68,7)
  const camera=new T.PerspectiveCamera(65,1,.028,155)
  rig.reset(new URLSearchParams('yaw=92&tilt=23'))
  rig.setFirstPerson(true)
  close(rig.yaw,92*rad)
  close(rig.pitch(.61),12*rad)
  rig.drag(0,-2048,360,500,.61)
  close(rig.pitch(.61),-80*rad)
  rig.turn(1,true)
  assert.equal(rig.heading,47)
  const params=new URLSearchParams()
  rig.save(params)
  rig.reset(params)
  assert.ok(rig.firstPerson)
  close(rig.pitch(.61),-80*rad)
  rig.drag(0,4096,360,500,.61)
  close(rig.pitch(.61),84*rad)
  for(const ratio of [.66,1,16/9])for(const zoom of [.84,1,2.2])for(const pitch of [-80*rad,0,84*rad]){
    placeEye(camera,feet,eyeHeight,rig.yaw,pitch,ratio,zoom,1)
    close(camera.position.x,feet.x);close(camera.position.z,feet.z)
    close(camera.position.y,feet.y+eyeHeight)
    const dir=camera.getWorldDirection(new T.Vector3())
    close(dir.y,-Math.sin(pitch))
    close(Math.atan2(-dir.x,-dir.z),rig.yaw)
    assert.ok(camera.fov>=30&&camera.fov<100)
    const corner=new T.Vector3(1,1,-1).unproject(camera)
    assert.ok(corner.distanceTo(camera.position)<.1)
  }
  rig.setFirstPerson(false)
  close(rig.pitch(.61),23*rad)
  const third=new URLSearchParams()
  rig.save(third)
  assert.equal(third.toString(),'yaw=47&tilt=23')
})

test('first person movement is horizontal at every look angle, including zero',()=>{
  const grid=Array.from({length:15},()=>Array(15).fill(1)),nav=navigation(grid)
  for(const pitch of [-80,-1,0,12,84])for(const yaw of [0,34,90,152,180,275]){
    const keys=motion(nav,[7.5,7.5]),stick=motion(nav,[7.5,7.5])
    for(const control of [keys,stick])control.setView(yaw*rad,pitch*rad,true)
    keys.press('KeyW',10);keys.press('KeyD',10)
    stick.steer(.3,-.4,10)
    for(const [m,r,f] of [[keys,Math.SQRT1_2,Math.SQRT1_2],[stick,.3,.4]]){
      m.tick(110)
      const [dx,dz]=groundAxes(r,-f,yaw*rad)
      close(m.pos[0],7.5+speed*.1*dx)
      close(m.pos[1],7.5+speed*.1*dz)
    }
  }
  const wall=motion(nav,[.5,.5])
  wall.setView(0,-80*rad,true);wall.press('KeyW',1)
  for(let i=1;i<=20;i++)wall.tick(100*i)
  close(wall.pos[1],.21)
})

test('first person entrances face into a clear path on the projected map',()=>{
  for(const id of ids){
    const world=area(id,true),grid=walkGrid(world),shape=regionShape(id)
    const pos=center(world.start||[24,19]),yaw=arrivalYaw(grid,pos,shape)
    const [x,z]=shape?shape.point(...pos):pos
    const ahead=[x-.6*Math.sin(yaw),z-.6*Math.cos(yaw)]
    const goal=shape?shape.inverse(...ahead):ahead
    assert.ok(navigation(grid).clear(pos,goal),id)
    if(id.startsWith('mine')){
      const door=world.items.find(a=>a.kind==='gate'&&!a.quiet&&a.name==='사다리')
      const [u,v]=shape.point(...center([door.x,door.z]))
      const front=Math.atan2(x-u,z-v)
      assert.ok(Math.cos(yaw-front)<.5,id)
    }
  }
})
