import * as T from 'three'
import {workshop} from './hall.mjs'
import {landscapePaint} from './coast-paint.mjs'
import {randomStream} from './scenery.mjs'
import {limb,leaflet,cluster,sprout} from './flora-sculpt.mjs'
import {markBlade} from './flora-paint.mjs'
import {weatheredStone} from './strata.mjs'

const {PI,sin,cos}=Math,turn=PI*2,spiral=PI*(3-Math.sqrt(5))
const spin=(a,b=0,c=0)=>new T.Quaternion().setFromEuler(new T.Euler(-b,a,c,'YXZ'))
const bark=0x764024,rind=0x603928
const foliage=[
  [0x194239,0x226151,0x308361,0x53a774,0x86c780],
  [0x163d42,0x24575a,0x2f766b,0x46947a,0x68b58c],
  [0x214537,0x286448,0x47894e,0x6aa44e,0x9dbe61],
  [0x466137,0x538133,0x7aa43a,0x9cbe49,0xb9cf5f,0xd5dd77],
  [0x25533c,0x327442,0x50954a,0x6ab052,0x8fc25e,0xacce70]
]

// A flattened spray follows a sagging midrib. The trailing outer corners
// hang below the green tips, so its silhouette changes against the sky.
function fan(n,sections){
  const points=[0,0,0],indices=[],light=[.33]
  for(let i=1;i<=sections;i++){
    const t=sections===1?.593:.5-.5*cos(PI*i/(sections+1))
    for(let j=0;j<n;j++){
      const a=j*turn/n,r=sin(PI*t)**.413,w=cos(a)*r
      const height=sin(a)*r*(1.06+.27*t)-.394*w*w-.45*r-.47*t
      points.push(w+.094*r*r,height,t-.086*w*w)
      light.push(.62+.63*t+.228*sin(a))
      const u=(i-1)*n+j+1,v=(i-1)*n+(j+1)%n+1
      if(i===1)indices.push(0,v,u)
      else indices.push(u-n,v-n,u,u,v-n,v)
      if(i===sections)indices.push(u,v,n*sections+1)
    }
  }
  points.push(.16,-.403,1);light.push(1.27)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(indices);g.computeVertexNormals()
  return {g:markBlade(g),shade:i=>light[i]}
}
const fans=[fan(5,1),fan(5,2),fan(6,3),fan(9,5),fan(4,1)]
function spray(k,detail,tint,x,y,z,w,l,a,lift,curl){
  const {g,shade}=fans[detail]
  k.piece(g,tint,x,y,z,w,.517*w,l,spin(a,lift,curl),0,shade)
}

function roots(k,wide){
  const {master}=k
  const rand=randomStream(82071)
  for(let j=0;j<6;j++){
    const a=j*spiral+.23*rand(),s=(.458+.175*rand())*wide
    const path=(u,y,r)=>[u*s*sin(a+.47*u),y*wide,u*s*cos(a+.47*u),r*wide]
    limb(k,j%2?rind:bark,[path(.12,.53,.136),path(.366,.177,.143),path(.671,.077,.109),path(1,-.054,.038)],master?7:4)
    if(master||j%3===0){
      const [x,y,z]=path(.56,.097,.1)
      k.leaf(0x668045,x,y,z,.167,.1,.122,spin(a))
    }
  }
}

// Offset the leader with height. Each whorl has its own spacing, taper,
// windward opening and branch angle, shared by its near and far silhouettes.
function fir(k,v){
  const {rand,master,far}=k,p=foliage[v]
  const H=[5.25,5.74,4.29][v],width=[1.404,1.172,1.383][v]
  const x=t=>.069*sin(t*8.1)+t*t*(v===1?-.178:.232)
  const z=t=>.16*t*sin(t*4.6+v)
  const axis=t=>[x(t),t*H,z(t),.02+.201*(1-t)**1.37]
  limb(k,bark,[[0,-.081,0,.32],axis(.081),axis(.314),axis(.625),axis(.968)],far?4:master?11:7)
  if(!far)roots(k,1.03)
  const tiers=[[5,5,4,4,3,3,2],[5,4,4,5,3,3,3,2],[6,5,4,4,4,3]][v]
  for(const [j,count] of tiers.entries()){
    const f=j/tiers.length,h=.32+.639*f+.029*sin(j*4+v)
    const a=j*spiral+v*.728+.43*rand()
    // Short interior shoots hide the leader without bridging the gaps
    // between the longer branches at the outer edge of the crown.
    const U=.493-.29*f,B=.417+.071*sin(j*1.797)
    if(!far||j%2)k.leaf(p[f<.49?1:f<.759?2:3],x(h),h*H+.192,z(h),U,B,U*.921,spin(a,.232))
    for(let i=0;i<count;i++){
      const t=h+.078*(rand()-.5),b=a+i*turn/count+.39*(rand()-.5)
      const reach=width*(1-.684*f)*(.796+.393*rand())*(i===1&&j%2===0?.71:1)
      const w=(.438-.171*f)*(.859+.296*rand())
      const lift=-.147+.533*f*f+.372*(rand()-.5)
      const u=x(t),y=t*H,d=z(t)
      const c=f<.21?1:f<.645?2:3
      const lean=sin(1.78*b)*.202
      spray(k,far?4:master?3:2,p[c],u,y,d,far?w*1.27:w,reach,b,lift,lean)
      if(far)continue
      const rail=(s,dy)=>[u+sin(b)*s*reach,y+s*reach*sin(lift)+w*dy,d+cos(b)*s*reach]
      if(master||j<2&&i%2){
        limb(k,rind,[[u,y-.141,d,.064],[...rail(.336,-.676),.043],[...rail(.745,-.517),.018]],master?6:4)
      }
      // Alternate sprays emerge from the same midrib on opposite sides.
      for(const sign of [-1,1]){
        const s=sign===1?.284:.406
        spray(k,master?2:0,p[Math.min(4,c+(sign===1||j%2?1:0))],...rail(s,.116),
          w*.582,reach*(.669-.159*s),b+sign*(.566+.22*f),lift-.063,lean-sign*.43)
        // Taper to folded needles. Alternate which side has the longest
        // new growth and leave a few clear gaps between adjacent whorls.
        if(master||(i+j)%3!==0){
          const long=(i+j)%2===(sign>0?1:0)
          sprout(k,p[c+1],...rail(long?.66:.55,-.39),b+sign*(long?.247:.615),
            lift-(long?.038:.341),reach*(long?.473:.382),w*.19,-.453*sign,true)
        }
        if(master)for(let m=0;m<3;m++){
          const u=.39+m*.165
          spray(k,1,p[c+1],...rail(u,-.107),w*.297,reach*(.432-.061*m),
            b+sign*(.829-.127*m),lift-.128,lean-.54*sign)
        }
      }
    }
  }
  k.leaf(p[3],x(.93),.93*H,z(.93),.214,.394,.227,spin(0,.114))
  for(let j=0;j<4;j++){
    const t=.861+.023*j
    spray(k,far?4:2,p[j===3?4:3],x(t),t*H,z(t),.184,.694-j*.041,j*spiral,.797+j*.152,0)
  }
}

function hardwood(k,v){
  const {master,far}=k,p=foliage[v],h=v===3?2.54:3.04
  // Keep branch termini independent of the number of leaves per cluster.
  const rand=randomStream(115387+13031*v)
  limb(k,bark,[[0,-.061,0,.319],[.052,.528,0,.247],[-.108,h*.518,.117,.159],[.138,h*.76,.12,.131],[.21,h,.037,.059]],far?4:master?11:7)
  if(!far)roots(k,1.16)
  for(let j=0;j<6;j++){
    const a=j*spiral,r=.659+.41*rand(),u=sin(a)*r,z=cos(a)*r
    const y=h*(.61+.037*j)+.25*rand(),s=.579+.203*rand()
    const start=h*(.27+.035*j)
    if(!far)limb(k,j%3?bark:rind,[[0,start,.068,.134],[u*.42,start+.287,z*.352,.117],
      [u*.638,y-.312,z*.729,.082],[u,y,z,.048]],master?7:4)
    cluster(k,p,u,y,z,s,far?2:4,master?1:0)
  }
  cluster(k,p,.213,h+.09,.063,.976,far?3:7,master?2:1)
}

// After a storm, snapped leaders leave short snags in the openings.
function snag(k){
  const {far,master}=k
  limb(k,rind,[[0,-.094,0,.328],[.033,.322,0,.255],[-.113,1.175,.023,.202]],master?13:7)
  if(!far)roots(k,1.13)
  for(let j=0;j<6;j++){
    const a=j*spiral,h=1.263+.226*cos(a)
    limb(k,j%2?0xad6c3d:0x92522a,[[-.092+.122*sin(a),1.037,.118*cos(a),.087],[-.12+.149*sin(a),h,.128*cos(a),.028]],4)
  }
  limb(k,bark,[[0,.61,0,.134],[.285,.794,.087,.086],[.413,1.024,.108,.059]],5)
  if(!far)for(let j=0;j<4;j++){
    const u=.158*cos(j*1.06)-.066,d=.175*sin(j*1.06),y=.412+j*.155
    k.leaf(0xffdfa2,u,y,d,.175,.059,.147)
    k.leaf(0xc35a29,u,y+.034,d,.165,.047,.144)
  }
}

export function makeForestTree(variant=0,quality='game'){
  const far=quality==='far',master=quality==='master'
  const k={...workshop(),far,master,landscape:far?'far':true,rand:randomStream(702831+variant*29677)}
  if(variant===5)snag(k)
  else if(variant>=3)hardwood(k,variant)
  else fir(k,variant)
  const mesh=landscapePaint(k.finish(['비취 전나무','청전나무','잣나무','황금 느티나무','숲 단풍나무','부러진 고목'][variant]),true)
  if(!far)mesh.geometry.userData.groveVariant=variant
  else mesh.geometry.userData.horizon=true
  return mesh
}

// Keep the root of every obstruction in its original cell. Moisture bands
// favour groups of the same species, with younger stems near the clearings.
export function forestStand(a,border,treeBatch){
  const {x,z,h}=a,rand=randomStream(851915+11741*x+23003*z)
  const field=sin(.75*x+.36*z)+.71*cos(x*.35-.648*z)+.46*sin(x*.86-z*.69)
  const nearPond=z>=23&&z<=31&&x>=6&&x<=21
  const clearing=z===25&&x>=28&&x<=34||z===14&&x>=17&&x<=26||
    z>=26&&z<=28&&x>=5&&x<=7||x===32&&z>=7&&z<=11||x===36&&z===10
  const byCamp=x>=29&&x<=35&&z>=25&&z<=28
  const byGate=z>=6&&z<=12&&x>=36&&x<=38||x===32&&z===6
  const byEntry=z===8&&(x===42||x===45)||z===10&&x===43
  const byBench=z===15&&x===23||z===14&&x===21||z===12&&x===18
  const opening=clearing||byBench||x===29&&z===7||byCamp||byGate||byEntry
  const small=opening||rand()<(border<=1?.371:nearPond?.26:.179)
  const timber=a.name==='벌목 나무'
  // The lodge roof overhangs the tile immediately to its north.
  const behindLodge=x===32&&z===20
  const broken=behindLodge||(!timber&&border>0&&rand()<(opening?.44:.074))
  const species=field+.758*(rand()-.5)
  const broad=timber||species>1.18||nearPond&&rand()<.22
  const v=broken?5:broad?(rand()<.454?3:4):species<-.831?1:species<.328?0:2
  const short=byGate||byCamp||byBench||byEntry&&x===45
  const grown=broken?.728+.38*rand():short?.239+.081*rand():small?(opening?.425:.517)+.16*rand():
    .449+.455*h/2.24+.29*(rand()-.4)+.117*sin(x*.492-z*.306)
  // The west bank is the pond's low, windswept opening. Its two
  // harvestable hardwoods stay mature with narrower, shorter crowns.
  const lee=Math.hypot((x-6.88)/3.9,(z-23.32)/4.31)
  const height=broken?grown:grown*(.508+.492*T.MathUtils.smoothstep(lee,.24,1.04))
  const radius=broken?.79+.41*rand():.26+.727*height+.203*(rand()-.41)
  const m=new T.Matrix4().makeRotationY(rand()*turn).scale(new T.Vector3(radius,height,radius))
  const key=border===0?'horizon':'grove'
  const d=border===0?.593:.442
  return {batch:treeBatch(key,v),m,x:x+.5+d*(rand()-.5),z:z+.5+d*(rand()-.5)}
}

export function mossRock(k,variant){
  const c=variant?0x727d73:0x627478
  weatheredStone(k,c,0,-.235,0,.659,1.016,.554,.63,variant+5)
  weatheredStone(k,0x596565,-.352,-.188,.312,.462,.716,.371,.195,variant+4)
  weatheredStone(k,0x889084,.494,-.123,.27,.313,.415,.272,.31,7)
  for(let j=0;j<11;j++){
    const a=.519*j,r=.086+.109*sin(j*2.44)**2
    const x=.142+sin(a)*.297,z=-.13+cos(a)*.214,y=.742+.034*sin(a*3)
    k.leaf(0x476239,x,y,z,r,.117,r*1.38,spin(a))
    k.leaf(j%2?0x90ad58:0x719640,x,y+.058,z,r*.906,.091,r*1.26,spin(a))
  }
  for(let i=0;i<4;i++)leaflet(k,0x8da64a,-.237,.534,.321,i*1.572,.128,.244,.088)
}

// Paired pinnae follow an arched rachis. Each pinna shares one ridge
// with its neighbours, keeping bracken cheap enough to grow in colonies.
function fernBlade(steps){
  const p=[],idx=[],light=[]
  const add=(x,y,z,w)=>{light.push(w);p.push(x,y,z);return light.length-1}
  const height=t=>2.85*t-2.11*t*t
  let prev=add(0,0,0,.4)
  for(let j=0;j<steps;j++){
    const t=j/steps,s=t+1/steps
    const next=add(0,height(s),s,.51+.77*s)
    const w=.173*(.33+sin(PI*(t+.023))**.634)
    for(const sign of [-1,1]){
      const u=add(w*sign,height(s)-.039,s+.05,.81+.46*t)
      const v=add(sign*.04,height(s)-.03,s-.037,.68+.391*s)
      idx.push(prev,u,v,v,next,prev,v,u,prev,prev,next,v)
    }
    prev=next
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx)
  // Shared soft vertex lighting across the small opposing leaflets.
  const n=new T.BufferAttribute(new Float32Array(p.length),3)
  g.setAttribute('normal',n)
  for(let i=0;i<n.count;i++)n.setXYZ(i,p[3*i],1,p[3*i+2]-.78)
  g.normalizeNormals()
  return {g,shade:i=>light[i]}
}
const fern=fernBlade(6)
const caps=[7,14].map(n=>{
  const contour=[[0,0],[.61,.087],[.96,.196],[1,.341],[.814,.571],[.421,.84],[0,.873]]
  return new T.LatheGeometry(contour.map(([u,h])=>new T.Vector2(u,h)),n)
})
export function bracken(k,x,y,z,r,phase){
  for(let i=0;i<7;i++){
    const a=phase+spiral*i,s=(.651+.289*cos(3.26*a))*r
    k.piece(fern.g,[0x428351,0x78af48,0x9dc247,0x68a341][i%4],
      x,y,z,s*1.18,r*(.493+.19*sin(a)),s,spin(a,.11,.36*cos(a)),0,fern.shade)
  }
}

export function toadstool(k,x,y,z,r,variant,master=false){
  const n=master?14:7
  const cap=caps[master?1:0]
  k.round(0xf1d7a6,x,y+r*.611,z,r*.386,r*1.43,r*.226,n)
  k.piece(cap,variant?0xd74724:0xec8221,x,y+r*1.134,z,r,r,r,spin(z,.094))
  k.leaf(0xffdc91,x,y+r*1.297,z,.938*r,.16*r,r*.936)
  for(let j=0;j<3;j++)k.leaf(0xffdfa9,x+r*.437*sin(j*2.126),y+r*1.924,z+r*.437*cos(j*2.126),r*.171,r*.087,r*.151)
}
