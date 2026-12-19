// The cage, the shaft mouth and the two ladder landings all fit the original
// action cells. Front is +Z until the mesh is turned toward the approach.
import * as T from 'three'
import {workshop} from './hall.mjs'
import {joinery} from './architecture.mjs'
import {landscapePaint} from './coast-paint.mjs'
import {randomStream} from './scenery.mjs'
import {weatheredStone} from './strata.mjs'
const {PI,cos,sin}=Math,sides=[-1,1],tau=2*PI
const timber=0xad6032,oak=0xca823d,heart=0x764024,ink=0x593226,edge=0xe8af65,
  iron=0x293842,gun=0x35435b,brass=0xc48336,gleam=0xffc760,teal=0x246467,light=0xffdc70
const pivot=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI/2)
const crosswise=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),PI/2)
const labels={door:'폐광 입구',lift:'승강기',up:'올라가는 사다리',down:'내려가는 사다리',
  stone:'돌',hard:'단단한 돌',iron:'철광석',gold:'금광석',crystal:'수정',gem:'보석',weed:'잡초'}
const ores=Object.fromEntries(Object.entries(labels).map(([k,n])=>[n,k]))
export const mineFixtureKeys=Object.keys(labels)

function fittings(k,quality,lights){
  const {piece,round,box,beam}=k
  const j=joinery(k,quality),{turned,master,sweep,far}=j
  const pin=(x,y,z,r=.024,color=brass)=>{
    if(!far||r>.031)round(color,x,y,z,r,.027,r*.79,master?12:6,pivot)
  }
  function plaque(c,x,y,z,outline,d=.019,r=.006,finish=0){
    const shape=new T.Shape(outline.map(([a,b])=>new T.Vector2(a,b)))
    const plate=new T.ExtrudeGeometry(shape,{depth:d,bevelThickness:r,bevelSize:r,
      bevelEnabled:!far,bevelSegments:master?3:1,curveSegments:master?10:4})
    piece(plate,c,x,y,z,1,1,1,undefined,finish)
  }
  function beacon(x,y,z,r){
    const lathe=(c,p,finish)=>turned(c,x,y,z,p.map(([a,b])=>[a*r,b*r]),10,finish)
    lathe(iron,[[0,-1.52],[.72,-1.52],[1.13,-1.28],[1.13,-1.06],[.85,-.86],[0,-.86]],7)
    lathe(light,[[.73,-.9],[.91,-.62],[.9,.37],[.72,.86]],4)
    lathe(brass,[[0,.81],[1.23,.81],[1.24,1],[.89,1.18],[.62,1.42],[0,1.42]],7)
    if(!far)for(let i=0;i<5;i++){
      const a=i*tau/5+.63
      sweep(iron,[-1.09,-.57,.4,.98].map(t=>[x+sin(a)*r*(1-.13*t*t),y+r*t,z+cos(a)*r*(1-.13*t*t)]),r*.084,7,4)
    }
    beam(iron,[x,y-r*1.26,z],[x,y-r*1.26,z-1.75*r],.41*r)
    lights.push([x,y,z+.33*r,0xffa446,15*r])
  }
  function chevron(y,z,up){
    const dir=up?1:-1
    const shield=[[-.19,.133],[.19,.133],[.217,.075],[.19,-.111],[0,-.17],[-.19,-.111],[-.217,.075]]
    plaque(brass,0,y,z,shield,.043,.008)
    plaque(up?teal:0x9d4932,0,y,z+.047,shield.map(p=>p.map(v=>v*.88)))
    plaque(light,0,y,z+.072,[[-.1,-.013],[0,.076],[.1,-.013],[.1,-.069],[0,.011],[-.1,-.069]]
      .map(([u,v])=>[u,v*dir]),.009,.004)
    for(const s of sides)pin(s*.151,y,z+.074,.013)
  }
  return {...k,...j,pin,beacon,plaque,chevron}
}

// An open fan of ceiling planks and slightly converging ribs recedes into a
// dark lining. Their mouths follow the arch instead of meeting at right angles.
function portal({master,far,eased,patch,plaque,box,pin,beam,beacon,sweep}){
  const at=(a,t)=>{
    const r=.837-t*.163
    return [r*cos(a),1.65+r*.787*sin(a)-.09*t,.302-t*1.12]
  }
  const n=master?26:far?7:13
  patch(0x282231,n,2,(u,v)=>at(u*PI,v),false,6,(_,j)=>.89-.351*j)
  box(0x191523,0,1.223,-.8,2.148,2.584,.11)
  box(0x42333a,0,-.055,-.046,1.636,.14,1.369)
  box(0x492d29,0,2.464,-.421,2.163,.251,.792)
  // The uphill face is a retaining bulkhead. Interlocking timber courses
  // keep the side return complete when the camera turns over the ridge.
  for(let i=0;i<9;i++)box(i%2?0x443642:0x53414b,0,.114+i*.284,-.872,2.137,.274,.064)
  for(let i=-4;i<=4;i++)box(i%2?ink:heart,i*.237,2.579,-.611,.231,.076,.517)
  for(const s of sides){
    box(heart,s*.93,1.248,-.906,.184,2.607,.142)
    beam(ink,[s*.915,.037,-.931],[0,2.367,-.931],.19,.121)
    for(const h of [.39,2.182])box(gun,s*.93,h,-.91,.199,.138,.164)
  }
  box(heart,0,2.429,-.909,2.184,.238,.198)
  box(gun,0,2.291,-.998,.261,.187,.035)
  // A second, recessed arch and two dim sconces put the dark back plane
  // behind the lining, out of direct daylight at high camera angles.
  for(const s of sides){
    beam(0x362b37,[s*.636,.01,-.526],[s*.636,1.606,-.526],.14)
    beam(0x4c3740,[s*.647,1.46,-.526],[s*.254,2.075,-.526],.117)
    box(0x472c39,.563*s,.791,-.468,.108,.241,.117)
    box(0xde6826,.562*s,.809,-.407,.053,.151,.036)
  }
  for(let i=0;i<11;i++){
    const a=i*PI/11,b=(i+1)*PI/11
    const [x,y]=at(a,0),[u,v]=at(b,0)
    beam(i%2?0x756051:0x675b5b,[x,y,.225],[u,v,.225],.159,.188)
    const [p,q]=at(a,.86),[g,h]=at(b,.86)
    beam(0x372736,[p,q,-.68],[g,h,-.68],.128,.148)
  }
  for(let i=0;i<5;i++)box(i%2?ink:heart,0,.019,.5-.297*i,1.134,.058,.14)
  for(const s of sides){
    box(iron,s*.347,.06,-.034,.079,.038,1.41)
    box(0x8a91a2,s*.347,.086,-.034,.06,.026,1.41)
    for(let i=0;i<6;i++)box(i%2?0x362732:0x403038,s*.784,.125+.28*i,-.232,.239,.279,1.14)
    const x=s*.89
    eased(0x565165,x,.082,.148,.443,.387,.642,.066,6)
    eased(0x89818a,x,.29,.148,.47,.132,.698,.04,6)
    eased(heart,x,1.364,.124,.31,2.108,.51,.032,3)
    box(timber,x,1.335,.375,.25,2.148,.082)
    for(const y of [.43,.621,1.808,2.263]){
      eased(iron,x,y,.136,.349,.12,.617,.023,7)
      for(const d of sides)pin(x+d*.092,y,.449)
    }
    beam(oak,[x,1.691,.367],[s*.408,2.302,.367],.167,.153)
    for(const y of [1.731,2.142])pin(s*(y<2?.87:.533),y,.455,.032)
    // Rope routing from the supply hole, through guides, to the lamp bracket.
    sweep(ink,[[s*1.037,2.57,.41],[s*1.081,1.999,.444],[x,1.54,.47],[x,1.33,.443]],.024)
    beacon(x,1.128,.531,.129)
    for(let i=0;i<4;i++)box(i%2?ink:timber,x,2.12,-.582+.207*i,.292,.74,.201)
    if(!far){
      // A carved split and the end of a dowel on the outer cheeks.
      const slit=[[.14,.46],[.145,1.21],[.101,.914],[.134,.755],[.123,.63]]
      patch(ink,1,3,(u,v,i,b)=>{
        const [z,y]=slit[b]
        return [s*1.047,y,z+i*.013]
      },s>0,3)
      for(const t of sides)pin(x+t*.052,.841,.42,.012,heart)
      for(const t of sides)box(0x6a5140,s*.415,.065,.391+t*.15,.034,.03,.047)
    }
  }
  eased(heart,0,2.417,.042,2.29,.319,.799,.049,3)
  box(timber,0,2.415,.444,2.242,.224,.055)
  eased(oak,0,2.592,.056,2.245,.086,.842,.028,3)
  for(const s of sides){
    eased(iron,.887*s,2.427,.456,.199,.298,.079,.021,7)
    for(const d of sides)pin(.887*s,2.427+.075*d,.51,.028)
  }
  // Bronze mine seal, raised enamel and two relief pickaxes.
  const shield=[[-.426,.051],[-.363,.211],[0,.298],[.363,.211],[.426,.051],[.368,-.154],[0,-.23],[-.368,-.154]]
  plaque(brass,0,2.478,.453,shield,.084,.02)
  plaque(teal,0,2.478,.548,shield.map(p=>p.map(v=>v*.907)),.02,.011)
  for(const s of sides){
    pin(.316*s,2.486,.571,.022)
    const z=.589+s*.016
    beam(edge,[-.144*s,2.35,z],[.149*s,2.648,z],.044,.026)
    const head=[[.03,.219],[.094,.193],[.158,.154],[.201,.09],[.216,.018],[.152,.086],[.089,.145]]
    plaque(gleam,0,2.469,z+.015,head.map(([x,y])=>[s*x,y]),.018,.005)
  }
}

function hoist({turned,beam,box,sweep,pin,eased,round,master,far,beacon}){
  // Solid thresholds, a mitred cage and its four guide shoes.
  for(const y of [.059,2.129]){
    eased(iron,0,y,0,.982,.135,.942,.03,7)
    eased(brass,0,y+.051,.474,.941,.034,.043,.012,7)
    for(const s of sides)for(const t of sides)pin(.384*s+t*.037,y-.017,.478,.015)
  }
  for(let i=0;i<5;i++){
    box(i%2?heart:timber,(i-2)*.16,1.112,-.407,.153,1.962,.084)
    box(i%2?timber:oak,(i-2)*.161,.124,-.008,.156,.04,.809)
  }
  for(const s of sides){
    for(const t of sides){
      const x=s*.428,z=t*.395
      eased(iron,x,1.122,z,.107,2.28,.127,.014,7)
      box(0x658493,x+s*.049,1.164,z,.03,2.23,.06)
      for(const y of [.231,1.813])eased(brass,x,y,z,.151,.109,.171,.021,7)
    }
    beam(gun,[-s*.381,.156,-.463-s*.008],[s*.381,2.051,-.463-s*.008],.053,.04)
    for(let i=-2;i<=2;i+=far?2:1)round(gun,s*.43,1.122,i*.121,.019,1.921,.019,master?10:6)
    for(const h of [.738,1.319])box(iron,s*.427,h,0,.06,.073,.787)
    beam(gun,[s*.438,.234,-.385],[s*.438,.737,.385],.057,.042)
    beam(gun,[s*.438,1.812,-.385],[s*.438,1.32,.385],.057,.042)
  }
  round(brass,0,1.102,-.486,.049,.034,.047,8,pivot)
  // Concertina gate. The two diagonal link sets overlap in separate planes.
  for(let j=0;j<3;j++)for(let i=0;i<3;i++){
    const x=(i-1)*.247,y=.179+j*.564
    for(const s of sides){
      const z=.417+.013*s
      beam(s>0?brass:0xd99444,[x-.125*s,y,z],[x+.125*s,y+.565,z],.035,.023)
    }
    pin(x,y+.282,.448,.024,iron)
    pin(x-.123,y,.448,.018,gun)
  }
  for(const s of sides){
    box(iron,s*.383,1.013,.439,.033,1.742,.065)
    box(gun,0,1.009+s*.857,.419,.806,.076,.09)
  }
  eased(teal,0,1.982,.409,.815,.185,.107,.025,2)
  // Round analogue floor dial above the lattice.
  turned(brass,0,2.016,.458,[[0,0],[.15,0],[.167,.018],[.161,.049],[.13,.058],[0,.058]],16,7,true)
  round(0xffe8ba,0,2.016,.52,.131,.014,.122,master?30:16,pivot)
  for(let i=-3;i<=3;i++){
    const a=i*.61,p=r=>[r*sin(a),2.016+r*cos(a),.535]
    beam(iron,p(.089),p(.112),.011,.009)
  }
  beam(0xb84125,[0,2.016,.542],[.057,2.085,.542],.021,.011)
  pin(0,2.016,.553,.022,iron)
  beacon(-.287,1.981,.516,.049)
  // Guide rollers, open-spoked sheave, recessed groove and line under load.
  const H=2.464,R=.271
  for(const d of sides){
    for(const s of sides)beam(gun,[s*.328,2.18,.203*d],[0,H,.203*d],.101,.066)
    round(brass,0,H,.228*d,.106,.064,.093,master?24:12,pivot)
    round(iron,0,H,.263*d,.052,.033,.049,8,pivot)
    const lip=[[R-.056,-.035],[R+.009,-.034],[R+.021,-.021],[R+.019,.018],[R-.052,.025],[R-.056,-.035]]
    turned(0xc77339,0,H,.065*d,lip,24,7,true)
  }
  for(let i=0;i<8;i++){
    const a=tau*i/8
    beam(brass,[0,H,0],[.236*cos(a),H+.236*sin(a),0],.044,.117)
  }
  round(iron,0,H,0,.069,.506,.069,master?18:10,pivot)
  turned(gun,0,H,0,[[R-.043,.037],[R-.043,-.038],[R-.012,-.038],[R-.012,.037],[R-.043,.037]],24,7,true)
  const cable=[[-R,2.184,0]]
  for(let i=0;i<=12;i++)cable.push([-R*cos(PI*i/12),H+R*sin(PI*i/12),0])
  cable.push([R,2.184,0])
  sweep(0x57433d,cable,.02,7,7)
  for(const s of sides)round(brass,s*R,2.204,0,.052,.063,.042,8)
  // Riveted control box with two brass-backed push buttons.
  eased(gun,.402,1.081,.477,.155,.374,.092,.033,7)
  pin(.405,1.177,.543,.044,light)
  pin(.405,1.025,.543,.035,0xc95839)
}

function landing({beam,box,sweep,pin,eased,master,far,beacon,chevron,round},up){
  // A short return rail at the mouth of the descending shaft keeps the top
  // rung and the deep reveal visible from the steepest game camera.
  const low=up?-.024:.039,high=up?2.305:1.011
  const zAt=y=>up?.328-.22*y:-.119-.146*y
  const side=up?.276:.251
  if(up){
    for(let i=0;i<6;i++){
      const z=-.414,y=.167+i*.365
      box(i%2?ink:heart,0,y,z,.849,.356,.095)
      for(const s of sides)pin(s*.366,y,z+.056,.021)
    }
    for(const s of sides){
      box(heart,s*.413,1.129,-.286,.119,2.34,.242)
      for(const y of [.394,1.819])beam(iron,[s*.26,y,-.284],[s*.26,y,zAt(y)],.072,.082)
    }
    eased(oak,0,2.254,-.229,.982,.183,.454,.026,3)
    eased(iron,0,2.29,.011,.811,.102,.065,.018,7)
    chevron(2.281,.061,true)
    beacon(.383,1.816,.021,.079)
  }else{
    box(0x110f1b,0,.026,0,.878,.122,.873)
    for(const s of sides){
      box(ink,s*.395,.114,0,.123,.155,.911)
      box(heart,0,.114,s*.395,.689,.155,.123)
    }
    for(let i=0;i<3;i++){
      const x=.404-i*.039,y=.226-i*.057
      for(const s of sides){
        box(i?ink:oak,s*x,y,0,i?.05:.126,.133,x*2+.03)
        box(i?heart:timber,0,y+.003,s*x,x*2-(i?.048:.122),.129,i?.05:.124)
      }
    }
    for(const s of sides){
      for(const t of sides){
        eased(iron,s*.387,.298,t*.387,.152,.049,.149,.014,7)
        pin(s*.39,.225,t*.47,.022)
      }
      box(heart,s*.374,.572,-.337,.094,.696,.116)
      sweep(brass,[[s*.388,.299,.363],[s*.388,.584,.355],[s*.375,.705,.25],
        [s*.375,.741,-.052],[s*.374,.729,-.346]],.029,7,6)
    }
    box(timber,0,.941,-.335,.93,.145,.106)
    box(iron,0,.956,-.227,.321,.087,.151)
    box(iron,.369,1.035,-.343,.089,.105,.103)
    chevron(.97,-.182,false)
    // Traversable neighbours can approach the same shaft from behind.
    box(iron,0,.955,-.404,.372,.211,.044)
    for(const s of sides)beam(light,[s*.122,1.014,-.439],[0,.901,-.439],.041,.023)
    beacon(.369,1.118,-.274,.079)
  }
  // The stiles pass through forged collars. Each rung has its own through
  // tenon and ferrule, including the portions inside the shaft.
  for(const s of sides){
    const x=s*side
    beam(oak,[x,low,zAt(low)],[x,high,zAt(high)],.101,.119)
    for(const h of [high-.092,up?.138:.298]){
      eased(gun,x,h,zAt(h),.126,.088,.158,.013,7)
      pin(x,h,zAt(h)+.087,.017)
    }
  }
  for(let i=0;i<(up?8:3);i++){
    const h=(up?.168:.133)+i*.253,z=zAt(h)+.029
    round(i%3?edge:0xd38a44,0,h,z,.044,side*2+.115,.044,master?13:7,crosswise)
    if(!far)for(const s of sides){
      round(iron,s*(side-.056),h,z,.049,.041,.049,8,crosswise)
      pin(s*side,h,z+.039,.014)
    }
  }
}

// Fiddleheads and paired, tapered pinnae. The taller fronds lean back
// while leaves at the perimeter turn down towards the damp ground.
function fern(k,quality,variant){
  const {master,far,sweep,patch}=joinery(k,quality)
  const rand=randomStream(5200+variant*952),steps=master?9:5
  const colors=[0x72aa61,0x9dbc56,0x5f9655,0xacc964]
  for(let j=0;j<(far?5:8);j++){
    const a=j*2.399+.32*rand(),s=sin(a),c=cos(a)
    const reach=.265+.178*rand(),h=.537+.379*rand(),dip=.25+.43*rand()
    const along=(t,w=0,r=0)=>{
      const d=.025+t*(reach-.082*(1-t))
      return [s*d+c*w,h*t*(1.61-dip*1.49*t)-.038+r,c*d-s*w]
    }
    const color=colors[(j+variant)%colors.length]
    if(far||j>=6){
      patch(color,2,5,(u,t)=>along(t,(2*u-1)*(.009+.095*sin(t*PI)),.043*sin(u*PI)*sin(t*PI)),
        true,0,(_,i)=>.52+.138*i)
      continue
    }
    sweep(0x8ea957,Array.from({length:steps+1},(_,i)=>along(i/steps)),.012,0,4)
    for(let i=0;i<5;i++)for(const side of sides){
      const t=.132+.166*i+.023*side,width=.154*(1.04-.53*t)
      const mid=.038+.011*rand(),rows=master?7:3,cols=master?4:2
      patch(color,cols,rows,(u,v)=>{
        const spread=(u*2-1)*(.005+.085*sin(v*PI))
        return along(t+.143*v+spread,side*(width*v-.004),v*mid+sin(v*PI)*(.024+.014*sin(u*PI)))
      },side>0,0,(_,i)=>.58+.31*t+.24*i/rows)
    }
  }
  if(!far)for(const side of sides){
    const h=.862+.069*side,x=.062*side
    const stem=[[0,-.026,0],[x*.16,h*.28,-.012],[x*.64,h*.69,.014],[x,h,0]]
    for(let i=1;i<=10;i++){
      const a=5.61*i/10,r=.067-.0039*i
      stem.push([x+side*(.067-r*cos(a)),h+r*sin(a),.021*sin(a)])
    }
    sweep(0xb5cc64,stem,.017,0,5)
  }
}

// Bent, chisel-cut polyhedra with a shared cut plane. A toe, a cleft and an
// offset crown survive the distant mesh. Normals soften over each chipped lip.
function ore(k,key,quality,variant,damage=0){
  const hard=key==='hard',gem=key==='gem',prism=key==='crystal'||gem,gold=key==='gold'
  const far=quality==='far',master=quality==='master'
  const rand=randomStream(36628+918*variant+key.charCodeAt(0)*11+key.length)
  const stone=hard?0x47435a:prism?0x465473:gold?0x5d4d61:0x756d7b
  const size=prism?.544:hard?.768:.726,rise=1.31+rand()*.548
  // One perimeter per layer. Layers use the same flake silhouette, with
  // individual offsets for the shoulder, fracture and cap.
  function shard(c,x,y,z,r,h,d,n,style,finish=6){
    const phase=rand()*tau,facets=style==='crystal',rock=style==='body'
    const layers=facets?(gem?[[0,.56],[.37,.94],[.56,1],[.634,.94],[.94,.494],[1,.278]]:
      [[0,.74],[.14,1],[.73,.9],[.793,.82],[1,.067]]):
      rock&&hard&&!far?[[0,.97],[.29,1],[.554,.918],[.593,.88],[.62,.894],[.9,.856],[1,.589]]:
      rock&&!far?[[0,.86],[.21,1],[.44,.953],[.499,.914],[.54,.964],[.815,.799],[.945,.582],[1,.389]]:
      [[0,.856],[.37,1],[.88,.668],[1,.364]]
    const rim=Array.from({length:n},(_,i)=>{
      const a=phase+tau*(i+.21*rand())/n
      const reach=facets?.968+.048*rand():.83+.27*rand()
      return [sin(a)*reach,cos(a)*reach,rand()-.5]
    })
    const coords=[],index=[],shade=[]
    for(const [j,[t,m]] of layers.entries()){
      const offset=j*n
      for(let i=0;i<n;i++){
        const [u,v,noise]=rim[i]
        // The chipped lip and fissures use the same vertices as the stone.
        // Keep the outline, seams and seed stable as HP changes.
        let dr=facets?1:1+.061*(rand()-.5)
        if(rock&&damage>0&&j>0){
          const d=cos(tau*(i-variant*3)/n-.86*t)
          dr*=1-damage*Math.max(0,d)**5*(.21+.34*t)
        }
        const cut=facets?0:t*(u*.098-v*.087+noise*.1)
        const drift=facets?(x*.84+.059)*t*t:r*t*.29*sin(phase)
        const swing=facets?z*.83*t*t:d*t*.23*cos(phase)
        coords.push(x+r*u*m*dr+drift,y+h*(t+cut),z+d*v*m*dr+swing)
        const value=facets?.51+1.17*t+.31*noise:.48+.71*t+.21*noise
        shade.push(value*(rock&&j===3&&!far?.65:1))
        if(!j)continue
        const a=offset+i,b=offset+(i+1)%n
        index.push(a-n,b-n,a,a,b-n,b)
      }
    }
    if(rock&&!far){
      const {sweep}=joinery(k)
      const at=(j,i,offset)=>{
        const p=3*(j*n+(i+n)%n)
        return [x+(coords[p]-x)*(1+offset),coords[p+1]+.002,z+(coords[p+2]-z)*(1+offset)]
      }
      // Broken strata run across faces. Cracks climb from toe to cap and
      // branch over the exposed rim instead of hovering above a flat disc.
      for(let i=0;i<n;i++){
        if((i+variant)%4===0)continue
        const j=hard?3:2
        sweep(hard?0x252236:0x4b4154,[at(j,i,.004),at(j,i+1,.004)],.008,6,3)
      }
      if(damage>0){
        const last=layers.length-1
        for(let b=0;b<Math.ceil(5*damage);b++){
          const start=(variant*3+Math.floor(b*n*.382))%n
          const path=[]
          for(let j=1;j<=last;j++){
            const i=start+((j+2*b)%4===1?1:0)
            path.push(at(j,i,.014))
            if(j===last-2)sweep(0x221c2c,[at(j,i,.013),at(j+1,i-1,.013),at(j+2,i-1,.013)],.012,6,4)
          }
          path.push(at(last,start+1,.019))
          sweep(0x211c2f,path,.013+.015*damage,6,4)
        }
      }
    }
    const last=coords.length/3-n
    for(let i=1;i<n-1;i++)index.push(0,i+1,i,last,last+i,last+i+1)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
    g.setIndex(index)
    g.computeVertexNormals()
    // Slightly split normals on the polished cleavage planes, leaving the
    // weathered matrix smooth and less reflective.
    if(facets||style==='inclusion'||rock&&!far){
      const flat=g.toNonIndexed(),smooth=flat.attributes.normal.clone()
      flat.computeVertexNormals()
      const attr=flat.attributes.normal,a=new T.Vector3(),b=new T.Vector3()
      for(let i=0;i<attr.count;i++){
        a.fromBufferAttribute(attr,i).lerp(b.fromBufferAttribute(smooth,i),facets?.095:rock&&!hard?.58:.358).normalize()
        attr.setXYZ(i,a.x,a.y,a.z)
      }
      k.piece(flat,c,0,0,0,1,1,1,undefined,finish,i=>shade[index[i]])
    }else k.piece(g,c,0,0,0,1,1,1,undefined,finish,i=>shade[i])
  }
  shard(stone,-.043,-.077,.021,.429,size,.398,far?7:master?15:10,'body')
  shard(hard?0x524c64:0x69607a,.283,-.066,-.074,.187,size*(hard?.905:.718),.287,far?5:master?11:7,'toe')
  for(let i=0;i<(far?2:master?13:6);i++){
    const a=i*2.412+.43*variant,r=i?.054+.084*rand():.145
    shard(i%2?stone:0x514b5f,.378*sin(a),-.046,.382*cos(a),r,r*rise,r*1.09,master?8:5,'toe')
  }
  if(prism){
    // Prisms share a geode with a darker foot. Their axes splay naturally
    // from the ore instead of repeating parallel, upright needles.
    for(let i=0;i<(far?3:master?10:6);i++){
      const a=i*2.422,d=i?.127+rand()*.074:0,r=i?.066+rand()*.042:.127
      const c=gem?[0xd98bff,0x9951dc,0xffc9f8]:[0x43e1da,0x2489a4,0x8ffff2]
      const width=r*(gem?1.326:1),height=(i?.33+.401*rand():gem?.752:.847)*(1-.24*damage)
      shard(c[i%3],d*sin(a),.19,d*cos(a),width,height,width*.913,gem?8:6,'crystal',2)
      if(!far){
        const u=sin(a),v=cos(a)
        shard(c[(i+1)%3],.281*u,.151,.276*v,.058,.199+.06*sin(i),.057,5,'crystal',2)
      }
    }
  }else if(key==='iron'){
    // Wide, overlapping oxide plates dip across the stone, with smaller
    // rust flakes exposed along the sides of the same bedding plane.
    const rust=[0xe6874e,0xad4f34,0xf4b481,0x944634]
    for(let i=0;i<(far?4:7);i++){
      const t=i/(far?3:6),x=.373-.716*t
      const y=.528+.117*sin(t*PI)-.135*x
      shard(rust[i%4],x,y-.093,.043-.135*t,.147,.181+.041*rand(),.211,7,'inclusion',2)
    }
    if(!far)for(const side of sides)for(let j=0;j<5;j++){
      const x=(j-2)*.136-.046
      shard(rust[j%4],x,.264-.26*x,side*(.334-.98*x*x),.115,.11,.086,6,'inclusion',2)
    }
  }else if(gold){
    const colors=[0xffc343,0xe98a15,0xffe781]
    if(!far)for(let j=0;j<7;j++){
      const t=j/6,x=.352-.561*t
      shard(colors[(j+1)%3],x,.204+.276*sin(t*PI),.177+.109*cos(3*t),.052,.149,.064,5,'inclusion',2)
    }
    for(let i=0;i<(far?6:master?21:12);i++){
      const t=2*i/(far?5:master?20:11)-1,z=t*.344+.022
      const x=.041*sin(6*t)-.074+.124*t+rand()*.04,h=.694-.39*t*t-.027*t
      const r=(i%3?.085:.115)+.046*rand()
      shard(colors[i%3],x,h-.261,z,r,.29+.086*rand(),r,master?8:5,'inclusion',2)
      if(Math.abs(t)<.72&&(master||(!far&&i%3===0))){
        shard(colors[(i+1)%3],x-r*1.03,h-.214,z+.047,.086,.227,.073,5,'inclusion',2)
      }
    }
  }
}

// Reuse the portal envelope so its sill and the two stone footings do not
// move when the server confirms a repair. The bracing sits in front of it.
function barricade({beam,box,pin}){
  for(let i=0;i<6;i++)box(i%2?heart:ink,(i-2.5)*.246,.95,.217,.236,1.82,.122)
  for(const s of sides){
    const z=.51+s*.069
    beam(s===1?oak:timber,[-.858*s,.28,z],[.858*s,1.983,z],.239,.105)
    for(const i of sides)pin(.747*i*s,1.132+.74*i,z+.06,.042,iron)
  }
}

function shaft(k){
  k.round(0x161220,0,.04,0,.46,.097,.447,13)
  k.round(0x090817,0,.091,0,.336,.019,.347,13)
  for(let i=0;i<12;i++){
    const a=i*tau/12
    weatheredStone(k,i%2?0x776b76:0x4e454d,.416*sin(a),-.038,.413*cos(a),
      .134,.147+.069*cos(i*2.46),.113,a,i)
  }
  k.chevron(.247,-.312,false)
}

function build(key,quality,variant,front,state){
  const k=workshop(),lights=[]
  if(key==='door'||key==='lift'||key==='up'||key==='down'){
    if(front)k.facade(.5,.5,Math.atan2(front[0],front[1]))
    const tools=fittings(k,quality,lights)
    if(key==='door'){
      portal(tools)
      if(state?.broken)barricade(tools)
    }
    else if(key==='lift')hoist(tools)
    else if(state?.hole)shaft(tools)
    else landing(tools,key==='up')
  }else if(key==='weed')fern(k,quality,variant)
  else ore(k,key,quality,variant,state?.damage)
  const mesh=landscapePaint(k.finish(state?.hole?'폐광 구멍':state?.broken?'무너진 갱도':labels[key]),key==='weed')
  if(key==='weed')mesh.material.side=T.DoubleSide
  mesh.userData.mineLights=lights.map(([x,y,z,c,r])=>{
    const [s,d]=front||[0,1],origin=front?.5:0
    return [origin+x*d+z*s,y,origin+z*d-x*s-.015,c,r]
  })
  return mesh
}

export function makeMineFixture(key,quality='game',variant=0){
  if(!Object.hasOwn(labels,key))throw new RangeError(key)
  return build(key,quality,variant)
}

export function mineFixture(a,world,quality='game',variant=0){
  if(!/^(mine|cave)/.test(world.id))return null
  if(a.kind==='gate'){
    const key=a.name==='사다리'?a.quiet?'down':'up':ores[a.name]
    if(key)return build(key,quality,variant,a.front||[0,1],a)
  }else if(a.kind==='ore'||a.kind==='rock'){
    const key=a.kind==='rock'?'stone':ores[a.name]
    if(!key)return null
    const mesh=build(key,quality,variant,null,a)
    mesh.name=a.name
    return mesh
  }
  return null
}
