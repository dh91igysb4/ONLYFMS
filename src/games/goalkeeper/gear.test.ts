import {readFileSync} from 'node:fs'
import {expect,it,vi} from 'vitest'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {player} from './athlete.ts'
import {keeperGear,loadGear} from './gear.ts'
import {guardPose,rest} from './anatomy.ts'
import {collide} from './match.ts'

async function model(){
  const bytes=readFileSync('src/games/goalkeeper/keeper.glb')
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
  return keeperGear(scene)
}

it('Angelo 장갑과 소매가 좌우 손 판정 및 팔꿈치에 고정되고 시점과 다이빙 전환을 따라간다',async()=>{
  const rig=player(true,await model())
  const gloves=rig.mesh.getObjectsByProperty('name','Glove') as T.Mesh[]
  const sleeves=rig.mesh.getObjectsByProperty('name','Sleeve') as T.Mesh[]
  expect(gloves).toHaveLength(2)
  expect(sleeves).toHaveLength(2)
  expect(gloves[0].geometry).toBe(gloves[1].geometry)
  expect(gloves[0].scale.x).toBe(-gloves[1].scale.x)
  for(const side of [-1,0,1])for(const move of [1,2,3,4])for(const eyes of [true,false]){
    const body=guardPose({...rest(),side,move,age:.32})
    rig.draw(body,eyes)
    rig.mesh.updateMatrixWorld(true)
    for(const [i,arm] of body.arms.entries()){
      const glove=gloves[i],sleeve=sleeves[i]
      const palm=glove.getWorldPosition(new T.Vector3())
      expect(palm.distanceTo(arm.end)).toBeLessThan(1e-5)
      expect(collide(body,palm)?.hand).toBe(true)
      expect(sleeve.getWorldPosition(new T.Vector3()).distanceTo(arm.mid)).toBeLessThan(1e-5)
      expect(sleeve.localToWorld(new T.Vector3(0,.365,0)).distanceTo(palm)).toBeLessThan(1e-5)
      expect(glove.matrixWorld.elements.every(Number.isFinite)).toBe(true)
    }
  }
  rig.mesh.dispose()
})

it('캐칭 때만 손끝을 충분히 오므리고 반복 재생 시 같은 모양으로 돌아온다',async()=>{
  const rig=player(true,await model())
  const glove=rig.mesh.getObjectByName('Glove') as T.Mesh
  const body=guardPose({...rest(),move:4,age:.33},1)
  const v=glove.geometry.getAttribute('position')
  let tip=0
  for(let i=0;i<v.count;i++)if(v.getY(i)>v.getY(tip))tip=i
  const shape=(hold:number)=>{
    rig.draw(body,true,undefined,hold)
    return glove.getVertexPosition(tip,new T.Vector3())
  }
  const open=shape(0)
  expect(shape(1).z).toBeGreaterThan(open.z+.015)
  expect(shape(0)).toEqual(open)
  const release=vi.fn()
  ;(glove.material as T.MeshStandardMaterial).roughnessMap!.addEventListener('dispose',release)
  rig.mesh.dispose()
  expect(release).toHaveBeenCalledOnce()
})

it('GLB가 없어도 내장 장갑으로 플레이할 수 있다',async()=>{
  const load=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockRejectedValue(new Error('offline'))
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{})
  try{
    const gear=await loadGear()
    expect(gear).toBeUndefined()
    const rig=player(true,gear)
    rig.draw(guardPose(rest()),true)
    expect(rig.mesh.material.visible).toBe(true)
    expect(warn).toHaveBeenCalledOnce()
    rig.mesh.dispose()
  }finally{load.mockRestore();warn.mockRestore()}
})
