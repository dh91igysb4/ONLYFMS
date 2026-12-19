import * as T from 'three'
import {mkdirSync} from 'node:fs'
import {portable,save,pack} from './model-export.mjs'
import {forestAssets,forestCollection} from './forest-models.mjs'
process.chdir(import.meta.dirname)
for(const quality of ['game','master']){
  const model=forestCollection(quality),files=[]
  const dir='proof/forest/'+quality
  mkdirSync(dir,{recursive:true})
  for(const key of forestAssets){
    const m=model(key)
    portable(m.geometry)
    m.material=new T.MeshStandardMaterial({vertexColors:true,side:m.material.side,roughness:m.material.roughness})
    m.userData={quality,unit:'tile',front:'+Z'}
    files.push(await save(m,dir+'/'+key+'.glb'))
  }
  pack('proof/forest/forest-'+quality+'.zip',files)
}
