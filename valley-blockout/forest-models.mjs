import * as T from 'three'
import {forestCampTypes,makeForestCamp} from './forest-camp.mjs'
import {forestFalls} from './forest-falls.mjs'
import {makeForestTree} from './forest-grove.mjs'
import {makeNurseLog} from './region-ecology.mjs'
import {waterLily,dragonfly,bulrush} from './forest-pond.mjs'
import {workshop} from './hall.mjs'
import {projectRegion} from './region-project.mjs'

// Model coordinates, measured in tiles. The three cliff sections share the
// final projection and can be brought into an editor at the same origin.
export const forestAssets=[...forestCampTypes,'tree','broadleaf','log','lily','dragonfly','cattail','cavern','cascade','crags']
export function forestCollection(quality='game',time={value:1.84}){
  const parts=new Map()
  return key=>{
    if(forestCampTypes.includes(key))return makeForestCamp(key,quality)
    if(key==='tree'||key==='broadleaf')return makeForestTree(key==='tree'?0:3,quality)
    if(key==='log')return makeNurseLog(quality)
    if(key==='lily')return waterLily(true,quality)
    if(key==='dragonfly')return dragonfly(quality)
    if(key==='cattail'){
      const k=workshop()
      bulrush(k,1,true,quality)
      const m=k.finish('부들')
      m.material.side=T.DoubleSide
      return m
    }
    if(!parts.size){
      const group=new T.Group()
      const [crags,cavern,cascade]=forestFalls(group,time,undefined,quality)
      projectRegion(group,{id:'forest'},{userData:{}})
      parts.set('crags',crags);parts.set('cavern',cavern);parts.set('cascade',cascade)
    }
    if(!parts.has(key))throw new RangeError(key)
    return parts.get(key)
  }
}
