// Exercise original map creation, hits, inventory caps and blast radius locally.
import {hitCue,blastCue,GATHER_MS,IMPACT_MS} from '../../src/games/fishing/gatherMotion.ts'
import {mineFloor} from '../areas.mjs'
import {mineMapOf} from '../../src/games/fishing/mine/floors.ts'
import {newMine} from '../../src/games/fishing/mine/state.ts'
import {hit,bomb} from '../../src/games/fishing/mine/actions.ts'
import {OBJ_HP,pickNeeded} from '../../src/games/fishing/mine/data.ts'
import {newMats} from '../../src/games/fishing/isleEcon.ts'
import {chopSeed,forestMap,treeOfDay} from '../../src/games/fishing/chop.ts'
import {ALL_AREAS_OPEN,TILE} from '../../src/games/fishing/map.ts'

const now=1820000000000
export const day='2026-12-19',seed=chopSeed(day)
const tree=treeOfDay(day)
const forest=[forestMap(day),forestMap(day,[tree.id])]
const here=mineFloor('mine39')
const at={tx:13,ty:15}
const tx=at.tx,ty=at.ty+1
export const fieldPick=pickNeeded(here.floor)
const isle={mats:newMats(),tools:{pick:fieldPick}}
const save={...newMine(now),bombs:1,here}
export const kinds=Object.keys(OBJ_HP)
export const hitsFor=id=>Math.ceil((OBJ_HP[id]??1)/fieldPick)
const samples=new Map()
function sample(id){
  if(samples.has(id))return samples.get(id)
  const explode=id==='bomb'
  const objects=here.objs.filter(([x,z])=>Math.abs(x-tx)>3||Math.abs(z-ty)>2)
  const nodes=(explode?['iron','rock','weed','goldOre','crystal']: [id]).map((kind,i)=>
    [tx+(explode?[-2,-1,1,0,2][i]:0),ty+(explode&&i===3?1:0),kind,OBJ_HP[kind]])
  const start={...save,here:{...here,objs:[...objects,...nodes]}}
  const steps=[{map:mineMapOf(start.here)}]
  let state={mine:start,isle},n=37
  const rng=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)
  for(let j=0;j<hitsFor(id);j++){
    state=(explode?bomb:hit)(state.mine,state.isle,{at,tx,ty},now,rng)
    if(state.error)throw Error(id+' '+state.error)
    steps.push({map:mineMapOf(state.mine.here),result:state.result})
  }
  samples.set(id,steps)
  return steps
}

export function gatherSample(id,step=0,ms=0){
  const wood=id==='tree',blast=id==='bomb'
  const x=wood?tree.tx:tx,z=wood?tree.ty:ty
  const stage=wood?null:sample(id)[step]
  const map=wood?forest[step]:stage.map
  const facing=wood?'up':'down'
  const frame={map,opened:ALL_AREAS_OPEN,floor:wood?1:here.floor,readyNodes:map.nodes,phase:'idle',
    held:wood?'axe':'pick',player:{pos:{x:(x+.5)*TILE,y:(z+(wood?1.5:-.5))*TILE},facing,moving:false,walkMs:0},
    cond:{gameMinute:720,gameDay:1,weather:'sun',season:'spring'},rot:{deg:0},tMs:ms}
  return {frame,x:x+.5,z:z+.5,result:stage?.result,blast}
}

export function sequence(id,step,time){
  const wood=id==='tree',blast=id==='bomb'
  const impact=blast?2000:wood?325:IMPACT_MS
  const resolved=time>=impact
  const before=gatherSample(id,step,time)
  const {frame,x,z,result}=resolved?gatherSample(id,step+1,time):before
  const tx=x-.5,ty=z-.5
  const node=before.frame.map.nodes.find(n=>n.tx===tx&&n.ty===ty)
  if(blast){
    if(time<1600)frame.bombAt={tx,ty}
    else if(!resolved)frame.blast={tx,ty,t:(time-1600)/400}
  }else if(time>=0&&time<300)frame.swingMs=time
  if(resolved&&time<impact+GATHER_MS){
    const event=wood?{kind:'wood',tx,ty,nodes:[node],broken:true,goods:['wood']}:
      blast?blastCue(before.frame.map,frame.map,tx,ty,result):hitCue(node,result)
    frame.gathering={...event,ms:time-impact}
  }
  return {frame,x,z,result}
}
