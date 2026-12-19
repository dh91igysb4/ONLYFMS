import * as T from 'three'
import {workshop} from './hall.mjs'
import {joinery} from './architecture.mjs'
import {floorAt} from './layout.mjs'
import {randomStream} from './scenery.mjs'
import {nightLevel} from '../src/games/fishing/clock.ts'

const {PI,sin,cos}=Math,tau=2*PI
const oak=0xb16a38,honey=0xdf9b55,ink=0x603522,iron=0x364b51,brass=0xd2943b,ivory=0xffebc4,teal=0x307867,red=0xc94736
const sides=[-1,1],face=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI/2)
function daisy(k,x,y,z,h,color){
  k.round(0x498340,x,y+h*.5,z,.014,h,.01,5)
  for(const sign of sides)k.leaf(0x76ab3c,x+sign*.048,y+.5*h,z,.091,.032,.053)
  for(let i=0;i<5;i++){
    const a=i*tau/5
    k.leaf(color,x+.062*cos(a),y+h,z+.065*sin(a),.063,.045,.063)
  }
  k.leaf(0xffbe2e,x,y+h+.032,z,.053,.049,.056)
}

// Continuous terrain still comes from the map. The garden adds the surface
// relief of an actual placement, never a second obstacle or a default path.
export function gardenTile(k,id,x,z,y){
  const rand=randomStream(94837+13727*x+39317*z)
  const {patch}=joinery(k)
  if(id==='stonePath'){
    for(let j=0;j<4;j++){
      const u=x+.251+(j%2)*.493,v=z+.252+Math.floor(j/2)*.492
      const shade=[0xb5ada1,0xd1c2a6,0xadaba5,0xcabbab][Math.floor(rand()*4)]
      const drift=(rand()-.5)*.216
      const rim=Array.from({length:12},(_,i)=>{
        const a=i*tau/12+drift,r=.22+.026*rand()
        const round=t=>r*Math.sign(t)*Math.abs(t)**.52
        return [round(sin(a)),round(cos(a))]
      })
      patch(shade,12,4,(_,t,i,l)=>{
        const [dx,dz]=rim[i%12],r=[.937,1,.883,.58,0][l]
        return [u+dx*r,y+[-.058,.024,.061,.066,.069][l]+.024*dx,v+dz*r]
      },false,6,(_,l)=>.68+.106*l)
    }
  }else if(id==='flowers'){
    for(let i=0;i<7;i++){
      const t=i*2.4,r=i?.256+.093*rand():0
      daisy(k,x+.5+r*sin(t),y,z+.5+r*cos(t),.158+.157*rand(),[0xffecd8,0xf27065,0xffce56,0xd499df][(i+x+z)%4])
    }
  }else for(let i=0;i<(id==='lawn'?18:9);i++){
    const u=x+.058+.882*rand(),v=z+.062+.86*rand()
    if(id==='lawn'){
      const a=i*2.4,h=.085+rand()*.102
      patch(i%2?0x9ec640:0x71a942,2,3,(s,t)=>{
        const w=(s-.5)*.128*(1-t*t)
        return [u+cos(a)*w+.056*t*t,y-.012+h*t,v+sin(a)*w+.04*t]
      },false,0,(_,j)=>.59+.243*j)
    }else k.leaf(i%3?0xd8b478:0xb38a5e,u,y+.015,v,.027+.03*rand(),.019,.036)
  }
}

function bench(k){
  const {eased,sweep}=joinery(k)
  for(const s of sides){
    const x=.731*s
    sweep(iron,[[x,.022,-.31],[x,.433,-.221],[x,.469,0],[x,.434,.225],[x,.023,.301]],.054,7,9)
    sweep(iron,[[x,.356,.266],[x,.636,.244],[x,.711,.143],[x,.715,-.248],[x,.942,-.321]],.038,7,8)
    for(const t of sides)k.round(brass,x,.034,t*.3,.085,.068,.076,8)
    eased(honey,x,.734,0,.115,.066,.545,.022,3)
  }
  for(let i=0;i<5;i++)eased(i%2?0xc98045:oak,0,.476+.024*cos(i*1.432),.136*(i-2),1.793,.078,.124,.019,3)
  for(let i=0;i<3;i++){
    const y=.645+.168*i,z=-.286-.035*i
    eased(i===2?honey:oak,0,y,z,1.834,.146,.086,.021,3)
    for(const s of sides)k.leaf(brass,s*.742,y,z+.044,.026,.026,.017)
  }
}

function fountain(k){
  const {turned,sweep}=joinery(k)
  const pale=0xe3ceb2,stone=0xa19381
  turned(stone,0,0,0,[[.946,-.02],[.946,.072],[.902,.117],[.875,.286],[.89,.324],[.773,.322],[.732,.171]],32,6)
  turned(pale,0,0,0,[[.879,.275],[.924,.295],[.927,.361],[.892,.384],[.773,.38],[.75,.349],[.764,.294]],32,6)
  k.round(0x39b6bc,0,.309,0,.765,.019,.764,32)
  turned(pale,0,.31,0,[[.293,0],[.296,.068],[.172,.143],[.119,.435],[.183,.522],[.353,.571],[.439,.684],[.449,.742],[.379,.743],[.351,.674]],24,6)
  k.round(0x57ccce,0,1.033,0,.393,.025,.393,24)
  for(const y of [.168,.199,.804,1.031])k.round(y<.5?teal:brass,0,y,0,y<.5?.892:y<1?.176:.451,.027,undefined,32)
  for(let i=0;i<10;i++){
    const t=i*tau/10,dx=sin(t),dz=cos(t)
    const arc=(r,y)=>[dx*r,y,dz*r]
    sweep(0x73dfeb,[arc(.33,1.04),arc(.453,1.067),arc(.521,.98),arc(.595,.713),arc(.627,.34)],.023,2,6)
    k.leaf(0xbbeef3,...arc(.627,.33),.084,.035,.081)
    k.leaf(brass,...arc(.884,.176),.04,.063,.04)
    if(i%2===0)sweep(0x9fe4e7,[arc(0,1.282),arc(.137,1.403),arc(.225,1.351),arc(.325,1.044)],.019,2)
  }
  turned(brass,0,1.036,0,[[.131,0],[.084,.161],[.055,.261]],12,7)
}

// The four seasonal rewards share the same geometry on the island,
// in placement previews and on the workbench's baked icon sheet.
function seasonalTree(k,spring){
  const {turned,sweep}=joinery(k)
  const bark=spring?0x814837:0x68311f
  const colors=spring?[0xe16b92,0xf489a6,0xffb3be,0xffd6d0]:[0xa82b1d,0xe94c19,0xff7825,0xffba37]
  turned(bark,0,0,0,[[.19,0],[.128,.11],[.093,.34],[.078,.77],[.061,1.14],[.018,1.72]],11)
  for(let i=0;i<5;i++){
    const a=i*tau/5,x=cos(a),z=sin(a)
    sweep(bark,[[0,.32,0],[.09*x,.12,.09*z],[.294*x,.028,.294*z]],.042)
  }
  for(let i=0;i<10;i++){
    const a=i*2.4,y=.99+.105*i,r=i===9?.052:.458-.015*i
    const x=cos(a)*r,z=sin(a)*r
    sweep(bark,[[0,y-.59,0],[x*.24,y-.43,z*.24],[x*.86,y-.24,z*.86],[x,y,z]],.041,0,7)
    const branch=[x*.56+z*.47,y+.065,z*.56-x*.47]
    sweep(bark,[[x*.24,y-.43,z*.24],[x*.38+z*.34,y-.18,z*.38-x*.34],branch],.026)
    for(let j=0;j<5;j++){
      const t=a+j*2.3,px=x+.169*cos(t),pz=z+.169*sin(t)
      const h=y+.047*j
      const col=colors[j===4?3:Math.min(2,Math.floor((i+j)/4))]
      k.piece(new T.IcosahedronGeometry(1,1),col,px,h,pz,.255,spring?.196:.142,.232)
      if(j===0)k.leaf(colors[1],...branch,.224,.163,.213)
      if(j%2===0)for(let p=0;p<4;p++){
        const u=t+p*PI/2
        k.leaf(colors[3],px+.224*cos(t)+.042*cos(u),h+.036*sin(u),pz+.201*sin(t)+.044*sin(u),.047,.041,.044)
      }
    }
  }
}
function parasol(k){
  const {turned,patch,sweep}=joinery(k)
  turned(iron,0,0,0,[[.28,.004],[.28,.073],[.18,.134],[.07,.171],[.051,.23]],14,7)
  k.round(honey,0,1,0,.039,1.94,.032,12)
  k.round(brass,0,1.38,0,.064,.125,.061,12)
  for(let i=0;i<10;i++){
    const panel=i%2?ivory:0x2faaa6
    const point=(u,v)=>{
      const a=(i+u)*tau/10,r=.92*v
      return [r*cos(a),1.94-.315*v*v-.087*v*sin(PI*u),r*sin(a)]
    }
    patch(panel,6,6,point)
    patch(i%2?0xf3ce96:teal,6,6,point,true)
    const hem=(u,v)=>{
      const [x,y,z]=point(u,1)
      return [x,y-v*(.082+.036*sin(PI*u)),z]
    }
    for(const flip of [false,true])patch(panel,6,2,hem,flip)
    sweep(oak,[[0,1.37,0],point(0,.63),point(0,1)],.015)
    k.leaf(brass,...point(0,1),.029,.031,.029)
  }
  k.leaf(brass,0,1.97,0,.067,.077,.067)
}
function snowman(k){
  const {turned,sweep}=joinery(k),snow=0xeaf5ff
  for(const [y,r] of [[.362,.406],[.918,.303]])
    k.piece(new T.SphereGeometry(1,20,14),snow,0,y,0,r,r,r)
  for(const s of sides){
    k.leaf(iron,.106*s,.955,.278,.036,.036,.028)
    k.leaf(0xffaca0,.168*s,.887,.24,.05,.024,.019)
    sweep(oak,[[.28*s,.427,0],[.44*s,.567,0],[.556*s,.712,0]],.027)
    sweep(oak,[[.44*s,.567,0],[.605*s,.569,.06]],.021)
  }
  for(const y of [.248,.427,.584])k.leaf(iron,0,y,Math.sqrt(.406**2-(y-.362)**2),.039,.04,.026)
  for(let i=-2;i<=2;i++)k.leaf(ink,i*.048,.813+.009*i*i,.283,.014,.014,.018)
  k.round(0xff812c,0,.887,.391,.044,.212,.005,9,new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI/2))
  turned(red,0,0,0,[[.237,.625],[.278,.657],[.265,.731],[.196,.76]],20)
  sweep(red,[[.151,.71,.185],[.194,.558,.317],[.174,.373,.389]],.066,0,8)
  turned(0x24445f,0,0,0,[[.343,1.099],[.346,1.144],[.198,1.15],[.176,1.39],[0,1.391]],20)
  k.round(red,0,1.19,0,.202,.076,.195,20)
  k.leaf(brass,.089,1.19,.18,.035,.035,.025)
}

export function gardenProp(k,a){
  const {turned,sweep,eased,patch}=joinery(k),{box,round,leaf,beam}=k
  const id=a.deco
  if(id==='cherryTree'||id==='mapleTree')seasonalTree(k,id==='cherryTree')
  else if(id==='snowman')snowman(k)
  else if(id==='parasol')parasol(k)
  else if(id==='bench')bench(k)
  else if(id==='fountain')fountain(k)
  else if(id==='fence'){
    const mask=a.links||1
    const post=(x,z,h)=>{
      eased(oak,x,h/2,z,.126,h,.125,.018,3)
      eased(honey,x,h,z,.153,.064,.15,.016,3)
      box(iron,x,.126,z,.138,.081,.137)
    }
    post(0,0,.873)
    for(const [i,[dx,dz]] of [[1,0],[-1,0],[0,1],[0,-1]].entries()){
      if(!(mask&(1<<i)))continue
      const length=a.links?.514:.421
      if(!a.links)post(dx*length,dz*length,.752)
      for(const y of [.317,.654]){
        beam(oak,[0,y,0],[dx*length,y,dz*length],.106,.145)
        leaf(brass,dz*.07,y,dx*.07,.026,.028,.024)
      }
    }
    if(!a.links){
      post(-.421,0,.752)
      for(const y of [.317,.654])beam(oak,[-.421,y,0],[0,y,0],.106,.145)
    }
  }else if(['lamp','crystalLamp','memorialLamp'].includes(id)){
    const crystal=id==='crystalLamp',memorial=id==='memorialLamp',h=memorial?.912:crystal?1.117:1.611
    turned(iron,0,0,0,[[.202,0],[.207,.089],[.146,.142],[.117,.286],[.079,.335],[.054,h-.216],[.192,h-.158],[.207,h-.099]],12,7)
    for(const y of [.162,h-.216])round(brass,0,y,0,.139,.049,.148,12)
    if(crystal){
      turned(0x92f4ff,0,h,0,[[.04,-.111],[.189,.109],[.181,.311],[.003,.558]],6,2)
      for(let i=0;i<4;i++){
        const dx=sin(i*PI/2),dz=cos(i*PI/2)
        sweep(brass,[[dx*.137,h-.151,dz*.137],[dx*.232,h+.072,dz*.232],[dx*.192,h+.187,dz*.192]],.021,7)
      }
    }else{
      turned(memorial?0xffab54:0xffdf8a,0,h,0,[[.145,-.112],[.193,.058],[.162,.297]],8,4)
      for(const x of sides)for(const z of sides)beam(iron,[x*.114,h-.119,z*.114],[x*.142,h+.319,z*.142],.032)
      turned(memorial?red:teal,0,h,0,[[.263,.278],[.286,.325],[.192,.376],[.067,.485]],12,3)
      leaf(brass,0,h+.501,0,.071,.092,.071)
      if(memorial)for(const s of sides)leaf(red,s*.166,h-.218,.09,.029,.097,.038)
    }
  }else if(id==='mailbox'){
    eased(oak,0,.423,0,.14,.862,.142,.021)
    eased(honey,0,.762,0,.681,.093,.573,.028)
    eased(red,0,1.029,0,.649,.54,.53,.112)
    eased(0x9d372a,0,1.036,.248,.546,.424,.09,.041)
    eased(ink,0,1.092,.302,.408,.043,.04,.012)
    box(ivory,0,.944,.309,.281,.124,.02)
    for(const s of sides)beam(oak,[s*.134,.994,.322],[0,.931,.324],.012)
    box(iron,.332,1.22,.047,.04,.481,.04)
    box(red,.333,1.413,.126,.065,.122,.201)
    round(brass,0,.276,0,.126,.058,.124,8)
  }else if(id==='pot'){
    turned(0xbe6243,0,0,0,[[.22,0],[.242,.049],[.313,.397],[.368,.434],[.362,.532],[.283,.54],[.268,.489]],16,6)
    round(teal,0,.365,0,.321,.061,.329,16)
    round(ink,0,.493,0,.292,.043,.292,16)
    for(let i=0;i<8;i++){
      const t=2.4*i
      daisy(k,.211*cos(t),.506,.211*sin(t),.267+.142*sin(3*t),[ivory,red,0xffbc47][i%3])
    }
  }else if(id==='flag'){
    turned(iron,0,0,0,[[.218,0],[.214,.083],[.103,.194],[.044,.232],[.033,2.201]],10,7)
    leaf(brass,0,2.227,0,.072,.091,.072)
    for(let j=0;j<3;j++)for(const s of sides)patch([teal,ivory,red][j],14,3,(u,v)=>{
      const t=(j+v)/3
      return [.757*u*(1-.28*Math.min(t,1-t)*2),1.541+t*.606-.111*u,.101*sin(8*u+.667*t)]
    },s>0,8)
  }else if(id==='statue'){
    turned(0x918873,0,0,0,[[.436,0],[.432,.124],[.334,.148],[.316,.443],[.402,.475],[.387,.553]],8,6)
    box(brass,0,.283,.32,.226,.118,.037)
    for(let i=0;i<4;i++){
      const t=i*PI/2
      sweep(teal,[[.277*cos(t),.538,.277*sin(t)],[.239*cos(t+.85),.752,.239*sin(t+.85)],[0,.944,0]],.064,7,7)
    }
    k.piece(new T.IcosahedronGeometry(1,1),0xdeb569,0,1.083,0,.323,.193,.139,undefined,7)
    for(const s of sides){
      leaf(brass,-.329,1.082+s*.106,0,.131,.134,.061)
      leaf(ink,.181,1.111,.12*s,.027,.029,.029)
      leaf(0xaf7b3a,-.078,1.03,.136*s,.133,.084,.032)
    }
    leaf(brass,-.081,1.253,0,.145,.103,.065)
  }
}

// Shared additive footprints avoid one dynamic light per decoration.
export function dressIsland(world,scene){
  if(world.garden?.length){
    const k=workshop()
    for(const {id,tx:x,ty:z} of world.garden)gardenTile(k,id,x,z,floorAt(world,{x,z,w:1,d:1}))
    const m=k.finish('정원 바닥')
    m.userData.terrain=true
    m.material.defines.SHORE_VIEW=1
    scene.add(m)
  }
  const motion=scene.userData.isleMotion=[]
  const lights=world.items.filter(a=>['lamp','memorialLamp','crystalLamp'].includes(a.deco))
  if(lights.length&&nightLevel(world.live.cond?.gameMinute??720)>.2){
    const ring=new T.PlaneGeometry(2.8,2.8,12,12)
    ring.rotateX(-Math.PI/2)
    const p=ring.attributes.position,colors=[]
    for(let i=0;i<p.count;i++){
      const k=Math.max(0,1-Math.hypot(p.getX(i),p.getZ(i))/1.4)**2
      colors.push(k,k,k)
    }
    ring.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
    const pools=new T.InstancedMesh(ring,mat,lights.length)
    lights.forEach((a,i)=>{
      pools.setMatrixAt(i,new T.Matrix4().makeTranslation(a.x+.5,floorAt(world,a)+.096,a.z+.5))
      pools.setColorAt(i,new T.Color(a.deco==='crystalLamp'?0x67dbff:a.deco==='lamp'?0xffcf73:0xff9950))
    })
    scene.add(pools)
    motion.push(t=>{mat.opacity=.72+.035*sin(t*3.25)})
  }
  const jets=world.items.filter(a=>a.deco==='fountain')
  if(jets.length){
    const water=new T.InstancedMesh(new T.IcosahedronGeometry(.044,0),new T.MeshStandardMaterial({color:0xcbfaff,roughness:.17}),jets.length*10)
    const matrix=new T.Matrix4(),centres=jets.map(a=>{
      const [x,z]=world.gardenShape.point(a.x+1,a.z+1)
      return [x,floorAt(world,a),z]
    })
    water.frustumCulled=false
    scene.add(water)
    motion.push(t=>{
      centres.forEach(([x,y,z],i)=>{
        for(let j=0;j<10;j++){
          const u=(t*1.84+j*.173)%1,a=j*tau/10,r=.449+.196*u
          water.setMatrixAt(i*10+j,matrix.makeTranslation(x+r*sin(a),y+1.085-.746*u*u,z+r*cos(a)))
        }
      })
      water.instanceMatrix.needsUpdate=true
    })
  }
}

// The same map diff colours the workbench and emits leaves only on cells
// which actually became grass. No scene rebuild for a new animation frame.
export function openingLeaves(scene,ground){
  const p=new T.Vector3(),q=new T.Quaternion(),scale=new T.Vector3(),matrix=new T.Matrix4()
  const euler=new T.Euler()
  let batch,source,roots
  return cue=>{
    if(!cue?.cells.length){if(batch)batch.visible=false;return}
    if(source!==cue.cells){
      source=cue.cells
      roots=source.map(({tx,ty})=>ground(tx+.5,ty+.5))
      if(batch){
        scene.remove(batch);batch.dispose();batch.geometry.dispose();batch.material.dispose()
      }
      batch=new T.InstancedMesh(new T.OctahedronGeometry(),new T.MeshStandardMaterial({roughness:.95}),roots.length*5)
      batch.name='개간한 땅의 잎'
      batch.frustumCulled=false
      for(let i=0;i<batch.count;i++)batch.setColorAt(i,new T.Color([0xe2b356,0x66a547,0xdad04e,0x9fba3f,0xffce7b][i%5]))
      scene.add(batch)
    }
    batch.visible=true
    for(let i=0;i<batch.count;i++){
      const a=i*2.4,t=T.MathUtils.clamp((cue.t-.13*(.5+.5*sin(a)))/.87,0,1)
      p.copy(roots[Math.floor(i/5)])
      p.x+=sin(a)*(.155+.57*t);p.z+=cos(a)*(.115+.66*t)
      p.y+=sin(t*PI)*(.537+.61*cos(2*a)**2)+.097
      q.setFromEuler(euler.set(a+5*t,4*t,a-3*t))
      scale.set(.126,.025,.073).multiplyScalar(sin(PI*t)**.54)
      batch.setMatrixAt(i,matrix.compose(p,q,scale))
    }
    batch.instanceMatrix.needsUpdate=true
  }
}
