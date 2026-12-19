import {stream} from './watershed.mjs'
import {bulrush} from './forest-pond.mjs'
import * as T from 'three'
import {surface,materials,cells} from './layout.mjs'
import {workshop} from './hall.mjs'
import {landscapePaint} from './coast-paint.mjs'
import {randomStream} from './scenery.mjs'
import {canopyWind,bloom as floret,sprout,leaflet,limb} from './flora-sculpt.mjs'
import {bracken,toadstool} from './forest-grove.mjs'
import {weatheredStone} from './strata.mjs'

const {sin,cos,PI}=Math,turn=PI*2
const yaw=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),a)
const wet=new Set(['river','lake','pond','pool','spring','marsh','bog','creek'])
const wall=new Set(['ridge','frost','reef'])
const grass=new Set(['lawn','flowers','moss'])
const urban=new Set(['house','machine','landmark','bed'])
function form(style,variant){
  const k=workshop(),{leaf,round,beam}=k,rand=randomStream(272103+variant*943)
  const pick=p=>p[Math.floor(rand()*p.length)]
  const bloom=[0xffb425,0xfff2bd,0xff6359,0xffa3b7,0x9f80e1][variant%5]
  const pine=style==='snow',rock=style==='gravel'
  if(style==='sedge'||style==='cattail')bulrush(k,variant,style==='cattail')
  else if(style==='bracken')bracken(k,0,-.036,0,.86+.187*rand(),variant*1.773)
  else if(style==='anemone'){
    // A rosette sends out separate stems, all leaning into a patch of light.
    for(let i=0;i<7;i++){
      const a=i*2.399+.19*rand(),r=.461*Math.sqrt(i/6)
      const x=r*sin(a),z=r*cos(a),y=.265+.126*rand()-.16*r
      const u=.042+x*1.087,v=z*1.13
      beam(0x487633,[x,-.023,z],[u,y,v],.027)
      leaflet(k,i%2?0x589147:0x8aad3f,x,.074,z,a+.578,.447,.231,.068)
      if(i<5)floret(k,i===3?0xfff2be:bloom,u,y,v,.128+.038*rand(),a,.348+.53*rand())
      else leaf(i===6?0xffd491:bloom,u,y,v,.061,.091,.064)
    }
  }else if(style==='cap'){
    for(let i=0;i<4;i++)toadstool(k,.213*sin(i*2.4),-.031,.224*cos(i*2.4),i?.078+rand()*.06:.183,variant!==1)
  }else if(style==='hazel'){
    for(let i=0;i<5;i++){
      const a=i*2.4,r=.083+.291*rand(),x=r*sin(a),z=r*cos(a),y=.156+.137*rand()
      leaf(variant?0x45804a:0x63923c,x,y-.115,z,.324,.228,.287)
      for(let j=0;j<3;j++)leaflet(k,[0x63923c,0x83b451,0x98bf62][j],x,y,z,a+j*2.1,.36+.41*rand(),.362,.14)
    }
  }else if(style==='tuft'||style==='reed'||style==='rush'||style==='snow'){
    const rush=style==='reed'||style==='rush'
    const palette=pine?[0x668589,0x769aaf,0x9faeaf]:rush?[0x527638,0xa6b846,0x8b9d37,0xc3b455]:
      [0x41833c,0x6c9d37,0x97bb4b,0xaacd48]
    for(let i=0;i<(rush?14:9);i++){
      const x=rand()*.73-.36,z=rand()*.48-.24,h=(.18+rand()*.24)*(rush?2.37:1),u=x*(1.06+rand()*.43)
      sprout(k,pick(palette),x,-.034,z,i*2.4,.899+rand()*.526,h*1.182,rush?.039:.053,.346*cos(i),true)
      if(!rush)sprout(k,pick(palette),x,-.034,z,i*2.4+.98,.54+rand()*.45,h*.81,.048,.38,true)
      if(i%4===0&&style==='reed'){
        beam(0x919547,[x,.05,z],[u,h*1.11,z],.032)
        leaf(0xab672e,u,h*1.12,z,.055,.169,.061)
        leaf(0xe3b159,u,h*1.23,z,.044,.091,.045)
      }else if(i%3===0&&pine)leaf(0xe9f5ff,x,.085,z,.171,.084,.15)
    }
  }else if(style==='gravel'||style==='shore'){
    for(let i=0;i<(rock?6:5);i++){
      const u=.61*rand()-.305,v=.5*rand()-.25,r=(.16+.18*rand())*(i?.65:1)*(rock?.44:1)
      leaf(pick(rock?[0xcfaf83,0xb49061,0xf0cf89]:[0x776d69,0x85838a,0x9a9b96]),u,.028,v,r,r*.72,r*.82,yaw(rand()*2))
      if(!rock&&i===0)leaf(0xb8afa0,u,r*.54,v,r*.67,r*.263,r*.61)
    }
  }else if(style==='shrub'||style==='berry'){
    const colors=variant===1?[0x2c5043,0x468056,0x70a454,0x93bf6c]:[0x315733,0x4a7b2d,0x70a739,0xaacc56]
    for(let i=0;i<8;i++){
      const a=i*2.4,r=rand()*.29+.08,x=r*sin(a),z=r*cos(a),y=.11+.25*rand()
      leaf(colors[0],x,y-.118,z,.332,.228,.313)
      leaf(colors[1],x,y,z,.298,.221,.267)
      for(let j=0;j<4;j++){
        const u=x+.13*sin(j*1.58),v=z+.13*cos(j*1.58)
        sprout(k,colors[j>1?3:2],u,y+.121,v,j*1.58,.437+.257*sin(i*3),.312,.121,.21*cos(i),true)
      }
      if(i%2===1&&style==='berry')for(let j=0;j<3;j++)leaf(variant===1?0x7e62b8:0xff5354,x+.078*j,y+.17+(j%2)*.064,z+.207,.056,.062,.057)
    }
  }else if(style==='fungus'){
    for(let i=0;i<5;i++){
      const x=rand()*.8-.4,z=rand()*.42-.21,r=rand()*.096+.062
      round(0xf2d19e,x,r*.96,z,.045,r*1.92,.032,6)
      leaf(i%2?0xc94728:0xef9037,x,r*1.88,z,r,r*.72,r)
      leaf(0xffedb3,x+r*.24,r*2.39,z,.035,.027,.035)
    }
  }else{
    for(let i=0;i<8;i++){
      const u=rand()-.5,v=.76*rand()-.38,h=.17+rand()*.27
      beam(0x468132,[u,-.016,v],[u+.048,h,v],.034)
      sprout(k,0x8bbb3c,u+.017,h*.33,v,i*2.4,.329,.195,.048)
      sprout(k,0x57983d,u+.026,h*.51,v,i*2.4+PI,.483,.157,.05)
      if(i>5)continue
      floret(k,i===3?0xfff1d1:bloom,u+.048,h,v,.11+.025*rand(),i*2.4,.41+.61*rand())
    }
  }
  const mesh=landscapePaint(k.finish('숲과 물가 · '+style),style!=='gravel'&&style!=='shore')
  if(style==='sedge'||style==='cattail')mesh.material.side=T.DoubleSide
  return mesh
}

// Half-buried driftwood on the narrow bank east of the waterfall.
// The cut end faces the pool. Retain the existing trail and rock colliders.
function nurseLog(world,scene){
  const x=28.994,z=5.872
  if(!grass.has(world.tiles[5]?.[28])||!grass.has(world.tiles[6]?.[26]))return
  const mesh=makeNurseLog()
  mesh.rotation.y=-1.157
  mesh.position.set(x,surface(world,28,5),z)
  scene.add(mesh)
}
export function makeNurseLog(quality='game'){
  const master=quality==='master'
  const k=workshop(),{leaf,round}=k,rand=randomStream(70729)
  const axis=t=>[.028*sin(t*3.32),.123+.052*sin(t*2.1)-.037*t,t]
  const radius=t=>.247+.024*t+.018*cos(t*5.36)
  const run=Array.from({length:9},(_,i)=>i*.295)
  limb(k,0x653927,run.map(t=>[...axis(t),radius(t)]),master?19:11)
  // Lengthwise curling bark strips. Split and offset the uppermost layer.
  for(let i=0;i<9;i++){
    const angle=i*turn/9+.077*rand()
    const start=rand()*.25,end=2.24+rand()*.097
    const ridge=[]
    for(let j=0;j<=6;j++){
      const t=start+(end-start)*j/6,[u,y,v]=axis(t)
      const r=radius(t)*.948,a=angle+.051*sin(3*t+i)
      ridge.push([u+sin(a)*r,y+cos(a)*r,v,j===0||j===6?.021:.046])
    }
    limb(k,[0x8f542e,0x764530,0x9b5e34][i%3],ridge,master?8:5)
  }
  const face=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI*.5)
  for(const side of [0,2.36]){
    const [u,y,t]=axis(side)
    for(let j=0;j<5;j++){
      const r=radius(t)*(.887-.19*j)
      round([0xbd8247,0xf0bb76,0xc88951,0xeeb373,0x996039][j],u+.007*j,y+.002*j,
        t+(side?1:-1)*(.006+j*.006),r,.048,r,master?27:15,face)
    }
  }
  limb(k,0x80472a,[[.02,.26,.739,.126],[.143,.471,.683,.096],[.161,.593,.549,.069]],6)
  limb(k,0xac7847,[[.161,.593,.549,.07],[.153,.607,.541,.065]],6)
  for(let j=0;j<12;j++){
    const t=.077+j*.16+.129*rand(),[u,y]=axis(t),r=radius(t)
    const a=.893*cos(t*3),m=.114+.149*rand()
    const b=u+sin(a)*r,d=y+cos(a)*r
    leaf(0x517439,b,d,t,m,.108,m*1.26)
    leaf(j%2?0x8eae48:0x73933e,b+.024,d+.057,t,m*.938,.086,m)
  }
  for(let j=0;j<4;j++){
    const t=1.106+.236*j,[u,y]=axis(t)
    leaf(0xf0c290,u+radius(t)*.84,y+.106,t,.141,.048,.163)
    leaf(0xc87238,u+radius(t)*.84,y+.126,t,.129,.04,.146)
  }
  // A damp, low root mat seats both the trunk and its loose leaf litter
  // on one base. Most of this volume is naturally below the waterline.
  leaf(0x574330,.198,-.166,.637,.497,.196,.754)
  leaf(0x443e2b,.236,-.181,1.637,.344,.217,.783)
  for(let j=0;j<27;j++){
    const a=rand()*turn,r=.079+.074*rand()
    const u=.303+rand()*.266,v=.13+rand()*.681
    leaflet(k,[0xc8893e,0x92a63e,0xddad52][j%3],u,.023,v,a,.033,r,.373*r)
    if(j%5===0)leaf(0x68734b,u,.027,v,.162,.112,.137)
  }
  bracken(k,-.093,.34,.901,.556,1.7)
  bracken(k,.319,.011,1.785,.479,1.07)
  for(const [x,y,z,r] of [[.113,.374,1.26,.121],[.046,.326,1.416,.093],
    [.271,.009,1.047,.118],[.391,.012,.918,.074]])toadstool(k,x,y,z,r,true,master)
  for(let j=0;j<12;j++){
    const t=1.029+j*.084
    leaflet(k,j%2?0x7f9547:0xa7c65d,.01,.327,t,j*2.39,.57,.141,.056)
  }
  return landscapePaint(k.finish('폭포 옆 이끼 낀 고목'))
}

// Continuous clumps in negative space rather than one prop per square.
// Walkable patches receive only waist-low plants. Dense thickets stay at
// the foot of trees, outside the path and in the existing rock belt.
export function ecology(world,scene,time,coast){
  const {id,tiles,items}=world
  if(id==='forest')nurseLog(world,scene)
  if(/^(mine|cave|home|hall|wreck)/.test(id))return
  const seed=39429+id.length*17,w=tiles[0].length,h=tiles.length
  const island=world.live?.map.id==='isle'
  let rand=randomStream(seed)
  // Give each candidate its own stream on editable islands. Skipping a
  // shrub under a new bench must not move the rest of the meadow.
  const sampleSeed=i=>randomStream(seed+Math.imul(i+1,0x9e3779b9))
  const planted=new Set()
  if(island){
    for(const d of world.garden)planted.add(d.ty*w+d.tx)
    for(const a of items)if(a.deco||a.kind==='machine'||a.kind==='house'){
      for(const [x,z] of cells(a))planted.add(z*w+x)
    }
  }
  const group=new Map(),occupied=new Map()
  const lanes=coast.attributes.mask
  const stride=coast.parameters.widthSegments+1
  const density=(stride-1)/coast.parameters.width
  const pad=(coast.parameters.width-w)/2
  // Before projection, the floor is an indexed grid. Sample the two
  // triangles on either side of its diagonal so a tuft on a sloping bank
  // meets the soil instead of floating at the old tile-centre elevation.
  const floor=coast.attributes.position
  function sample(x,z){
    const a=(x+pad)*density,b=(z+pad)*density,i=Math.floor(a),j=Math.floor(b)
    const u=a-i,v=b-j,k=j*stride+i
    return u+v<=1
      ?floor.getY(k)*(1-u-v)+floor.getY(k+1)*u+floor.getY(k+stride)*v
      :floor.getY(k+stride+1)*(u+v-1)+floor.getY(k+1)*(1-v)+floor.getY(k+stride)*(1-u)
  }
  for(const item of items)for(const [x,z] of cells(item))occupied.set(z*w+x,item)
  const place=(type,x,y,z,s=1,v=Math.floor(rand()*3))=>{
    // Keep the same random sequence off the road. Test the final dirt mask
    // since the older markings can run along either edge of the new road.
    const angle=rand()*turn
    if(island){
      const r=type==='shrub'||type==='berry'?.4*s:.12
      for(let j=Math.floor(z-r);j<=z+r;j++)for(let i=Math.floor(x-r);i<=x+r;i++){
        if(planted.has(j*w+i))return
      }
    }
    const slot=Math.round((z+pad)*density)*stride+Math.round((x+pad)*density)
    if(type!=='gravel'&&lanes.getZ(slot)>.14)return
    const height=sample(x,z)
    if(type!=='shore'&&type!=='reed'&&type!=='rush'){
      if(lanes.getX(slot)>.37)return
      const spread=s*.29
      const slope=Math.max(Math.abs(sample(x+spread,z)-sample(x-spread,z)),
        Math.abs(sample(x,z+spread)-sample(x,z-spread)))
      if(slope>.26)return
      y+=height-surface(world,Math.floor(x),Math.floor(z))-.17*slope
    }else if(type==='shore')y=Math.max(height-.06,y)
    else y=height-.043
    if(['river','lake','swamp','forest','tideflat'].includes(id)){
      if(type==='reed')type='cattail'
      if(type==='rush')type='sedge'
      if(type==='flowers')type='anemone'
      if(type==='shrub')type=v===2?'bracken':'hazel'
      else if(type==='fungus')type='cap'
      if(type==='tuft'&&v===1)type='bracken'
    }
    const key=type+v
    if(!group.has(key))group.set(key,{source:form(type,v),list:[]})
    group.get(key).list.push(new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(s,s,s)).setPosition(x,y,z))
  }
  const at=(x,z)=>tiles[z]?.[x]
  const neighbours=[[1,0],[-1,0],[0,1],[0,-1]]
  const blocks=(x,z)=>neighbours.map(([u,v])=>occupied.get((z+v)*w+x+u)).filter(Boolean)
  const rural=/^(farm|twin|crescent)$/.test(id)
  for(let i=0;i<w*h*1.5;i++){
    if(island)rand=sampleSeed(i)
    const x=rand()*w,z=rand()*h,u=Math.floor(x),v=Math.floor(z)
    const a=occupied.get(v*w+u),t=at(u,v),y=surface(world,u,v)
    if(stream(id,x,z)?.dist<.51)continue
    const patch=.54*sin(x*.85+z*.415)+.33*cos(x*.39-z*.85)+.22*sin(z*2.44+x*1.37)
    const near=neighbours.map(([dx,dz])=>at(u+dx,v+dz))
    if(grass.has(t)){
      if(a){
        if(a.kind==='pine'&&rand()<(id==='forest'?.246:.47))place('shrub',x,y-.04,z,.73+rand()*.71)
        continue
      }
      const around=blocks(u,v),garden=rural&&around.some(a=>urban.has(a.kind)&&a.kind!=='bed')
      if(near.includes('trail')&&!garden&&rand()<.57)continue
      if(garden&&rand()<.51){
        place(rand()<.31?'berry':'flowers',x,y-.021,z,.74+rand()*.38,Math.floor(rand()*4))
      }else if(around.length&&rand()<.25){
        place(id==='forest'&&rand()<.24?'fungus':rand()<.78?'shrub':'berry',x,y-.021,z,.61+rand()*.47)
      }else if(patch>.28&&rand()<.39){
        place(patch>.52&&rand()<.51?'flowers':'tuft',x,y-.006,z,.59+rand()*.62,(Math.floor(x*.31)+Math.floor(z*.62))%4)
      }else if(rand()<.066)place('tuft',x,y-.018,z,.61+rand()*.47)
    }else if(t==='trail'&&rand()<.18)place('gravel',x,y,z,.69)
    else if(t==='snow'&&!a&&patch>.24&&rand()<.2)place('snow',x,y-.04,z,.98)
    else if(t==='mud'&&!a&&near.includes('beach')&&patch>.34)place('rush',x,y-.073,z,.48+rand()*.29)
    else if(t==='marsh'&&!a&&patch>.61&&rand()<.31)place('reed',x,y-.065,z,.8+rand()*.62)
    else if(t==='beach'&&near.some(k=>grass.has(k))&&!a&&patch>.23&&rand()<.37)place('tuft',x,y,z,.96)
  }
  if(island)rand=sampleSeed(w*h*2)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const t=at(i,j)
    if(!wet.has(t))continue
    const y=surface(world,i,j)
    for(const [dx,dz] of neighbours){
      const to=at(i+dx,j+dz)
      if(!to||!materials[to][1]||['plank','jetty','falls'].includes(to)||wall.has(to))continue
      const x=i+.5+dx*.27,z=j+.5+dz*.27
      if(id==='river'&&Math.abs(x-15.32)<1.17&&Math.abs(z-14.24)<.85)continue
      if(stream(id,x,z)?.dist<.71)continue
      const density=sin(x*.62+z*1.33)+.39*cos(z*.46-x*1.65)
      if(t==='spring'){
        place('shore',x,y+.231,z,1.79)
      }else if(density>-.19){
        place('shore',x,y+.068,z,.91+rand()*.78)
        if(density>.08)place(rand()<.6?'reed':'rush',x+dz*.22,y,z+dx*.22,.73+rand()*.592)
      }
    }
  }
  if(['forest','lake','river','swamp','tideflat'].includes(id)){
    // Seed flower drifts in open glades. No collision or canopy on paths.
    if(id==='forest')for(const [u,v,tone] of [[17.1,10.8,4],[13.7,21.72,1],[22.8,24.1,3],
      [29.48,21.38,0],[26.96,9.8,2],[40.78,6.98,1],[7.85,14.9,4],
      [28.36,15.71,1],[34.18,8.31,0],[19.75,28.93,4],[30.6,27.3,2]]){
      for(let j=0;j<7;j++){
        const x=u+(rand()-.5)*3.821,z=v+(rand()-.5)*1.56
        const i=Math.floor(x),l=Math.floor(z)
        if(!grass.has(at(i,l))||occupied.has(l*w+i))continue
        place(j%3?'flowers':'bracken',x,surface(world,i,l)-.024,z,.692+rand()*.437,j%3?tone:1)
      }
    }
    // Honour the original flowers painted onto the map by the level designer.
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      if(at(i,j)!=='flowers'||occupied.has(j*w+i))continue
      const tone=Math.floor((sin(i*.78+j*.518)*.5+.5)*4.99)
      place('flowers',i+.284+.432*rand(),surface(world,i,j)-.014,
        j+.284+.432*rand(),.766+.406*rand(),tone)
    }
  }
  // Loose flower borders flank each dock path. There is still an opening
  // along the centreline, and the plants use the real underlying height.
  if(rural){
    for(let i=0;i<92;i++){
      if(island)rand=sampleSeed(w*h*2+1+i)
      const u=rand()*w,v=rand()*h,x=Math.floor(u),z=Math.floor(v)
      if(!grass.has(at(x,z))||occupied.has(z*w+x))continue
      if(!neighbours.some(([dx,dz])=>at(x+dx,z+dz)==='trail'))continue
      place('flowers',u,surface(world,x,z),v,.83,i%3)
    }
  }
  // A few crushed pebbles gather along the final painted shoulders.
  // Sample sparsely from the baked mask, independent of the old tile trail.
  if(['forest','river','lake','farm','twin','crescent','swamp'].includes(id)){
    for(let j=0;j<2*w*h;j++){
      if(island)rand=sampleSeed(w*h*3+j)
      const x=rand()*w,z=rand()*h,u=Math.floor(x),v=Math.floor(z)
      const k=Math.round((z+pad)*density)*stride+Math.round((x+pad)*density)
      const road=lanes.getZ(k)
      if(road<.22||road>.54||lanes.getX(k)>.04||occupied.has(v*w+u))continue
      if(!grass.has(at(u,v))&&at(u,v)!=='trail')continue
      if(cos(.98*x-.71*z)+.35*sin(1.4*z+x)>.13)place('gravel',x,surface(world,u,v),z,.31+rand()*.26,0)
    }
  }
  for(const {source,list} of group.values()){
    if(time&&source.material.defines.SOFT_FOLIAGE)canopyWind(source.material,time,true)
    const batch=new T.InstancedMesh(source.geometry,source.material,list.length)
    batch.name=source.name
    list.forEach((m,i)=>batch.setMatrixAt(i,m))
    batch.castShadow=batch.receiveShadow=true
    scene.add(batch)
  }
}

// A broken face under each ledge. Stack courses with a capping stone and
// tufts only on the upper shelf, and leave the stream bed open at the lip.
export function escarpment(k,world,x,z,y,t,rand){
  const {tiles,id}=world,{round,leaf}=k,i=Math.floor(x),j=Math.floor(z)
  const frost=t==='frost',reef=t==='reef'
  const p=frost?[0x6e86ae,0x879fc3,0xacc7e1,0xd4ebf6]:reef?
    [0x645966,0x807177,0x90817e,0xb2a092]:[0x594346,0x73564c,0x926f58,0xb58b65]
  const front=tiles[j+1]?.[i],near=front!==t
  const run=.57*sin(.743*x+z*.59)+.38*cos(.507*x-z*.741)
  if(reef&&run>.38)return
  if(!near&&run<-.36)return
  const drop=front?Math.max(0,y-surface(world,i,j+1)):0
  const r=.52+.154*rand(),u=x+.26*(rand()-.5),v=z+.198*run
  const base=y-(near?Math.min(2.67,drop):.54)-.18
  const height=reef?.17+.21*rand()+.39*(1-run):
    (near?Math.max(.31,drop):.3)+.22+Math.max(0,run)*(j<8?1.36:.61)+rand()*.233
  const n=Math.max(1,Math.ceil(height/.67))
  for(let s=0;s<n;s++){
    const a=rand()*.51+run,b=base+height*(s+.5)/n
    const width=r*(1.18-.192*s/n)
    const bed=p[Math.min(2,Math.floor(s/n*2.6))]
    weatheredStone(k,bed,u,b-height*.5/n-.094,v,width,height/n+.134,width*.934,a,i+7*j+s)
    if(near){
      const q=u+.44*(rand()-.5)
      leaf(p[2],q,b-.12,v+.42,.33+rand()*.29,height*.49/n,.337)
      leaf(p[1],q+.27,b-.25,v+.46,.25,.27,.22)
    }
  }
  const top=base+height
  const moss=!reef&&!frost&&run>-.21
  leaf(frost?0xf2faff:moss?0x6e9642:p[3],u,top-.021,v,r*1.03,.169,r*.97)
  if(moss||frost){
    for(let a=0;a<6;a++){
      const xx=u+rand()*.81-.41,zz=v+.36*rand()+.07
      leaf(frost?0xe6f6ff:a%2?0x5a883d:0x98bd4b,xx,top+.039,zz,.184,.067+.121*rand(),.14)
      if(!frost&&rand()<.6)leaf(0x55853a,xx,top-.127,zz+.168,.081,.37*rand()+.073,.069)
    }
  }
  if(id==='summit'&&near&&drop>.9)for(let j=0;j<3;j++){
    const h=.275+rand()*.368
    round(0xbfdef3,u+rand()*.78-.39,top-h/2,v+.529,.021,h,.095,5)
  }
}
