import {beforeEach,expect,it,vi} from 'vitest'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import * as T from 'three'
import {stadium,type Lens} from './stadium.ts'
import {Session} from './session.ts'
import {defaults} from './controls.ts'
import {create,copy,tick,idle} from './match.ts'

const cameraLog:T.PerspectiveCamera[]=[]
let palms:T.Vector3[]=[]
let fullBodyVisible=false,eyeGlovesVisible=false,failBodyLoad=false
beforeEach(()=>{
  cameraLog.length=0
  palms=[]
  failBodyLoad=false
  // jsdom has no Vite asset server. Keep the real glTF parser and meshes.
  const loader=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(async url=>{
    const body=url.includes('athlete.glb')
    if(body&&failBodyLoad)throw new Error('offline')
    const bytes=readFileSync('src/games/goalkeeper/'+(body?'athlete.glb':'keeper.glb'))
    return new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
  })
  return ()=>{loader.mockRestore()}
})
vi.mock('../campus-3d/render/data.ts',()=>({heightAt:()=>0}))
vi.mock('../campus-3d/render/campusScene.ts',()=>({buildCampus:async()=>({
  renderer:{setPixelRatio(){},setSize(){},render(scene:T.Scene,c:T.PerspectiveCamera){
    scene.updateMatrixWorld()
    c.updateMatrixWorld()
    palms=scene.getObjectsByProperty('name','Glove').map(g=>g.getWorldPosition(new T.Vector3()).project(c))
    fullBodyVisible=eyeGlovesVisible=false
    scene.traverseVisible(o=>{
      if(o.name==='pelvis')fullBodyVisible=true
      if(o.name==='Glove')eyeGlovesVisible=true
    })
    cameraLog.push(c.clone())
  }},
  scene:new T.Scene(),m:.21875,dispose(){}
})}))
it.each([false,true])('전신 선수와 1인칭 장갑을 시점에 따라 교체한다 (전신 GLB 로딩 실패 %s)',async offline=>{
  failBodyLoad=offline
  vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}})
  const app=await stadium(document.createElement('div'),()=>{})
  try{
    const s=create(14)
    for(const lens of ['title','eyes','behind','front','sideline','eyes'] as Lens[]){
      app.render(s,s,1,lens,0,0)
      const useBody=!offline&&lens!=='eyes'
      expect(fullBodyVisible).toBe(useBody)
      expect(eyeGlovesVisible).toBe(!useBody)
    }
  }finally{app.dispose();vi.unstubAllGlobals()}
})

it('경기 및 리플레이 5개 카메라에서 실제 선수·공의 변환 행렬을 구성한다',async()=>{
  vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}})
  try{
    const host=document.createElement('div')
    Object.defineProperties(host,{clientWidth:{value:960},clientHeight:{value:540}})
    const app=await stadium(host,()=>{})
    const s=create(14)
    const frames=[]
    for(let i=0;i<640;i++){
      const before=copy(s)
      tick(s,i%65===0?{...idle,side:1,move:2}:idle)
      if(i%19)continue
      frames.push(before)
      for(const lens of ['eyes','behind','front','sideline','title'] as Lens[]){
        app.render(s,before,.5,lens,0,0,lens==='front'?frames:undefined,frames.length-1,1/60)
      }
    }
    app.dispose()
    expect(cameraLog.length).toBeGreaterThan(150)
    for(const c of cameraLog){
      expect(c.projectionMatrix.elements.every(Number.isFinite)).toBe(true)
      expect(c.matrixWorld.elements.every(Number.isFinite)).toBe(true)
    }
  }finally{vi.unstubAllGlobals()}
})

it('기본 1인칭 대기 자세에서 양손이 화면 안에 보인다',async()=>{
  vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}})
  try{
    const host=document.createElement('div')
    Object.defineProperties(host,{clientWidth:{value:960},clientHeight:{value:540}})
    const app=await stadium(host,()=>{})
    try{
      const s=create(14)
      app.render(s,s,1,'eyes',0,0)
      expect(palms).toHaveLength(2)
      for(const p of palms){
        expect(Math.abs(p.x)).toBeLessThan(1)
        expect(Math.abs(p.y)).toBeLessThan(1)
        expect(Math.abs(p.z)).toBeLessThan(1)
      }
    }finally{app.dispose()}
  }finally{vi.unstubAllGlobals()}
})

import {matchGoal} from './goal.ts'
import type {DetItem} from '../campus-3d/render/data.ts'
import {detailGeometries} from '../campus-3d/render/materials.ts'

it('3인칭에서는 골대 뒤 펜스만 숨기고 카메라를 바꾸면 온전히 복구한다',()=>{
  const items:DetItem[]=JSON.parse(readFileSync('public/campus3d/b-field.det.json','utf8'))
  const at={x:816,y:184,z:0},m=.21875
  const scene=new T.Scene(),field=new T.Group()
  field.position.set(896*m,0,198.4*m)
  scene.add(field)
  const batches=detailGeometries(items,at,m)
  for(const [id,geo] of batches){
    const obj=new T.Mesh(geo)
    obj.name='field-det-'+id
    scene.add(obj)
  }
  // Fence profiles lie at voxel depths 5.6–6.6. Goal meshes begin at 14.4 and 289.6.
  const fence=detailGeometries(items.filter(d=>d.m!==4&&d.p[1]<7),at,m)
  const far=detailGeometries(items.filter(d=>d.p[1]>200),at,m)
  const goal=matchGoal(scene,field)
  for(const behind of [true,false,true,false]){
    goal.setBehind(behind)
    expect(goal.net.visible).toBe(!behind)
    expect(goal.frame.material.opacity).toBe(behind?.105:1)
    expect(goal.frame.material.depthWrite).toBe(!behind)
    for(const [id,geo] of batches){
      const visibleFar=far.get(id)?.getAttribute('position').count??0
      const visibleFence=behind?0:(fence.get(id)?.getAttribute('position').count??0)
      expect(geo.drawRange.count,'batch '+id).toBe(visibleFar+visibleFence)
    }
  }
})

it('R 시선을 해제하면 원래 방향으로 복귀하고 리플레이와 메뉴 전환 시에는 즉시 초기화한다',async()=>{
  vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}})
  const app=await stadium(document.createElement('div'),()=>{})
  try{
    const s=create(14)
    s.ball.p={x:6,y:.6,z:11}
    const render=(lens:Lens='eyes',auto?:number,focus?:number)=>{
      app.render(s,s,1,lens,-.75,.15,lens==='front'?[s]:undefined,0,auto,focus)
      return cameraLog[cameraLog.length-1].quaternion
    }
    const manual=render()
    const held=render('eyes',undefined,.1)
    expect(manual.angleTo(held)).toBeGreaterThan(.1)
    s.tick+=6
    expect(manual.angleTo(render())).toBeCloseTo(manual.angleTo(held)/2,2)
    s.tick+=6
    expect(manual.angleTo(render())).toBeLessThan(1e-6)
    for(const lens of ['title','front'] as const){
      render('eyes',undefined,.1)
      render(lens)
      expect(manual.angleTo(render())).toBeLessThan(1e-6)
    }
    render('eyes',undefined,.1)
    render('eyes',1/60)
    expect(manual.angleTo(render())).toBeLessThan(1e-6)
  }finally{app.dispose();vi.unstubAllGlobals()}
})

it('1인칭 마우스로 뒤를 돌아도 장갑은 시야 안의 같은 위치에 남는다',async()=>{
  vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}})
  const host=document.createElement('div')
  Object.defineProperties(host,{clientWidth:{value:960},clientHeight:{value:540}})
  const app=await stadium(host,()=>{})
  try{
    const game=new Session(create(14),{...defaults,audio:false},()=>{})
    game.change('live')
    game.frame(100,app)
    const start=palms
    for(const [i,yaw] of [Math.PI/2,Math.PI,-Math.PI/2,0].entries()){
      game.look(Math.PI/2,0)
      game.frame(120+i*20,app)
      const aim=cameraLog.at(-1)!.getWorldDirection(new T.Vector3())
      expect(aim.x).toBeCloseTo(-Math.sin(yaw)*Math.cos(.15),5)
      expect(aim.z).toBeCloseTo(Math.cos(yaw)*Math.cos(.15),5)
      expect(palms).toHaveLength(2)
      for(const [j,p] of palms.entries())expect(p.distanceTo(start[j])).toBeLessThan(.0001)
    }
  }finally{app.dispose();vi.unstubAllGlobals()}
})
