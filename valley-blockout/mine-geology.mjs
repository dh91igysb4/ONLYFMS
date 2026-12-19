import * as T from 'three'
import {workshop} from './hall.mjs'
import {randomStream} from './scenery.mjs'
import {regionShape} from './region-shape.mjs'
import {bandOf} from '../src/games/fishing/mine/data.ts'

// Dominant bed, cooling joint, pale fragments, calcite, quartz and termination.
// The colours follow the three pickaxe bands and their underground lakes.
const strata=[
  [0x485670,0x354457,0x6a8293,0x70a4b4,0x34d6ef,0xb4ffff],
  [0x634f76,0x47385c,0x927594,0xac86bc,0xd279ff,0xffc6ff],
  [0x684354,0x49323f,0x976154,0xc6836e,0xff7130,0xffdc72]
]
const {sin,cos,PI,pow,min,max,abs}=Math,TAU=2*PI

function piece(k,p,indices,tint,x,y,z,ao,finish=6){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setIndex(indices);g.computeVertexNormals()
  k.piece(g,tint,x,y,z,1,1,1,undefined,finish,i=>ao[i])
}

// One watertight loft. Keep the split in the same place around the entire
// perimeter so it cuts both the sill and the crown, even in a clay render.
function loft(k,tint,x,y,z,angles,profile,section,bottom,top){
  const p=[],indices=[],ao=[],n=angles.length
  for(let j=0;j<profile.length;j++)for(let i=0;i<n;i++){
    const [u,v,w,light]=section(angles[i],...profile[j],j)
    p.push(u,v,w);ao.push(light)
    if(j){
      const a=j*n+i,b=j*n+(i+1)%n
      indices.push(a-n,a,b,b,b-n,a-n)
    }
  }
  const core=p.length/3,last=core-n
  p.push(...bottom,...top);ao.push(.42,1.09)
  for(let i=0;i<n;i++){
    const j=(i+1)%n
    indices.push(core,i,j,core+1,last+j,last+i)
  }
  piece(k,p,indices,tint,x,y,z,ao)
}

function block(k,r,p,x,z,w,d,foot,top,detail=1,tint=p[0],shelf=false){
  const height=top-foot,phase=r()*TAU
  const n=detail?11:7,angles=[]
  const fault=.32+.25*r(),yaw=.36+r()*2.24
  const tilt=.067*sin(phase),shift=.062*cos(phase)
  const cut=detail&&!shelf
  if(cut)angles.push([yaw-.096,0],[yaw,.24],[yaw+.069,0])
  for(let i=0;i<n;i++){
    const a=yaw+.134+(TAU-.29)*(i+r()*.39)/n
    angles.push([a,0])
  }
  // Subdivide the same silhouette for the master, keeping the random
  // stream and all of the surrounding boulders identical on both meshes.
  if(k.master)for(let i=angles.length-1;i>0;i--){
    if(angles[i][1]||angles[i-1][1])continue
    angles.splice(i,0,[(angles[i][0]+angles[i-1][0])*.5,0])
  }
  const outline=angles.map(([a,crack])=>{
    const u=cos(a),v=sin(a)
    const shape=(.934+.059*sin(3*a+phase)+.047*cos(5*a-phase))/pow(u**4+v**4,.217)
    const edge=.083*cos(4*a+phase)+.057*sin(7*a-phase)
    return [shape*u,shape*v,edge,crack]
  })
  // Rain and iron-rich seepage undermine the soft layer below the overhang.
  const profile=detail?[
    [0,.947,.37],[.126,1.041,.71],[fault-.046,.968,.82],[fault,.856,.36],
    [fault+.045,1.007,.65],[.803,.95,.99],[.935,.909,1.05],[.984,.821,1.18],[1,.637,1.08]
  ]:[[0,.989,.49],[.38,1,.76],[.832,.878,.94],[1,.675,1.04]]
  const shade=.85+r()*.26
  loft(k,tint,x,foot,z,outline,profile,([u,v,edge,crack],t,rad,light)=>{
    const s=rad+edge*(t-.38)-crack*(.52+.55*t)
    const strataDip=height*min(t,.39)*(.163*u-.1*v+edge)
    const y=height*t+(shelf?0:strataDip)
    return [w*(u*s+tilt*t),y,d*(v*s+shift*t),light*shade*(1-2.12*crack+.42*edge)]
  },[0,0,0],[tilt*w,height,shift*d])
}

// Broken sheets of slate spill out from the lowest course. Smaller slivers
// have an offset high point and a broad flat cleavage face.
function talus(k,r,p,x,y,z,s){
  const a=r()*TAU,n=6
  const ring=Array.from({length:n},(_,i)=>{
    const v=(i+.3*r())*TAU/n
    return [cos(v),sin(v),r()*.17]
  })
  if(k.master)for(let i=n-1;i>=0;i--){
    const [x,z,t]=ring[i],[u,v,h]=ring[(i+1)%n]
    ring.splice(i+1,0,[(x+u)*.537,(z+v)*.537,(t+h)*.45])
  }
  const d=.47+.41*r(),h=.38+r()*.79
  loft(k,r()<.43?p[2]:p[1],x,y,z,ring,[[0,1],[.68,.9],[1,.57]],([u,v,t],b,radius)=>{
    const m=s*(radius-t)
    return [(u*cos(a)-v*d*sin(a))*m,s*b*h*(1+.25*u-t),
      (u*sin(a)+v*d*cos(a))*m,.61+.52*b]
  },[0,0,0],[0,s*h,0])
}

// The six prism faces meet separate rhombohedral termination planes. Each
// prism has a real axis and keeps its thickness as it fans away from the bed.
function vein(k,r,p,x,y,z,size,lights){
  const base=r()*TAU
  for(let j=0;j<8;j++){
    const a=base+2.4*j,th=j?.32+.56*r():.07+.11*r()
    const rad=j?.15+.14*r():0,u=cos(a),v=sin(a)
    const h=j?.36+.42*r():1,w=j?.071+.062*r():.16
    const cx=x+size*u*rad,cz=z+size*v*rad
    const rim=[[],[],[],[]],phase=r()*.6
    const pos=(b,s,t)=>{
      const depth=w*s*sin(b),width=w*s*cos(b)
      const run=depth*cos(th)+t*sin(th)
      return [size*(u*run+v*width),size*(t*cos(th)-depth*sin(th)),size*(v*run-u*width)]
    }
    for(let i=0;i<6;i++){
      const b=phase+i*PI/3,cut=h-w*(i%2?1.36:.93)
      rim[0].push(pos(b,.72,-.04))
      rim[1].push(pos(b,1,.25*h))
      rim[2].push(pos(b,.96,cut))
      rim[3].push(pos(b,.158,h-.032))
    }
    for(let part=0;part<2;part++){
      const verts=[],indices=[],ao=[]
      for(let i=0;i<6;i++){
        const l=(i+1)%6,bright=.67+.26*cos(3.3*i+phase)
        const start=verts.length/3
        for(let b=part?2:0;b<=(part?3:2);b++){
          const k=verts.length/3
          verts.push(...rim[b][i],...rim[b][l])
          const dye=bright*[.14,.76,1.37,1.76][b]
          ao.push(dye,dye*(k%3?.96:.94))
          if(k>start)indices.push(k-2,k,k+1,k+1,k-1,k-2)
        }
        const c=verts.length/3
        verts.push(...(part?pos(0,0,h):pos(0,0,-.04)))
        ao.push(part?1.1:.12)
        if(part)indices.push(c,c-1,c-2)
        else indices.push(c,start,start+1)
      }
      piece(k,verts,indices,p[4+part],cx,y,cz,ao,9)
    }
    talus(k,r,p,cx,y-.063*size,cz,size*(.133+.103*r()))
  }
  lights?.push([x,y+.55*size,z,p[4],size*2.32])
}

// Water migrates down the flutes in a stalagmite's sides. Eccentric growth
// rings and pooled feet keep these visually separate from the quartz.
function spires(k,r,p,x,y,z,size){
  const phi=TAU*r()
  for(let i=0;i<4;i++){
    const a=phi+2.399*i,delta=i?.244*size:0
    const s=size*(i?.26+.39*r():1),radius=s*(.159+.064*r())
    const n=k.master?20:9
    const ring=Array.from({length:n},(_,j)=>TAU*j/n)
    const profile=[[0,1.88,.39],[.107,1.41,.68],[.2,1.25,.89],[.23,1.08,.73],
      [.43,.86,.92],[.57,.84,1.1],[.611,.69,.87],[.884,.48,1.14],[.982,.29,1.23],[1,.147,1.21]]
    loft(k,i?p[2]:p[3],x+delta*cos(a),y,z+delta*sin(a),ring,profile,(b,t,w,ao)=>{
      const groove=sin(a+4*b+.51*t),d=w*radius*(1+.17*groove)
      return [d*cos(b)+radius*t*.35,s*t+.019*s*sin(3*b)*sin(PI*t),d*sin(b),ao+.17*groove]
    },[0,0,0],[radius*.35,s*1.009,0])
  }
}

export function cliff(k,band=0){
  const p=strata[band],r=randomStream(152)
  block(k,r,p,-.35,-.35,1.07,.78,0,2.74)
  block(k,r,p,.67,.104,.73,.74,0,2.04,1,p[1])
  block(k,r,p,-.45,.54,.89,.55,0,1.07)
  for(let i=0;i<16;i++)talus(k,r,p,2.7*r()-1.35,0,.84+.37*r(),.12+.28*r())
}
export function crystal(k,band=0){
  const p=strata[band],r=randomStream(2178)
  block(k,r,p,0,0,.637,.522,0,.32)
  vein(k,r,p,0,.211,0,1.23)
}
export function flowstone(k,band=0){
  const p=strata[band],r=randomStream(1484)
  spires(k,r,p,0,0,0,1.57)
  for(let i=0;i<8;i++)talus(k,r,p,.49*sin(2.4*i),0,.49*cos(2.4*i),.17+.17*r())
}

// Give the quartz a pale luminous interior without sorting overlapping prisms.
// The damp seam is confined to rock at the level of the walkable floor.
function mineralFinish(mat){
  const base=mat.onBeforeCompile
  mat.customProgramCacheKey=()=>'mine-geology'
  mat.onBeforeCompile=(shader,renderer)=>{
    base(shader,renderer)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        if(coating==9.){
          roughnessFactor=.212;
          totalEmissiveRadiance+=diffuseColor.rgb*.39;
        }else if(coating==6.){
          float trace=pigment(localP.xz*4.+vec2(0.,.4*localP.y));
          float seep=1.-smoothstep(.74,1.28,localP.y-.52*trace);
          // Slightly angled quartz bands break through vertical weathering
          // streaks. Let the finest strata dissolve in the distant view.
          float fold=dot(localP,vec3(.136,1.,-.261))+.074*trace;
          float runoff=pigment(vec2(1.6*localP.x+localP.z,.54*fold));
          float band=abs(fract(fold*.761+.318*runoff)-.5);
          float seam=1.-smoothstep(.004,.024+.48*footprint,band);
          float flake=smoothstep(.37,.78,runoff);
          diffuseColor.rgb*=1.-.29*seep-.16*flake+.081*trace;
          diffuseColor.rgb+=vec3(.074,.098,.114)*seam*flake*closeDetail;
          roughnessFactor=mix(roughnessFactor,.232,max(seep,.68*flake));
        }`)
      .replace('#include <opaque_fragment>',`
        if(coating==6.||coating==9.){
          float reflected=pow(1.-saturate(dot(normal,geometryViewDir)),3.);
          outgoingLight+=diffuseColor.rgb*reflected*(coating==9.?.57:.12);
        }
        #include <opaque_fragment>`)
  }
}

// The wheelsets, track and elevator don't shear with the walls. Trim a
// whole rock against one face of the *projected* opening, never one vertex
// at a time against arbitrary sides. An edge cannot cross the empty span.
function fitOpening(shape,g,part,slot){
  const {x,z,hx,hz}=slot,a=g.attributes.position
  const [u,v]=shape.point(part.x,part.z)
  const dx=u-x,dz=v-z
  const along=abs(dx)-hx>abs(dz)-hz
  const sign=(along?dx:dz)<0?-1:1
  const bound=along?hx:hz
  for(let i=part.start;i<part.end;i++){
    let [p,q]=shape.point(a.getX(i),a.getZ(i))
    if(part.rail===slot.rail&&part.rail){
      // Keep the rock that actually carries the two girders rigid as well.
      p=x+a.getX(i)-slot.rail.x-.5
      q=z+a.getZ(i)-slot.rail.z-.5
    }else{
      const distance=(along?p-x:q-z)*sign
      if(distance>=bound)continue
      const push=(bound-distance)*sign*.984
      if(along)p+=push
      else q+=push
    }
    const [sx,sz]=shape.inverse(p,q)
    a.setX(i,sx);a.setZ(i,sz)
  }
}

// A small upstream setback keeps the rigid sleepers over the ledge on the
// outer bend where the world-space path passes closest to the cart.
export const railInset=id=>id==='cave'?.45:.17

// Lower the stream-cut lips at the spring outlet, entry sill, and the two
// fire pools. This deforms both the masonry and any attached mineral glow.
const cutaways=[
  [20,10.2,7,2.6,.227],[17.5,33.6,4,3.3,.517],
  [23.4,35.2,3.36,3.65,.28],[30.5,23.85,3.8,3.3,.517]
]
const hoistCut=[[10,19,6,5,.227]]
function eroded(cuts,x,y,z){
  if(y<.67)return y
  let weight=1
  for(const [cx,cz,w,d,keep] of cuts){
    const u=(x-cx)/w,v=(z-cz)/d
    if(u*u+v*v>=1)continue
    weight=min(weight,keep+(1-keep)*T.MathUtils.smoothstep(Math.sqrt(u*u+v*v),.32,1))
  }
  return .67+(y-.67)*weight
}

export function geology(world,scene,time,lights,shelves=[],braces=[]){
  const {id,tiles}=world,H=tiles.length,W=tiles[0].length
  const floor=id==='cave'?0:Number(id.slice(4))
  // At ladder landings the quarry floor cuts a shallow viewing notch.
  // Keep the north face high behind the lift and never erode a rail bed.
  const descent=world.items.find(a=>a.kind==='gate'&&a.name==='사다리'&&a.quiet)
  const cuts=floor===40?[...hoistCut]:floor?[]:[...cutaways]
  if(descent)cuts.push([descent.x+.5,descent.z+2.65,4.1,3.8,.143])
  if(floor&&tiles[2][2]==='stone')cuts.push([1.3,6.23,4.3,4.68,.15])
  const firstLight=lights.length
  const palette=z=>strata[floor?bandOf(floor)-1:z<10?2:z<21?1:0]
  const r=randomStream(5614+301*floor),patches=new Map(),nearby=[]
  const wall=(x,z)=>(tiles[min(H-1,z)]?.[x]??'cavern')==='cavern'
  const gates=world.items.filter(a=>a.kind==='gate')
  const shape=regionShape(id)
  const slots=[...gates,...shelves].map(a=>{
    const [x,z]=shape.point(a.x+.5,a.z+.5)
    if(a.kind!=='gate')return {x,z:z-railInset(id),hx:2.439,hz:.707,rail:a}
    return {x,z,hx:floor?.547:1.156,hz:floor?.55:.919}
  })
  for(const [cx,cz,width] of braces){
    const [x,z]=shape.point(cx,cz)
    // Cut the recess through the rock behind the lintel; leave the ends
    // let into the wall. Set the lamp hooks clear of the cheeks as well.
    slots.push({x,z:z+.141,hx:width*.5+.18,hz:.444,lintel:true})
  }
  const gate=(x,z)=>gates.some(a=>z===a.z&&abs(x-a.x)<(floor?1:2))
  const shelf=(x,z)=>shelves.some(a=>abs(x-a.x)<=2&&z===a.z)
  const margin=(x,z)=>wall(x,z)&&!gate(x,z)&&!shelf(x,z)
  function kit(x,z){
    // Localised patches can enter the occlusion pass independently. Keep the
    // distant apron outside the raycast set.
    const key=x==null?'apron':Math.floor(x/6)+','+Math.floor(z/6)
    if(!patches.has(key)){
      const k=workshop(),write=k.piece
      let start=0
      k.parts=[]
      k.piece=(g,c,x,y,z,...args)=>{
        const end=start+g.attributes.position.count
        k.parts.push({x,z,start,end,rail:k.rail})
        start=end
        write(g,c,x,y,z,...args)
      }
      patches.set(key,k)
    }
    return patches.get(key)
  }
  const used=new Set(),key=(x,z)=>x+64*z
  const dirs=[[0,1],[1,0],[-1,0],[0,-1]]
  for(let z=0;z<H+3;z++)for(let x=0;x<W;x++){
    if(!margin(x,z)||used.has(key(x,z)))continue
    const face=dirs.find(([i,j])=>!wall(x+i,z+j)||gate(x+i,z+j)||shelf(x+i,z+j))
    if(!face)continue
    const [dx,dz]=face,tx=abs(dz),tz=abs(dx)
    // Combine adjacent rim cells into irregular courses along the wall.
    let span=1
    const target=1+Math.floor(r()*3.55)
    while(span<target){
      const u=x+tx*span,v=z+tz*span
      if(used.has(key(u,v))||!margin(u,v)||wall(u+dx,v+dz))break
      used.add(key(u,v));span++
    }
    const k=kit(x,z),p=palette(z),cx=x+.5+tx*(span-1)/2,cz=z+.5+tz*(span-1)/2
    const front=dz<0||!wall(x,z-1)
    const tall=dz>0&&!shelf(x,z+1),door=gate(x,z+1)
    const h=door?3.96:front?1.73+.39*r():1.97+.82*r()+(tall?.57:0)
    const w=tx?span*.51+.174:.78,d=tz?span*.51+.174:.78
    const u=cx-dx*.157,v=cz-dz*.157
    block(k,r,p,u,v,w,d,-.219,h,1,r()<.29?p[1]:p[0])
    // A talus cone forms under a fault, leaving an intact shoulder beside it.
    for(let j=0;j<3*span;j++){
      const shift=(r()-.5)*span,reach=.456+.21*r()
      const sx=cx+dx*reach+tx*shift,sz=cz+dz*reach+tz*shift
      let wet=false
      for(let j=Math.floor(sz-.82);j<=sz+.82;j++)for(let i=Math.floor(sx-.82);i<=sx+.82;i++){
        if(['cavepool','crystal','lava'].includes(tiles[j]?.[i]))wet=true
      }
      talus(k,r,p,sx,wet?-.099:.536,sz,.076+r()**2*.252)
    }
    const environment=r()
    if(front||door||shelf(x+dx,z+dz)||gate(x+dx,z+dz))continue
    if(environment<.214){
      vein(k,r,p,u,h-.107,v,.761+.625*r(),lights)
    }else if(environment<.38){
      spires(k,r,p,u,h-.135,v,1.06+r()*.96)
    }
  }

  // Broad, stepped backs behind the walkable rim. Distance is measured in
  // logical space before the map warp so even the narrow mine passages work.
  const clearance=(x,z)=>{
    let distance=7
    for(let j=Math.floor(z)-6;j<=z+6;j++)for(let i=Math.floor(x)-6;i<=x+6;i++){
      if(wall(i,j)&&!shelf(i,j))continue
      const dx=max(0,abs(x-i-.5)-.5),dz=max(0,abs(z-j-.5)-.5)
      distance=min(distance,Math.sqrt(dx*dx+dz*dz))
    }
    return distance
  }
  for(let z=-5;z<H+5;z+=1.83)for(let x=-5;x<W+5;x+=2.13){
    const u=x+r()*1.59,v=z+r()*1.65,dist=clearance(u,v)
    if(dist<1.06||dist>6.5&&r()<.63)continue
    const k=dist<5.4?kit(u,v):kit(),p=palette(v)
    const top=2.38+.54*sin(.74*u-.32*v)+1.42*r()+min(1,dist*.11)
    const size=min(dist*.9,1.23+r()*1.04)
    const detail=dist<3.2
    block(k,r,p,u,v,size,size*.934,.53,top,detail,detail&&r()>.6?p[0]:p[1])
    const q=r()
    if(q<.054&&dist<5)vein(k,r,p,u,top-.072,v,1.04+.67*r(),lights)
    else if(q<.155&&detail)spires(k,r,p,u,top-.14,v,1.64+r()*.95)
  }
  for(const rail of shelves){
    const {x,z}=rail
    const k=kit(x,z),p=palette(z)
    k.rail=rail
    // Keep the rail bed level under the entire trestle.
    for(let i=-1;i<=1;i++){
      block(k,r,p,x+.5+1.618*i,z+.5,1.11,.748,.15,1.824,1,p[1],true)
    }
    // Shallow cut-stone kerb. The weight transfers into the underlying
    // irregular courses even where a weathered section has lost its cap.
    const bed=[[2.38,.341],[2.27,.547],[1.1,.569],[.58,.541],[-.16,.576],
      [-1.38,.546],[-2.292,.568],[-2.38,.369],[-2.38,-.371],[-2.299,-.573],
      [-1.19,-.566],[0,-.544],[1.42,-.55],[2.307,-.574],[2.38,-.392]]
    loft(k,p[0],x+.5,1.491,z+.5,bed,[[0,.94,.56],[.249,1,.87],[.29,.985,1]],
      ([u,v],h,s,c)=>[u*s,h,v*s,c],[0,0,0],[0,.29,0])
    k.rail=null
  }
  for(let i=firstLight;i<lights.length;i++){
    const [x,y,z]=lights[i]
    lights[i][1]=eroded(cuts,x,y,z)
  }
  for(const [key,k] of patches){
    const mesh=k.finish('갱도 암반')
    mesh.userData.terrain=true
    mineralFinish(mesh.material)
    const g=mesh.geometry,a=g.attributes.position
    if(key!=='apron'){
      // Never let a spur protrude to the centre of a free tile, a lift or
      // a cart bed. The ground keeps its own continuous passability mask.
      let partIndex=0
      for(let i=0;i<a.count;i++){
        while(k.parts[partIndex].end<=i)partIndex++
        const y=a.getY(i),x=a.getX(i),z=a.getZ(i)
        if(!k.parts[partIndex].rail)a.setY(i,eroded(cuts,x,y,z))
        if(y<.84)continue
        const u=Math.floor(x),v=Math.floor(z)
        if(margin(u,v))continue
        const gateCell=gate(u,v),railCell=shelf(u,v)
        if(railCell&&y<1.85)continue
        const gap=gateCell||railCell?0:.126
        let distance=Infinity,x0=x,z0=z
        for(const [dx,dz] of dirs){
          const i=u+dx,j=v+dz
          if(!wall(i,j)||(railCell||gateCell)&&!margin(i,j))continue
          const d=dx?(x-u-.5)*dx:(z-v-.5)*dz
          const delta=max(0,.5-d-gap)
          if(delta<distance){
            distance=delta
            x0=x+dx*delta*.98;z0=z+dz*delta*.98
          }
        }
        a.setX(i,x0);a.setZ(i,z0)
      }
      for(const part of k.parts)for(const slot of slots){
        if(slot.lintel&&part.rail)continue
        if(abs(part.x-slot.x)>slot.hx+3.8||abs(part.z-slot.z)>slot.hz+3)continue
        fitOpening(shape,g,part,slot)
      }
      g.computeBoundingBox()
      const [x,z]=key.split(',').map(Number)
      mesh.userData.item={name:mesh.name,kind:'rock',x:6*x,z:6*z,w:6,d:6}
      nearby.push(mesh)
    }
    scene.add(mesh)
  }
  return nearby
}
