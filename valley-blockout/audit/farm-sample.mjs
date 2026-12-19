// Local, deterministic saves for the review page. Never imported by the game.
import {farmScene} from '../../src/games/fishing/farmArt.ts'
import {newFarm} from '../../src/games/fishing/farm/state.ts'
import {ANIMALS,CROPS,FACILITIES,MACHINES,RECIPES} from '../../src/games/fishing/farm/data.ts'

export const crops=Object.keys(CROPS)
export function farmSample(mode='mixed',focus='radish',batch=0){
  const now=1820000000000,save=newFarm()
  if(mode==='start')return farmScene(save,now)
  const mid=mode==='middle'
  save.built=mid?['field12','coop','stove','oven']:FACILITIES.map(f=>f.id)
  const first=Math.max(0,crops.indexOf(focus))
  save.plots=Array.from({length:mid?24:36},(_,i)=>{
    const crop=crops[(first+Math.floor(i/6))%(mid?7:crops.length)]
    if(mode==='empty'||(mode==='harvest'&&i<6))return null
    const remain=mode==='ripe'?0:mode==='sow'&&i<6?1:[1,.54,.27,0,0,0][i%6]
    return {crop,readyAt:now+remain*CROPS[crop].minutes*60000}
  })
  if(mode!=='empty')save.animals=Object.keys(ANIMALS).flatMap(kind=>{
    const def=ANIMALS[kind]
    if(!save.built.includes(def.facility))return []
    return Array.from({length:def.limit},(_,i)=>{
      const ready=mode==='done'||(mode==='mixed'&&i===1)
      const hungry=mode==='idle'||i===2
      return {kind,cycles:ready?def.cycles-1:0,ready:0,fedAt:hungry?null:now-(ready?1:.12)*def.minutes*60000}
    })
  }).map((a,i)=>({...a,id:i+1}))
  if(!['idle','empty','collect'].includes(mode))for(const id of MACHINES){
    if(!save.built.includes(id))continue
    const choices=Object.keys(RECIPES).filter(x=>RECIPES[x].machine===id)
    const recipes=[choices[batch%choices.length],choices[(batch+1)%choices.length]]
    const ms=x=>RECIPES[x].minutes*60000
    let start=now-(mode==='done'?ms(recipes[0])+ms(recipes[1]):mode==='mixed'?ms(recipes[0]):0)-100
    save.queues[id]=recipes.map(recipe=>({recipe,startAt:start,doneAt:start+=ms(recipe)}))
  }
  return farmScene(save,now)
}

export function sampleAction(kind,crop='tomato'){
  if(kind==='harvest'||kind==='sow')return {kind,targets:Array.from({length:6},(_,i)=>({x:5.5+i,z:11.5,item:crop}))}
  if(kind==='feed')return {kind,targets:[1.51,3.83].map(x=>({x:22+x,z:14.36,item:'chicken'}))}
  if(kind==='load'||kind==='collect')return {kind,targets:[{x:11.5,z:7.82,item:kind==='load'?'wheat':'bread'}]}
}
