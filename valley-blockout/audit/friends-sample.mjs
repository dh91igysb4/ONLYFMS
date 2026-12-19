// Offline stage. The live game supplies these poses from the current room.
import {TILE,ALL_AREAS_OPEN,castTarget} from '../../src/games/fishing/map.ts'
import {VILLAGE} from '../../src/games/fishing/maps/village.ts'
import {DEFAULT_OUTFIT} from '../../src/games/fishing/wardrobe.ts'
import {garden,islandFrame} from './isle-sample.mjs'
import {encodeFace,preset} from '../portrait-settings.mjs'

const styles=[
  ['민들레','C','none','flannel','cargo','bob','red','coral'],
  ['파랑','E','straw','marine','shorts-navy','long','ash','ice'],
  ['고등어','D','captain','suit','suit-pants','spiky','black','silver'],
  ['솔잎','F','frog','moss-vest','shorts','twin','brown','gold']
].map(([name,code,hat,top,bottom,hair,hairColor,rodSkin],i)=>({
  id:'friend-'+i,name,faceCode:encodeFace(preset(code)),outfit:{hat,top,bottom,hair,hairColor,rodSkin}
}))

const pos=(x,z)=>({x:x*TILE,y:z*TILE})
function walker(x,z,facing='down'){
  return {pos:pos(x,z),facing,moving:false,walkMs:0}
}
export function friendsSample(mode,tMs,options={}){
  const coast=mode==='spring'||mode==='lighthouse'
  const night=options.night??mode==='lighthouse'
  if(coast){
    const s=islandFrame(garden('crescent',8,4,false),{night,owned:['spring','lighthouse']})
    s.tMs=tMs
    return s
  }
  const s={map:VILLAGE,opened:ALL_AREAS_OPEN,phase:'idle',tMs,rot:{deg:0},floor:1,
    player:walker(25.5,24.4),held:'rod',outfit:DEFAULT_OUTFIT,
    cond:{gameMinute:720,gameDay:1,weather:'sun',season:'spring'},others:[],teleporterOn:true}
  const add=(n,x,z,pose={})=>{
    const o={...styles[n],...walker(x,z),act:'walk',held:'rod',...pose}
    if(options.change&&n===0){
      o.outfit={...styles[0].outfit,hat:'beanie-coral',top:'gold-robe',bottom:'wave',hair:'ponytail',hairColor:'blonde'}
      o.faceCode=encodeFace(preset('B'))
    }
    if(o.cast&&o.cast!=='charging')o.bobber=castTarget(VILLAGE,o.pos,o.facing,mode==='pier'?.62:.23)
    s.others.push(o)
  }
  if(mode==='sand'){
    const t=(tMs%4200)/4200
    s.player={...walker(30+t*7.6,24.4+.47*Math.sin(6.28*t),'right'),heading:0,moving:true,walkMs:tMs}
  }else if(mode==='pier'){
    s.player=walker(25.5,27)
    add(1,25.5,30.38,{act:'fish',cast:options.phase??'waiting'})
  }else if(mode==='walk'){
    const t=tMs*.00155
    s.player=walker(25.5,22.8)
    for(const i of [0,2]){
      const a=t+i*Math.PI/2
      const heading=(8+Math.round(Math.atan2(Math.cos(a),-1.6*Math.sin(a))*4/Math.PI))%8
      add(i,25.5+2.85*Math.cos(a),23.6+1.66*Math.sin(a),{heading,moving:true,walkMs:tMs,facing:['right','right','down','left','left','left','up','right'][heading]})
    }
    s.others.sort((a,b)=>a.pos.y-b.pos.y)
  }else{
    add(0,23.7,24.42,{held:'axe',swingMs:tMs%2300<300?tMs%2300:null})
    add(1,27.44,25.47,{act:'fish',cast:options.phase??'waiting'})
    add(2,21.98,23.59,{holding:mode==='brag'?'red-seabream':null})
    add(3,29.23,23.53,{held:'shovel'})
  }
  if(options.alone)s.others=[]
  return s
}

export const angles={
  friends:[25.5,25.28,7.3,.44,0,1.25],brag:[25.5,25.28,7.3,.44,0,1.25],
  pier:[25.5,31.36,5.84,.41,58,1.11],walk:[25.5,23.6,7.45,.54,15,1.3],
  sand:[33.9,24.4,5.9,.82,-21,.77],lighthouse:[4.5,19.5,10.4,.39,18,2.67],spring:[29,11.5,5.78,.41,-18,1.14],
}
