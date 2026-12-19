import * as T from 'three'
import {surface} from './layout.mjs'
import {weatheredStone} from './strata.mjs'
import {limb,sprout,bloom} from './flora-sculpt.mjs'
import {randomStream} from './scenery.mjs'

const {PI,sin,cos,abs,hypot}=Math
const tau=2*PI

// Work on the same triangulation as the beach, before the map bends. Small
// objects such as oyster shells would float over the cut banks if placed
// at the height of the tile centre. Wet footprints use the existing wave
// shader and deform with the shore instead of sitting on painted discs.
export function seaBed(world,scene){
  const g=scene.getObjectByName('지형')?.geometry
  if(!g?.attributes.flow)return {at:(x,z)=>surface(world,Math.floor(x),Math.floor(z)),wash:()=>{}}
  const {widthSegments:sx,heightSegments:sz,width,height}=g.parameters
  const {position,flow}=g.attributes
  const n=sx/width,ox=(width-world.tiles[0].length)/2,oz=(height-world.tiles.length)/2
  function at(x,z){
    const a=(x+ox)*n,b=(z+oz)*n,i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j
    const h=i+(sx+1)*j,s=position.getY(h+1),t=position.getY(h+sx+1)
    return u+v<=1?position.getY(h)*(1-u-v)+s*u+t*v:
      position.getY(h+sx+2)*(u+v-1)+s*(1-v)+t*(1-u)
  }
  function wash(x,z,rx,rz=rx){
    const a=(x+ox)*n,b=(z+oz)*n,r=Math.min(rx,rz),tail=Math.min(.95,.38+r)
    const w=n*(rx+tail),d=n*(rz+tail)
    for(let j=Math.max(0,Math.ceil(b-d));j<=Math.min(sz,b+d);j++){
      for(let i=Math.max(0,Math.ceil(a-w));i<=Math.min(sx,a+w);i++){
        const p=j*(sx+1)+i,dx=(position.getX(p)-x)/rx,dz=(position.getZ(p)-z)/rz
        const dist=hypot(dx,dz),f=1-(dist-1)*r/tail
        if(f<=flow.getZ(p))continue
        const u=Math.min(1,f)/Math.max(.4,dist)
        flow.setXYZ(p,dx*u,dz*u,f)
      }
    }
  }
  return {at,wash}
}

function fan(k,x,y,z,r,random,flower=false){
  for(let i=0;i<9;i++){
    const a=i*2.4+z
    sprout(k,[0x417646,0x679c42,0x9fbc46][Math.floor(i/3)],
      x,y,z,a,.18+.092*i,r*(.67+.54*random()),r*(.19+.136*random()),.3*sin(i),true)
  }
  if(flower){
    const tip=[x-.084,y+.62*r,z+.07]
    k.beam(0x537036,[x,y,z],tip,.024)
    bloom(k,random()>.45?0xfc8364:0xffebe0,...tip,.152,x,.48)
  }
}

// A joint through a limestone spur is enlarged by surf. The two feet are
// much wider at the toe, undercut at the tide mark, then meet overhead.
// Each cross section has its own depth and exterior/interior radius.
function arch(k,x,z,rand,wash){
  const stations=[
    [-2.68,-.26,1.21,1.06],[-2.67,.13,1.16,1.02],[-2.72,.54,.89,.88],
    [-2.74,1.23,1.04,1.08],[-2.52,2.21,1.07,1.08],[-2.21,2.74,1.02,.94],
    [-1.29,3.22,.91,.79],[-.4,3.28,.88,.68],[.2,3.18,1.04,.82],
    [1.14,2.95,1.19,1.01],[1.79,2.37,1.08,.93],[2.28,1.68,.88,.94],
    [2.35,.71,.93,.91],[2.43,.26,.793,.81],[2.49,-.22,1.32,1.18]
  ]
  const n=13,vertices=[],indices=[],shades=[]
  stations.forEach(([v,y,a,b],j)=>{
    const prev=stations[Math.max(0,j-1)],next=stations[Math.min(stations.length-1,j+1)]
    const theta=Math.atan2(next[1]-prev[1],next[0]-prev[0])
    for(let i=0;i<n;i++){
      const angle=tau*(i+.25)/n
      const r=.958+.072*cos(4*angle)+.061*sin(3*angle+j*.5)+.068*rand()
      const outer=r*b*sin(angle),u=cos(angle)*r*a
      const h=y+outer*cos(theta)-.101*u
      vertices.push(x+u+.212*v+.092*sin(y*2),h,z+v-outer*sin(theta))
      shades.push((.84+.24*sin(angle)+.114*cos(angle*3))*(h<.61?.68:1))
      if(!j)continue
      const c=(j-1)*n+i,d=(j-1)*n+(i+1)%n
      indices.push(c,d,d+n,c,d+n,c+n)
    }
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  k.piece(g,0xa89884,0,0,0,1,1,1,undefined,6,i=>shades[i])
  for(const [u,v,w,h,d] of [[-.51,-3.48,1.33,2.67,1.31],[.53,3.11,1.24,1.91,1.34],
    [.39,4.1,.83,.99,1.69],[-.98,-4.78,1.08,1.37,1.54],[.97,3.32,.72,2.49,.77]]){
    weatheredStone(k,0x9a8774,x+u,-.194,z+v,w,h,d,.22,rand()*16)
    wash(x+u,z+v,w,d)
  }
  for(let i=0;i<18;i++){
    const s=i%2===0?1:-1,v=z+s*(2.36+rand()*2.68),u=x+.38*s+rand()*3.14-1.57
    const r=.18+.44*rand()
    weatheredStone(k,0x746d62,u,-.12,v,r,.23+r*.89,r*.86,.34,rand()*16)
    wash(u,v,.97*r,.87*r)
  }
  for(const [u,v,h,r] of [[-.73,-2.22,3.49,.68],[-.38,-.82,3.98,.55],
    [-.62,-1.31,3.86,.71],[.16,.14,3.92,.47],[.37,1.09,3.71,.52]]){
    k.leaf(0x6c8e3e,x+u,h-.118,z+v,r,.248,r*1.03)
    fan(k,x+u,h-.04,z+v,r,rand)
  }
}

// The coral branches share a widening trunk and taper to pale growth tips.
// The shallow lagoon remains a closed fishing pool, with its own reef.
export function islandCoast(world,make,bed){
  const rand=randomStream(94762)
  arch(make('석호 너머 · 파도가 뚫은 바위문','rock'),48.69,19.04,rand,bed.wash)
  const k=make('석호 · 사슴뿔산호와 말미잘')
  for(const [x,z,r] of [[35.69,18.62,.78],[39.6,20.98,.92],[42.41,18.36,.76],[37.94,17.18,.57]]){
    bed.wash(x,z,r*1.16,r*.89)
    for(let j=0;j<6;j++){
      const u=x+r*.66*cos(j*2.4),v=z+r*.63*sin(j*2.4),h=.136+rand()*.22
      weatheredStone(k,j%2?0x5b867e:0x518085,u,-.14,v,.38*r,h+.14,.422*r,j,rand()*16)
      if(j%3===2){
        fan(k,u,h*.71,v,r*.55,rand)
        continue
      }
      const color=j%2?0xef7163:0xfca269
      const spread=.15+rand()*.119
      for(let s=-1;s<=1;s++){
        const a=j*.816+s*.29
        const p=(t,d=0)=>[u+sin(a)*(s*spread*t+d),h*.67+r*t*(.61-abs(s)*.14),v+cos(a)*(s*spread*t+d)]
        limb(k,color,[[...p(0),.079],[...p(.66),.054],[...p(1,.041),.032]],5)
        limb(k,color,[[...p(.52),.044],[...p(.68,-.093),.033],[...p(.8,-.137),.022]],5)
        k.leaf(0xffcf9a,...p(1,.041),.04,.057,.043)
      }
    }
  }
  // Colonies of salt-tolerant plants shelter in the slipstream of palm
  // trunks. Leave open sand between the two wharfs, shelter and portal.
  const shore=make('야자 그늘 · 꽃과 모래 덩굴','plant')
  for(const a of world.items){
    if(a.kind!=='palm'||rand()<.23)continue
    const x=a.x+.5,z=a.z+.5,h=bed.at(x,z),size=.277+.23*rand()
    const tint=rand()<.67?0xaa7d3c:0x956735
    for(let j=0;j<4;j++){
      const ang=j*1.57+rand()*.79,p=(t,r)=>[x+.476*t*sin(ang),h+.144*(1-t)-.068*t,z+.476*t*cos(ang),r]
      limb(shore,tint,[p(.08,.105),p(.49,.073),p(1,.028)],5)
    }
    for(let j=0;j<3;j++){
      const u=x+.327*sin(j*2.31+x),v=z+.327*cos(j*2.31+x)
      fan(shore,u,bed.at(u,v)-.069,v,size*(1.3-.22*j),rand,j===0)
    }
    let prev=[x,h,z]
    const theta=z*1.17
    for(let i=1;i<=8;i++){
      const u=x+.21*i*sin(theta)+.087*sin(i),v=z+.21*i*cos(theta)+.098*cos(i)
      const y=bed.at(u,v)
      if(y<.41||abs(y-prev[1])>.08)break
      const pt=[u,y+.019,v]
      shore.beam(0x76883a,prev,pt,.019)
      sprout(shore,i%3?0x7b9f46:0x94ae46,u,y+.011,v,theta+(i%2?1:-1),.267,.208,.101)
      if(i%5===0)bloom(shore,0xf59695,u,y+.058,v,.105,theta,.22)
      prev=pt
    }
  }
}

function shell(k,x,y,z,r,theta,tint){
  // Fan the growth ridges from one hinge instead of stacking rounded dots.
  const vertices=[],indices=[],shade=[]
  for(let j=0;j<=4;j++)for(let i=0;i<=10;i++){
    const a=theta+(i-5)*.187,d=r*(.08+j*.23)*(i%2?.93:1)
    const h=.4*r*(.65+.35*cos((i-5)*.36))*sin(j*.686)
    vertices.push(x+d*cos(a),y+h,z+d*sin(a))
    shade.push((i%2?.79:1)*(.66+.098*j))
    const b=j*11+i
    if(i&&j)indices.push(b-12,b-1,b,b-12,b,b-11)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  k.piece(g,tint,0,0,0,1,1,1,undefined,0,i=>shade[i])
}

export function sandLife(k,world,bed,rand,crab){
  // Two lengths of a channel usually differ in exposure. Place the larger
  // oyster beds in the sheltered lee and burrows on the higher mud only.
  for(let i=0;i<188;i++){
    const x=7.2+rand()*34,z=11+rand()*17.8,y=bed.at(x,z)
    if(world.tiles[Math.floor(z)]?.[Math.floor(x)]!=='mud'||y<.35)continue
    const f=sin(.86*x+.41*z)+.61*cos(.89*z-x*.58)
    if(f<.01){
      if(f<-.88){
        const r=.04+rand()*.068
        k.leaf(0x957052,x,y+.006,z,r*1.49,.028,r*1.38)
        k.leaf(0x483935,x,y+.026,z,r,.021,r*.94)
        for(let j=0;j<4;j++){
          const a=.576*j+x
          k.leaf(0xba9167,x+r*1.73*cos(a),y+.018,z+r*1.73*sin(a),.039,.032,.047)
        }
        if(rand()<.19)crab(k,x+.12,y+.015,z-.108)
      }
      continue
    }
    const count=f>.99?6:2
    for(let j=0;j<count;j++){
      const a=2.4*j+x,d=.076*j,u=x+d*cos(a),v=z+d*.715*sin(a)
      const h=bed.at(u,v)
      if(h<.352)continue
      if(j===0){
        shell(k,u,h-.002,v,.191+rand()*.095,a,i%2?0xffc98c:0xffdaa8)
        continue
      }
      const r=.067+.071*rand()
      k.leaf(0x4d4d4a,u,h+.013,v,r,.57*r,.83*r)
      k.leaf(j%2?0xd5bfa6:0xe9e6cd,u,h+.045,v,r,.4*r,.83*r)
    }
  }
}

// A salt-worn net-drying platform beyond the low-tide line. Keep it a
// rigid assembly like the land-based rack and independently bend the long
// stake nets. None of the piles lie within the walkable low-tide mask.
export function fishingStage(make,bed,{line,net,creel,gull,ring,canvasPanel}){
  const k=make('갯골 어장 · 그물 손질대','fixture')
  const rand=randomStream(93567),x=17.36,z=31.37
  const cedar=0xad6032,oak=0xca823d,pine=0xba6632,gold=0xe8af65,base=0x5b3725
  const rope=0xd5a86b,iron=0x35435b,teal=0x275568,red=0xc54632
  k.rigid=true
  k.facade(x,z,-.23)
  for(const s of [-1,1]){
    const v=.975*s
    k.box(base,0,.864,v,4.1,.21,.154)
    for(const u of [-1.79,.13,1.79]){
      k.round(0x38463e,u,.184,v,.139,.859,.124,8)
      k.round(base,u,.918,v,.128,1.26,.095,8)
      k.round(gold,u,1.558,v,.111,.061,.097,8)
      for(let i=0;i<3;i++)k.round(rope,u,1.278+.061*i,v,.118,.045,.118,8)
    }
    k.beam(0x7e5031,[1.79*s,.213,v],[s*.178,.844,v],.136,.087)
    k.beam(pine,[.149,.166,v],[1.775*s,.877,v],.099,.126)
    k.box(cedar,1.81*s,.936,0,.157,.144,2.69)
  }
  for(let i=0;i<16;i++){
    const u=(i-7.5)*.252
    k.box([oak,pine,0xd38a44,0xb27340][Math.floor(rand()*4)],u,1.04,.061*rand(),.238,.143,2.44+.22*rand())
    for(const s of [-1,1])k.round(iron,u,1.121,.89*s,.028,.012,.027,6)
  }
  const posts=[]
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      const u=-.54+s*1.167,v=t*.93,h=2.623-.11*t
      posts.push([u,h,v])
      k.round(cedar,u,(1.09+h)/2,v,.076,h-1.09,.068,8)
      k.beam(pine,[u,h-.484,v],[u-.43*s,h-.01,v],.076)
      for(let i=0;i<3;i++)k.round(rope,u,h-.211+.049*i,v,.085,.046,.085,8)
    }
    k.beam(base,posts.at(-1),posts.at(-2),.117)
    for(const [u,h,v] of posts.slice(-2))k.round(base,u,h+.091,v,.062,.217,.062,7)
  }
  for(const i of [0,1])k.beam(base,posts[i],posts[i+2],.126)
  // Segmented canvas has a fixed welt under tension along either edge.
  const roof=(u,v)=>[-1.991+2.879*u,2.889-.157*(2*v-1)-.154*sin(PI*u)
      +.04*sin(2*PI*u*7)+.071*cos(PI*v*2),2.61*(v-.5)]
  for(let i=0;i<7;i++){
    const tint=[0x225c69,0x32788a,0xe1dabb,0x467882,0x225c69,0x367688,0x356c7b][i]
    canvasPanel(k,tint,(s,t)=>roof((s+i)/7,t),5,4)
    for(const d of [0,1])canvasPanel(k,tint,(s,t)=>{
      const p=roof((s+i)/7,d)
      p[1]-=t*(.104+.073*sin(PI*s))
      p[2]+=(d?1:-1)*.069*t
      return p
    },1,4)
  }
  for(const [u,h,v] of posts)line(k,[u,h,v],[u+.146,1.446,Math.sign(v)*1.13],.067,rope,.025)
  const left=[-1.735,2.228,.899],right=[.614,2.141,.914]
  line(k,left,right,.14)
  for(let i=0;i<10;i++){
    const t=(i+.5)/10,x=left[0]+2.35*t,y=2.228-.087*t-.14*sin(PI*t),z=.914
    const shade=i%3?0x738c95:0x8a6950
    k.beam(rope,[x,y,z],[x,y-.174,z],.017)
    k.leaf(shade,x,y-.245,z,.079,.19,.048)
    k.leaf(0xd1d3b1,x+.028,y-.244,z+.019,.038,.158,.047)
    for(const s of [-1,1])k.beam(shade,[x,y-.131,z],[x+.046*s,y-.088,z],.051)
  }
  creel(k,-1.166,1.095,.39,.374)
  creel(k,-.482,1.095,.402,.247)
  for(let j=0;j<5;j++)ring(k,rope,.245,1.155+.047*j,.28,.287-.021*j,.035)
  k.round(iron,1.756,2.151,-.949,.048,1.826,.042,8)
  const pole=[1.756,3.074,-.949]
  canvasPanel(k,red,(u,v)=>[pole[0]+u*1.19,pole[1]-.078*sin(4.2*u)-v*(.42-.396*u),pole[2]+.13*sin(5*u)],2,8)
  k.leaf(gold,...pole,.067,.072,.086)
  k.round(iron,1.756,1.977,-.949,.166,.338,.157,8)
  k.round(0xffdc70,1.756,1.977,-.949,.17,.228,.166,8)
  k.round(teal,1.756,2.215,-.949,.231,.174,.046,7)
  gull(k,1.79,1.59,.975)
  const m=make('하구 어살 · 조수 방향 고기잡이 그물','fixture')
  const driven=new Set()
  for(const [x,z,u,v,h] of [[6.11,24.79,5.56,22.11,.81],[5.56,22.11,4.12,25.06,.972],
    [23.71,29.96,26.15,31.24,.89],[26.15,31.24,29.14,30.12,1.052]]){
    const a=[x,h,z],b=[u,h+.162,v]
    for(const [jx,y,jz] of [a,b]){
      if(driven.has(jx))continue
      driven.add(jx)
      m.round(base,jx,(y-.053)/2,jz,.081,y+.411,.058,7)
      m.round(rope,jx,y,jz,.077,.127,.077,8)
      m.round(red,jx,y+.147,jz,.073,.158,.066,8)
      bed.wash(jx,jz,.167)
    }
    net(m,a,b,4,14)
  }
  // A narrow run of mudstone and saltmarsh plants at the river mouth.
  const s=make('하구 둔덕 · 침식된 뻘과 칠면초')
  for(let i=0;i<25;i++){
    const v=5.24+i*.861,u=2.96+.18*cos(.723*v)+.089*rand()
    const r=.247+.226*rand()
    bed.wash(u,v,r,r*1.73)
    weatheredStone(s,i%2?0x7b6962:0x846e5a,u,-.13,v,r,.349+rand()*.353,r*1.64,.116,rand()*16)
    if(rand()<.72){
      for(let j=0;j<6;j++){
        const px=u+.27*rand(),pz=v+.51*rand()
        sprout(s,[0xbc593d,0x939741,0x789343][i%3],px,.15,pz,2.4*j,.938,.36+.296*rand(),.076)
      }
    }
  }
}
