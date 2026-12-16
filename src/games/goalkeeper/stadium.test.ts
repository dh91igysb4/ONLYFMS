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
