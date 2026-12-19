import * as T from 'three'
import {mkdirSync} from 'node:fs'
import {portable,save,pack} from './model-export.mjs'
import {mineAssets,mineModel} from './mine-models.mjs'
process.chdir(import.meta.dirname)
for(const quality of ['game','master']){
  const files=[]
  const dir='proof/mine/'+quality
  mkdirSync(dir,{recursive:true})
  for(const key of mineAssets){
    const m=mineModel(key,quality)
    portable(m.geometry)
    m.material=new T.MeshStandardMaterial({vertexColors:true,side:m.material.side,roughness:m.material.roughness})
    m.userData={quality,unit:'tile',front:'+Z'}
    files.push(await save(m,dir+'/'+key+'.glb'))
  }
  pack('proof/mine/mine-'+quality+'.zip',files)
}
