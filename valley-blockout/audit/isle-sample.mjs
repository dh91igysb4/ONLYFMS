// Local examples only. All footprints and walk checks come from the game.
import {canDecorate,isleMap,isleDoorFront,isleZoneTiles,isleFreedSpots} from '../../src/games/fishing/isle.ts'
import {facilityScene} from '../../src/games/fishing/facility.ts'
import {HOUSE_MAX,houseNeedsCleared} from '../../src/games/fishing/isleEcon.ts'
import {ALL_AREAS_OPEN,TILE} from '../../src/games/fishing/map.ts'

export function garden(layout,cleared,house,planted=true){
  const shape={layout,cleared,house,deco:[],farmDock:true}
  if(!planted)return shape
  const {tx:x,ty:z}=isleDoorFront(shape)
  function plant(id,dx,dz,rot,near=0){
    for(let r=0;r<=near;r++)for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
      const tx=x+dx+i,ty=z+dz+j
      if(Math.max(Math.abs(i),Math.abs(j))!==r||!canDecorate(shape,tx,ty,id,rot))continue
      shape.deco.push({id,tx,ty,...(rot?{rot}: {})})
      return
    }
  }
  for(const [id,u,v,rot] of [
    ['fountain',-3,2],['bench',-3,1],['bench',2,2,1],['mailbox',1,0],['lamp',-1,0],
    ['crystalLamp',1,3],['memorialLamp',-4,2],['pot',-2,0],['flag',4,0],['statue',4,3]])plant(id,u,v,rot,2)
  for(const i of [-5,-4,-3,-2,-1,1,2,3,4,5])plant('fence',i,5)
  for(const [i,j] of [[-5,1],[-4,1],[-3,4],[-2,4],[3,3],[4,4],[5,3],[5,4],[2,4],[1,4],[3,-1]])plant('flowers',i,j)
  for(const j of [1,2,3,4,5,6])for(const i of [-1,1])plant('stonePath',i,j)
  for(const i of [-4,-3,-2,2,3,4,5])plant('path',i,0)
  for(const i of [5,6,7])for(const j of [0,1,2])plant('lawn',i,j)
  for(const [name,u,v] of [['stonePath',1,1],['flowers',-4,3],['fence',-4,4],['path',3,0],['lawn',6,1]])
    if(!shape.deco.some(d=>d.id===name))plant(name,u,v,0,5)
  for(const [id,u,v] of [['cherryTree',-5,4],['parasol',5,4],['mapleTree',-4,1],['snowman',4,1]])plant(id,u,v,0,6)
  return shape
}
export function availableHouse(cleared){
  let n=HOUSE_MAX
  while(n&&houseNeedsCleared(n)>cleared)n--
  return n
}
export function islandFrame(shape,options={}){
  const {layout,cleared,house,deco}=shape
  const {night=false,owned=[],guest=false}=options
  const map=isleMap(layout,cleared,house,deco,!guest&&shape.farmDock,{house:shape.housePos,bench:shape.benchPos})
  const {tx,ty}=isleDoorFront(shape)
  const player={pos:{x:(tx+.5)*TILE,y:(ty+.5)*TILE},facing:'down',moving:false,walkMs:0}
  return {layout,map,opened:ALL_AREAS_OPEN,facilities:facilityScene(layout,owned),island:{deco,cleared},
    player,phase:'idle',held:'rod',rot:{deg:0},tMs:1900,
    cond:{gameMinute:night?1350:720,gameDay:1,season:'spring',weather:'sun'}}
}
export function zoneCells(layout,n){
  const cells=[]
  for(const [key,zone] of isleZoneTiles(layout))if(zone===n)cells.push(key.split(',').map(Number))
  for(const p of isleFreedSpots(layout))if(p.zone===n)cells.push([p.tx,p.ty])
  return cells
}
