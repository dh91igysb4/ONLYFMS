// Full meshes for the shop turntable and the offline HUD atlas. This module
// isn't imported by Game. Inventory changes need no GPU scene or readback.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {workshop} from './hall.mjs'
import {joinery} from './architecture.mjs'
import {lotModel} from './region-life.mjs'
import {gardenTile} from './isle-garden.mjs'
import {produce} from './farm-plants.mjs'
import {serving} from './farm-stations.mjs'
import {makeEquipment} from './audit/equipment.mjs'
import {FURNITURE,furnSpan} from '../src/games/fishing/home.ts'
import {DECOS,decoSpan,decoWalkable} from '../src/games/fishing/deco.ts'
import {RECIPES} from '../src/games/fishing/farm/data.ts'

const {sin,cos,PI}=Math,tau=PI*2
const ink=0x263446,brass=0xf9b642,pearl=0xfff1cf,leather=0x83422a,steel=0xabceda
const vec=p=>new T.Vector3(...p)
function kit(root){
  const finishes=new Map()
  function put(shape,color,x=0,y=0,z=0,metal=0){
    const key=color+'-'+metal
    if(!finishes.has(key))finishes.set(key,new T.MeshStandardMaterial({
      color,metalness:metal,roughness:metal?.29:.62,side:T.DoubleSide,
    }))
    const m=new T.Mesh(shape,finishes.get(key))
    m.position.set(x,y,z)
    root.add(m)
    return m
  }
  const cushion=(c,x,y,z,w,h,d,r,metal=0)=>put(new RoundedBoxGeometry(w,h,d,3,r),c,x,y,z,metal)
  function oval(c,x,y,z,a,b=a,d=a,metal=0){
    const m=put(new T.SphereGeometry(1,28,20),c,x,y,z,metal)
    m.scale.set(a,b,d)
    return m
  }
  const loop=(c,x,y,z,r,t,metal=.33)=>put(new T.TorusGeometry(r,t,10,40),c,x,y,z,metal)
  const lathe=(c,x,y,z,p,metal=0,n=32)=>put(new T.LatheGeometry(p.map(a=>new T.Vector2(...a)),n),c,x,y,z,metal)
  function cord(c,r,pts,metal=0){
    const curve=new T.CatmullRomCurve3(pts.map(vec))
    return put(new T.TubeGeometry(curve,pts.length*5,r,10),c,0,0,0,metal)
  }
  return {put,cushion,oval,loop,lathe,cord}
}

// Reel seats, guides and wraps are oversized so tiers still read at 32px.
function rod(k,t){
  const {lathe,cord,oval,loop,cushion}=k
  const [shaft,trim,grip]=[
    [0xf2c36b,0x9c4b23,0x834926],[0xffedb6,0xe34132,0xa56735],
    [0x58729a,0x46ceff,0x394464],[0xb7202e,brass,0x752c26],
    [pearl,0xb98354,0x654137],[0x18b492,brass,0x9e2433],
  ][t-1]
  const collar=(c,h,r,d,metal=.18)=>lathe(c,0,h,0,[[0,-d],[r*.94,-d],[r,-d*.7],[r,d*.7],[r*.94,d],[0,d]],metal)
  collar(grip,.48,.135,.54)
  collar(trim,.022,.15,.06)
  for(let i=0;i<4;i++)collar(i===3?trim:0x4e3027,.18+.129*i,.137,i===3?.061:.012)
  lathe(shaft,0,0,0,[[.124,.98],[.127,1.18],[.066,2.75],[.038,3.22],[0,3.26]],.15)
  for(const [y,r] of [[1.05,.145],[1.47,.12],[2.16,.1],[2.74,.077],[3.18,.062]]){
    collar(trim,y,r,.056)
    if(t!==1&&y>1.1)loop(steel,r+.053,y,0,.057,.021).rotation.x=1.35
  }
  if(t>1){
    cord(0xffedb1,.019,[[.49,.7,0],[.18,1.47,0],[.152,2.16,0],[.118,3.19,0]])
    cord(brass,.065,[[0,.8,0],[.34,.72,0],[.39,.62,0]],.3)
    const disk=(c,z,r)=>lathe(c,.42,.64,z,[[0,-.086],[r,-.076],[r,.052],[r*.89,.085],[0,.086]],.31).rotation.x=PI/2
    disk(ink,0,.306);disk(trim,.12,.268);disk(shaft,.201,.193)
    cushion(brass,.525,.59,.296,.33,.072,.058,.028,.41).rotation.z=-.48
    oval(ink,.685,.5,.333,.069)
    if(t>=4)for(let i=0;i<6;i++)oval(pearl,.42+.148*cos(i*PI/3),.64+.148*sin(i*PI/3),.295,.023)
  }else{
    cord(pearl,.021,[[0,3.2,0],[.55,2.7,0],[.99,2.2,0]])
    oval(0xeb4736,.99,2.2,0,.101,.155,.101).rotation.z=.72
  }
  if(t===5){
    oval(pearl,0,1.57,.076,.234,.207,.15)
    for(const s of [-1,1])oval(ink,s*.091,1.59,.213,.055,.067,.025)
    cushion(pearl,0,1.387,.158,.236,.142,.088,.026)
  }
  if(t===6){
    for(const s of [-1,1]){
      cord(brass,.046,[[0,1.11,0],[s*.251,1.38,0],[s*.233,1.62,0],[s*.11,1.85,0]],.38)
      cord(trim,.034,[[s*.16,1.28,0],[s*.347,1.43,0],[s*.43,1.74,0]],.25)
    }
    oval(0xb9eeff,0,1.5,.137,.174,.174,.174,.28)
    collar(0xd42635,2.68,.098,.112)
  }
}

function tackle(k,id){
  const {lathe,cord,oval,loop,cushion}=k
  if(id==='cork'){
    lathe(0xd9934d,0,0,0,[[0,-.67],[.13,-.66],[.37,-.36],[.45,-.12],[.44,.17],[0,.17]])
    lathe(0xe83b2a,0,0,0,[[.444,.16],[.41,.36],[.286,.51],[.103,.631],[.07,.91],[0,.93]],.13)
    lathe(pearl,0,0,0,[[.453,-.01],[.455,.12],[.449,.2]])
    loop(ink,0,-.749,0,.102,.034)
    oval(brass,0,.89,0,.087)
  }else if(id==='trap'){
    // Two hoops and woven diagonal ribs around a tapered basket.
    lathe(0x814223,0,0,0,[[.377,-.52],[.446,-.22],[.425,.223],[.275,.52],[.176,.52],[.11,.21]])
    for(let i=0;i<9;i++)for(const s of [-1,1]){
      const a=i*tau/9
      cord(s>0?0xe49945:0xffcd77,.028,[[.39,-.5],[.458,-.23],[.444,.21],[.302,.51]].map(([r,y],j)=>
        [r*cos(a+s*j*.39),y,r*sin(a+s*j*.39)]))
    }
    for(const [y,r] of [[-.5,.391],[0,.46],[.51,.30]])loop(0x573226,0,y,0,r,.053,0).rotation.x=PI/2
    cord(0xb96330,.046,[[-.26,.53,0],[-.17,.81,0],[.16,.81,0],[.26,.53,0]])
  }else if(id==='barbed'){
    loop(steel,-.34,.72,0,.183,.062)
    cord(steel,.088,[[-.34,.589,0],[-.362,-.17,0],[-.29,-.555,0],[.084,-.683,0],[.39,-.464,0],[.424,-.14,0]],.46)
    lathe(steel,.424,0,0,[[.09,-.177],[.09,-.04],[0,.315]],.48)
    lathe(steel,.37,.053,0,[[0,-.127],[.087,.072],[0,.092]],.46).rotation.z=.8
    for(let i=0;i<4;i++)loop(0xec3c29,-.342,.23+i*.075,0,.1,.042,.14).rotation.x=PI/2
  }else if(id==='spinner'){
    loop(steel,0,.796,0,.104,.033)
    cord(steel,.031,[[0,.702,0],[0,.16,0],[0,-.577,0]])
    oval(brass,0,-.187,0,.16,.337,.16,.4)
    for(const s of [-1,1]){
      oval(s>0?steel:brass,s*.256,.291,.028,.182,.397,.077,.47).rotation.z=s*.579
      cord(steel,.033,[[0,-.459,0],[s*.052,-.792,0],[s*.233,-.769,0],[s*.246,-.59,0]],.27)
    }
    oval(0xe44727,0,-.44,0,.105)
  }else{
    oval(0x8748df,0,0,0,.477,.566,.471,.18)
    for(const s of [-1,1]){
      loop(brass,0,0,0,.493,.041).rotation.set(.99,s*.38,.15)
      loop(brass,0,s*.649,0,.102,.041)
    }
    oval(0xffeda7,0,0,.432,.205,.189,.089)
    oval(ink,0,.01,.51,.06,.151,.046)
    cushion(brass,0,-.535,0,.37,.113,.316,.05)
  }
}

function pack(k,t){
  const {cushion,cord,oval,loop}=k
  const [body,flap,strap]=[
    [0xb96b39,0xf1ad50,0x6d3423],[0x347e80,0x55b6ac,0x774528],[0x334974,0x4275ac,0xb76c36],
    [0x982f37,0xdf5240,0x67332d],[0x134a49,0x0f9480,0x643920],
  ][t-1]
  const width=.78+t*.043,h=.86+t*.068
  cord(strap,.056,[[-.165,h-.1,0],[-.126,h+.135,0],[.119,h+.135,0],[.161,h-.1,0]])
  cushion(body,0,h/2,0,width,h,.55,.175)
  for(const s of [-1,1]){
    cord(strap,.07,[[s*.23,.11,-.18],[s*.296,.54,-.414],[s*.217,h-.05,-.161]])
    if(t>=2){
      cushion(flap,s*width*.514,.319,0,.249,.518,.4,.091)
      cushion(strap,s*width*.527,.53,0,.251,.113,.415,.048)
    }
    cushion(strap,s*.243,.315,.313,.102,.45,.099,.042)
  }
  cushion(flap,0,h*.316,.311,width*.821,h*.431,.238,.089)
  cushion(strap,0,h*.47,.429,width*.704,.047,.031,.017)
  cushion(flap,0,h-.175,.188,width*1.012,.443,.42,.124)
  for(const s of t===1?[0]:[-1,1]){
    cushion(strap,s*.255,h-.301,.392,.111,.298,.066,.024)
    cushion(brass,s*.255,h-.384,.432,.153,.101,.032,.018,.3)
    cushion(leather,s*.255,h-.384,.451,.073,.041,.014,.006)
  }
  if(t>=3){
    const bed=t===3?0xefa94c:t===4?0x478e9b:0xf6cf76
    cushion(bed,0,h+.061,.032,1.17,.288,.322,.137)
    for(const s of [-1,1])loop(strap,s*.32,h+.061,.032,.147,.032,0).rotation.y=PI/2
  }
  if(t===5) for(let j=0;j<4;j++)oval(brass,.074*cos(j*PI/2),.34+.074*sin(j*PI/2),.436,.054,.055,.019,.37)
}

// Cross sections along the boot from heel to toe. Raise the instep under
// the ankle and turn the outsole up at the toe.
function shoes(k,t){
  const {put,cord,cushion,oval}=k
  const tall=t===1||t===4
  const [body,trim,rubber]=[[0xe8a333,0x76422b,0x39455c],[0x2599b4,pearl,pearl],[0xe84228,0xffc44c,pearl],[0x60402d,0xb98855,ink]][t-1]
  const sections=[[-.723,.107,.507],[-.642,.26,.589],[-.38,.306,.633],[-.14,.321,.544],[.105,.344,.384],[.403,.363,.29],[.615,.303,.239],[.756,.186,.209],[.814,.051,.19]]
  for(const s of [-1,1]){
    const z=s*.394,dx=s*.093
    for(const sole of [true,false]){
      const g=new T.BufferGeometry(),v=[],idx=[],n=32
      sections.forEach(([x,width,top],i)=>{
        const rise=.091*Math.max(0,x*2-1)
        for(let j=0;j<n;j++){
          // A broad, nearly flat welt supports the full width of the upper.
          // Round only the top of the foot so the sole meets both sidewalls.
          const a=j*tau/n,e=sole ? .29 : sin(a)<0 ? .38 : .75
          const u=Math.sign(cos(a))*Math.abs(cos(a))**e
          const p=Math.sign(sin(a))*Math.abs(sin(a))**e
          const instep=tall ? top : Math.min(top,.505)
          const y=sole ? .079+p*.081 : .104+(instep+.045)*(1+p)*.5
          v.push(x*(sole?1.022:1)+dx,y+rise,z+width*u*(sole?1.04:1))
          if(i){const l=(i-1)*n+j,r=(i-1)*n+(j+1)%n;idx.push(l,l+n,r,r,l+n,r+n)}
        }
      })
      // Separate the cap normals from the curved sides at heel and toe.
      for(const start of [0,(sections.length-1)*n]){
        const cap=v.length/3
        v.push(...v.slice(start*3,(start+n)*3))
        for(let j=1;j<n-1;j++){
          if(start)idx.push(cap,cap+j+1,cap+j)
          else idx.push(cap,cap+j,cap+j+1)
        }
      }
      g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals()
      put(g,sole?rubber:body)
    }
    const x=dx-.392,h=tall?1.09:.635
    cushion(body,x,h*.638,z,.626,h*.83,.579,.131)
    cushion(trim,x,h,z,.669,.152,.63,.073)
    oval(0x372420,x,h+.071,z,.249,.031,.226)
    if(t!==1){
      for(let j=0;j<(t===4?5:3);j++){
        const u=dx+.195-.109*j,y=.492+.068*j
        cord(t===4?ink:pearl,.027,[[u,y-.073,z-.193],[u,y+.014,z],[u,y-.073,z+.193]])
      }
      if(s>0)for(let j=0;j<2;j++)cushion(trim,dx-.18+j*.149,.361,z+.318,.078,.276,.035,.015).rotation.z=-.54
    }
    if(t===4)for(let j=0;j<6;j++)cushion(ink,dx-.55+.207*j,.02,z,.133,.095,.53,.019)
  }
}

function treasure(k,id){
  const {put,oval,loop,lathe,cord}=k
  if(id==='dragon-pearl'){
    oval(0xfbb231,0,0,0,.477,.477,.477,.35)
    loop(0xffe89a,0,0,0,.55,.049).rotation.x=.5
    for(let j=0;j<3;j++){
      const a=j*tau/3
      cord(0xf76422,.074,[[.49,0],[.64,.32],[.72,.41],[.6,.66]].map(([r,d])=>[r*sin(a+d),r*cos(a+d),0]),.19)
    }
    oval(0xfff5d6,-.163,.206,.4,.094,.107,.022)
  }else if(id==='dragon-breath'){
    for(let i=0;i<3;i++){
      const pts=Array.from({length:27},(_,j)=>{
        const u=j/26,a=u*6.85+i*tau/3,r=.197+.305*sin(u*PI)
        return [r*cos(a)+.42*u*u,-.68+1.4*u,r*sin(a)]
      })
      cord([0x52c9ff,0xdaffff,0x498dd3][i],.094,pts,.23)
    }
  }else if(id==='imugi-scale'){
    const shape=new T.Shape()
    shape.moveTo(0,-.628)
    shape.bezierCurveTo(-.21,-.39,-.71,.297,-.243,.494)
    shape.quadraticCurveTo(0,.616,.243,.494)
    shape.bezierCurveTo(.71,.297,.21,-.39,0,-.628)
    for(const s of [-1,1,0]){
      const m=put(new T.ExtrudeGeometry(shape,{depth:.067,bevelThickness:.046,bevelSize:.04,bevelSegments:4}),
        s?0x1c8065:0x33c9a1,s*.298,s?.09:-.094,s?0:.174,.24)
      m.rotation.z=s*.375
    }
    for(const s of [-1,1])cord(0xc5ffe4,.03,[[s*.336,.068,.302],[s*.25,-.259,.302],[0,-.649,.302]],.2)
    oval(0xa1ffd6,0,.045,.287,.053,.339,.031)
  }else if(id==='badge'){
    const shape=new T.Shape()
    for(let j=0;j<10;j++){
      const r=j%2?.29:.591,a=j*PI/5
      shape[j?'lineTo':'moveTo'](r*sin(a),r*cos(a))
    }
    shape.closePath()
    put(new T.ExtrudeGeometry(shape,{depth:.13,bevelSize:.042,bevelThickness:.07,bevelSegments:3}),brass,0,0,0,.3)
    oval(pearl,0,0,.19,.18,.18,.1,.35)
  }else if(id==='meal'){
    lathe(0xd8a268,0,0,0,[[0,-.52],[.381,-.49],[.462,-.22],[.372,.28],[.451,.44],[.36,.462],[.329,.364],[0,.356]])
    lathe(0x278f99,0,0,0,[[.454,-.27],[.471,-.21],[.412,.12]])
    oval(pearl,0,-.055,.446,.175,.09,.014)
    for(let i=0;i<46;i++){
      const r=.344*Math.sqrt(i/46)
      oval(i%2?0xd17837:0xffc06c,r*sin(i*2.4),.565-r*r*1.45,r*cos(i*2.4),.061,.043,.053)
    }
  }else if(id==='bomb'){
    oval(0x374661,0,0,0,.5,.5,.5,.31)
    lathe(brass,0,0,0,[[.195,.407],[.196,.59],[0,.61]],.4)
    cord(0xbf7035,.044,[[0,.57,0],[.087,.77,0],[.38,.797,0],[.506,.734,0]])
    for(let j=0;j<6;j++)oval(j%2?0xffb600:0xf34925,.53+.128*sin(j*PI/3),.735+.128*cos(j*PI/3),0,.045,.082,.045).rotation.z=-j*PI/3
  }else{
    // Stagger the girdle, table and pavilion, with alternating facet colours.
    const ruby=id==='ruby',amethyst=id==='amethyst',raw=id==='crystal'
    const tones=ruby?[0xdc1833,0xa61442,0xfc4e54]:amethyst?[0xa649dc,0x6d35bb,0xd788ff]:
      raw?[0x1fc1b4,0x16969b,0x93fee1]:[0x55cafa,0x358bdc,0xb6f6ff]
    function cut(x,y,scale,angle){
      const pts=[],colors=[],n=ruby?8:10
      const sections=raw||amethyst?[[.047,-.58],[.315,-.422],[.315,.32],[.003,.68]]:
        [[.002,-.562],[.673,.077],[.652,.183],[.419,.417],[.001,.417]]
      function vertex(i,j,shade){
        const [r,h]=sections[i],a=(j+i*.5)*tau/n
        pts.push(scale*r*cos(a),scale*h,scale*r*sin(a))
        colors.push(...new T.Color(tones[shade%3]))
      }
      for(let i=1;i<sections.length;i++)for(let j=0;j<n;j++){
        for(const [a,b] of [[i-1,j],[i,j],[i,j+1]])vertex(a,b,j+i)
        for(const [a,b] of [[i-1,j],[i,j+1],[i-1,j+1]])vertex(a,b,j+i+1)
      }
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals()
      const m=put(g,0xffffff,x,y,0,.21)
      m.material.vertexColors=true
      m.rotation.z=angle
      if(ruby)m.scale.set(.94,1.16,.91)
    }
    if(amethyst||raw)for(const s of [-1,1])cut(s*.367,-.146,s===1?.693:.78,-s*.458)
    cut(0,0,1,raw?-.19:.09)
  }
}

function materials(k,id){
  const {put,lathe,loop,cushion}=k
  if(id==='wood'){
    for(const [x,y] of [[-.285,0],[.285,0],[0,.475]]){
      const layers=[[0x87411e,.293,.591],[0xf0b665,.241,.598],[0xc57436,.15,.603],[0xffcf81,.127,.607]]
      for(const [c,r,h] of layers)lathe(c,x,y,0,[[0,-h],[r,-h],[r,h],[0,h]],0,12).rotation.x=PI/2
    }
    for(const z of [-.26,.28])loop(0xe5a756,0,.17,z,.59,.047,0)
  }else if(id==='iron'){
    for(const [x,y] of [[0,0],[.327,.201],[-.327,.201],[0,.402]])
      cushion(y>.32?0xbbd9e5:0x7891aa,x,y,0,.604,.209,.987,.04,.39)
  }else{
    for(const [x,y,z,r] of [[0,0,0,.56],[-.365,-.215,.348,.301],[.369,-.259,.364,.26]]){
      const stone=put(new T.DodecahedronGeometry(r),0x77798a,x,y,z,.06)
      stone.rotation.set(.19+x,r,.4+y)
      stone.scale.y=.86
    }
    if(id==='goldOre')for(let j=0;j<9;j++){
      const a=j*2.4,r=.314+.12*sin(j)
      put(new T.DodecahedronGeometry(.108+.059*cos(j)),brass,r*cos(a),r*sin(a),.27+.11*cos(j),.36)
    }
  }
}

function fridge(k,t){
  const {cushion,oval}=k,w=.799+.089*t,h=1.33+.085*t,c=[0xe4e9dc,0x58c0b1,0x5d95cf,0x364e67][t-1]
  cushion(ink,0,h/2,0,w,h,.725,.087)
  for(const [b,a] of [[0,.64],[.66,1]])cushion(c,0,h*(a+b)/2,.177,w+.026,(a-b)*h,.56,.083,.18)
  for(const [x,y] of [[-.32,.47],[-.32,.809]])cushion(steel,x*w,y*h,.473,.076,.291,.071,.031,.37)
  for(let i=0;i<t;i++)oval(brass,w*.32-i*.088,h*.85,.457,.035,.047,.014)
}

// Keep the art, scale and rotated footprint of the placed models.
function tabletop(kind,id){
  const k=workshop()
  if(kind==='farm'){
    if(Object.hasOwn(RECIPES,id))serving(k,id,0,0,0)
    else produce(k,id,0,0,0,.29)
    if(id==='radish'||id==='carrot'){
      for(let i=-1;i<=1;i++){
        const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-i*.61)
        k.piece(new T.SphereGeometry(1,14,10),i===0?0x397c28:0x83be38,.105*i,.366-.058*Math.abs(i),0,.064,.195,.061, q)
      }
    }
  }else{
    const outdoor=kind==='deco'
    const def=(outdoor?DECOS:FURNITURE).find(v=>v.id===id)
    if(!def)throw Error(id)
    if(!outdoor||!decoWalkable(id)){
      const [w,d]=(outdoor?decoSpan:furnSpan)(id)
      return lotModel({kind:'furniture',name:def.name,x:0,z:0,w,d,furnishing:outdoor?null:id,deco:outdoor?id:null})
    }
    const {eased}=joinery(k)
    eased(0x985c35,.5,-.092,.5,1,.175,1,.052,3)
    eased(id==='path'||id==='stonePath'?0xd0985a:0x70a538,.5,-.014,.5,1,.075,1,.037)
    gardenTile(k,id,0,0,.024)
  }
  return k.finish(id)
}

export function itemModel(key){
  const [kind,...rest]=key.split('-'),id=rest.join('-')
  const group=new T.Group(),k=kit(group)
  let yaw=-.39,pitch=.31,roll=0
  if(kind==='rod'){
    rod(k,+id)
    group.scale.x=1.23
    roll=-.785;yaw=-.08;pitch=.065
  }else if(kind==='extract'||kind==='potion')lab(k,kind,id)
  else if(kind==='bait')bait(k,id)
  else if(kind==='seed'){packet(k,group,id);yaw=-.28;pitch=.14;roll=-.18}
  else if(kind==='tackle'){tackle(k,id);roll=-.4;yaw=-.19;pitch=.14}
  else if(kind==='bag')pack(k,+id)
  else if(kind==='shoes'){shoes(k,+id);yaw=-.72;pitch=.45}
  else if(kind==='fridge')fridge(k,+id)
  else if(kind==='tool'){
    const tool=makeEquipment(id)
    for(const m of tool.children){
      m.material.metalness=.13
      m.material.color.multiplyScalar(1.48)
    }
    tool.scale.set(1.24,1,1.11)
    group.add(tool)
    yaw=id==='shovel'?-.29:1.325;pitch=.19;roll=-.643
  }else if(['farm','deco','furn'].includes(kind)){
    const model=tabletop(kind,id)
    model.material.dispose()
    model.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,side:T.DoubleSide})
    group.add(model)
    pitch=kind==='farm'?.49:.389
    if(kind==='deco'&&decoWalkable(id))pitch=.738
    if(id==='radish'||id==='carrot'||id==='wheat')roll=-.419
    if(id==='soup'||id==='stew'||id==='porkStew')pitch=.777
  }else if(kind==='mat'&&id!=='crystal'){materials(k,id);yaw=-.66;pitch=.408}
  else{
    treasure(k,id||kind);yaw=-.208;pitch=.197
    if(kind==='gem'||id==='crystal'){pitch=.37;roll=-.194}
  }
  group.name=key
  group.rotation.set(pitch,yaw,roll,'ZXY')
  group.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true})
  return group
}

// Region extracts are samples of a catch. Distinct flecks and colours separate
// the ten vials from potions, which have a bulb, stopper and gold collar.
export const sampleColors={
  village:0x23c4c7,river:0x3f9ddd,forest:0x67bc3e,lake:0x5260df,cave:0xae55df,
  island:0xff753a,tideflat:0xd19656,swamp:0x98aa24,summit:0x97e2ff,wreck:0xc3445f,
}
function lab(k,kind,id){
  const {lathe,loop,oval,cushion,cord}=k
  const sample=kind==='extract',luck=id==='luck',gold=id==='gold'
  const c=sample?sampleColors[id]:luck?0x5dd33d:gold?0xf79616:0x2996e8
  const rim=sample?steel:brass
  const section=sample?[[0,-.599],[.197,-.558],[.265,-.448],[.265,.353],[.213,.401]]:
    luck?[[0,-.564],[.35,-.56],[.45,-.324],[.33,.038],[.172,.243]]:
    gold?[[0,-.57],[.288,-.506],[.469,-.277],[.418,.04],[.176,.235]]:
    [[0,-.546],[.419,-.533],[.481,-.379],[.185,.25]]
  const top=sample?.46:.342
  lathe(c,0,0,0,[...section,[.169,top],[0,top]],.13)
  lathe(rim,0,top,0,[[.171,-.063],[.23,-.039],[.23,.052],[.176,.067]],.28)
  lathe(0xc57947,0,top+.041,0,[[.151,0],[.174,.134],[.162,.153],[0,.153]])
  if(sample){
    for(let i=0;i<5;i++){
      const t=i*2.4
      oval(0xfff4b1,.143*sin(t),-.37+.119*i,.237*cos(t),.039,.058,.031)
    }
    loop(0xe7d1a5,0,.169,0,.27,.031,.04).rotation.x=PI/2
    cord(0xbcefff,.021,[[-.185,-.426,.19],[-.18,-.287,.2],[-.18,.354,.2]])
  }else{
    const band=lathe(0xfdf3c7,0,0,0,[[.198,.21],[.185,.25],[.17,.306]],.28)
    band.scale.x=1.04
    const z=gold?.458:luck?.425:.399
    if(luck){
      for(let i=0;i<4;i++)oval(pearl,.076*sin(PI*i/2),-.231+.076*cos(PI*i/2),z,.069,.069,.037)
    }else if(gold)loop(pearl,0,-.247,z,.122,.038)
    else for(const i of [-1,1])cord(pearl,.03,[[-.134,-.314+i*.049,z],[0,-.282+i*.049,z+.048],[.134,-.322+i*.049,z]])
    oval(0xfffbdc,-.242,-.007,.265,.036,.082,.029).rotation.z=-.6
  }
}
function bait(k,id){
  const {loop,oval,cord}=k,rare=id!=='attractor'
  const color=id==='mythic'?0x9732dc:rare?0xff8d11:0xd93e35
  // Hand-tied feather lure with the eye and a recurved hook below.
  loop(steel,0,.537,0,.108,.033)
  cord(steel,.047,[[0,.41,0],[.012,-.344,0],[.116,-.568,0],[.362,-.53,0],[.364,-.331,0]],.21)
  for(const i of [-1,0,1]){
    const a=.69+i*.336
    oval(i===0?pearl:color,-.486*cos(a),-.486*sin(a),0,.383,.097,.061).rotation.z=a
  }
  oval(color,0,.148,0,.216,.331,.191,.16)
  for(let i=0;i<2;i++)loop(rare?brass:pearl,0,-.094+i*.09,0,.173+i*.034,.032).rotation.x=1.56
  oval(pearl,0,.282,.161,.084,.088,.044)
  oval(ink,0,.283,.207,.05,.052,.022)
  if(rare)for(const s of [-1,1]){
    oval(id==='mythic'?0x86efff:brass,s*.264,.051,-.027,.114,.307,.048,.26).rotation.z=-s*.884
  }
}
function packet(k,group,id){
  const {cushion}=k
  const c={radish:0x7bb34a,wheat:0xd79223,potato:0x904924,pumpkin:0xf3832c,
    carrot:0xde6524,onion:0xdca044,tomato:0x982528,berry:0xc03c64}[id]
  cushion(0xffd697,0,0,0,.82,1.09,.18,.065)
  for(const s of [-1,1])cushion(c,0,s*.475,0,.842,.128,.18,.024)
  for(let i=0;i<6;i++)cushion(pearl,(i-2.5)*.118,.462,.09,.063,.027,.018,.008)
  const crop=tabletop('farm',id)
  crop.material.dispose()
  crop.material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
  crop.rotation.set(.26,0,-.32)
  const box=new T.Box3().setFromObject(crop,true),size=box.getSize(new T.Vector3())
  const s=.654/Math.max(size.x,size.y)
  crop.scale.set(s,s,s*.31)
  crop.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-s)
  crop.position.z=.122
  group.add(crop)
}
