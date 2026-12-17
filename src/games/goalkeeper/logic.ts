import type {GameLogic} from '../types.ts'
import {copy,create,runSize,saves,score,tick,type Match,type Range} from './match.ts'
export type Puzzle={seed:number;range:Range}
export type Action={type:'play';runs:number[]}
export const logic:GameLogic<Puzzle,Action,Match,Match>={
  version:13,
  pickPuzzle(rng,options){
    const d=options?.dist
    return {seed:Math.floor(rng()*4294967296),range:d==='near'||d==='mid'||d==='far'?d:'mix'}
  },
  puzzleKey:p=>'ll-'+p.range+'-'+p.seed,
  initState:p=>create(p.seed,p.range),
  apply(_,original,a){
    if(original.done)return {error:'finished'}
    if(a?.type==='give_up')return {state:{...original,done:true}}
    const bad={error:'invalid_input'}
    if(a?.type!=='play'||!Array.isArray(a.runs)||!a.runs.length||a.runs.length%runSize||a.runs.length>600*runSize)return bad
    const s=copy(original)
    let total=0
    for(let i=0;i<a.runs.length;i+=runSize){
      const row=a.runs.slice(i,i+runSize)
      const [n,x,z,move,side,pace,yaw]=row
      if(row.some(q=>!Number.isInteger(q))||n<1||(total+=n)>600||Math.abs(x)>100||Math.abs(z)>100||
        move<0||move>saves.tackle||Math.abs(side)>1||(!move&&side!==0)||pace<0||pace>2||Math.abs(yaw)>3142)return bad
      for(let j=0;j<n;j++)tick(s,{x:x/100,z:z/100,move,side,brace:pace===1,sprint:pace===2,yaw:yaw/1000})
    }
    return {state:s}
  },
  score,isFinished:s=>s.done,actionCount:s=>s.results.length,publicState:s=>s,reveal:()=>null
}
