// Local playback only. The live game provides its own states and clocks.
import {VILLAGE} from '../../src/games/fishing/maps/village.ts'
import {pierEnd,castTarget,ALL_AREAS_OPEN,TILE} from '../../src/games/fishing/map.ts'
import {barParams} from '../../src/games/fishing/minigame.ts'
import {DEFAULT_OUTFIT} from '../../src/games/fishing/wardrobe.ts'
const {tx,ty}=pierEnd(VILLAGE)
const pos={x:(tx+.5)*TILE,y:(ty+.5)*TILE}
const player={pos,facing:'down',walkMs:0,moving:false}
const power=.64,cast=castTarget(VILLAGE,pos,player.facing,power)
export const stages=[
  ['charging','준비',850],['waiting','던지기',1900],['bite','입질',770],
  ['fighting','힘겨루기',2430],['caught','어획',1900],['idle','자랑',2400],
]
export function fishingSample(phase,ms,species='red-seabream',yaw=64,tMs=ms+5000){
  const fighting=phase==='fighting',caught=phase==='caught'
  const wave=Math.sin(ms*.0041),progress=Math.min(1,.4+ms*.00026)
  const bar=fighting?{fishPos:.47+.25*wave,barPos:.45+.23*Math.sin(ms*.0041-.42),
    t:ms,fishTarget:.5,barVel:Math.cos(ms*.0041)*.88,progress,perfect:true}:null
  return {map:VILLAGE,opened:ALL_AREAS_OPEN,phase,tMs,phaseMs:ms,reeling:bar?.barVel>0,
    gauge:phase==='charging'?power*Math.min(1,ms/830):power,rot:{deg:yaw},floor:1,
    player,camera:{x:0,y:0},held:'rod',outfit:DEFAULT_OUTFIT,
    cond:{gameMinute:720,gameDay:1,weather:'sun',season:'spring'},hudTop:0,fade:0,
    bar,barParams:fighting?barParams(species,5,[],[]):null,
    caughtSpecies:caught?species:null,holding:phase==='idle'?species:null,
    bobber:['waiting','bite','fighting','lost'].includes(phase)?cast:null,
    landing:caught?cast:null,teleporterOn:true}
}
