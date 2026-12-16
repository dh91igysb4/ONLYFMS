import {expect,it,vi} from 'vitest'
import * as T from 'three'
import {stadium,type Lens} from './stadium.ts'
import {create,copy,tick,idle} from './match.ts'

const cameraLog:T.PerspectiveCamera[]=[]
vi.mock('../campus-3d/render/data.ts',()=>({heightAt:()=>0}))
vi.mock('../campus-3d/render/campusScene.ts',()=>({buildCampus:async()=>({
  renderer:{setPixelRatio(){},setSize(){},render(scene:T.Scene,c:T.PerspectiveCamera){
    scene.updateMatrixWorld()
    c.updateMatrixWorld()
    cameraLog.push(c.clone())
  }},
  scene:new T.Scene(),m:.21875,dispose(){}
})}))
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

import {readFileSync} from 'node:fs'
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
