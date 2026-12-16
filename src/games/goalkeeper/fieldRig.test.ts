import {readFileSync} from 'node:fs'
import {it,expect} from 'vitest'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {fieldRig} from './fieldRig.ts'
import {guardPose,rest,duration} from './anatomy.ts'

it('Blender 골격의 손목과 발목이 좌우 반전된 경기 좌표와 일치한다',async()=>{
  const data=readFileSync('src/games/goalkeeper/athlete.glb')
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(data).buffer,'')
  const rig=fieldRig(scene,true)
  expect(scene.getObjectsByProperty('isBone',true)).toHaveLength(58)
  for(const side of [-1,1])for(const move of [1,2,3,4]){
    const g={...rest(),move,side}
    for(let i=0;i<16;i++){
      g.age=duration(g)*i/16
      const body=guardPose(g)
      rig.draw(body)
      rig.mesh.updateMatrixWorld(true)
      for(const [j,suffix] of ['_l','_r'].entries()){
        const pos=(name:string)=>scene.getObjectByName(name+suffix)!.getWorldPosition(new T.Vector3())
        expect(pos('hand').distanceTo(body.arms[j].end)).toBeCloseTo(.069,4)
        expect(pos('foot').distanceTo(body.legs[j].end)).toBeLessThan(.0001)
      }
    }
  }
  rig.dispose()
})

it.each([false,true])('모델과 경기에서 손목 회전과 장갑의 굽힘을 재현한다 (반전 %s)',async mirror=>{
  const bytes=readFileSync('src/games/goalkeeper/athlete.glb')
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
  const rig=fieldRig(scene,mirror)
  const panels=scene.getObjectsByProperty('isSkinnedMesh',true)
    .filter(o=>(o as T.SkinnedMesh).morphTargetInfluences?.length===2) as T.SkinnedMesh[]
  expect(panels.length).toBeGreaterThan(0)
  for(const carry of [0,1,0]){
    const b=guardPose({...rest(),move:3,side:1,age:.38},carry)
    rig.draw(b)
    rig.mesh.updateMatrixWorld(true)
    for(const [i,suffix] of ['_r','_l'].entries()){
      const j=mirror?1-i:i
      const glove=b.gloves![j]
      const point=(name:string)=>scene.getObjectByName(name+suffix)!.getWorldPosition(new T.Vector3())
      const wrist=point('hand')
      const tip=scene.getObjectByName('middle_03'+suffix)!.localToWorld(new T.Vector3(0,.032,0))
      const axis=tip.sub(wrist).normalize()
      const palm=point('thumb_02').sub(wrist).cross(axis).normalize().multiplyScalar(j?-1:1)
      expect(axis.dot(new T.Vector3().copy(glove.fingers))).toBeGreaterThan(.9999)
      expect(palm.dot(new T.Vector3().copy(glove.palm))).toBeGreaterThan(.9999)
      for(const panel of panels)expect(panel.morphTargetInfluences![i]).toBe(glove.grip)
    }
  }
  rig.dispose()
})
