import * as T from 'three'
import {markBlade} from './flora-paint.mjs'

const {sin,cos,PI}=Math,tau=PI*2
const V=(...p)=>new T.Vector3(...p)
const turn=(a,b=0,c=0)=>new T.Quaternion().setFromEuler(new T.Euler(-b,a,c,'YXZ'))
const spiral=PI*(3-Math.sqrt(5))

function sculpt(vertices,triangles){
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  shape.setIndex(triangles)
  shape.computeVertexNormals()
  return shape
}

// Bellied toward the tip on petals, folded over a central vein on leaflets.
// Both the face and the underside are modelled to read against the sky.
function blade(petal=false,curled=false){
  const t=petal?.68:.42,h=curled?.34:.19,end=curled?-.25:petal?.51:.09
  const contour=[[0,0,0],[-1,.02,t],[-.64,end+.098,.9],[0,end,1],[.66,end+.05,.88],[1,.01,t]]
  if(!petal){contour.splice(4,1);contour.splice(2,1)}
  const n=contour.length,indices=[]
  for(let j=0;j<n;j++)indices.push(n,j,(j+1)%n,n+1,(j+1)%n,j)
  return markBlade(sculpt([...contour.flat(),0,h,t,0,-.104,t],indices))
}
const petal=blade(true),lance=blade(),frond=blade(false,true)
export function sprout(k,tint,x,y,z,angle,rise,length,width,tilt=0,curled=false){
  k.piece(curled?frond:lance,tint,x,y,z,width,length*.46,length,turn(angle,rise,tilt))
}

export function bloom(k,c,x,y,z,r,direction,lean){
  const axis=turn(direction,-lean)
  for(let j=0;j<5;j++){
    const q=axis.clone().multiply(turn(j*tau/5,.16+.1*sin(j*4),.086))
    k.piece(petal,c,x,y,z,r*.433,r*.4,r,q)
  }
  const center=V(0,r*.209,0).applyQuaternion(axis)
  k.leaf(0xffc553,x+center.x,y+center.y,z+center.z,.29*r,.236*r,.29*r,axis)
}

// Sweep a tapered section along a branch. Transport its cross section so
// elbows, root buttresses and forks aren't stacks of intersecting cylinders.
export function limb(k,c,path,segments=6){
  // Cut the kink at a major fork while preserving its start, tip and taper.
  if(segments>=6&&path.length>=4&&k.landscape!=='far'){
    const curve=[path[0]]
    for(let i=1;i<path.length-1;i++){
      for(const d of [-1,1])curve.push(path[i].map((v,j)=>.76*v+.24*path[i+d][j]))
    }
    curve.push(path.at(-1))
    path=curve
  }
  const vertices=[],triangles=[]
  let tangent=V(0,1,0),axis=V(1,0,0)
  const last=path.length-1
  for(let i=0;i<=last;i++){
    const next=V(...path[Math.min(i+1,last)]).sub(V(...path[Math.max(0,i-1)])).normalize()
    axis.applyQuaternion(new T.Quaternion().setFromUnitVectors(tangent,next))
    tangent=next
    const cross=tangent.clone().cross(axis)
    const [x,y,z,r]=path[i]
    for(let j=0;j<segments;j++){
      const a=j*tau/segments
      const d=r*(1+.089*cos(a*3+.3*i)+.035*cos(a*5))
      const point=V(x,y,z).addScaledVector(axis,d*cos(a)).addScaledVector(cross,d*sin(a))
      vertices.push(...point.toArray())
      const u=i*segments+j,v=i*segments+(j+1)%segments
      if(i)triangles.push(u-segments,v-segments,u,u,v-segments,v)
    }
  }
  for(let i=1;i<segments-1;i++){
    const end=segments*last
    triangles.push(0,i+1,i,end,end+i,end+i+1)
  }
  k.piece(sculpt(vertices,triangles),c,0,0,0)
}

// Lobes rise at different rates around the rim of each branch pad. Shared
// stations give a continuous, smooth normal and keep the undercut visible.
function tuft(phase,n,rings){
  const points=[0,-.83,0],indices=[]
  for(let j=1;j<=rings;j++){
    const f=j/(rings+1),lat=PI*(f-.5)
    for(let i=0;i<n;i++){
      const a=tau*i/n+.35*f
      const billow=.111*sin(3*a+phase)+.078*cos(5*a-.8*phase)
      const r=cos(lat)*(1.049+billow+.093*sin(4*lat+phase))
      points.push(sin(a)*r+.094*f,sin(lat)+billow*.93,cos(a)*r)
      const u=1+n*(j-1)+i,v=1+n*(j-1)+(i+1)%n
      if(j===1)indices.push(0,v,u)
      else indices.push(u-n,v-n,u,v-n,v,u)
      if(j===rings)indices.push(u,v,rings*n+1)
    }
  }
  points.push(.12,1,0)
  return sculpt(points,indices)
}
const bud=tuft(.381,5,2)
const tufts=[tuft(.6,7,2),tuft(.19,10,3),tuft(4.4,12,4),tuft(2,15,5)]
// The curled leaves at the end of each shoot lie almost flat against the
// parent tuft. Offset the paired lobes to break up the outline from above.
function figLeaf(){
  const outline=[[0,0,0],[-.72,.113,.18],[-1,.132,.43],[-.68,.107,.548],
    [-.817,.067,.719],[-.354,-.021,.837],[-.019,-.146,1],[.486,.033,.784],
    [.761,.052,.695],[.673,.089,.548],[.967,.121,.439],[.611,.117,.192]]
  const n=outline.length,index=[]
  for(let j=0;j<n;j++)index.push(n,j,(j+1)%n,n+1,(j+1)%n,j)
  return markBlade(sculpt([...outline.flat(),-.023,.286,.527,.012,-.067,.416],index))
}
const fig=figLeaf()
export function leaflet(k,c,x,y,z,a,lift,length,width,tilt=0){
  k.piece(fig,c,x,y,z,width,length*.72,length,turn(a,lift,tilt))
}

const pink=[0x974662,0xc45273,0xe5788e,0xf48f9d,0xffb9b7,0xffe5d5]
const spring=[0x244b37,0x326f49,0x508d4d,0x6da454,0x8dbd66,0xa5c874]
const greens=[0x21423a,0x2a6246,0x427f4f,0x5f9b59,0x7cb467,0x9bc67b]
const needles=[0x1f3d41,0x265248,0x367258,0x50925e,0x7dad5e,0x9bc66d]

// Different leaf spread and a staggered flower stem keep the path's
// edge irregular even where the planter itself follows a straight lane.
export function shrub(k,x,y,z,r,phase,flower=0){
  const palette=[0x488749,0x629c51,0x80b658,0x98bc5d]
  k.piece(tufts[0],0x408043,x,y+.37*r,z,r*.92,r*.71,r*.86,turn(phase))
  for(let i=0;i<4;i++){
    const a=i*spiral+phase
    leaflet(k,palette[i],x,y+r*.68,z,a,.39+.29*cos(a*3.17),
      r*(1.21+.23*sin(a*.938)),r*.482,.29*sin(a))
  }
  if(flower)bloom(k,flower,x+sin(phase)*.23*r,y+1.28*r,z+cos(phase)*.23*r,
    r*.543,phase,.661+.296*cos(phase))
}

// A leader, a set of secondary buds and a few broad terminal leaf sprays.
// At a distance only the curled outline matters. Keep the same main buds.
export function cluster(k,p,x,y,z,r,count,detail=1,flowers=false){
  const {rand}=k,far=k.landscape==='far'
  k.piece(far?tufts[0]:tufts[detail+1],p[1],x,y-.056*r,z,r*.92,r*.76,r*.92,turn(y))
  for(let j=0;j<count;j++){
    const a=j*spiral+.74*x,t=(j+.21)/count,level=Math.min(3,1+Math.floor(t*3.2))
    const reach=(.746+.086*cos(a*2.84))*r*Math.sqrt(1-t*t)
    const u=x+sin(a)*reach,v=z+cos(a)*reach,b=y+(t-.32)*r
    const span=r*(.38+rand()*.165)
    k.piece(far?bud:tufts[detail],p[level],u,b,v,span,.839*span,.941*span,turn(a,t*.31-.17,sin(4*a)*.19))
    const px=u+sin(a)*span*.229,py=b+span*.54,pz=v+cos(a)*span*.229
    const shade=Math.min(5,level+1+(j%3===2?1:0))
    if(far){
      // Preserve the crown silhouette and the random sequence for its next
      // branch. Each paired shoot becomes one small mass viewed from afar.
      k.leaf(p[shade],px+.192*span*sin(a),py+.153*span,pz+.192*span*cos(a),
        span*.667,span*.331,span*.688,turn(a,.139))
    }else if(flowers&&j%2===0){
      bloom(k,p[shade],px,py,pz,span*.803,a,1.05-t*.69)
    }else{
      const offset=.47*sin(a*3.813)
      const rise=.083+.32*t+.213*cos(a+.6)
      const yaw=a+offset
      leaflet(k,p[shade],px,py,pz,yaw,rise,span*1.049,.52*span,.33*offset)
      if(j%3||detail>1)leaflet(k,p[level+1],u,b+.583*span,v,yaw+1.257,
        rise-.071,span*.94,span*.446,-.31)
      if(detail===2&&j%2)leaflet(k,p[level+1],u,b+.53*span,v,yaw-1.069,
        rise-.101,span*.82,span*.437,.43)
      // A short fork spills under the main spray. Use the same phase as
      // the parent to preserve shoot positions across detail levels.
      if(j%3===0){
        const dx=u+.65*span*sin(a),dz=v+.65*span*cos(a)
        sprout(k,p[level+1],dx,b,dz,a-.38,rise-.54,1.03*span,.242*span,.48,true)
        sprout(k,p[shade],dx,b,dz,a+.251,rise-.17,.89*span,.209*span,-.27)
      }
    }
  }
}

const bark=0x844b30,husk=0x633626
export function flares(k,scale=1,ground=0){
  const {rand}=k
  for(let j=0;j<6;j++){
    const a=j*spiral+.17*rand(),length=(.431+.178*rand())*scale
    if(k.landscape==='far'&&j%2)continue
    const point=(u,y,r)=>[u*length*sin(a+.35*u),ground+y*scale,u*length*cos(a+.35*u),r*scale]
    limb(k,j%3===2?husk:bark,[point(.11,.421,.14),point(.384,.169,.136),
      point(.68,.073,.096),point(1,-.031,.039)],5)
  }
}

export function shadeTree(k,style,scale=1,base=0){
  const {rand}=k,large=style===0,cherry=style===3
  const detail=k.landscape==='far'?0:k.landscape?1:2
  const p=cherry?pink:large?greens:rand()<.5?spring:greens
  const point=(x,y,z,r)=>[x*scale,y*scale+base,z*scale,r*scale]
  const lean=.036+.134*rand()
  flares(k,scale,base)
  limb(k,bark,[point(0,-.045,0,.324),point(.011,.254,0,.233),point(lean,.697,.043,.191),
    point(-.061,1.31,.076,.15),point(.103,1.76,.036,.12),point(-.024,2.33,0,.056)],detail===2?13:9)
  const n=large?11:7,phase=rand()*tau
  for(let j=0;j<n;j++){
    const a=j*spiral+phase
    const reach=(large?1.469:.898)*(.83+rand()*.36)
    const height=(large?1.849+.18*Math.max(0,cos(a)):1.66)+.53*rand()+.16*sin(a+.51)
    // The shelter tree is trained away from the walkway south of its planter.
    const u=sin(a)*reach*(large?1.18:1),v=cos(a)*reach*(large&&cos(a)>0?.79:1)
    const elbow=point(u*.606,height-.493,v*.597,.087)
    const fork=point(u*.77+.11*cos(a),height-.229,v*.821-.109*sin(a),.06)
    const tip=point(u,height,v,.021)
    const thick=large?.13:.116
    const origin=.67+.062*j
    limb(k,j%3===2?husk:bark,[point(lean-(origin-.67)*.29,origin,.039,thick),
      point(u*.373,origin+.247,v*.318,thick*.81),elbow,fork,tip],detail===2?8:6)
    const twig=point(.688*u-.265*cos(a),height+.056,.731*v+.26*sin(a),.023)
    if(detail)limb(k,bark,[[...elbow.slice(0,3),.058*scale],point(u*.63,height-.208,v*.619,.048),twig],5)
    const radius=(large?.819:.635)*scale
    cluster(k,p,...tip.slice(0,3),radius,large?14:7,detail,cherry)
    if(detail&&(large||j%3===1)){
      const [tx,ty,tz]=twig
      k.piece(tufts[detail],p[2],tx,ty,tz,radius*.596,radius*.476,radius*.612,turn(a))
    }
  }
  cluster(k,p,.073*scale,(large?2.659:2.331)*scale+base,.024*scale,
    scale*(large?1.1:.907),large?21:12,detail,cherry)
}

// Needles follow curved boughs, sagging at the root then curling at the end.
export function conifer(k,small=false,ice=false,x=0,z=0){
  const {rand,facade}=k
  const n=small?13:k.landscape?21:32,H=small?2.11:4.03
  const p=ice?[0x193e48,0x295764,0x3a7772,0x95b6c6,0xc3dfea,0xf5faff]:needles
  limb(k,bark,[[0,-.071,0,.207],[.028,H*.16,0,.156],[-.041,H*.623,.026,.098],[0,H*.938,0,.019]],8)
  for(let j=0;j<n;j++){
    const f=j/n,h=(.36+.58*f)*H
    const r=(1.107-.881*f)*(.82+rand()*.344)*(small?.791:1)
    const w=(.477-.253*f)*(small?.718:1)
    const c=ice?1:f<.36?1:f<.81?2:3
    facade(x,z,j*spiral+.126*rand())
    const q=turn(0,-.255-f*.45)
    const y=h-.076
    k.piece(tufts[k.landscape?0:1],p[c],0,y,r*.414,w,w*.885,r*.789,q)
    if(k.landscape==='far')continue
    for(let i=-1;i<=1;i++){
      sprout(k,p[c+1],i*w*.356,y+w*.48,r*.284,i*.461,-.22-f*.46,
        (.979-.19*Math.abs(i))*r,w*.571,-i*.346,true)
    }
    // Split the long outer edge into narrow, alternating terminal shoots.
    for(const sign of [-1,1]){
      const t=.74+.064*sign
      sprout(k,p[c+1],sign*w*.34,y-r*t*sin(.255+f*.45)*.63,r*t,
        sign*(.31+.16*f),-.46-.25*f+.22*sign,r*.547,w*.209,-sign*.33,true)
    }
    if(ice)k.piece(tufts[0],p[j%3===0?5:4],0,y+w*.598,r*.473,w*.914,w*.699,r*.739,q)
    else if(!k.landscape||j%2===0)sprout(k,p[c+1],-.023,y+w*.618,r*.251,.041,-.116,.58*r,w*.59)
  }
  facade(x,z,0)
  k.piece(tufts[1],p[ice?4:3],0,H-.285,0,.262,.398,.26,turn(0,.087))
}

export function backgroundTree(k,variant){
  const p=[greens,spring,pink,needles][variant]
  k.round(husk,0,.942,0,.272,2.102,.114,7)
  const pine=variant===3
  k.piece(tufts[1],p[1],0,2.16,0,pine?.69:1.329,pine?1.42:1.23,pine?.68:1.282)
  for(let i=0;i<15;i++){
    const t=i/15,a=i*spiral,r=(pine?.86:1.16)*(1-t*t)
    const h=pine?1.44+t*2.423:1.694+t*1.453
    const w=pine?.446-.226*t:.665-.174*t
    const x=sin(a)*r,z=cos(a)*r
    k.piece(tufts[0],p[t<.4?1:t<.719?2:3],x,h,z,w,w*.884,w*(pine?1.514:1.17),turn(a,pine?-.484:.181))
    leaflet(k,p[t<.56?3:4],x,h+.42*w,z,a,.286,w*1.101,w*.623)
  }
}

// Convert each gust into local space so neighbouring trees lean the same
// way despite different trunk rotations and non-uniform instance scales.
export function canopyWind(mat,time,herb=false,headroom=null){
  if(mat.defines.VERGE_PLANTS)herb=true
  const paint=mat.onBeforeCompile
  mat.customProgramCacheKey=()=>herb?'coastal-grass':'coastal-canopy'
  mat.onBeforeCompile=s=>{
    paint(s)
    s.uniforms.breeze=time
    if(!herb){
      s.uniforms.headroom=headroom||{value:0}
      s.vertexShader='uniform float headroom;\n'+s.vertexShader
    }
    s.vertexShader='uniform float breeze;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      mat3 treeAxes=mat3(modelMatrix);
      vec4 rootedPoint=vec4(position,1.);
      #ifdef USE_INSTANCING
        treeAxes*=mat3(instanceMatrix);
        rootedPoint=instanceMatrix*rootedPoint;
      #endif
      vec3 treeP=(modelMatrix*rootedPoint).xyz;
      ${herb?'':`
        // Keep the roots fixed while giving the trail space under the
        // lowest boughs. Do not move branches as the camera passes.
        float lift=headroom/max(.32,length(treeAxes[1]));
        transformed.y+=lift*smoothstep(.18,.77,position.y);
        #ifdef WILLOW
          // Pendulous tips can hang below the forks. Tuck the outer veil up
          // in first person while leaving the trunk and its roots planted.
          float veil=smoothstep(.72,1.02,length(position.xz))*smoothstep(.04,.21,position.y);
          float clearance=2.04*lift;
          transformed.y+=max(0.,clearance-transformed.y)*veil;
        #endif
      `}
      float gust=sin(dot(treeP.xz,vec2(.79,.32))-breeze*1.63);
      float flutter=sin(treeP.y*3.1+treeP.x*3.+treeP.z*2.1-breeze*3.6);
      float bend=${herb?'smoothstep(.01,.35,position.y)*.033':'smoothstep(.36,3.52,position.y)*.071'};
      vec3 breezeAxis=vec3(.903,.062,.422);
      vec3 localWind=vec3(dot(treeAxes[0],breezeAxis),dot(treeAxes[1],breezeAxis),dot(treeAxes[2],breezeAxis));
      transformed+=localWind*inversesqrt(max(.0001,dot(localWind,localWind)))*bend*(gust+.19*flutter);
    `)
  }
}
