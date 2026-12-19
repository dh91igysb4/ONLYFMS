// A forester's station and its trail furniture. One rigid, opaque mesh per
// existing lot, shared profiles for the in-game meshes and master exports.
import * as T from 'three'
import {workshop} from './hall.mjs'
import {joinery} from './architecture.mjs'
import {randomStream} from './scenery.mjs'

export const forestCampTypes=['timber','stump','logs','bench','lamp','sign']
const names=['벌목 쉼터','장작 패는 그루터기','장작더미','벤치','가로등','갈림길 팻말']
const {sin,cos,PI}=Math,turn=PI*2,sides=[-1,1]
const ink=0x593226,bark=0x764024,oak=0xad6032,ochre=0xca823d,cut=0xe8af65,
  straw=0xffdfa2,rope=0xe6b36b,iron=0x293842,bronze=0xc48336,patina=0x285754,
  cedar=0x963f29,paint=0xbf4a2c,green=0x40754a
const spin=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),a)
const across=spin(-PI/2)
const forward=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI/2)
const v=p=>new T.Vector3(...p)

export function makeForestCamp(type,quality='game'){
  const index=forestCampTypes.indexOf(type)
  if(index<0)throw new RangeError('Unknown forest prop '+type)
  const k=workshop(),{box,beam,round,piece,leaf}=k
  const {eased,patch,turned,sweep,master}=joinery(k,quality)
  const rand=randomStream(852+index*121),pick=a=>a[Math.floor(rand()*a.length)]
  const res=master?2:1
  k.facade(0,.015,0)
  // Sawn outline extruded through a board, with a small worn bevel.
  function board(c,x,y,z,outline,d,r=.012,finish=3){
    const path=new T.Shape(outline.map(p=>new T.Vector2(...p)))
    const g=new T.ExtrudeGeometry(path,{depth:d-2*r,bevelThickness:r,bevelSize:r,
      bevelSegments:res,steps:1})
    piece(g,c,x,y,z-d/2+r,1,1,1,undefined,finish)
  }
  function pin(x,y,z,r=.028,c=iron){
    round(c,x,y,z,r,.019,r*.82,7*res,forward)
  }
  function pole(c,a,b,r,top=r){
    const dir=v(b).sub(v(a)),mid=v(a).lerp(v(b),.5)
    round(c,mid.x,mid.y,mid.z,r,dir.length(),top,9*res,
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()))
  }
  function binding(x,y,z,r,n=3){
    for(let i=0;i<n;i++){
      const h=y+.031*(i-(n-1)/2)
      turned(i===0?0xb4783b:rope,x,h,z,[[r-.008,-.018],[r+.014,-.01],[r+.017,.007],[r-.008,.018]],10,8)
    }
    sweep(rope,[[x-.04,y-n*.016,z+r],[x-.01,y,z+r+.025],[x+.02,y+n*.016,z+r]],.015,8)
  }
  // Eccentric end grain with checks running inward from the soft sapwood.
  // In the vertical variant the same cut is the top of a chopping block.
  function endgrain(x,y,z,r,side,phase,vertical=false){
    const n=(vertical?25:12)*res
    const p=(a,f,lift)=>{
      const t=f*r*(1+.04*cos(3*a+phase)+.032*sin(5*a-phase))
      const u=t*cos(a)+.06*r*(1-f),w=t*sin(a)
      return vertical?[x+u,y+lift,z-w]:[x+u,y+w,z+side*lift]
    }
    const rings=vertical?[0,.21,.27,.46,.49,.7,.735,.92,1]:[0,.32,.41,.8,1]
    const tints=vertical?[cut,oak,0xf0bc78,ochre,cut,ochre,cut,straw]:[ochre,oak,cut,0xf8cf90]
    const hub=p(0,0,0),indices=[]
    for(let i=0;i<n;i++){
      hub.push(...p(turn*i/n,rings[1],0))
      const a=i+1,b=(i+1)%n+1
      if(side>0)indices.push(0,a,b)
      else indices.push(0,b,a)
    }
    const fan=new T.BufferGeometry()
    fan.setAttribute('position',new T.Float32BufferAttribute(hub,3))
    fan.setIndex(indices)
    fan.computeVertexNormals()
    piece(fan,tints[0],0,0,0,1,1,1,undefined,3)
    for(let j=1;j<rings.length-1;j++){
      patch(tints[j],n,1,(u,w)=>p(turn*u,rings[j+w],0),side===1,3)
    }
    for(let i=0;i<(vertical?4:1);i++){
      const a=phase+1.76*i
      patch(bark,1,2,(u,w)=>p(a+.1*sin(w*PI)+u*(.013+.066*w),.37+.62*w,.003),side===1,3)
    }
  }
  function log(x,y,z,r,len){
    const phase=rand()*turn
    const color=pick([ink,bark,0x663d2c,0x783b24,0x8a4d29])
    const n=12*res
    patch(color,n,3,(u,w)=>{
      const a=u*turn,f=r*(1+.04*cos(3*a+phase)+.032*sin(5*a-phase))*(1+.045*sin(w*PI))
      return [x+cos(a)*f,y+sin(a)*f,z+(w-.5)*len]
    },false,3,i=>.88+.2*cos(5*turn*i/n+phase))
    for(const s of sides){
      const front=z+s*len*.5
      patch(color,n,1,(u,w)=>{
        const a=u*turn,f=r*(1+.04*cos(3*a+phase)+.032*sin(5*a-phase))*(.71+.29*w)
        return [x+f*cos(a),y+f*sin(a),front+s*.008*(1-w)]
      },s===1,3)
      endgrain(x,y,front+s*.009,r*.83,s,phase)
    }
  }
  // An arched stem with successively shorter, paired leaflets.
  function fern(x,y,z,azimuth,size){
    const point=(t,b,up=0)=>[x+size*(t*cos(azimuth)-b*sin(azimuth)),
      y+size*(1.58*t-1.32*t*t+up),z+size*(t*sin(azimuth)+b*cos(azimuth))]
    const path=Array.from({length:7},(_,i)=>point(i/6,0))
    sweep(0x81a442,path,size*.017,0,4)
    for(let i=0;i<6;i++)for(const s of sides){
      const t=.11+i*.135+.023*s,d=.22*(1-.6*t),c=pick([0x639544,0x8ab23c,0x95ba4a,0x578a41])
      const A=v(point(t,0)),B=v(point(t+.178,s*d,.04)),dir=B.clone().sub(A),mid=A.lerp(B,.5)
      leaf(c,mid.x,mid.y,mid.z,size*(.066-.025*t),dir.length()*.59,size*.023,
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()))
    }
  }
  // Oil reservoir, chimney, rolled cap, two iron guards and a pivoting bail.
  function lantern(x,y,z){
    turned(iron,x,y,z,[[0,0],[.13,0],[.15,.024],[.15,.072],[.11,.113],[.12,.129],[.116,.135],[0,.135]],12,7)
    turned(bronze,x,y,z,[[.144,.038],[.154,.044],[.154,.067],[.145,.073]],12,7)
    turned(0xffdc70,x,y,z,[[.096,.115],[.118,.16],[.12,.21],[.099,.326],[.094,.35]],12,4)
    turned(patina,x,y,z,[[0,.317],[.16,.324],[.17,.34],[.135,.36],[.078,.417],[.078,.46],[0,.46]],12,7)
    round(bronze,x,y+.434,z,.085,.024,.086,12*res)
    for(const s of sides){
      sweep(iron,[[x+s*.106,y+.07,z],[x+s*.153,y+.15,z],[x+s*.147,y+.319,z],[x+s*.069,y+.402,z]],.017,7)
      pin(x+s*.117,y+.338,z+.1,.023,bronze)
      for(const d of sides){
        const guard=Array.from({length:7},(_,i)=>{
          const t=i/6,a=d*(t-.5)*1.97,r=.115+.014*sin(t*PI)
          return [x+sin(a)*r,y+.123+t*.213,z+s*cos(a)*r]
        })
        sweep(iron,guard,.007,7,4)
      }
    }
    sweep(iron,[[x-.13,y+.345,z],[x-.123,y+.51,z],[x-.06,y+.577,z],[x,y+.59,z],
      [x+.06,y+.577,z],[x+.123,y+.51,z],[x+.13,y+.345,z]],.014,7)
  }
  function pineMark(x,y,z,r){
    const line=[[-.1,-.7],[.1,-.7],[.1,-.46],[.65,-.46],[.32,-.04],[.5,-.04],
      [.22,.28],[.34,.28],[0,.8],[-.34,.28],[-.22,.28],[-.5,-.04],[-.32,-.04],[-.65,-.46],[-.1,-.46]]
    board(straw,x,y,z,line.map(([u,w])=>[u*r,w*r]),.022,.004)
  }
  // Staggered cedar shakes, each cupped across its grain. Taper the
  // overlap towards the ridge and roll the cut ends over the dark lining.
  const roofAt=(x,z)=>2.91-.65*x-.073*sin(x*1.6)+.043*z*z
  function roof(){
    const tail=-1.03,front=1.17,course=.332
    for(const s of sides){
      for(const h of [-.096,.01]){
        patch(h<0?bark:patina,9*res,4*res,(u,w)=>{
          const x=u*2,z=tail+(front-tail)*w
          return [s*x,roofAt(x,z)+h,z]
        },s*h>0,h<0?3:2)
      }
      for(let j=0;j<6;j++){
        const shift=j%2?.5:0,count=7,step=(front-tail)/count
        for(let i=0;i<count+shift;i++){
          const z0=tail+Math.max(0,i-shift)*step+.002
          const z1=tail+Math.min(count,i+1-shift)*step-.002
          const r=rand(),tone=pick([0x317468,0x377e73,0x317365,0x417f67,0x2f6f63,0x428375])
          const point=(u,w,top)=>{
            const z=z0+u*(z1-z0),edge=2*u-1
            const x=j*course+w*(course+.024+.036*r-.029*edge**4)
            const y=roofAt(x,z)
            return [s*x,y+.019+top*(.022+.061*w+.022*(1-edge*edge)),z]
          }
          patch(tone,4*res,2*res,(u,w)=>point(u,w,1),s<0,2,(i,j)=>.82+.18*j/(2*res))
          patch(tone,4*res,1,(u,w)=>point(u,1,w),s>0,2,(_,j)=>j?.97:.5)
          for(const f of sides)patch(patina,2,1,(u,w)=>point((f+1)/2,u,w),s!==f,2)
        }
      }
      // Ridge-to-eave rafters underneath, with flared bargeboards outside.
      for(const z of [tail-.023,-.67,.06,.75,front+.035]){
        const outer=z<tail||z>front
        for(let i=0;i<4;i++){
          const a=i*.508,b=a+.508
          const p=x=>[s*x,roofAt(x,z)-(outer?.03:.148),z]
          beam(outer?oak:ink,p(a-.01),p(b+.01),outer?.21:.13,outer?.12:.116)
          if(outer){
            const q=x=>[s*x,roofAt(x,z)+.055,z]
            beam(cut,q(a-.008),q(b+.008),.082,.138)
          }
        }
        if(outer)for(const x of [.18,1.5,1.91])pin(s*x,roofAt(x,z)-.053,z+Math.sign(z)*.066,.032)
      }
      eased(ink,s*1.966,1.57,.069,.119,.176,2.37,.025)
      eased(ochre,s*2.025,1.604,.069,.036,.063,2.31,.015)
    }
    log(0,3.017,.074,.123,2.53)
    for(const z of [-.89,.11,1.014]){
      for(let i=0;i<3;i++)round(i===0?cedar:rope,0,3.017,z+.034*i,.14,.032,.14,14*res,forward)
    }
    for(const [s,z] of [[-1,.87],[1,-.5]]){
      for(let i=0;i<10;i++){
        const x=1.45+.46*rand(),w=z+.37*(rand()-.5)
        leaf(pick([0x719742,green,0x88a24c]),s*x,roofAt(x,w)+.094,w,.19,.116,.126,spin(-.49*s))
      }
      for(const a of [-.72,.17,1.03])fern(1.85*s,roofAt(1.85,z)+.085,z,s>0?a:PI-a,.29+rand()*.22)
      for(const dz of [-.11,.087]){
        const h=.32+.22*rand()
        sweep(green,[[1.87*s,1.81,z],[2.073*s,1.69,z+dz],[2.101*s,1.62-h,z+dz]],.018)
        for(let i=0;i<5;i++){
          const w=z+dz+sin(i*3+1)*.053
          leaf(i%2?0x719742:green,2.105*s,1.68-i*h/4,w,.062,.10,.077,spin(.41*s))
        }
      }
    }
  }
  function shelter(){
    // Skids and raised timber deck sit under the original 4 by 2 footprint.
    for(const z of [-.71,.72])eased(ink,0,.061,z,3.38,.19,.19,.036)
    for(let i=0;i<13;i++){
      const x=(i-6)*.261
      box(pick([bark,oak,0x8b502c]),x,.177,.038,.254,.098,1.938-.035*rand(),undefined,3)
      for(const z of [-.71,.72])round(iron,x,.227,z,.016,.009,.012,6)
    }
    for(const s of sides){
      const x=1.51*s
      for(const f of sides){
        const z=.747*f
        round(ink,x,.925,z,.134,1.78,.101,11*res)
        round(oak,x,.988,z,.135,1.48,.116,11*res)
        binding(x,1.55,z,.125)
        turned(iron,x,.193,z,[[.149,0],[.145,.14],[.164,.156],[.161,.186],[.131,.194]],10,7)
        pin(x,.326,z+.14*f,.025,bronze)
        pole(bark,[x,1.175,z],[x-s*.555,1.824,z],.07,.075)
        pole(oak,[x,1.211,z],[x,1.757,z-.475*f],.074)
        pin(x,1.318,z+.133*f,.038)
      }
      for(let i=0;i<3;i++)box(i%2?oak:bark,x,.334+i*.194,0,.098,.186,1.54)
      eased(ochre,x,.83,0,.151,.084,1.62,.022)
      eased(bark,x,1.744,.065,.175,.193,2.316,.03)
      eased(oak,0,1.791,.748*s,3.077,.162,.148,.028)
      // Tongue-and-groove infill, never a solid box behind the doorway.
      for(let i=-6;i<=6;i++){
        const h=.948-Math.abs(i)*.137
        box(Math.abs(i)%2?bark:0x7f4429,i*.224,1.856+h/2,.756*s,.219,h,.086,undefined,3)
      }
      board(ink,0,1.826,.704*s,[[-1.4,0],[1.4,0],[0,.94]],.044)
      eased(oak,0,2.339,.831*s,.135,1.022,.082,.016)
      for(const f of sides)beam(oak,[1.39*f,1.883,.831*s],[.01*f,2.735,.831*s],.109,.105)
    }
    for(let j=0;j<8;j++)box(j%3?bark:0x8a502c,0,.324+j*.194,-.75,3.02,.186,.105,undefined,3)
    for(const s of sides)beam(oak,[1.385*s,.295,-.846],[.025,1.716,-.846],.132,.072)
    roof()
    // The roundel is cut from the same bole as the ridge. Its carved
    // spruce also identifies the lamp and trail markers by the mine.
    log(0,2.29,.998,.356,.332)
    round(cedar,0,2.29,1.182,.322,.046,.32,18*res,forward)
    pineMark(0,2.29,1.214,.304)
    for(const s of sides){
      for(let j=0;j<3;j++)pin(s*(.44+.216*j),1.818,.828,.025,bronze)
      beam(cut,[s*.37,2.21,.88],[s*.77,2.041,.88],.041,.057)
    }
    // The chain is anchored under the front purlin.
    pole(iron,[-1.51,1.728,.954],[-1.51,1.728,1.07],.032)
    sweep(iron,[[-1.51,1.731,1.062],[-1.51,1.606,1.063],[-1.51,1.58,1.01],[-1.51,1.614,.987]],.018,7)
    lantern(-1.51,.997,1.033)
    // Hand-sawn stock on the left. Pegged table with a saw and flask.
    for(let i=0;i<3;i++)for(let j=0;j<3-i;j++)log(-.855+(j-1+i/2)*.299,
      .378+i*.259,.354+(rand()-.5)*.068,.15,.997)
    for(const x of [-.104,1.106])for(const z of [.215,.731])eased(bark,x,.524,z,.104,.65,.106,.012)
    eased(oak,.502,.713,.739,1.405,.161,.104,.017)
    for(const z of [.213,.463,.713])eased(ochre,.502,.851,z,1.566,.122,.248,.02)
    for(const x of [-.105,1.107])pin(x,.728,.802)
    const teeth=[[-.126,.853],[.965,.853],[.965,.657]]
    for(let i=0;i<17;i++)teeth.push([.928-i*.062,.607+i*.006],[.898-i*.062,.661+i*.006])
    board(0x94a6a7,0,0,.887,teeth,.023,.003,7)
    for(const x of [-.133,.993]){
      eased(cedar,x,.791,.884,.089,.342,.084,.032)
      pin(x,.786,.931,.021,bronze)
    }
    turned(paint,.825,.916,.46,[[0,0],[.106,0],[.112,.207],[.076,.256],[.074,.307],[0,.307]],12,7)
    round(iron,.825,1.238,.46,.081,.052,.08,10)
    round(straw,.825,1.054,.46,.115,.065,.115,12)
    for(let i=0;i<4;i++)turned(rope,.177,.936+i*.04,.452,[[.145,0],[.166,-.021],[.19,0],[.166,.024],[.145,0]],15,8)
    sweep(rope,[[.209,1.056,.601],[.361,.946,.749],[.454,.924,.824],[.538,.94,.721]],.018,8)
    // Rolled canvas bedroll with two leather belts on the back shelf.
    eased(oak,-.102,1.178,-.501,2.37,.091,.372,.025)
    for(const x of [-1.065,.901])beam(ink,[x,.891,-.692],[x,1.144,-.36],.073)
    round(0x34786f,-.566,1.381,-.489,.157,1.131,.153,12*res,across)
    for(const x of [-.906,-.241]){
      round(cedar,x,1.382,-.489,.168,.076,.168,12*res,across)
      eased(bronze,x,1.386,-.32,.092,.063,.026,.01)
    }
    for(let i=0;i<3;i++){
      const x=.249+i*.216
      round(i===0?patina:cedar,x,1.337,-.474,.084,.215,.092,10)
      round(iron,x,1.45,-.474,.097,.034,.093,10)
    }
    fern(1.64,-.018,.741,1.04,.399)
    fern(-1.61,-.018,-.547,-2.81,.347)
  }
  function stump(){
    // The buttresses continue into the bark. A few long flutes alternate
    // with the narrow checks and the broken rim of the axe cut.
    const trunk=(u,t)=>{
      const a=turn*u,f=.342+.014*sin(3*a)+.016*sin(9*a+t)+.011*sin(15*a-1.5*t)
        +(.089+.051*cos(6*a+.4*sin(a)))*(1-t)**4+.008*sin(t*turn+a)
      return [sin(a)*f-.02*(1-t),-.039+.64*t+.016*sin(6*a)*t*t,cos(a)*f]
    }
    patch(0x75432e,48*res,6*res,trunk,false,3,(i,j)=>{
      const a=i*turn/(48*res)
      return (.78+.28*sin(9*a)+.13*cos(15*a))* (.69+.33*j/(6*res))
    })
    for(let i=0;i<17;i++){
      const a=i/17,h=.37+.56*rand(),w=.012+.025*rand()
      patch(pick([bark,0x522d24,0x96542b]),2,4*res,(u,t)=>{
        const [x,y,z]=trunk(a+(u-.5)*w*(1-.77*t)+.008*sin(t*4+i),t*h)
        const f=1+.087*sin(PI*u)-.024
        return [x*f,y,z*f]
      },false,3)
    }
    patch(ink,48*res,1,(u,t)=>{
      const [x,y,z]=trunk(u,1)
      return [x*(1-.37*t),y*(1-t)+.615*t,z*(1-.37*t)]
    },false,3)
    endgrain(0,.619,0,.306,1,.25,true)
    // Forged eye and flared bit. The bright edge is buried in the block.
    board(0x394758,0,0,.024,[[-.308,.702],[-.263,.607],[-.194,.542],[-.098,.592],[-.001,.608],
      [.085,.594],[.119,.65],[.174,.731],[.043,.798],[-.067,.768],[-.155,.771],[-.276,.815]],.144,.015,7)
    board(0xc3d3cc,0,0,.024,[[-.285,.818],[-.208,.784],[-.204,.696],[-.16,.626],[-.083,.576],
      [-.182,.526],[-.253,.567],[-.308,.675]],.155,.009,7)
    for(const s of sides){
      pin(.007,.691,.024+s*.081,.043,iron)
      pin(.007,.691,.024+s*.091,.021,bronze)
    }
    const handle=[[.001,.697,.024],[.108,.862,.022],[.245,1.066,.017],[.335,1.229,.012],[.47,1.384,.009]]
    sweep(ochre,handle,.054,3,8)
    pole(bronze,[.057,.804,.023],[.103,.876,.023],.063,.066)
    sweep(cedar,[[.266,1.092,.016],[.332,1.225,.012],[.466,1.38,.009]],.062,3,9)
    const cap=[.484,1.408,.008]
    pole(oak,[.421,1.325,.009],cap,.064,.079)
    pole(cut,cap,[.501,1.432,.008],.079,.065)
    for(let i=0;i<4;i++){
      const x=.27+.02*i,y=1.103+.036*i
      pole(i%2?rope:bark,[x,y,.013],[x+.015,y+.027,.013],.066)
    }
    for(let i=0;i<12;i++){
      const a=rand()*turn,r=.421+rand()*.087
      leaf(pick([cut,ochre,oak]),r*cos(a),-.013,r*sin(a),.039+rand()*.04,.034,.038,spin(rand()-.5))
    }
    for(let j=0;j<2;j++)fern(-.27,-.023,.293,1.13+j*1.69,.192+.06*j)
    for(const s of sides)leaf(ochre,-.13,.635,.105*s,.048,.024,.024,spin(.237))
  }
  function logs(){
    for(const z of [-.28,.28]){
      eased(ink,0,.055,z,1.923,.142,.139,.022)
      for(const s of sides){
        const x=s*.887
        round(bark,x,.411,z,.073,.882,.065,9*res)
        round(cut,x,.855,z,.064,.025,.052,9*res)
        binding(x,.697,z,.071,2)
        pin(x,.115,z+.079*Math.sign(z),.027,bronze)
      }
    }
    for(let i=0;i<4;i++)for(let j=0;j<5-i;j++){
      const x=(j-2+i*.5)*.319+.018*(rand()-.5)
      const r=.149+.017*rand()
      log(x,.279+.276*i,.072*(rand()-.5),r,.818+.109*rand())
    }
    // Two tie-downs share the load. The spare end is coiled at one peg.
    for(const z of [-.282,.282]){
      const path=[[-.878,.69],[-.642,.918],[-.418,1.132],[-.279,1.239],[-.158,1.289],
        [.16,1.289],[.281,1.239],[.418,1.133],[.642,.918],[.878,.69]]
      for(const dz of [-.017,.017])sweep(dz>0?rope:0xd09952,path.map(([x,y])=>[x,y,z+dz]),.019,8)
    }
    for(let j=0;j<3;j++){
      const p=Array.from({length:16},(_,i)=>[.889+.067*cos(turn*i/15),.52+.175*sin(turn*i/15),.323+.035*j])
      sweep(rope,p,.02,8)
    }
    fern(-.821,-.011,.245,2.54,.266)
  }
  // Two mortised trestles, a pegged stretcher and a live-edge backrest.
  function bench(){
    for(const s of sides){
      const x=.706*s
      for(const f of sides){
        pole(bark,[x+s*.048,-.034,.294*f],[x,.44,.211*f],.086,.074)
        round(iron,x+s*.043,.054,.282*f,.092,.097,.09,10)
      }
      eased(oak,x,.427,0,.171,.12,.74,.027)
      pole(bark,[x,.274,-.206],[x,.974,-.338],.079,.057)
      pole(oak,[x,.52,.234],[x,.802,-.301],.046)
      eased(ochre,x,.781,-.029,.172,.087,.628,.035)
      pin(x,.432,.381,.027)
    }
    eased(ink,0,.278,.012,1.743,.098,.115,.022)
    for(const x of [-.706,.706])eased(oak,x,.282,0,.105,.111,.537,.015)
    for(let j=-1;j<=1;j++){
      eased(j?ochre:oak,0,.514,.218*j,1.872-.017*j,.119,.205,.029)
      for(const x of [-.709,.709])round(iron,x,.575,.218*j,.018,.017,.014,7)
    }
    board(ochre,0,.904,-.338,[[-.934,-.143],[-.431,-.128],[-.074,-.149],[.617,-.128],[.925,-.14],
      [.941,.119],[.826,.131],[.737,.139],[.299,.101],[-.33,.14],[-.706,.108],[-.94,.141]],.121,.021)
    for(const z of [-.403,-.274]){
      for(const x of [-.707,.707])for(const y of [.825,.972])pin(x,y,z,.028)
      round(cedar,0,.901,z,.126,.042,.124,14,forward)
      pineMark(0,.901,z+Math.sign(z+.338)*.029,.126)
    }
    // A checked wool wrap slung over the back and onto one corner.
    const fold=[[-.499,.657],[-.47,.88],[-.426,1.057],[-.343,1.089],[-.271,1.067],[-.232,.829],
      [-.201,.622],[-.088,.6],[.186,.601],[.312,.583],[.359,.523],[.365,.293]]
    const path=new T.CatmullRomCurve3(fold.map(([z,y])=>v([0,y,z])))
    function cloth(u,t,lift){
      const p=path.getPoint(t),d=path.getTangent(t),a=lift+.014*cos(13*u+.88*t)
      return [-.587+.388*u+.032*sin(t*9),p.y+a*d.z,p.z-a*d.y]
    }
    for(const s of sides)patch(paint,9*res,22*res,(u,t)=>cloth(u,t,s*.007),s>0,8)
    for(const u of [.108,.813])patch(straw,1,22*res,(a,t)=>cloth(u+.061*a,t,.017),true,8)
    for(const t of [.067,.89,.93])patch(straw,9*res,2,(u,a)=>cloth(u,t+.015*a,.022),true,8)
    for(let i=0;i<8;i++){
      const [x,y,z]=cloth(i/7,1,0)
      pole(straw,[x,y,z],[x-.015,y-.064-.014*sin(i),z+.012],.011,.007)
    }
    for(const a of [.23,1.33])fern(.716,-.026,.194,a,.291)
  }
  function lamp(){
    const x=-.201
    turned(0x695245,x,0,0,[[.23,-.04],[.23,.107],[.19,.19],[.16,.22],[0,.22]],9,6)
    round(bark,x,1.302,0,.108,2.376,.085,10*res)
    turned(iron,x,0,0,[[.137,.166],[.137,.253],[.13,.276],[.118,.564],[.135,.594],
      [.133,.626],[.099,.655]],10,7)
    for(const h of [.258,.611,2.239,2.389])round(bronze,x,h,0,h<1?.141:.107,.033,h<1?.141:.107,11*res)
    for(const h of [.403,2.41])for(const s of sides)pin(x,h,.119*s,.024,bronze)
    binding(x,1.99,0,.098)
    eased(oak,.031,2.309,0,.946,.132,.15,.024)
    beam(oak,[x,1.91,0],[.19,2.312,0],.099,.102)
    sweep(iron,[[x,1.712,0],[.05,1.814,0],[.148,2.084,0],[.27,2.218,0],[.435,2.287,0]],.025,7)
    for(const s of sides){
      box(patina,.026,2.507,s*.115,1.038,.059,.317,
        new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.522*s))
      eased(ochre,.026,2.422,s*.251,1.046,.056,.05,.012)
    }
    round(cedar,.021,2.602,0,.053,1.096,.058,9,across)
    for(const z of [-.079,.079]){
      round(cedar,x,2.307,z,.127,.055,.128,13,forward)
      pineMark(x,2.308,z+Math.sign(z)*.034,.132)
    }
    sweep(iron,[[.327,2.27,0],[.327,2.11,.021],[.327,2.076,-.041],[.327,2.129,-.066]],.018,7)
    lantern(.327,1.496,-.021)
    for(const a of [.51,1.7,3.42])fern(-.16,-.012,.148,a,.319)
  }
  function sign(){
    round(bark,0,.879,0,.102,1.86,.077,10*res)
    round(cut,0,1.814,0,.073,.02,.067,10)
    turned(iron,0,.037,0,[[.119,0],[.119,.23],[.132,.258],[.128,.287],[.095,.291]],10,7)
    binding(0,.692,0,.096)
    binding(0,1.704,0,.082,2)
    for(const s of sides){
      const y=1.194+.212*s
      const outline=[[-.44,-.143],[.346,-.157],[.43,-.177],[.659,.014],[.428,.188],[.405,.15],[-.42,.149],[-.407,.035],[-.446,-.003]]
      board(s>0?ochre:oak,0,y,.123,outline.map(([x,h])=>[x*s,h]),.129,.014)
      for(const z of [.201,.054]){
        for(const f of sides){
          beam(straw,[.282*s,y+.084*f,z],[.439*s,y,z],.051,.026)
          pin(.059*s,y+.071*f,z,.026)
        }
        if(s<0)pineMark(-.212*s,y,z,.153)
        else{
          board(straw,-.208,y,z,[[-.156,-.072],[-.057,.087],[-.006,.028],
            [.042,.103],[.155,-.072]],.028,.005)
        }
      }
    }
    round(cedar,0,1.84,0,.111,.064,.091,10)
    round(bronze,0,1.907,0,.083,.085,.026,9)
    for(const a of [-.19,1.11,2.91])fern(.023,-.027,.146,a,.322)
  }
  const build=[shelter,stump,logs,bench,lamp,sign][index]
  build()
  return k.finish(names[index])
}
