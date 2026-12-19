// North stays up. The two clearance states must use exactly the same lens,
// even when the last tree on an edge disappears or the zone is disconnected.
import * as T from 'three'
import {ALL_AREAS_OPEN} from '../src/games/fishing/map.ts'
import {dockCentre} from './ferry.mjs'
import {liveWorld} from './live-world.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'
import {regionShape} from './region-shape.mjs'
import {terrainHeight} from './watershed.mjs'
import {makePainter} from './shore-look.mjs'
import {mobileProfile} from './render-budget.mjs'

const ratio=4/3
export function isleLens({layout,map,cells,zoom,top,facilities}){
  const shape=regionShape(layout),close=zoom&&cells.length>0
  const pitch=top?Math.PI/2:close?1.43:.94
  const bounds=new T.Box2()
  function include(x,z){
    const [u,v]=shape.point(x,z)
    bounds.expandByPoint(new T.Vector2(u,v))
  }
  if(close){
    for(const {tx,ty} of cells){
      include(tx,ty);include(tx+1,ty);include(tx+1,ty+1);include(tx,ty+1)
    }
  }else{
    map.rows.forEach((row,z)=>{
      for(let x=0;x<row.length;x++)if(row[x]!=='~')include(x+.5,z+.5)
    })
    for(const {tx,ty} of facilities??[]){include(tx,ty);include(tx+4,ty+3)}
    for(const {boat,front} of map.docks){
      const [x,z]=dockCentre(boat.tx,boat.ty,front.ty<boat.ty)
      include(x-2,z-1);include(x+2,z+1)
    }
  }
  const {x,y:z}=bounds.getCenter(new T.Vector2()),size=bounds.getSize(new T.Vector2())
  const pad=close?6:4
  const h=Math.max((size.x+pad)/ratio,(size.y+pad)*Math.sin(pitch)+2*Math.cos(pitch))/2
  const pivot=new T.Vector3(x,.65,z)
  const camera=new T.OrthographicCamera(-h*ratio,h*ratio,h,-h,.1,126)
  camera.position.copy(pivot).add(new T.Vector3(0,65*Math.sin(pitch),65*Math.cos(pitch)))
  camera.up.set(0,Math.cos(pitch),-Math.sin(pitch))
  camera.lookAt(pivot)
  camera.updateMatrixWorld()
  return {camera,pivot,pitch,shape}
}

// Trace the union, including isolated former resource spots. Project along
// the same curved shoreline and terrain as the buildings, never a flat grid.
export function zoneEdges(cells){
  const set=new Set(cells.map(({tx,ty})=>tx+','+ty)),edges=[]
  for(const {tx:x,ty:z} of cells){
    if(!set.has(x+','+(z-1)))edges.push([x,z,x+1,z])
    if(!set.has((x+1)+','+z))edges.push([x+1,z,x+1,z+1])
    if(!set.has(x+','+(z+1)))edges.push([x+1,z+1,x,z+1])
    if(!set.has((x-1)+','+z))edges.push([x,z+1,x,z])
  }
  return edges
}
function markZone(ctx,cells,world,{camera,shape}){
  if(!cells.length)return
  const {width:w,height:h}=ctx.canvas
  function at(x,z){
    const [u,v]=shape.point(x,z)
    const p=new T.Vector3(u,terrainHeight(world,x,z)??0,v).project(camera)
    return [(p.x+1)*w/2,(1-p.y)*h/2]
  }
  const fill=new Path2D(),edge=new Path2D()
  for(const {tx:x,ty:z} of cells){
    fill.moveTo(...at(x,z))
    fill.lineTo(...at(x+1,z));fill.lineTo(...at(x+1,z+1));fill.lineTo(...at(x,z+1))
    fill.closePath()
  }
  for(const [x,z,u,v] of zoneEdges(cells)){
    edge.moveTo(...at(x,z));edge.lineTo(...at(u,v))
  }
  ctx.fillStyle='rgba(255,190,24,.37)'
  ctx.fill(fill)
  ctx.lineCap='round'
  for(const [color,width] of [['#674311',.007],['#fff16a',.004]]){
    ctx.strokeStyle=color;ctx.lineWidth=w*width
    ctx.stroke(edge)
  }
}

function snapshot(renderer,options){
  const {layout,map,cleared,deco,facilities,cells}=options
  const frame={layout,map,opened:ALL_AREAS_OPEN,facilities,island:{cleared,deco},
    cond:{gameMinute:720,gameDay:1,season:'spring',weather:'sun'}}
  const {world,links}=liveWorld(frame)
  // On the close map only, draw smaller tree crowns so adjacent trunks
  // remain distinguishable from the highlighted plot beneath the canopy.
  if(options.zoom)for(const item of world.items)if(item.kind==='pine')item.trim=.55
  const lens=isleLens(options),time={value:1.9}
  const {camera,pivot,pitch}=lens
  const {scene,player,animate}=buildRegion(world,time,links,undefined,{pivot:new T.Group(),dispose(){}})
  const w=mobileProfile?640:896,h=w/ratio
  const target=new T.WebGLRenderTarget(w,h,{colorSpace:T.SRGBColorSpace,depthBuffer:false})
  const prior=renderer.getRenderTarget(),dirty=renderer.shadowMap.needsUpdate
  const paint=makePainter(renderer,time)
  try{
    player.visible=false
    for(const light of scene.children)if(light.shadow)light.shadow.mapSize.set(1024,1024)
    animate(time.value)
    renderer.shadowMap.needsUpdate=true
    paint(scene,camera,pitch,0,pivot,player,false,target)
    const pixels=new Uint8Array(w*h*4)
    renderer.readRenderTargetPixels(target,0,0,w,h,pixels)
    const canvas=document.createElement('canvas')
    canvas.width=w;canvas.height=h
    const ctx=canvas.getContext('2d'),img=ctx.createImageData(w,h)
    for(let i=0;i<h;i++)img.data.set(pixels.subarray(i*w*4,(i+1)*w*4),(h-1-i)*w*4)
    ctx.putImageData(img,0,0)
    markZone(ctx,cells,world,lens)
    return canvas
  }finally{
    renderer.setRenderTarget(prior)
    renderer.shadowMap.needsUpdate=dirty
    paint.dispose()
    target.dispose()
    disposeRegion(scene,player)
  }
}

// Only hold four finished bitmaps. The renderer and its on-screen camera,
// active region, animation clock and canvas dimensions belong to the game.
export function isleSnapshots(renderer){
  const cache=[]
  function preview(options){
    const {map,layout,cleared,facilities,cells,top,zoom}=options
    const key=JSON.stringify([layout,cleared,facilities,cells,top,zoom])
    const index=cache.findIndex(v=>v.map===map&&v.key===key)
    const entry=index<0?{map,key,canvas:snapshot(renderer,options)}:cache.splice(index,1)[0]
    cache.unshift(entry)
    if(cache.length>4)cache.pop()
    return entry.canvas
  }
  preview.clear=()=>{cache.length=0}
  return preview
}
