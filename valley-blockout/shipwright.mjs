import * as T from 'three'
import {limb} from './flora-sculpt.mjs'
import {randomStream} from './scenery.mjs'
import {weatheredStone} from './strata.mjs'

const {PI,cos,sin,abs,min,max}=Math
const sides=[-1,1],mid=23.5
const spin=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z))
const tar=0x472d26,oak=0xad6032,pine=0xca823d,beech=0xe8af65,teal=0x21516a
const iron=0x35435b,bronze=0xc48336,cord=0xd5a86b

// Waterline half-width and sheer at each frame along the central keel.
// The two openings are real cuts in hull and gunwale, at the fishing tiles
// on either side. Everything below uses this table, including the deck.
const stations=[
  [5,.53,.38],[5.55,.94,.281],[6.5,1.39,.208],[7.5,1.89,.153],[8.5,2.36,.094],[9.5,2.83,.057],
  [10.5,3.22,.033],[11,3.477,.017],[12,3.567,.002],[13,3.609,0],[17,3.622,-.038],
  [19,3.623,-.028],[25,3.614,0],[28,3.553,.079],[29,3.227,.194],
  [30,2.818,.32],[31,2.463,.461],[32.65,2.196,.58]
]
function profile(z,i=1){
  const n=stations.findIndex(s=>s[0]>=z)
  if(n<1)return stations[n===0?0:stations.length-1][i]
  const a=stations[n-1],b=stations[n]
  return a[i]+(b[i]-a[i])*(z-a[0])/(b[0]-a[0])
}
const rib=(s,z,y,d=0)=>[mid+s*(profile(z)+d-.29*(.71-y)**2+.129*(y-.71)),y,z]

function shape(k,color,p,faces,finish,shades){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setIndex(faces)
  g.computeVertexNormals()
  k.piece(g,color,0,0,0,1,1,1,undefined,finish,shades?i=>shades[i]:null)
}

// The outside of a plank has a slight lap. Sweeping its section along
// several stations keeps the wood continuous around the curved bow.
function plank(k,color,s,start,end,bottom,top,thickness){
  const points=[],indices=[],light=[]
  const contour=[[-.73,0],[.75,0],[.94,.113],[1,.927],[.76,1],[-.87,1],[-1,.892],[-1,.135]]
  const n=contour.length
  for(let j=start;j<=end;j++){
    const [z,,rise]=stations[j]
    for(const [i,[width,high]] of contour.entries()){
      let y=bottom+(top-bottom)*high
      y+=rise*Math.max(0,(y-.617)*1.38)
      points.push(...rib(s,z,y,width*thickness))
      light.push(.78+.216*high+.041*cos(z*.73))
      if(j===start)continue
      const a=(j-start-1)*n+i,b=(j-start-1)*n+(i+1)%n
      indices.push(a,b,a+n,a+n,b,b+n)
    }
  }
  const m=(end-start)*n
  for(let j=1;j<n-1;j++)indices.push(0,j+1,j,m,m+j,m+j+1)
  shape(k,color,points,s<0?indices.reverse():indices,3,light)
}

function hull(k,bed,ring,line){
  const rnd=randomStream(51392)
  for(const s of sides){
    const a=s<0?7:10,b=s<0?8:11
    for(const [y,h,d,c] of [[-.27,.32,.119,0x324340],[.032,.18,.113,0x674531],[.199,.247,.107,0x8f482b],
      [.438,.196,.153,teal],[.627,.093,.173,bronze],[.718,.203,.103,tar],
      [.913,.189,.114,0x8a4428],[1.093,.146,.106,oak],[1.234,.112,.167,0xe3a157]]){
      if(y<0)plank(k,c,s,0,stations.length-1,y,y+h,d)
      else{
        plank(k,c,s,0,a,y,y+h,d)
        plank(k,c,s,b,stations.length-1,y,y+h,d)
      }
    }
    for(const [lo,hi] of [[5.14,stations[a][0]-.077],[stations[b][0]+.077,32.42]]){
      const frames=Math.ceil((hi-lo)/1.02)
      for(let j=0;j<=frames;j++){
        const z=lo+j*(hi-lo)/frames,h=1.351+profile(z,2)
        limb(k,0x603725,[[...rib(s,z,-.18,.066),.117],[...rib(s,z,.286,.153),.114],
          [...rib(s,z,.69,.165),.094],[...rib(s,z,h,.093),.082]],6)
        k.round(bronze,...rib(s,z,h+.032,.093),.101,.065,.106,8)
        if(j%2===1){
          const angle=spin(0,s*PI/2,0)
          ring(k,bronze,...rib(s,z,.911,.135),.118,.032,angle)
          k.round(iron,...rib(s,z,.911,.129),.103,.033,.101,9,spin(0,0,PI/2))
        }
        if(z<30){
          // Clusters of shell growth and trailing weed mark the tide line.
          const size=.446+.385*sin(z*.99+1.61*s)
          for(let j=0;j<5;j++){
            const v=z+.561*rnd(),r=(.061+.084*rnd())*size
            k.leaf(j%3?0x59704b:0x9a8e6c,...rib(s,v,.079+.137*rnd(),.12),r,.86*r,1.338*r)
          }
        }
      }
    }
    for(const direction of sides){
      const z=direction>0?stations[a][0]:stations[b][0]
      for(let j=0;j<=5;j++){
        const h=.291+j*.153
        const tip=rib(s,z+direction*(.071+.371*rnd()),h-.212*rnd(),.207*rnd())
        limb(k,j%2?pine:0x914522,[[...rib(s,z,h),.075],[...tip,.016]],5)
      }
    }
    line(k,rib(s,27.12,1.437),rib(s,30.77,1.772),.201,cord,.045)
    for(let z=5.38;z<32.5;z+=.613){
      if(z>stations[a][0]&&z<stations[b][0])continue
      const [x]=rib(s,z,.094)
      bed.wash(x,z,.229,.448)
    }
  }
}

// Long fore-and-aft boards have staggered seams. Clip both ends of each
// strip against the frames and leave the exact L-shaped hole in the deck.
function run(x){
  const w=abs(x-mid)
  const first=stations.findIndex(a=>a[1]>=w)
  const last=stations.findLastIndex(a=>a[1]>=w)
  function tip(a,b){return a[0]+(b[0]-a[0])*(w-a[1])/(b[1]-a[1])}
  return [first===0?5:tip(stations[first-1],stations[first]),
    last===stations.length-1?32.65:tip(stations[last],stations[last+1])]
}
function decking(k,world){
  const rnd=randomStream(9742)
  for(let i=0;i<28;i++){
    const x=20+(i+.5)*.25,[left,right]=[run(x-.125),run(x+.125)]
    let pairs=[[left[0],right[0]]]
    let gap=false
    for(let z=12;z<28;z++){
      const open=world.tiles[z][Math.floor(x)]!=='deck'
      if(open!==gap)pairs.push([z,z])
      gap=open
    }
    pairs.push([left[1],right[1]])
    for(let j=0;j<pairs.length;j+=2){
      const [a,b]=pairs[j],[c,d]=pairs[j+1]
      // Underlay spans the joints, including the tapered end boards. Opposite
      // edges have different lengths where they meet a curved frame.
      const lo=x-.127,hi=x+.127
      const rim=[lo,.669,a,hi,.669,b,hi,.669,d,lo,.669,c,lo,.471,a,hi,.471,b,hi,.471,d,lo,.471,c]
      shape(k,tar,rim,[0,3,2,0,2,1,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7],3)
      const start=max(a,b),end=min(c,d)
      const cover=[lo,.703,a,hi,.703,b,hi,.703,d,lo,.703,c]
      shape(k,0xa5653e,cover,[0,3,2,0,2,1],3)
      const shift=.57+2.21*((i*.337)%1)
      for(let z=start;z<end;){
        const next=z===start?z+shift:z+3.06+.82*rnd()
        const span=min(end,next+.62>end?end:next)-z
        if(span<=.013)break
        const color=[0xa76543,0xb87749,0xba7746,0xc88245,0xbf804f][Math.floor(rnd()*5)]
        const h=.71+rnd()*.009
        k.box(color,x,h-.052,z+.5*span,.239,.104,span-.012,undefined,3)
        for(const v of [z+.087,z+span-.087]){
          if(span<.215||i%3===1)continue
          k.round(0x5b4033,x,h+.003,v,.021,.009,.021,5)
        }
        z+=span
      }
    }
  }
  // Cover bent ends at the stem, retaining the original jetty opening.
  for(const s of sides){
    for(let i=0;i<stations.length-1;i++){
      const [z,w]=stations[i],[v,r]=stations[i+1]
      if((s<0&&z===11)||(s>0&&z===17))continue
      const u=mid+s*(w-.083),x=mid+s*(r-.083)
      k.beam(0x764024,[u,.71,z],[x,.71,v],.239,.103)
    }
  }
}

// Salt and algae cling below the old waterline. Uptake along the cut
// timbers and splinters changes both the colour and the surface roughness.
export function weatherShip(material,deck){
  const before=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+(deck?'-ship-deck':'-ship-hull')
  material.onBeforeCompile=(shader,r)=>{
    before(shader,r)
    shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      if(coating!=7.){
        float salt=pigment(localP.xz*vec2(4.87,.94)+localP.y*4.3);
        ${deck?`
          float side=abs(localP.x-23.5);
          float stain=smoothstep(2.26,3.62,side+.71*salt);
          vec2 hatch=abs(localP.xz-vec2(25.,25.));
          stain=max(stain,1.-smoothstep(.94,1.61,max(hatch.x,hatch.y)-.27*salt));
          diffuseColor.rgb*=mix(vec3(.95,.97,1.),vec3(.51,.65,.74),stain);
          roughnessFactor=mix(roughnessFactor,.36,stain);
        `:`
          float tide=localP.y+.178*salt;
          float wetWood=1.-smoothstep(.13,.57,tide);
          float line=1.-smoothstep(.014,.057,abs(tide-.254));
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.41,.59,.71)+vec3(.001,.013,.005),wetWood);
          diffuseColor.rgb+=vec3(.09,.075,.042)*line*salt;
          roughnessFactor=mix(roughnessFactor,.26,wetWood);
        `}
      }`)
  }
}

// The broken stern still has a watertight transom. Planked front, inset
// deadlights and a curved raised roof read from the walkable deck too.
function stern(k,{ring,gull}){
  k.box(0x643722,mid,1.64,31.906,4.287,1.97,1.59)
  k.box(0x713e2d,mid,.321,32.457,4.288,.912,.48)
  for(const side of sides){
    k.facade(mid,side===1?32.668:31.121,side===1?0:PI)
    for(let j=0;j<8;j++)k.box(j%2?0x8f502d:oak,0,.808+j*.228,.029,4.38,.219,.082)
    for(const y of [.897,2.371])k.box(y<1?teal:tar,0,y,.096,4.587,.186,.112)
    if(side===1)for(const y of [.195,.456,.661])k.box(y<.4?teal:tar,0,y,.069,4.454,.225,.091)
    for(let j=-2;j<=2;j++){
      const x=j*.801
      if(side===-1&&abs(j)<2)continue
      k.box(0x412b26,x,1.681,.106,.779,1.161,.097)
      k.box(0x336c78,x,1.684,.179,.631,.983,.074)
      for(const s of sides){
        k.box(beech,x+s*.347,1.681,.192,.077,1.131,.151)
        k.box(pine,x,1.682+s*.54,.184,.684,.086,.134)
      }
      k.box(pine,x,1.681,.256,.051,1.016,.058)
      k.box(beech,x,1.683,.224,.628,.058,.089)
    }
    if(side===-1){
      k.box(tar,0,1.599,.142,1.549,1.872,.151)
      for(let i=-3;i<=3;i++)k.box(i%2?0x367086:teal,i*.186,1.567,.221,.179,1.675,.139)
      for(const s of sides){
        k.box(0x573227,s*.741,1.597,.224,.165,1.789,.173)
        k.box(pine,0,1.586+s*.748,.282,1.376,.126,.103)
        k.box(iron,s*.461,1.584+s*.46,.299,.419,.119,.076)
      }
      k.box(beech,0,2.509,.222,1.848,.167,.193)
      ring(k,bronze,0,1.954,.314,.202,.043,spin(0,0,0))
      k.round(0x365766,0,1.954,.316,.189,.046,.183,14,spin(PI/2,0,0))
      ring(k,bronze,-.411,1.384,.372,.094,.026,spin(0,0,0))
      k.round(bronze,-.411,1.483,.344,.053,.121,.049,9,spin(PI/2,0,0))
    }
    for(const s of sides){
      const x=s*2.087
      k.box(tar,x,1.563,.173,.161,1.977,.214)
      k.box(pine,x,1.582,.294,.116,1.983,.075)
      k.box(iron,x,2.197,.471,.096,.071,.437)
      k.round(iron,x,1.906,.636,.173,.457,.177,6)
      k.round(0xffdc70,x,1.896,.636,.184,.339,.18,6)
      for(let j=0;j<6;j++){
        const a=j*PI/3
        k.box(iron,x+.166*sin(a),1.901,.636+.166*cos(a),.029,.375,.029)
      }
      k.round(bronze,x,2.116,.636,.216,.17,.043,6)
    }
  }
  k.facade(0,0,0)
  for(const s of sides){
    const x=mid+s*2.165
    for(let j=0;j<7;j++)k.box(j%2?pine:0x8f502d,x,1.027+j*.236,31.914,.11,.228,1.635)
    for(const z of [31.478,32.297]){
      k.round(0x365766,x+s*.077,1.992,z,.238,.121,.239,14,spin(0,0,PI/2))
      ring(k,bronze,x+s*.143,1.992,z,.251,.047,spin(0,PI/2,0))
    }
  }
  // Circular roof section with metal standing seams. The ridge narrows
  // outwards and follows the roll of the cabinet, closing both gables.
  for(let i=-7;i<=7;i++){
    const x=.321*i,y=3.045-.078*x*x
    const q=spin(0,0,-Math.atan(.156*x))
    k.box(0x7a4627,mid+x,(2.448+y)*.5,31.896,.327,y-2.448,1.797)
    k.box(i%2?0x32657a:0x2d5e71,mid+x,y,31.896,.343,.177,2.33,q)
    k.box(0x468293,mid+x,y+.108,31.896,.033,.067,2.298,q)
    for(const s of sides)k.box(bronze,mid+x,y-.026,31.896+1.156*s,.344,.184,.127,q)
  }
  gull(k,mid,3.187,31.63)
}

export function shipwright(world,make,bed,tools){
  shipReef(make,bed,tools.gull)
  const outer=make('난파선 · 부서진 외판','mast')
  hull(outer,bed,tools.ring,tools.line)
  const deck=make('난파선 · 갑판')
  decking(deck,world)
  stern(make('난파선 · 선장실','house'),tools)
  return deck
}

// A single steep, fractured ridge under the torn starboard side explains
// the broken spar. The low shelves point along the same geological joint.
function shipReef(make,bed,gull){
  const k=make('난파선 · 우현에 드러난 암맥','rock')
  const rand=randomStream(51723)
  const blocks=[
    [28.14,18.98,.71,.68,.411],[28.93,19.41,.87,1.18,.681],[30.06,20.33,.98,1.87,.857],
    [31.16,20.59,1.111,2.91,1.289],[31.89,21.04,.836,2.57,.874],[32.4,21.91,1.45,1.417,.736],
    [33.411,22.116,1.06,.89,.98],[34.607,22.187,.883,.68,.74],[36.467,22.277,.453,.425,.554]
  ]
  for(const [i,[x,z,w,h,d]] of blocks.entries()){
    const side=i===3?-1:i===4?1:0
    const yaw=-.573+.2*rand()
    weatheredStone(k,[0x696a70,0x7c7d81,0x646a71,0x737475][i%4],x,-.172,z,w,h,d,yaw,rand()*16,side)
    bed.wash(x,z,w*.98,d*.879)
    for(const s of sides){
      const u=x+(.45-rand())*w,v=z+s*d*.943
      weatheredStone(k,0x545f64,u,-.162,v,w*.75,h*.449,d*.565,yaw,rand()*16)
      bed.wash(u,v,.687*w,d*.441)
      for(let j=0;j<3;j++){
        const px=u-.473+rand(),pz=v+s*(.437+rand()*.41),r=.117+rand()*.225
        weatheredStone(k,j%2?0x646560:0x656765,px,-.132,pz,r,.17+r*.76,.87*r,yaw,rand()*16)
        bed.wash(px,pz,r)
      }
    }
  }
  gull(k,30.816,2.788,20.36)
}
