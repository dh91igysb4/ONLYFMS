import test from 'node:test'
import assert from 'node:assert/strict'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {TILE,ALL_AREAS_OPEN,isWalkable} from '../src/games/fishing/map.ts'
import {neighboursOf} from '../src/games/fishing/neighbours.ts'
import {area} from './areas.mjs'
import {canStep,walkGrid} from './layout.mjs'
import {exits} from './travel.mjs'
import {tourMotion,tourShift} from './shore-routes.mjs'
import {center,navigation,speed} from './free-walk.mjs'
import {regionShape} from './region-shape.mjs'

const seams=Object.values(MAPS).flatMap(map=>neighboursOf(map).map(n=>{
  const to=n.map,id=map.id
  const edge=map.exits.find(e=>e.target===to.id).edge
  const [dx,dz,key]={n:[0,-1,'KeyW'],s:[0,1,'KeyS'],e:[1,0,'KeyD'],w:[-1,0,'KeyA']}[edge]
  const gate=exits(id,area(id,true)).find(e=>e.to===to.id)
  return {id,map,to,dx,dz,key,gate,ox:n.ox/TILE,oz:n.oy/TILE}
}))

test('all original paired walking edges work both ways without a fixed spawn or a stride reset',()=>{
  assert.equal(seams.length,14)
  for(const {id,to,dx,dz,key,gate,ox,oz} of seams){
    assert.deepEqual(tourShift(id,to.id),[ox,oz])
    for(const thumb of [false,true]){
      const start=center([gate.x,gate.z]),m=tourMotion(id,start)
      if(thumb){
        const yaw=.68,c=Math.cos(yaw),s=Math.sin(yaw)
        m.setView(yaw,.21,true)
        m.steer(dx*c-dz*s,dz*c+dx*s,100)
      }else m.press(key,100)
      for(let i=1;i<=12;i++){
        m.tick(100+i*16)
        const distance=speed*i*.016
        const [x,z]=regionShape(m.region)?.point(...m.pos)??m.pos
        const crossed=m.region===to.id
        assert.equal(crossed,distance>.5,id+' → '+to.id)
        if(!crossed)assert.ok(m.canReach(start),'button lost at '+id+' → '+to.id)
        assert.ok(Math.hypot(x+(crossed?ox:0)-start[0]-distance*dx,
                            z+(crossed?oz:0)-start[1]-distance*dz)<1e-6)
        assert.ok(Math.abs(m.stride-distance)<1e-6)
        assert.ok(Math.sin(m.angle)*dx+Math.cos(m.angle)*dz>.9999)
      }
      if(thumb)m.steer(0,0,292)
      else m.release(key,292)
      assert.equal(m.active,false)
    }
  }
})

test('unmarked paths match the original walkable banks, with no shortcuts across blocked terrain',()=>{
  let openings=0,blocked=0
  for(const {id,map,to,dx,dz,key,gate,ox,oz} of seams){
    const grid=walkGrid(area(id,true))
    for(let j=0;j<(dx?map.h:map.w);j++){
      const x=dx?gate.x:j,z=dz?gate.z:j
      const open=isWalkable(map,x,z,ALL_AREAS_OPEN)&&isWalkable(to,x+dx-ox,z+dz-oz,ALL_AREAS_OPEN)
      if(open)assert.notEqual(grid[z][x],null,id+' '+x+','+z)
      if(grid[z][x]==null)continue
      const m=tourMotion(id,center([x,z]))
      m.press(key,100);m.tick(185);m.tick(270)
      assert.equal(m.region,open?to.id:id,id+' '+x+','+z)
      if(open)openings++
      else blocked++
    }
  }
  assert.equal(openings,132)
  assert.ok(blocked>0)
})

test('the walk button follows the existing road and reaches the actual opposite entry',()=>{
  for(const {id,to,gate} of seams){
    const m=tourMotion(id,center([gate.x,gate.z]))
    const dest=center(gate.spawn)
    assert.ok(m.go(dest,100,to.id)>1)
    for(let i=1;i<=200&&m.active;i++)m.tick(100+i*20)
    assert.equal(m.region,to.id)
    assert.deepEqual(m.pos,dest)
  }
})

test('local cliffs, remote paths, boats and indoor transitions retain their boundaries',()=>{
  for(const [a,b] of [['river','lake'],['forest','cave'],['village','hall'],['village','island'],['lake','summit']])
    assert.equal(tourShift(a,b),null)
  const grid=walkGrid(area('village',true))
  assert.ok(!canStep(grid,6,11,6,12))
  const m=tourMotion('village',center([6,11]))
  m.press('KeyS',150);m.tick(261)
  assert.ok(m.pos[1]<12)
  const lake=walkGrid(area('lake',true)),s=regionShape('lake')
  const far=tourMotion('lake',center(area('lake',true).start),navigation(lake),s)
  assert.equal(far.region,undefined)
})
