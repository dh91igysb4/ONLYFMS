import * as T from 'three'
import type {Body} from './anatomy.ts'
import type {Vec} from './constants.ts'
import {limit} from './constants.ts'

// Playable grass extends between the two goal frames in the existing school model.
const length=275.2*.21875
const half=length/2

export function turf(ground:T.Mesh,field:T.Group,coarse:boolean){
  if(Array.isArray(ground.material))return
  const mat=ground.material,prior=mat.onBeforeCompile.bind(mat)
  mat.customProgramCacheKey=()=> 'goalkeeper-grass'
  mat.onBeforeCompile=(s,r)=>{
    prior(s,r)
    s.vertexShader='varying vec2 turfXZ;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nturfXZ=position.xz;')
    // Reuse the campus detail atlas, which has filtered grass fibres in R and wear in A.
    s.fragmentShader='varying vec2 turfXZ;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 q=turfXZ-vec2(${field.position.x.toFixed(3)},${field.position.z.toFixed(3)});
      vec2 mid=vec2(q.x,q.y-${half.toFixed(4)});
      vec2 box=vec2(abs(q.x),${half.toFixed(4)}-abs(mid.y));
      if(box.x<16.95 && box.y>-1.87){
        vec4 patchA=texture2D(uDetail,q*.083);
        vec4 patchB=texture2D(uDetail,q*.37+vec2(.4,.7));
        float blade=texture2D(uDetail,vec2(q.x*1.58,q.y*.82)).r;
        float grain=.55*blade+.45*patchB.r;
        float band=sin((q.y+.026*(patchA.r-.5))*1.0436);
        float cut=smoothstep(-.035,.035,band);
        float wear=1.-smoothstep(.15,1.34,length(vec2(q.x*.36,(box.y-.78)*.72))+.51*(patchA.a-.5));
        float lightFalloff=1.-.24*smoothstep(10.,18.,box.x);
        vec3 sod=mix(vec3(.034,.193,.064),vec3(.058,.267,.091),cut);
        sod=mix(sod,vec3(.154,.174,.061),wear*(.25+patchB.a*.54));
        // Distances to touchline, boxes, penalty spot and arc, centre circle and corner arcs.
        float d=min(abs(max(box.x-15.9,-box.y)),abs(mid.y));
        d=min(d,abs(max(box.x-8.4,box.y-6.825)));
        d=min(d,abs(max(box.x-3.95,box.y-2.365)));
        float spot=length(box-vec2(0.,4.73));
        d=min(d,min(spot-.065,max(abs(spot-3.12),6.85-box.y)));
        d=min(d,min(abs(length(mid)-3.94),length(mid)-.074));
        if(box.x<15.9 && box.y>0.)d=min(d,abs(length(box-vec2(15.9,0.))-.61));
        float aa=max(.006,.65*fwidth(d));
        float paint=1.-smoothstep(.046-aa,.046+aa,d+.016*(grain-.5));
        sod=mix(sod,vec3(.76,.82,.72),paint*(.84+.16*patchB.a));
        diffuseColor.rgb=sod*lightFalloff*(.38+grain*.92+patchA.a*.32);
      }`)
  }
  // Short triangular tufts catch the light from the pitch cameras, in one static draw.
  const random=seeded(1843)
  const n=coarse?5200:18500
  const pos:number[]=[],colors:number[]=[]
  for(let i=0;i<n;i++){
    const x=random()*16-8,z=random()*11-.55
    if(Math.abs(z)<.07||Math.abs(Math.max(Math.abs(x)-3.95,z-2.365))<.07||Math.abs(z-6.825)<.07)continue
    const w=.003+.006*random(),h=.009+.018*random(),bend=Math.sin(z*1.0436)*.009
    const k=(.48+.57*random())*(bend<0?.86:1)
    for(const sign of [-1,1]){
      pos.push(x-w,.001,z,x+w,.001,z,x+sign*w*1.5,h,z+bend)
      colors.push(.016,.079,.025,.018,.107,.026,.116*k,.38*k,.074*k)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const tufts=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  field.add(tufts)
}

function seeded(state:number){
  return ()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
}

// Low temporary bleachers at the edges of the training pitch. One batch per mesh type.
export function terraces(field:T.Group,coarse:boolean){
  const random=seeded(9578)
  const metal=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.72}),320)
  const fans=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial(),8800)
  const o=new T.Object3D(),color=new T.Color()
  metal.count=fans.count=0
  function place(mesh:T.InstancedMesh,side:number,x:number,y:number,z:number,w:number,h:number,d:number,c:number,k=1){
    o.position.set(side?x*side:z,y,side?z:x)
    o.scale.set(side?w:d,h,side?d:w)
    o.updateMatrix()
    mesh.setMatrixAt(mesh.count,o.matrix)
    mesh.setColorAt(mesh.count++,color.setHex(c).multiplyScalar(k))
  }
  const shirts=[0x7154b2,0x43316f,0x4c528b,0xb1bdc4,0x282943,0x533887,0x355074,0x818399,0x934659]
  const skin=[0xd39776,0x94664d,0xc48962,0xe2ba92]
  for(const side of [-1,1,0]){
    const sections=side?[0,1,2,3,4]:[0,1,2]
    for(const section of sections){
      const centre=side?6.1+section*11.4:(section-1)*10.8
      const base=side?17.55:length+3
      const rows=coarse?4:6
      for(let row=0;row<rows;row++){
        const x=base+row*.76,y=.87+row*.41
        place(metal,side,x,y*.5,centre,.81,y,10.72,0x24293b)
        place(metal,side,x-.41,y-.045,centre,.05,.095,10.7,0x687087)
        for(let i=0;i<18;i++){
          if(random()<.10)continue
          const z=centre+(i-8.5)*.576+random()*.10
          const top=y+.74+random()*.18
          const bright=(.51+.5*random())*(1-row*.065)
          place(fans,side,x,y+.38,z,.20,(top-y)*.54,.29,shirts[Math.floor(random()*shirts.length)],bright)
          place(fans,side,x-.052,top,z,.124,.154,.124,skin[Math.floor(random()*skin.length)],bright)
          place(fans,side,x-.028,top+.079,z,.131,.103,.131,0x251e24,bright)
          if(!coarse&&random()<.13){
            place(fans,side,x-.24,top+.04,z+.248,.067,.33,.076,0xc39177,bright)
          }
        }
      }
      const rear=base+rows*.76
      for(const dz of [-5,5])place(metal,side,rear,2.86,centre+dz,.14,5.72,.14,0x292e43)
      place(metal,side,rear-1.58,5.7,centre,4.05,.2,10.8,0x202539)
      place(metal,side,rear-3.56,5.45,centre,.13,.28,10.8,0x5a6384)
      place(metal,side,rear-3.56,5.31,centre,.15,.04,10.8,0xc3e7ef)
    }
  }
  field.add(metal,fans)
  return {metal,fans,dispose(){metal.dispose();fans.dispose()}}
}

// Soft local occlusion complements the directional light's real shadow map.
export function contactShadows(field:T.Group){
  const mat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,color:0x021510})
  mat.onBeforeCompile=s=>{
    s.vertexShader='attribute float opacityScale; varying float strength; varying vec2 shadowUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshadowUV=uv*2.-1.;strength=opacityScale;')
    s.fragmentShader='varying float strength; varying vec2 shadowUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float fade=max(0.,1.-dot(shadowUV,shadowUV));
      diffuseColor.a*=fade*fade*strength;`)
  }
  const batch=new T.InstancedMesh(new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),mat,16)
  const alphaScale=new T.InstancedBufferAttribute(new Float32Array(16),1)
  batch.geometry.setAttribute('opacityScale',alphaScale)
  const matrix=new T.Matrix4()
  batch.frustumCulled=false
  field.add(batch)
  function patch(point:Vec,w:number,d:number,alpha:number){
    if(alpha<=.01)return
    matrix.makeScale(w,1,d)
    matrix.setPosition(point.x,.012,point.z)
    batch.setMatrixAt(batch.count,matrix)
    alphaScale.setX(batch.count++,alpha)
  }
  function actor(body:Body){
    patch(body.hip,.81,.62,limit(.51-.22*body.hip.y))
    for(const leg of body.legs)patch(leg.end,.185,.33,limit(.83-1.7*leg.end.y))
    patch(body.chest,.51,.39,limit(.60-.62*body.chest.y))
  }
  function draw(ball:Vec,keeper:Body,striker?:Body,support?:Body){
    batch.count=0
    actor(keeper)
    if(striker)actor(striker)
    if(support)actor(support)
    for(const arm of keeper.arms)patch(arm.end,.20,.19,limit(.56-1.9*arm.end.y))
    const width=.14+.13*ball.y
    patch(ball,width,width,.88/(1+ball.y*1.9))
    batch.instanceMatrix.needsUpdate=alphaScale.needsUpdate=true
  }
  return {draw,dispose:()=>batch.dispose()}
}
