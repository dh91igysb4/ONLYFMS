import {laneCoverage} from './village-lanes.mjs'
import {paving} from './harbor-craft.mjs'
import * as T from 'three'
import {coastPaint,landscapePaint,shoreColors} from './coast-paint.mjs'
import {surface} from './layout.mjs'
import {workshop} from './hall.mjs'
import {randomStream} from './scenery.mjs'
import {shrub,sprout} from './flora-sculpt.mjs'
import {weatheredStone} from './strata.mjs'
import {apron,currents} from './hydrology.mjs'
import {swimming} from './shoal.mjs'
const {floor,min,max,abs,sin,cos}=Math
const clamp=t=>max(0,min(1,t))
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
const mix=(a,b,t)=>a+t*(b-a)
function hash(x,z){
  let n=(Math.imul(x,1720413743)^Math.imul(z,736189951))>>>0
  n=Math.imul(n^(n>>>16),0x45d9f3b)
  return ((n^(n>>>16))>>>0)/4294967296
}
function noise(x,z){
  const i=floor(x),j=floor(z),fx=smooth(x-i),fz=smooth(z-j)
  return mix(mix(hash(i,j),hash(i+1,j),fx),mix(hash(i,j+1),hash(i+1,j+1),fx),fz)
}
const lawn=new Set(['high','grass'])
const path=new Set(['lane','path','step','down','court'])
const sea=new Set(['surf','deep'])
const brook=new Set(['brook','bridge'])
const c=hex=>new T.Color(hex)
const seaBlue=c(shoreColors.ocean),seaGreen=c(shoreColors.shoal),shallows=c(shoreColors.wash),foam=c(shoreColors.white),
  lawnBright=c(shoreColors.field),lawnDeep=c(shoreColors.grassShade),dust=c(shoreColors.trail),sand=c(shoreColors.sand),
  wet=c(shoreColors.wet),bank=c(0x776775),creek=c(shoreColors.shelf),slab=c(0xe6cc9f)

// The visible surface and the walking grid share all tile centers. Interpolate
// material weights across the margins to soften bends in paths and coves.
export function makeCoast(world,res=6,pad=0,clock={value:0}){
  const tiles=world.tiles,W=tiles[0].length,D=tiles.length
  const margin=min(pad,4),skip=(pad-margin)*res
  const X=res*(W+2*margin)+1,Z=res*(D+2*margin)+1,count=X*Z
  const geometry=new T.BufferGeometry()
  // Only the editor and portable GLB need baked vertex colours. The
  // padded live scene computes albedo from the shore and road masks.
  const positions=new Float32Array(count*3),colors=pad?null:new Float32Array(count*3)
  const masks=new Float32Array(count*4),index=new Uint32Array(6*(X-1)*(Z-1))
  const data=tiles.map((row,z)=>row.map((t,x)=>{
    const height=brook.has(t)?1.48:surface(world,x,z)
    return {t,height,road:+path.has(t),surf:+sea.has(t),sand:+(t==='sand'),
      river:+brook.has(t),court:+(t==='court'),grass:+lawn.has(t),water:+(t==='surf')}
  }))
  const cell=(x,z)=>data[min(D-1,max(0,z))][min(W-1,max(0,x))]
  // Sample streets in the same frame as the rigid stairs and bridge.
  // Reserve the larger shoreline offsets for the banks and coves.
  function street(x,z){
    const i=floor(x),j=floor(z),s=smooth(x-i),t=smooth(z-j)
    return mix(mix(cell(i,j).road,cell(i+1,j).road,s),
      mix(cell(i,j+1).road,cell(i+1,j+1).road,s),t)
  }
  // Only smooth a continuous shoreline. Painted islands retain their own edges.
  const beachLine=Array.from({length:W},(_,x)=>{
    let z=D
    while(z>0&&sea.has(tiles[z-1][x]))z--
    if(sea.has(tiles[z-2]?.[x]))return D
    return z
  })
  const coastAt=x=>beachLine[min(W-1,max(0,x))]
  const beachHeight=x=>{
    const line=coastAt(x),avg=(coastAt(x-1)+2*line+coastAt(x+1))*.25
    return max(line-.255,min(line+.255,avg))
  }
  let ptr=0
  const color=new T.Color()
  for(let j=0;j<Z;j++)for(let i=0;i<X;i++){
    const id=j*X+i,x=apron((i+skip)/res-pad,W,2,margin,pad),z=apron((j+skip)/res-pad,D,2,margin,pad)
    const n=noise(x*1.42,z*1.83),cluster=noise(x*.57,z*.67)
    const dx=.628*(noise(x*.8,z*.73)-.5)+.22*(n-.5)
    const dz=.713*(noise(x*.61+81,z*.73)-.5)+.21*(n-.5)
    const u=x-.5+dx,v=z-.5+dz,l=floor(u),m=floor(v)
    const a=cell(l,m),b=cell(l+1,m),d=cell(l,m+1),e=cell(l+1,m+1)
    const interp=(key,s,t)=>mix(mix(a[key],b[key],s),mix(d[key],e[key],s),t)
    const s=smooth(u-l),t=smooth(v-m),f=key=>interp(key,s,t)
    const river=f('river'),grass=f('grass')
    const road=laneCoverage(street,x,z)
    // A little grass encroachment along the verge only.
    const walk=road+.24*road*(1-road)*(noise(x*2.1,z*2.05)-.5)
    let beach=f('sand')
    let shore=f('surf'),water=f('water')
    const line=coastAt(floor(x))
    const k=floor(x-.5)
    const first=min(coastAt(k),coastAt(k+1))
    if(line<D&&z>first-1&&abs(coastAt(k)-coastAt(k+1))<=2&&
       cell(floor(x),line-1).t==='sand'&&beach+shore>.96){
      // Keep the coast continuous where the eastern headland turns sharply.
      const rolling=mix(beachHeight(k),beachHeight(k+1),smooth(x-.5-k))
      const depth=z-rolling+.146*sin(1.761*x)+.086*sin(4.94*x)+.104*(n-.5)
      shore=smooth(.5+depth*1.101)
      water=1-smooth((depth-.4)/4.253)
      beach=1-shore
    }
    const owner=cell(floor(x),floor(z))
    let y=owner.height
    if((shore>0||sea.has(owner.t))&&beach+shore>.96){
      y=.35*(1-smooth((shore+.048)/.788))
    }else if(river>0)y=1.75-.27*smooth((river-.14)/.54)
    else if(owner.t==='down'||owner.t==='step'){
      y=owner.height+(.5-(z-floor(z)))*.65-.093
    }else if(grass>.95)y+=.018*(cluster-.66)
    const aquatic=shore>.59||river>.5
    const chop=aquatic?noise(x*2,z*5):0
    if(aquatic)y+=.009*(chop-.5)
    if(colors&&aquatic){
      const depth=smooth(water*.92+.29*(cluster-.5))
      color.copy(seaBlue).lerp(seaGreen,.083+.826*depth)
      if(river>.5)color.copy(creek)
      color.lerp(shallows,.58*smooth((1-shore)*3.5)+.16*chop)
      if(river>.5)color.copy(creek).lerp(seaGreen,.37*chop)
      const edge=river>.5?river:shore
      color.lerp(foam,.61*smooth((.953-edge)*3.56))
    }else if(colors){
      color.copy(lawnDeep).lerp(lawnBright,clamp(.51+1.04*(cluster-.5)+.388*(n-.5)))
      color.lerp(dust,smooth((walk-.21)*2.34))
      if(path.has(owner.t)&&road>.78)color.lerp(dust,.45)
      color.lerp(slab,smooth(f('court')))
      color.lerp(sand,smooth((beach+shore-.23)*2.13))
      if(shore>.046)color.lerp(wet,smooth((shore-.046)*2.56)).lerp(foam,smooth((shore-.36)*4.18))
      if(river>.12)color.lerp(bank,smooth((river-.12)*3.42))
    }
    if(z<0&&!path.has(owner.t))y+=min(2.9,-z*.29)*(.49+cluster)
    if(x<0||x>W){
      const r=max(-x,x-W)
      if(z<20)y+=min(1.5,r*.2)*cluster
      if(z>25)y*=1-smooth(r*.45)
    }
    masks[4*id]=max(shore,river)
    masks[4*id+1]=water
    masks[4*id+2]=river>0?-river:beach+shore
    masks[4*id+3]=walk
    positions.set([x,y,z],3*id)
    if(colors)color.multiplyScalar(.99+.04*(cluster-.5)).toArray(colors,3*id)
    if(pad){
      if(!i||i===X-1)positions[3*id]+=i?80:-80
      if(!j||j===Z-1)positions[3*id+2]+=j?80:-80
    }
    if(i&&j){
      index.set([id-X-1,id-1,id-X,id-X,id-1,id],ptr);ptr+=6
    }
  }
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  if(colors)geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  geometry.setAttribute('coast',new T.BufferAttribute(masks,4))
  geometry.userData.sampleGrid={stride:X,rows:Z,margin,res}
  geometry.setAttribute('flow',currents(world,X,Z,margin,res))
  geometry.setIndex(new T.BufferAttribute(index,1))
  geometry.computeVertexNormals();geometry.computeBoundingBox()
  const mat=coastPaint(clock)
  mat.vertexColors=!!colors
  const mesh=new T.Mesh(geometry,mat)
  mesh.name='해안 지형';mesh.receiveShadow=true
  return mesh
}

// Break the exposed terrace edge into irregular courses of stone. The stairs
// remain on exactly the same approaches as those used by the route solver.
export function makeBanks(world){
  const k=workshop(),{leaf,box,round,facade,finish}=k
  const rand=randomStream(5413),tiles=world.tiles,W=tiles[0].length,D=tiles.length
  const pick=a=>a[floor(rand()*a.length)]
  const stepStone=[0xc6aa93,0xe4c3a5,0xd4b29a,0xbc9d83]
  const stone=[0x837982,0x706772,0x958990,0xac9c96,0xbbaea3,0x8e8490]
  const wet=t=>sea.has(t)||brook.has(t)
  for(let z=0;z<D;z++)for(let x=0;x<W;x++){
    const t=tiles[z][x],y=surface(world,x,z)
    if(t==='court')for(let i=0;i<2;i++)for(let j=0;j<2;j++)
      box(pick([0xdabe93,0xedd1a3,0xdfc596]),x+.25+.5*i,y-.016,z+.25+.5*j,.49,.062,.49)
    if(t==='step'||t==='down'){
      const base=t==='step'?1:.35,drop=t==='step'?.75:.65
      for(let j=0;j<5;j++){
        const h=drop*(5-j)/5+.016,b=.16*(rand()-.5)+.5
        for(const [offset,w] of [[0,b],[b,1-b]]){
          box(pick(stepStone),x+offset+w/2,base+h/2,z+.119+.2*j,w-.008,h,.219)
          box(0x937564,x+offset+w/2,base+h-.081,z+.225+.2*j,w-.009,.077,.024)
        }
      }
      for(const side of [-1,1]){
        if(tiles[z][x+side]===t)continue
        for(let j=0;j<3;j++){
          const h=drop*(3-j)/3+.136
          round(0x917669,x+.5+.494*side,base+h/2,z+.18+j*.329,.181,h,.148,7)
          round(0xdfc3a4,x+.5+.494*side,base+h,z+.18+j*.329,.154,.068,.143,7)
        }
      }
    }
    if(wet(t))continue
    for(const [u,v,a] of [[0,1,0],[0,-1,Math.PI],[1,0,Math.PI/2],[-1,0,-Math.PI/2]]){
      const other=tiles[z+v]?.[x+u]
      if(!other||sea.has(other)||other==='step'||other==='down'||t==='step'||t==='down')continue
      const h=surface(world,x+u,z+v)
      if(y-h<.2)continue
      const creek=brook.has(other)
      facade(x+.5+u*.5,z+.5+v*.5,a)
      const n=creek?3:2+(rand()>.61?1:0)
      for(let i=0;i<n;i++){
        const dy=(y-h)*(.74+.27*rand())
        const u=(i+.5)/n-.5,r=(.58+.21*rand())/n
        const drift=.073*sin(x*1.3+z*1.6)+.16*rand()
        weatheredStone(k,pick(stone),u,h-.11,drift,r*1.23,dy+.125,r*1.08,rand()*2,rand()*16)
        weatheredStone(k,pick(stone),u+.061,h-.064,.198+drift,r*.84,dy*.54+.068,r*.74,rand()*2,rand()*16)
        if(!creek){
          weatheredStone(k,pick(stone),u,y-.284,.036+drift,r,.287,r*.88,rand(),rand()*16)
          if(lawn.has(t)||rand()<.42){
            leaf(pick([0x63a34e,0x8cc86c,0x528a46]),u,y-.007,drift,r*1.18,.147,r*1.24)
            if(rand()<.47)for(let j=0;j<4;j++){
              const v=u+.347*(rand()-.5)
              leaf(0x52782b,v,y-.094,drift+.22,.086,.195*rand()+.074,.069)
              leaf(pick([0xffdd46,0xff839c,0xfff4cb]),v,y+.069,drift+.195,.057,.069,.057)
            }
          }
        }
      }
      facade(0,0,0)
    }
  }
  return landscapePaint(finish('호안과 돌계단'))
}

// Small ground cover follows the editor, leaving building footprints and
// crossing lanes free. Reuse the geometry of each clump across the whole map.
export function dressing(world,prop,time){
  const root=new T.Group(),placements=new Map()
  const rand=randomStream(9934),{tiles,items}=world,W=tiles[0].length
  const pines=[],patches=new Map(),kerb=workshop(),{leaf,round,finish}=kerb
  paving(kerb,world,randomStream(1258))
  const occupied=new Set()
  for(const a of items)for(let j=0;j<a.d;j++)for(let i=0;i<a.w;i++)
    occupied.add((a.z+j)*W+a.x+i)
  const at=(x,z)=>tiles[z]?.[x]
  const place=(id,x,y,z,s,a=0)=>{
    if(!placements.has(id))placements.set(id,[])
    const m=new T.Matrix4().makeRotationY(a).scale(new T.Vector3(s,s,s))
    const center=prop(id).geometry.boundingBox.getCenter(new T.Vector3())
    center.y=0;center.applyMatrix4(m)
    placements.get(id).push(m.setPosition(x-center.x,y,z-center.z))
  }
  const q=new T.Quaternion()
  const rot=a=>q.setFromAxisAngle(new T.Vector3(0,1,0),a)
  // Keep an uninterrupted swimming corridor, even in edited layouts.
  const fish=randomStream(9146),schools=[]
  for(let i=0;i<72&&schools.length<4;i++){
    const x=3+fish()*(W-6),z=tiles.length-1.6-fish()*5.4
    if(at(floor(x),floor(z))!=='deep'||schools.some(([u,v])=>Math.hypot(x-u,z-v)<5))continue
    let clear=true
    for(let j=floor(z-1.21);j<=z+1.21;j++)for(let u=floor(x-2.07);u<=x+2.07;u++){
      if(!sea.has(at(u,j))||occupied.has(j*W+u))clear=false
    }
    if(!clear)continue
    schools.push([x,z])
    place('shoal',x,.009,z,.675+fish()*.19,fish()*.43-.215)
  }
  const gravel=randomStream(1733)
  function pebbles(x,h,z,beach){
    const u=x+.274+.406*gravel(),v=z+.321+.304*gravel()
    const count=1+floor(gravel()**1.7*7)
    const tint=beach?[0xdaae84,0xb79479,0xeabc85,0xeed6ae]:[0xc39865,0xe8cb94,0xd0a57b]
    for(let i=0;i<count;i++){
      const r=(beach?.057:.032)*(.58+gravel()**2*1.31),a=gravel()*6.283
      const d=i===0?0:.067+.178*gravel()
      leaf(tint[floor(tint.length*gravel())],u+d*cos(a),h+.04*r,v+d*sin(a),r,r*.49,r*(.45+gravel()*.48),rot(a))
    }
  }
  for(let z=0;z<tiles.length;z++)for(let x=0;x<W;x++){
    const t=at(x,z),h=surface(world,x,z),busy=occupied.has(z*W+x)
    if(t==='bridge'&&at(x-1,z)!=='bridge'&&at(x,z-1)!=='bridge'){
      let w=1,d=1
      while(at(x+w,z)==='bridge')w++
      while(at(x,z+d)==='bridge')d++
      const bridge=prop('bridge').clone()
      bridge.position.set(x,h-.021,z);bridge.scale.set(w/3,1,d/2)
      root.add(bridge)
    }
    if(busy)continue
    if(t==='sand'){
      const dry=!sea.has(at(x,z+1))
      if(dry&&gravel()<.053)place('shells',x+.5,h-.016,z+.5,.37+gravel()*.346,gravel()*6)
      if(dry&&gravel()<.257)pebbles(x,h,z,true)
    }
    if(path.has(t)&&t!=='step'&&t!=='down'&&t!=='court'){
      if(gravel()<.46)pebbles(x,h,z,false)
    }
    if(!lawn.has(t))continue
    // Keep flower roots at local Y=0. The wind shader bends only the tops.
    if(!patches.has(h))patches.set(h,workshop())
    const plants=patches.get(h)
    const adj=[at(x,z-1),at(x,z+1),at(x-1,z),at(x+1,z)]
    const edge=adj.some(b=>brook.has(b)||b==='sand'||b==='grass'&&t==='high'||b==='high'&&t==='grass')
    const border=x<2||x>45||z===0
    const u=x+.29+.42*rand(),v=z+.29+.42*rand()
    if(border&&z<19&&rand()<.44&&x!==24&&x!==26){
      const size=.64+.32*rand(),angle=rand()*5
      // Leave at least one small crown between adjacent understorey pines.
      if(!pines.some(([x,z])=>Math.hypot(x-u,z-v)<1.39)){
        pines.push([u,v])
        place('pine',u,h-.045,v,size,angle)
      }
    }else if(rand()<(edge?.63:adj.some(b=>path.has(b))?.43:.19)){
      place('flowers',u,h-.032,v,(edge?.677:.36)+.47*rand(),rand()*6)
    }
    if(edge&&rand()<.79){
      const r=.239+.216*rand()
      shrub(plants,u,0,v,r*.891,x*1.348-z*3.21)
    }
    if((edge||adj.some(b=>path.has(b)))&&rand()<.86){
      for(let j=0;j<3;j++){
        const b=x+.157+.26*j+.174*rand(),d=z+.176+rand()*.648
        const phase=b*1.47+d*1.394+j*2.391
        const r=.156+.053*cos(phase)+.031*sin(b*2.1-d*1.8)
        const color=rand()<.68?(sin(b*.893+d*1.061)>.12?0xffcf57:0xfff4d9):0
        if(j!==1||sin(b*1.23+d*.65)<.811)shrub(plants,b,0,d,r,phase,color)
      }
    }
    for(let j=0;j<4;j++){
      const px=x+.1+rand()*.8,pz=z+.11+rand()*.79
      const height=.081+rand()*.107
      sprout(plants,j%2?0x9ac969:0x689e49,px,-.021,pz,rand()*6,.879,height,.039,.15,true)
    }
  }
  // Soften the exposed corners of buildings without obscuring the entries.
  for(const a of items){
    if(!['house','cottage','hall'].includes(a.kind))continue
    for(const sign of [-1,1]){
      const x=a.x+(sign===1?a.w+.32:-.32)
      for(let i=0;i<3;i++){
        const z=a.z+a.d-i*.532-.097,u=floor(x),v=floor(z)
        if(!lawn.has(at(u,v))||occupied.has(v*W+u))continue
        const y=surface(world,u,v)
        place('flowers',x,y-.021,z,.73+.33*rand(),rand()*6)
        shrub(patches.get(y),x,0,z,.309+.034*i,z*1.391)
      }
    }
  }
  // A stepping-stone path across the meadow to the oak.
  for(let i=0;i<9;i++){
    const x=39.88+.462*i,z=9.71-.317*i
    if(at(floor(x),floor(z))==='high'&&!occupied.has(floor(z)*W+floor(x)))
      round(i%2?0xd6b681:0xeed19e,x,1.776,z,.238,.057,.219,7,rot(i))
  }
  root.add(landscapePaint(finish('마을길과 징검돌')))
  for(const [height,plants] of patches){
    const mesh=landscapePaint(plants.finish('길가 꽃과 관목'),true)
    mesh.position.y=height
    mesh.material.defines.VERGE_PLANTS=1
    root.add(mesh)
  }
  for(const [id,list] of placements){
    const src=prop(id),mesh=new T.InstancedMesh(src.geometry,src.material,list.length)
    mesh.name=id
    if(time&&id==='shoal')swimming(mesh,time)
    mesh.castShadow=id==='pine'||id==='flowers';mesh.receiveShadow=true
    list.forEach((m,i)=>mesh.setMatrixAt(i,m))
    root.add(mesh)
  }
  return root
}
