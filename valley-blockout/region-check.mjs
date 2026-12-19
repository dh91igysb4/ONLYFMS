// Run with Node 22.18+ from the project root or this directory.
import assert from 'node:assert/strict'
import {Box3} from 'three'
import {area,ids} from './areas.mjs'
import {exits} from './travel.mjs'
import {regionViews,nearView} from './region-views.mjs'
import {walkGrid,route} from './layout.mjs'
import {center,motion,navigation,speed,walkingHeight} from './free-walk.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'
import {buildShore} from './shore-world.mjs'
import {regionShape} from './region-shape.mjs'

let shots=0,walks=0
for(const id of ids){
  const w=area(id,true),links=exits(id,w),grid=walkGrid(w)
  const time={value:0},shape=regionShape(id)
  const {scene,player,coast,animate}=(w.id?buildRegion:buildShore)(w,time,links)
  animate(1)
  if(w.id)for(const v of regionViews(w,links).slice(1)){
    const p=nearView(w,grid,v)
    assert(route(grid,w.start,p).length,id+' '+v[0])
    shots++
  }
  coast.geometry.computeBoundingBox()
  assert(Number.isFinite(coast.geometry.boundingBox.max.y),id)
  const start=w.start||[24,19],nav=navigation(grid)
  if(shape){
    // Maps can curve beneath the camera. Test the inverse and both input
    // modes in actual world units instead of assuming axis-aligned banks.
    for(let j=0;j<grid.length;j++)for(let i=0;i<grid[j].length;i++){
      if(grid[j][i]==null)continue
      const tile=center([i,j])
      const position=shape.point(...tile)
      const [x,z]=shape.inverse(...position)
      assert(Math.hypot(x-tile[0],z-tile[1])<1e-8,id)
    }
    for(const angle of [0,.41,.77,1.57,2.83,4.67,5.8]){
      const walker=motion(nav,center(start),shape),p=shape.point(...walker.pos)
      walker.steer(Math.sin(angle),Math.cos(angle),10);walker.tick(30)
      const q=shape.point(...walker.pos)
      assert(Math.abs(Math.hypot(q[0]-p[0],q[1]-p[1])-.02*speed)<1e-6,id)
      assert(Math.cos(walker.angle-angle)>.9999,id)
    }
    const walker=motion(nav,center(start),shape)
    walker.press('KeyW',10);walker.press('KeyD',10);walker.tick(30)
    assert(Math.cos(walker.angle-Math.PI*.75)>.9999,id)
  }
  const pad=w.items.find(a=>a.kind==='pad')
  if(pad){
    const [dx,dz]=pad.front||[0,pad.d]
    links.push({x:pad.x+dx,z:pad.z+dz})
  }
  for(const {x,z} of links){
    const walker=motion(nav,center(start),shape),goal=center([x,z])
    walker.go(goal,1)
    for(let t=100;walker.active&&t<=90000;t+=100){
      walker.tick(t)
      assert(Number.isFinite(walkingHeight(w,grid,walker.pos)),id)
    }
    assert.deepEqual(walker.pos,goal,id+' '+goal)
    assert(nav.clear(walker.pos,goal))
    walks++
  }
  const [u,v]=shape?shape.point(...center(start)):center(start)
  const floor=walkingHeight(w,grid,center(start))
  player.position.set(u,floor,v)
  player.pose(0,0,0)
  scene.updateMatrixWorld(true)
  scene.userData.updateCover(.724)
  const bounds=new Box3().setFromObject(player.model,true)
  assert(Math.abs(bounds.min.y-floor)<1e-6,id+' boots on the ground')
  assert(bounds.max.y-floor>1.8&&bounds.max.y-floor<1.96,id+' standing height')
  disposeRegion(scene,player)
}
console.log('Verified',ids.length,'scenes,',shots,'close-ups and',walks,'simulated walks to exits and pads')
