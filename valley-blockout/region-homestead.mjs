import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {workshop} from './hall.mjs'
import {joinery} from './architecture.mjs'
import {randomStream} from './scenery.mjs'
import {landscapePaint} from './coast-paint.mjs'
import {limb,flares,cluster,bloom,leaflet,sprout,shrub,canopyWind} from './flora-sculpt.mjs'
import {gardens} from './road-plan.mjs'
import {regionShape} from './region-shape.mjs'

const {sin,cos,PI}=Math,tau=2*PI,sides=[-1,1]
const dark=0x593226,oak=0xad6032,wood=0xca823d,honey=0xe8af65,cream=0xffedca,
  iron=0x35435b,copper=0xc48336,red=0xbe472b,teal=0x327573,brass=0xf6b136
const spin=t=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),t)
const across=spin(PI/2),forward=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI/2)

function lanes(world,scene){
  const g=scene.children.find(m=>m.geometry?.attributes.mask&&m.geometry.attributes.ink)?.geometry
  if(!g)return
  const {width,height,widthSegments}=g.parameters
  const nx=widthSegments+1,n=widthSegments/width,pad=(width-world.tiles[0].length)/2
  const {mask,position,ink}=g.attributes
  if(world.live?.map.id==='isle'){
    // The preview has hand-drawn paths. On a real island their surface
    // must follow moved structures, turf and paths in the owner's map.
    const path=(x,z)=>Number(world.tiles[z]?.[x]==='trail')
    for(let i=0;i<mask.count;i++){
      const x=position.getX(i)-.5,z=position.getZ(i)-.5
      const u=Math.floor(x),v=Math.floor(z)
      const s=T.MathUtils.smoothstep(x-u,.203,.797),t=T.MathUtils.smoothstep(z-v,.203,.797)
      mask.setZ(i,(1-t)*((1-s)*path(u,v)+s*path(u+1,v))+t*((1-s)*path(u,v+1)+s*path(u+1,v+1)))
    }
  }
  if(world.id==='farm'){
    // Damp earth extends beyond the six raised ridges and feathers out
    // into turf. Keep both the reach of the hoe and the footpaths visible.
    const soil=new T.Color(0x9d6438)
    for(let i=0;i<mask.count;i++){
      const x=position.getX(i),z=position.getZ(i)
      if(x<4||x>19||z<10||z>21||mask.getX(i)>0)continue
      const row=Math.round((z-11.5)/4),cx=x<11.5?8:15
      if(world.live&&!world.live.farm?.soil.some(p=>p.ty===11+row*4&&p.tx===cx-3))continue
      const edge=Math.max(0,Math.abs(x-cx)-2.76)
      const v=z-11.5-4*row+.083*sin(x*1.68+z)
      const dist=Math.hypot(edge,v)+.09*sin(4.92*x+1.78*z)+.044*cos(z*7.35)
      if(dist>1.24)continue
      const weight=1-T.MathUtils.smoothstep(dist,.21,1.24),light=.9+.116*sin(x*3.15+z)+.073*cos(z*5+x)
      mask.setW(i,.3+.354*weight*(1-mask.getZ(i)))
      ink.setXYZ(i,soil.r*light,soil.g*light,soil.b*light)
    }
  }
  // Thin only the understory beneath these paths. Keep the trees, original
  // collision map and flower clusters at the edges of the track.
  const mat=new T.Matrix4()
  for(const m of scene.children){
    if(!m.isInstancedMesh||!/^숲과 물가 · (shrub|berry|flowers|tuft)$/.test(m.name))continue
    let kept=0
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,mat)
      const x=Math.round((mat.elements[12]+pad)*n),z=Math.round((mat.elements[14]+pad)*n)
      if(world.id==='farm'&&mat.elements[12]>4.41&&mat.elements[12]<18.49&&
         [11.5,15.5,19.5].some(row=>Math.abs(mat.elements[14]-row)<1.269))continue
      if(mask.getZ(z*nx+x)>.41||world.id==='farm'&&mask.getW(z*nx+x)>.477)continue
      if(kept!==i)m.setMatrixAt(kept,mat)
      kept++
    }
    m.count=kept
  }
  return {mask,position,n,nx,pad}
}

// Pick only the dry, grassy side of a beach transition. Sample the actual
// terrain height before the nonlinear warp, not a flat average sea level.
function oats(world,scene,time,land){
  if(!land)return
  const {mask,position,n,nx,pad}=land
  const rand=randomStream(18474),seeds=[],k=workshop()
  for(let z=2;z<world.tiles.length-1;z++)for(let x=2;x<world.tiles[z].length-1;x++){
    const grass=world.tiles[z][x]==='lawn'
    if(!grass||world.items.some(a=>x>=a.x&&x<a.x+a.w&&z>=a.z&&z<a.z+a.d))continue
    const edge=[[0,1],[-1,0],[1,0],[0,-1]].find(([u,v])=>world.tiles[z+v][x+u]==='beach')
    if(!edge||sin(.7*x+.34*z)+cos(.21*x-.81*z)<.46||rand()<.35)continue
    const [u,v]=edge,phase=.26+.42*rand()
    for(let i=-1;i<=1;i++){
      const px=x+.5+u*.315+v*i*.436+.073*rand(),pz=z+.5+v*.315+u*i*.431+.071*rand()
      const index=Math.round((pz+pad)*n)*nx+Math.round((px+pad)*n)
      if(mask.getZ(index)>.09||mask.getX(index)>.05)continue
      const size=i===0?phase+.364:phase
      const mat=new T.Matrix4().makeRotationY(rand()*tau).scale(new T.Vector3(size,size,size))
      seeds.push(mat.setPosition(px,position.getY(index)-.071,pz))
    }
  }
  if(!seeds.length)return
  for(let i=0;i<15;i++){
    const a=i*2.4,x=.133*sin(a),z=.127*cos(a),h=.413+rand()*.26
    sprout(k,[0x6e853f,0x94a940,0xbcbb5f][i%3],x,-.071,z,a,.48+rand()*.83,h,.081,.424*sin(a),true)
    if(i%3===1){
      k.beam(0xc49b45,[x,-.044,z],[x+.111,h,z+.019],.024)
      k.leaf(i%2?0xffda81:0xf4ba54,x+.132,h+.045,z+.019,.042,.129,.051,spin(-.28))
    }
  }
  const source=landscapePaint(k.finish('모래언덕의 갯보리'),true)
  source.material.defines.SHORE_VIEW=1
  canopyWind(source.material,time,true)
  const batch=new T.InstancedMesh(source.geometry,source.material,seeds.length)
  batch.name=source.name
  batch.castShadow=batch.receiveShadow=true
  seeds.forEach((matrix,i)=>batch.setMatrixAt(i,matrix))
  scene.add(batch)
}

// Every fruit hangs from the lower edge of a real fork. The cut branches
// reach out sideways to keep this orchard shorter than the wild trees.
function orchard(k,apple){
  const {rand,facade,leaf}=k
  const greens=apple?[0x293d33,0x386443,0x4e844c,0x74a444,0x97c75d,0xb3d866]:
    [0x233836,0x245e48,0x37794f,0x56904c,0x85b757,0xa6d568]
  flares(k,.91)
  limb(k,0x71412b,[[0,-.17,0,.245],[-.081,.52,.017,.173],[.079,1.03,0,.15],
    [.027,1.38,.045,.114],[-.117,2.14,.137,.052]],8)
  const a0=rand()*tau
  for(let j=0;j<5;j++){
    const d=.68+.23*rand(),y=1.68+.53*rand(),r=.534+.21*rand()
    facade(0,0,a0+2.4*j)
    limb(k,0x774529,[[0,.67+.119*j,0,.124],[.083,y-.46,d*.41,.084],
      [-.056,y-.33,d*.9,.069],[0,y,d,.032]])
    cluster(k,greens,0,y,d,r,7,0)
    for(let i=0;i<3;i++){
      const a=i*1.338-1.305,x=sin(a)*r*1.043,z=d+cos(a)*r*1.077
      const h=y+r*(i===1?.049:-.201)-.214*r*rand(),size=.137+.037*rand()
      limb(k,0x635329,[[x*.65,y,d+(z-d)*.64,.031],[x,h+.193,z,.016],[x,h,z,.014]],4)
      leaf(apple?i?0xd54729:0xec6b37:i?0xfca718:0xf9891b,x,h,z,size,size*.96,size)
      leaflet(k,greens[i+3],x,h+size*.89,z,a+.426,.254,.226,.092)
    }
  }
  facade(0,0,0)
  cluster(k,greens,-.126,2.295,.124,.817,9)
  for(let i=0;i<4;i++)shrub(k,.405*sin(i*1.8),-.035,.439*cos(i*1.8),.21,i*1.6,i===2?cream:0)
}

function masonry(k){
  const {patch,turned}=joinery(k)
  // Annular ashlar blocks. Round the eased lip, offset the joints by half
  // a course and leave the shaft open all the way down to the water.
  const colors=[0x887468,0xad9280,0xb49b80,0x968471,0xa6968c,0xc0b19c]
  turned(0x65534b,0,0,0,[[.79,-.11],[.79,.594],[.62,.594],[.62,-.11]],28)
  k.round(0x347276,0,.103,0,.625,.087,.625,24)
  for(let j=0;j<4;j++){
    const n=j===3?10:13,r=j===3?.932:.882
    for(let i=0;i<n;i++){
      const a=(i+j*.53)*tau/n,arc=tau/n-.017,y=.166*j-.021
      const profile=[[.572,0],[r-.03,0],[r,.022],[r,.141],[r-.028,.161],[.571,.161],[.552,.144],[.552,.019],[.572,0]]
      patch(colors[(i*7+j*3)%6],5,8,(t,f,u,v)=>{
        const [d,b]=profile[v],s=a+arc*t
        return [d*sin(s),y+b+.01*sin(i*5+s),d*cos(s)]
      },false,6)
      for(const f of [0,1]){
        const s=a+arc*f
        patch(0x827466,1,1,(u,v)=>[(.57+(r-.57)*u)*sin(s),y+.016+.115*v,(.57+(r-.57)*u)*cos(s)],f===0,6)
      }
    }
  }
  for(let j=0;j<7;j++)shrub(k,.844*sin(j*.94),-.04,.831*cos(j*.94),.164+.111*k.rand(),j,j%2?cream:0)
}

function well(k,twin){
  const {beam,round}=k,{turned,sweep}=joinery(k),roof=twin?0xb94f3b:0x387387
  masonry(k)
  for(const s of sides){
    round(oak,s*.739,1.348,0,.109,1.67,.084,10)
    for(const y of [.698,1.326,1.63,2.036])round(y>2?honey:iron,s*.739,y,0,.12,.074,.12,10)
    for(const d of sides)beam(wood,[s*.739,1.718,0],[s*.723,2.046,d*.547],.086)
  }
  round(dark,0,1.479,0,.083,1.96,.084,12,across)
  beam(iron,[.93,1.479,0],[.93,1.222,.19],.058)
  round(honey,.817,1.222,.19,.048,.259,.048,9,across)
  for(let i=0;i<13;i++)round(0xdaaa61,-.26+i*.046,1.479,0,.125,.04,.125,12,across)
  turned(oak,.283,.711,.09,[[.157,0],[.213,.324],[.188,.338],[.151,.073],[0,.073]],14,3)
  for(const y of [.752,.976])round(iron,.283,y,.09,y>.9?.211:.171,.044,undefined,14)
  sweep(iron,[[.084,1,.09],[.124,1.148,.09],[.283,1.218,.09],[.448,1.14,.09],[.489,1,.09]],.021,7)
  round(honey,.283,1.344,.097,.023,.264,.023,7)
  // Copper ribs, slightly upturned eaves and a turned cap.
  turned(roof,0,2.065,0,[[.035,-.02],[1.22,-.02],[1.221,.072],[1.039,.109],[.648,.23],[.263,.463],[.03,.684]],12,2)
  for(let i=0;i<12;i++){
    k.facade(0,0,i*tau/12)
    sweep(copper,[[0,2.712,.063],[0,2.542,.26],[0,2.307,.648],[0,2.183,1.043],[0,2.137,1.221]],.023,7)
    beam(dark,[0,2.048,.205],[0,2.023,1.133],.066)
  }
  k.facade(0,0,0)
  turned(copper,0,2.644,0,[[.156,0],[.098,.051],[.054,.164],[.108,.203],[.09,.271],[0,.329]],10,7)
}

function pump(k){
  masonry(k)
  const {beam,round,box}=k,{sweep}=joinery(k)
  // Tower legs stand on the coping. A direct shaft drives the piston rod
  // behind the front face; all four trusses converge at the bearing.
  const at=(s,d,y)=>[s*(.599-.105*y),y,d*(.599-.105*y)]
  for(const s of sides)for(const d of sides){
    beam(oak,at(s,d,.57),at(s,d,4.07),.146)
    for(let j=0;j<3;j++){
      const h=.871+j*.975
      const next=y=>s*d>0?at(-s,d,y):at(s,-d,y)
      beam(wood,at(s,d,h),next(h),.098)
      for(const b of [0,1])beam(0x617579,at(s,d,h+b*.975),next(h+(1-b)*.975),.041)
      k.leaf(copper,...at(1.11*s,1.11*d,h),.052,.054,.055)
    }
  }
  box(dark,0,3.865,0,.67,.16,.64)
  round(teal,0,4.114,0,.219,1.056,.221,12,forward)
  round(copper,0,4.114,.32,.237,.098,.237,12,forward)
  round(iron,0,4.114,.617,.073,.364,.073,10,forward)
  round(teal,0,.691,0,.234,1.086,.234,14)
  round(copper,0,1.237,0,.27,.113,.243,14)
  round(iron,0,2.54,0,.052,2.515,.052,8)
  sweep(teal,[[.114,1.106,.097],[.313,1.138,.289],[.38,1.037,.409],[.38,.876,.409]],.081,7)
  beam(iron,[0,4.11,-.216],[0,4.34,-1.239],.087)
  box(teal,0,4.32,-1.19,.088,.532,.504)
  box(cream,0,4.32,-1.31,.094,.541,.068)
}

function rotor(){
  const k=workshop(),{patch,turned}=joinery(k)
  for(let i=0;i<12;i++){
    const a=tau*i/12,p=(r,s,z)=>[r*sin(s),r*cos(s),z]
    k.beam(iron,p(.124,a,0),p(1.265,a,0),.052)
    for(const r of [.578,1.293])k.beam(copper,p(r,a,0),p(r,a+tau/12,0),.042)
    // Rolled sheet vanes have a pitched leading edge on both faces.
    for(const [start,end,tint] of [[.482,1.116,cream],[1.116,1.318,red]]){
      for(const side of sides)patch(tint,4,2,(u,v)=>{
        const r=start+(end-start)*v
        return p(r,a+.39*u,.029+side*.008+r*(.15*u-.039*sin(PI*u)))
      },side<0)
    }
  }
  turned(red,0,0,0,[[.231,-.131],[.246,.099],[.195,.137],[.105,.169],[0,.175]],16,2,true)
  k.round(brass,0,0,.178,.074,.062,.074,6,forward)
  const m=k.finish('바람 양수기 · 날개')
  m.material.defines.SHORE_VIEW=1
  m.position.set(0,4.114,.696)
  return m
}

// The climber wraps around posts and carries its own leaflets. Its lower
// racemes are longer on the shaded side of the cottage.
function vine(k,points,count,twin){
  const colors=twin?[0xdb5269,0xff8c92,0xffb7a7]:[0x8067b3,0x9a82d1,0xb7b5f2]
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  joinery(k).sweep(0x665036,points,.031)
  for(let i=0;i<count;i++){
    const {x,y,z}=path.getPointAt((i+.5)/count),a=i*2.4
    for(let j=0;j<3;j++)leaflet(k,[0x477548,0x5e974d,0x94b950][j],x,y,z,a+j*1.8,.72-.43*j,.225+.1*k.rand(),.126,.274*sin(i+j))
    if(i%2===0)continue
    if(twin){
      bloom(k,colors[i%3],x,y,z+.078,.118,a,1.34)
      continue
    }
    const n=3+Math.floor(5*k.rand())
    for(let j=0;j<n;j++){
      const r=.088-.054*j/n
      k.leaf(colors[Math.floor(j*3/n)],x+.052*sin(j*2.4),y-j*.061,z+.113+.041*cos(j*2.4),r,r*1.15,r)
    }
  }
}

function blueRoof(g){
  const {color,position}=g.attributes
  const paint=new T.Color(),tiles=new Map()
  for(const [base,tone] of [[0xd3512d,0x457789],[0x809144,0xc1813d]]){
    for(const shade of [.66,.935,1,1.19]){
      const key=new T.Color(base).multiplyScalar(shade).getHex()
      tiles.set(key,new T.Color(tone).multiplyScalar(shade))
    }
  }
  tiles.set(0xd15234,new T.Color(teal))
  for(let i=0;i<color.count;i++){
    if(position.getY(i)<1.724)continue
    const tint=tiles.get(paint.fromBufferAttribute(color,i).getHex())
    if(tint)color.setXYZ(i,tint.r,tint.g,tint.b)
  }
}

function porch(k,twin){
  const {box,beam,round,facade}=k,{sash,sweep,turned}=joinery(k)
  // Gable and eaves are tied into a rear wall and two opaque side sashes
  // so the cottage reads as a building when the camera rounds the corner.
  for(const [x,z,yaw,w] of [[4.737,1.106,PI/2,.799],[.221,1.24,-PI/2,.801],[3.226,.225,PI,1.236]]){
    facade(x,z,yaw)
    sash(0,1.179,0,w,.846,2,2,0x427c8b)
    for(const s of sides){
      box(oak,(w*.5+.182)*s,1.156,.043,.167,.896,.112)
      for(let j=0;j<4;j++)box(twin?0x6d9665:teal,(w*.5+.182)*s,.863+.193*j,.107,.173,.146,.057)
    }
    beam(dark,[-w*.54,.566,.098],[w*.54,.566,.098],.085)
    box(wood,0,.639,.12,w+.163,.165,.22)
    for(let i=0;i<4;i++)shrub(k,(i-1.5)*w*.24,.704,.122,.137,i*2.21,i%2?0xff7363:cream)
  }
  facade(0,0,0)
  for(const s of sides){
    beam(cream,[3.149+s*1.693,2.315,2.242],[3.149,3.315,2.242],.09)
    beam(oak,[3.149+s*1.11,2.362,2.202],[3.149+s*.684,2.834,2.202],.099)
    round(copper,3.149+s*1.264,2.419,2.283,.038,.041,.039,8,forward)
  }
  // Replace the diagonal-looking muntins on the tiny round attic window
  // with a thick brass bezel, opaque mirror glass and one centred cross.
  turned(copper,3.15,2.623,2.272,[[.24,0],[.254,.047],[.228,.093],[.182,.089],[.174,.041]],18,7,true)
  round(0x427c8b,3.15,2.623,2.315,.191,.044,.191,20,forward)
  box(honey,3.15,2.623,2.353,.39,.03,.024)
  box(honey,3.15,2.623,2.354,.03,.39,.024)
  const fascia=twin?teal:red
  for(let j=0;j<9;j++){
    const x=1.755+j*.18
    k.leaf(j%2?cream:fascia,x,1.763,2.552,.105,.079,.046)
  }
  // Rain chain runs down to the existing barrel below the eave.
  sweep(copper,[[3.517,2.411,2.152],[3.518,2.342,2.418],[3.517,2.256,2.708],[3.517,2.184,2.726]],.046,7)
  round(iron,3.517,1.424,2.726,.012,1.586,.012,7)
  for(let i=0;i<8;i++)turned(copper,3.517,.734+.183*i,2.726,[[.025,0],[.087,.103],[.068,.107],[.017,.025]],8,7)
  round(0x427c8b,3.511,.667,2.697,.227,.023,.234,16)
  vine(k,[[1.585,0,2.405],[1.561,.83,2.386],[1.719,1.469,2.32],
    [1.467,1.99,2.396],[.832,2.09,2.49],[.427,2.061,2.485],[.168,1.885,2.317]],21,twin)
  vine(k,[[4.681,.064,2.123],[4.708,1.11,2.096],[4.683,1.995,2.087],[4.114,2.251,2.208],[3.752,2.24,2.229]],14,twin)
  shrub(k,1.516,.006,2.467,.266,1.78,cream)
}

function mail(k,twin){
  const {box,beam,round}=k,{eased,turned}=joinery(k),tint=twin?teal:red
  turned(oak,0,0,0,[[.163,-.106],[.148,.165],[.097,.248],[.086,.871],[.138,.919]],9,3)
  for(const y of [.253,.868])round(iron,0,y,0,.117,.055,.117,9)
  box(dark,0,.94,0,.531,.081,.655)
  eased(tint,0,1.146,0,.456,.429,.592,.118,2)
  eased(cream,0,1.149,.297,.355,.277,.047,.042,5)
  box(dark,0,1.193,.326,.271,.038,.015)
  for(const s of sides)beam(copper,[s*.127,1.138,.328],[0,1.062,.328],.021)
  box(copper,.255,1.336,-.03,.039,.395,.046)
  box(red,.255,1.479,-.104,.051,.121,.169)
  round(brass,.245,1.141,-.031,.067,.096,.064,8,across)
  turned(iron,-.317,.759,0,[[.12,0],[.121,.089],[.092,.127],[.112,.356],[.162,.379],[.048,.47],[0,.523]],8,7)
  round(0xffdc70,-.317,.995,0,.116,.24,.125,8)
  for(const s of sides)box(iron,-.317+s*.084,.994,.087,.023,.261,.021)
  box(oak,-.212,.751,0,.459,.076,.274)
  for(let j=0;j<5;j++)shrub(k,.322*sin(j*1.5),0,.301*cos(j*1.5),.198+.093*k.rand(),j,j%2?brass:cream)
}

function craft(k,twin){
  const {box,beam,round}=k,{sweep,turned}=joinery(k)
  // Cane rods, cork handles and wire line guides behind the workbench.
  for(const s of sides){
    box(dark,.5+s*.418,.988,.137,.071,1.966,.087)
    beam(oak,[.5+s*.418,1.493,.137],[.5+s*.418,1.744,.521],.056)
    beam(wood,[.5+s*.418,1.978,.031],[.5+s*.418,1.583,.963],.069)
    const x=.5+s*.269
    round(copper,x,.417,.062,.076,.774,.076,10)
    const pt=t=>[x+s*.371*t,2.781*t+.431,.067+.11*t*t]
    limb(k,oak,[...Array.from({length:5},(_,i)=>[...pt(i/4),.033-.005*i])],6)
    for(let i=0;i<4;i++)round(honey,...pt(i/4),.043-.005*i,.052,.042-.005*i,8)
  }
  for(let j=0;j<7;j++){
    const x=.5+(j-3)*.159
    beam(j%2?cream:twin?teal:0xd76a3e,[x,2.017,.036],[x,1.622,.961],.158,.049)
    box(j%2?cream:twin?teal:0xd76a3e,x,1.569,.961,.157,.126,.052)
  }
  turned(teal,.649,.026,.587,[[.205,0],[.253,.409],[.238,.421],[.226,.375],[.01,.372]],12,7)
  sweep(iron,[[.411,.34,.587],[.482,.606,.587],[.657,.669,.587],[.86,.581,.587],[.886,.344,.587]],.019,7)
}

function arbour(k,twin){
  const {box,beam}=k,{patch,sweep}=joinery(k)
  for(const s of sides){
    const x=1+s*1.038
    box(oak,x,1.102,.246,.134,2.341,.154)
    box(iron,x,.13,.246,.177,.356,.192)
    beam(wood,[x,1.73,.246],[x,2.108,.891],.094)
    beam(wood,[x,1.839,.246],[x-s*.398,2.214,.246],.091)
    box(dark,x,2.211,.556,.157,.118,1.66)
    shrub(k,x,-.021,.624,.287,x,cream)
    vine(k,[[x,0,.563],[x+s*.074,.879,.262],[x-s*.061,1.462,.252],[x,2.19,.293],
      [x-s*.524,2.187,.343],[1,2.159,.281]],13,twin)
  }
  box(oak,1,2.21,.269,2.313,.132,.139)
  if(twin){
    // Striped, tensioned linen canopy between two shaped ribs.
    const y=(u,v)=>2.327+.243*sin(v*PI)-.097*v-.087*sin(u*PI)
    for(let j=0;j<11;j++){
      const c=j%2?cream:0x397988
      for(const face of sides)patch(c,2,8,(u,v)=>{
        const x=(j+u)/11
        return [1+2.632*(x-.5),y(x,v)+face*.019,.55+1.661*(v-.5)]
      },face>0,8)
      k.leaf(c,1+(j-5)*.239,y((j+.5)/11,1),1.379,.127,.172,.039)
    }
    for(const x of [0,1])sweep(oak,Array.from({length:5},(_,i)=>[1+2.637*(x-.5),y(x,i/4),.55+1.661*(i/4-.5)]),.044,3)
  }else{
    for(let i=0;i<6;i++)box(i%2?wood:honey,1,2.313,.24*i-.122,2.671,.107,.149)
    for(let i=0;i<3;i++)vine(k,[[-.222,2.431,.45*i],[.601,2.417,.164+.45*i],
      [1.183,2.423,.076+.45*i],[2.243,2.399,.054+.45*i]],13,false)
  }
}

function beacon(k,twin){
  const {round,beam,box}=k,{turned,sweep}=joinery(k),tint=twin?teal:red
  // Tapered harbour light with an actual gallery, railing and Fresnel cage.
  turned(iron,0,0,0,[[.433,-.132],[.431,.213],[.368,.274],[.237,1.733],[.367,1.919]],14,7)
  for(let i=0;i<4;i++)round(i%2?tint:cream,0,.461+.371*i,0,.381-.032*i,.366,.349-.032*i,14)
  round(dark,0,1.943,0,.479,.127,.479,14)
  round(0xffdc70,0,2.311,0,.257,.621,.233,14)
  for(let j=0;j<10;j++){
    const p=(a,d,y)=>[sin(a*tau/10)*d,y,cos(a*tau/10)*d]
    beam(iron,p(j,.438,1.95),p(j,.438,2.216),.029)
    beam(copper,p(j,.438,2.216),p(j+1,.438,2.216),.036)
    beam(iron,p(j,.274,2.009),p(j,.252,2.604),.028)
  }
  turned(tint,0,2.593,0,[[.126,0],[.391,0],[.412,.053],[.285,.103],[.206,.236],[.044,.314],[0,.345]],14,2)
  k.leaf(brass,0,2.992,0,.086,.131,.086)
  for(let i=0;i<3;i++){
    const r=.401+.012*i
    sweep(0xd4a660,Array.from({length:11},(_,j)=>[r*sin(tau*j/10),.218+i*.051,r*cos(tau*j/10)]),.033)
  }
  for(let i=0;i<3;i++)box(iron,0,.693+i*.119,.349,.174,.058,.062)
}

function planting(k,a){
  const {rand,beam,leaf}=k,{patch,sweep}=joinery(k)
  const row=(a.z-11)/2+(a.x===5?1:2)
  // Discontinuous furrows left by watering. Short grass and straw break
  // up the contact line, leaving enough room at the front of each plot.
  for(const s of sides){
    const phase=rand()*tau
    patch(s===1?0x91512e:0x80492a,31,4,(u,v)=>{
      const x=.024+u*5.93,z=.514+s*(.222+.069*sin(phase+6*u)+v*(.246+.137*rand()))
      return [x,-.031+.104*sin(PI*v)**.64*Math.min(1,19*u,19*(1-u)),z]
    },s===1,0,(i,j)=>.811+.118*sin(i*.997)+.154*rand()+.067*j)
    for(let i=0;i<30;i++){
      const x=.083+rand()*5.84,z=.512+s*(.413+.162*rand())
      leaf(i%3?0xb47743:0x8c522f,x,.024,z,.037+.062*rand(),.041,.062,spin(rand()*.551))
      if(i%3===0)beam(i%2?0xf4bf5b:0xb18142,[x,.055,z],[x+.112,.068,z+.087*s],.019)
    }
  }
  if(a.crops)return
  const pumpkin=row===3
  if(row===1){
    for(let i=0;i<5;i++){
      sweep(0xd9b473,[[i+.5,1.159,.211],[i+.764,1.106,.326],[i+1.143,1.051,.334],[i+1.49,1.201,.211]],.014)
      bloom(k,brass,i+.424,1.048,.38,.076,.81+i,1.005)
    }
  }else if(row===2){
    for(let i=0;i<22;i++){
      const x=.077+i*.268,z=.673+rand()*.185,h=.39+.157*rand()
      for(let j=0;j<3;j++)sprout(k,j===2?0xc2b744:0x92983c,x,.122,z,j*1.971+i,.816+.214*j,h,.052,.144)
    }
  }else if(pumpkin||row===6){
    for(let i=0;i<5;i++){
      const side=i%2?1:-1,x=i+.566,z=.524+side*.357
      limb(k,0x668539,[[x,.22,.549,.027],[x+.259,.197,z,.029],[x+.731,.176,z,.021],[x+.977,.184,.51,.019]],5)
      for(let j=0;j<3;j++){
        const u=x+.498+j*.048,length=pumpkin?.367:.24
        leaflet(k,j?0x699537:0x397436,u,.204,z,j*1.31*side,.723,length,length*.498,sin(i+j)*.34)
      }
      bloom(k,pumpkin?0xffb426:cream,x+.504,.356,z,.109,i*2.4,.791)
    }
  }else{
    for(let i=0;i<6;i++){
      const x=.49+i
      for(let j=0;j<4;j++)sprout(k,j%2?0x579231:0x9bbc4a,x,.397,.494,i*2.4+j*1.573,.574+.648*rand(),
        .244+.199*rand(),row===4?.132:.066,.21*sin(i+j),true)
    }
  }
}

function sunflower(k,x,z,h){
  const {rand,leaf}=k
  const u=x+.169*sin(x+z)
  limb(k,0x587834,[[x,-.05,z,.039],[x+.041,.58*h,z,.031],[u,h,z+.024,.018]],5)
  for(let i=0;i<4;i++)leaflet(k,i%2?0x73a13b:0x47833d,x+(u-x)*i/4,(.163+i*.166)*h,z,i*2.45+h,.347,.367,.129)
  for(let i=0;i<12;i++){
    const a=i*tau/12,r=.159+.033*rand()
    leaf(i%3?0xffbf21:0xff9715,u+r*sin(a),h+r*cos(a),z-.046*cos(a),.062,.131,.053,spin(-a))
  }
  leaf(0x77391a,u,h,z+.027,.154,.143,.091)
  for(let i=0;i<7;i++)leaf(0xc37722,u+.095*sin(i*2.4),h+.094*cos(i*2.4),z+.092,.023,.022,.017)
}

function scarecrow(k){
  const {beam,box,leaf}=k,{turned,patch}=joinery(k)
  box(oak,1,1.046,.374,.092,2.104,.086)
  beam(wood,[.163,1.839,.373],[1.891,1.736,.373],.081)
  const chest=[[.325,1.056],[.267,1.152],[.211,1.239],[.32,1.483],[.357,1.724],[.245,1.816],[.111,1.859]]
  patch(0x326b72,16,chest.length-1,(u,v,i,j)=>{
    const [r,y]=chest[j],a=tau*u
    return [1+r*sin(a),y+.087*cos(a*5)*(1-v)**4,.362+r*cos(a)*.774]
  },false,8)
  for(const s of sides){
    limb(k,0x447b83,[[1+s*.211,1.687,.366,.174],[1+s*.468,1.734-s*.031,.369,.141],
      [1+s*.682,1.746-s*.041,.366,.117]],8)
    for(let j=0;j<6;j++){
      const d=s*(.69+.161*k.rand())
      beam(j%2?0xde9943:0xf5c556,[1+s*.638,1.751-s*.034,.367],[1+d,1.673+j*.036-s*.043,.38+.074*sin(j)],.025)
    }
  }
  turned(red,1,1.755,.362,[[.196,0],[.237,.038],[.224,.132],[.162,.157]],11,8)
  beam(red,[1.117,1.866,.498],[1.391,1.536,.579],.114,.048)
  turned(0xe7bf75,1,1.861,.359,[[.118,0],[.199,.056],[.243,.218],[.208,.408],[.122,.456],[0,.464]],12,8)
  for(const s of sides)leaf(dark,1+s*.089,2.101,.586,.031,.031,.027)
  beam(oak,[.877,1.996,.567],[1.079,1.987,.579],.021)
  turned(0xe89832,1,2.201,.359,[[0,0],[.432,-.037],[.451,.018],[.281,.094],[.234,.271],[.171,.311],[0,.313]],16,8)
  turned(dark,1,2.254,.359,[[.304,0],[.277,.081]],16,8)
}

function farmFence(k,a){
  const scare=a.z===10&&a.x===8
  if(scare)scarecrow(k)
  for(let i=0;i<4;i++){
    const x=.204+i*.512+.076*k.rand()
    if(!scare&&i!==1)sunflower(k,x,.252+.123*k.rand(),.933+.687*k.rand())
    shrub(k,x,-.017,.761,.208+.097*k.rand(),i+k.rand(),i%2===0?cream:0xe98738)
  }
}

function kitStation(k,a){
  const {box,round,leaf,beam}=k,{eased,turned,sweep}=joinery(k)
  k.facade(1.5,1,0)
  // A baking arch, a brass pressure gauge and valves, a meal sack or a
  // fish silhouette distinguish the five stations from the path.
  const mill=a.name==='사료 분쇄기',dairy=a.name==='유제품 가공기',oven=a.name==='오븐',smoker=a.name==='훈제기'
  for(const side of sides){
    const x=side*1.289
    box(dark,x,.409,.832,.101,.624,.087)
    for(const y of [.192,.527,.687])round(copper,x,y,.885,.028,.024,.027,7,forward)
    box(copper,side*.719,.481,.912,.361,.069,.049)
    for(let j=0;j<5;j++)box(oak,side*1.366,.452,-.61+j*.314,.069,.544,.286)
  }
  // Rear service panels remain visible from the shore and on a full orbit.
  for(let j=0;j<10;j++)box(j%2?oak:wood,(j-4.5)*.263,.428,-.835,.252,.501,.042)
  if(!mill){
    const heat=oven||smoker,back=heat?-.731:-.842
    if(heat){
      eased(iron,0,1.301,back,1.091,.628,.082,.049,7)
      for(let i=0;i<4;i++)box(dark,0,1.121+.119*i,back-.047,.782,.058,.04)
      for(const side of sides)for(const h of [1.105,1.493])
        round(copper,side*.472,h,back-.056,.037,.034,.037,8,forward)
    }else{
      for(let j=0;j<11;j++)box(j%2?0xe3be87:0xeccf9f,(j-5)*.227,1.518,back,.218,1.346,.061)
      for(const y of [1.039,1.989])box(oak,0,y,back-.056,2.563,.117,.068)
      for(const side of sides)beam(wood,[0,1.079,back-.057],[side*1.17,1.926,back-.057],.083)
    }
  }
  if(mill){
    turned(0xd7b16f,.824,.817,-.337,[[.256,0],[.34,.128],[.351,.591],[.224,.796],[.134,.862],[.182,.966],[.166,.988],[0,.896]],11,8)
    round(dark,.824,1.684,-.337,.156,.056,.153,10)
  }else if(oven){
    box(dark,0,1.202,.849,1.31,.491,.032)
    box(iron,0,.966,.917,1.411,.091,.182)
    for(let i=0;i<5;i++)round(i%2?0xba5131:0xdf6a3a,0,2.012+i*.106,-.05,.783-.073*i,.085,.749-.073*i,14)
  }else if(dairy){
    for(const s of sides){
      const x=.64*s
      turned(copper,x,1.531,.548,[[.175,0],[.186,.058],[.157,.101],[.127,.091]],14,7,true)
      round(cream,x,1.531,.621,.147,.022,.147,12,forward)
      beam(red,[x,1.531,.655],[x+s*.071,1.622,.655],.028)
      sweep(copper,[[x,.999,.692],[x,1.078,.779],[x,.999,.793]],.037,7)
    }
  }else if(smoker){
    eased(dark,0,1.767,.83,.922,.383,.101,.054,3)
    joinery(k).fishRelief(0,1.778,.894,.581)
    for(const s of sides)for(let i=0;i<4;i++)round(copper,s*1.177,.948+.192*i,.17,.104,.801,.097,7,forward)
  }else{
  }
}

function farmShed(k,a){
  const {beam,box,round}=k,{sash,turned}=joinery(k)
  const pig=a.name==='돼지우리',barn=a.name==='외양간',store=a.name==='농장 창고'
  if(store){
    k.facade(1.498,.238,PI)
    sash(0,1.248,0,1.202,.683,3,2,0x427c8b)
    k.facade(0,0,0)
    // A pulley and block over the front door, a tool rack along the wall.
    beam(dark,[1.497,1.902,1.925],[1.497,1.852,2.913],.098)
    round(iron,1.497,1.754,2.798,.134,.126,.134,10,across)
    const {sweep}=joinery(k)
    sweep(0xddac5c,[[1.497,1.008,2.399],[1.497,1.778,2.653],[1.497,1.897,2.778],[1.497,1.804,2.931],[1.497,1.398,2.931]],.024)
    sweep(iron,[[1.497,1.421,2.931],[1.497,1.287,2.931],[1.585,1.234,2.931],[1.651,1.317,2.931]],.029,7)
    for(const s of sides){
      box(iron,1.119,1.012+s*.55,2.389,.371,.075,.042)
      for(const x of [1.009,1.216])round(copper,x,1.012+s*.55,2.418,.027,.033,.027,7,forward)
    }
    for(let i=0;i<4;i++){
      const z=.57+i*.386
      beam(wood,[2.913,0,z],[2.839,1.747,z],.052)
      if(i%2)box(iron,2.876,1.683,z,.079,.233,.251)
      else for(let j=-1;j<=1;j++)box(iron,2.878,1.712,z+j*.079,.068,.213,.039)
    }
    box(oak,2.874,1.06,1.137,.134,.109,1.682)
    shrub(k,.956,0,2.616,.213,1,0xffa747)
    return
  }
  if(!pig){
    const width=barn?3.585:3.418,x=barn?2.166:2.179,z=barn?1.189:1.27
    for(const s of sides){
      k.facade(x+s*(width*.5+.054),z,PI/2*s)
      sash(0,1.25,0,.847,.648,2,2,0x427c8b)
    }
    k.facade(x,z-.928,PI)
    for(const s of sides)sash(.817*s,1.135,0,.883,.734,2,2,0x427c8b)
    k.facade(0,0,0)
  }
  const x=pig?2.319:4.708
  if(pig){
    for(let j=0;j<25;j++)box(j%2?wood:oak,.561+j*.199,.96,.27,.192,1.683,.061)
    for(const h of [.239,1.668])box(dark,2.957,h,.207,5.04,.136,.094)
    for(const s of sides)beam(oak,[2.956,.268,.181],[2.956+s*2.349,1.676,.181],.111)
    // A bundle of loose straw hangs out under the feed rack.
    for(let i=0;i<3;i++)box(wood,x+.244*i,.56,1.287,.059,.652,.116,spin(.176))
    for(let i=0;i<28;i++){
      const u=x+.681*k.rand(),h=.143+.374*k.rand()
      beam(i%2?honey:0xeeb348,[u,h,1.277],[u+.257,.541+h*.71,1.579],.051)
    }
  }else{
    const u=barn?5.451:.558,z=barn?1.973:3.093
    turned(iron,u,.099,z,[[.214,0],[.267,.046],[.297,.292],[.266,.303],[.189,.251],[.001,.239]],12,7)
    round(0x6ebbc3,u,.372,z,.263,.032,.262,13)
    if(barn){
      const {sweep}=joinery(k)
      for(const s of sides)for(const h of [.371,1.698]){
        const u=2.166+s*.839
        box(iron,u,h,2.429,.357,.067,.044)
        for(const offset of [-.113,.113])round(copper,u+offset,h,2.461,.019,.048,.019,7,forward)
      }
      for(let j=0;j<4;j++)sweep(0xe9bc78,Array.from({length:15},(_,i)=>[3.631+.168*sin(i*PI/7),1.031+.281*cos(i*PI/7),2.39+j*.034]),.027)
      for(let j=0;j<3;j++)beam(cream,[1.704+.448*j,2.364,2.431],[1.704+.448*j,2.862,2.431],.056)
      for(const s of sides)box(dark,2.161+s*.61,2.611,2.342,.113,.679,.084)
    }
  }
  for(let i=0;i<5;i++)shrub(k,.304+.247*i,.046,3.688,.175+.072*k.rand(),i*2.3,i%2?0xfe6b39:cream)
}

export function homestead(world,scene,time={value:0}){
  const {id}=world
  if(!gardens[id])return
  oats(world,scene,time,lanes(world,scene))
  const farm=id==='farm',twin=id==='twin',moving=scene.userData.farmMotion??[],trees=new Map()
  for(const m of scene.children){
    const a=m.userData.item
    if(!a)continue
    const tree=a.type==='broadleaf'||a.type==='blossom'&&(farm?a.x===5||a.x===34:!twin&&a.z===22)
    const k=workshop()
    k.rand=randomStream(11881+a.x*577+a.z*37)
    if(tree){
      const apple=farm?(a.x+a.z)%2===1:twin
      if(!trees.has(apple)){
        orchard(k,apple)
        const tree=landscapePaint(k.finish(apple?'사과나무':'귤나무'),true)
        tree.material.defines.SHORE_VIEW=1
        canopyWind(tree.material,time,false,scene.userData.treeClearance)
        trees.set(apple,tree)
      }
      const source=trees.get(apple)
      m.geometry=source.geometry;m.material=source.material;m.name=source.name
      m.position.x=a.x+.5;m.position.z=a.z+.5
      m.scale.setScalar(.871+.223*k.rand())
      m.rotation.y=k.rand()*tau
      continue
    }
    if(a.type==='well'){
      if(farm){
        pump(k)
        const blade=rotor()
        m.add(blade)
        moving.push(t=>blade.rotation.z=.34*t+.087*sin(1.33*t))
      }else well(k,twin)
      m.geometry=k.finish(a.name).geometry
      continue
    }
    if(!farm&&a.type==='lamp'){
      const dock=a.z===29
      if(dock)beacon(k,twin)
      else mail(k,twin)
      const replacement=k.finish(dock?'항구 표지등':'꽃밭 우편함')
      replacement.material.defines.SHORE_VIEW=1
      m.geometry=replacement.geometry;m.material=replacement.material;m.name=replacement.name
      m.position.x=a.x+.5;m.position.z=a.z+.5
      continue
    }
    if(!farm&&a.kind==='house'){
      if(a.stage){
        // projectRegion translates a rigid model by the bend at its centre.
        // A relocated home can sit beyond the old flat lot. Anchor the door
        // to its actual walkable tile, even on the outer bend of the island.
        const shape=regionShape(id)
        const [cx,cz]=shape.point(a.x+a.w/2,a.z+a.d/2)
        const [dx,dz]=shape.point(a.x+a.w/2,a.z+a.d-.5)
        m.position.x+=dx-cx
        m.position.z+=dz-cz-(a.d-1)/2
      }
      if(a.stage&&!['house','manor'].includes(a.stage))continue
      if(twin)blueRoof(m.geometry)
      porch(k,twin)
    }else if(!farm&&a.type==='bench')arbour(k,twin)
    else if(!farm&&a.type==='fence'){
      vine(k,[[.137,0,.616],[.094,.695,.608],[.614,.719,.584],[1.107,.737,.588],[1.495,.571,.608]],9,twin)
      for(let j=0;j<3;j++)shrub(k,.238+.514*j,0,.778,.232,j+.42,twin?cream:0xff9944)
    }
    else if(!farm&&a.kind==='machine')craft(k,twin)
    else if(farm&&a.kind==='bed'){
      planting(k,a)
      canopyWind(m.material,time)
    }else if(farm&&a.kind==='machine')kitStation(k,a)
    else if(farm&&a.kind==='house')farmShed(k,a)
    else if(farm&&a.type==='fence')farmFence(k,a)
    else continue
    // Bake static joinery into its own building, keeping one draw and the
    // same occlusion, travel and collision behaviour at every distance.
    m.geometry=mergeGeometries([m.geometry,k.finish(a.name).geometry])
    m.geometry.computeBoundingBox()
  }
  return t=>moving.forEach(f=>f(t))
}
