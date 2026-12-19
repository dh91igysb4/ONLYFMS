// node export-fittings.mjs — the audition rig stays segmented at the same
// joints in GLB. Only editable PBR materials and rigid transforms are needed.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {zipSync,unzipSync} from 'three/addons/libs/fflate.module.js'
import {exportPortrait,poseAt,sets} from './portrait-export.mjs'
import './model-export.mjs' // FileReader for the exporter under Node

async function verify(bytes,rig,sourceNodes,exportNodes,triangles,motions){
  const {scene,animations}=await new GLTFLoader().parseAsync(bytes,'')
  const restored=exportNodes.map(n=>scene.getObjectByName(n.name))
  assert(restored.every(Boolean),'lost joint')
  assert.equal(new Set(restored).size,exportNodes.length,'duplicate joint name')
  let total=0
  scene.traverse(n=>{
    if(!n.isMesh)return
    total+=n.geometry.index.count/3
    assert(n.material.vertexColors&&n.geometry.attributes.color)
    assert(n.material.roughness>0&&n.material.metalness>=0)
  })
  assert.equal(total,triangles)
  const mixer=new T.AnimationMixer(scene)
  assert.deepEqual(animations.map(a=>a.name),motions.map(m=>m[0]))
  for(const [j,clip] of animations.entries()){
    const [name,duration,frames]=motions[j]
    const action=mixer.clipAction(clip).play()
    for(let i=0;i<=frames;i++){
      const f=i/frames
      poseAt(rig,name,i===frames?0:f)
      rig.pivot.updateMatrixWorld(true)
      mixer.setTime(f*duration)
      scene.updateMatrixWorld(true)
      for(const [k,part] of restored.entries()){
        const expected=sourceNodes[k].matrixWorld.elements
        assert(part.matrixWorld.elements.every((v,m)=>Math.abs(v-expected[m])<1e-4),
          part.name+' transform differs at '+name+' frame '+i)
      }
    }
    action.stop()
  }
}

export async function exportRig(rig,id,style){
  return exportPortrait(rig,style,{id,verify})
}

async function build(){
  const {castIds,makeCandidate}=await import('./fitting.mjs')
  const folder=resolve(import.meta.dirname,'proof/fitting')
  const outputs=new Map()
  for(const [style,{prefix}] of Object.entries(sets)){
    const files={}
    for(const id of castIds){
      const rig=makeCandidate(id,false,'game',style)
      try{
        const name=prefix+'-'+id+'.glb'
        files[name]=await exportRig(rig,id,style)
        outputs.set('models/'+name,files[name])
        console.log('Verified',name,files[name].byteLength,'bytes')
      }finally{rig.dispose()}
    }
    const archive=zipSync(files,{level:6})
    assert.deepEqual(unzipSync(archive),files)
    outputs.set(prefix+'s.zip',archive)
  }
  // Finish checking both collections before replacing the downloadable files.
  mkdirSync(resolve(folder,'models'),{recursive:true})
  for(const [name,data] of outputs)writeFileSync(resolve(folder,name),data)
}

if(process.argv[1]&&resolve(process.argv[1])===import.meta.filename)await build()
