import * as T from 'three'
import {joinery} from './architecture.mjs'
import {workshop} from './hall.mjs'
import {level,HALL_FORECAST_X} from './layout.mjs'
import {countertop,shipModel} from './interior-craft.mjs'
import {THEME_LOOK} from '../src/games/fishing/gallery.ts'
import {HALL2_THEME_FLOOR,HALL2_PEDESTALS} from '../src/games/fishing/maps/hall2.ts'

const oak=0xca823d,wood=0xad6032,honey=0xe8af65,ink=0x593226,cream=0xffe4be,
  white=0xfff4d7,iron=0x35435b,brass=0xffbc38,glass=0x427c8b,light=0xffdc70,
  red=0xc54934,jade=0x367264,blue=0x406191,slate=0x71899b
const sides=[-1,1],tau=2*Math.PI
const spin=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),a)
const forward=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),tau/4)

const tilt=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),a)
// Separate materials for the stitched edge, cloth and brass fittings
// are carried as attributes on the same room mesh.
const horizontal=new T.Vector3(0,1,0)
const turn=a=>new T.Quaternion().setFromAxisAngle(horizontal,a)
function compass(k,x,z,r,c){
  const {round,box,piece}=k
  const n=Math.max(12,Math.floor(16*r))
  for(const [h,s,tint] of [[.019,1,ink],[.029,.969,honey],[.036,.913,c],[.045,.72,brass],[.051,.69,0x35536a]]){
    round(tint,x,h,z,r*s,.015,r*s,n)
  }
  for(let j=0;j<16;j++){
    const t=tau*j/16,u=Math.sin(t),v=Math.cos(t)
    box(j%2?honey:white,x+r*.813*u,.051,z+r*.813*v,r*.068,.017,r*.108,turn(t+.785))
    if(j%2)continue
    const len=r*(j%4?.397:.655)
    // Faceted marquetry, with each compass point split at its centre seam.
    for(const side of sides){
      const half=new T.BufferGeometry()
      const base=side*.138*r
      const pos=[[x,.063,z],[x+base*v+.137*r*u,.063,z-base*u+.137*r*v],
        [x+len*u,.066,z+len*v],[x+.212*r*u,.083,z+.212*r*v]]
      half.setAttribute('position',new T.Float32BufferAttribute(pos.flat(),3))
      half.setIndex(side<0?[0,1,3,3,1,2]:[0,3,1,3,2,1])
      half.computeVertexNormals()
      const shade=side<0?(j%4?honey:0xd69d4e):(j%4?0xffde81:j===8?0xff7648:cream)
      piece(half,shade,0,0,0)
    }
  }
  round(honey,x,.091,z,r*.128,.039,r*.121,18)
  round(jade,x,.115,z,r*.083,.018,r*.083,18)
}

// A fork-tailed fish in plan view, woven in two strands on the rugs or
// inlaid on the floor. Tiny profiles are kept flat so they never catch feet.
function marquetry(k,x,z,y,size,angle,colors){
  const {patch}=joinery(k),c=Math.cos(angle),s=Math.sin(angle)
  const p=(u,v)=>[x+size*(u*c-v*s),y,z+size*(u*s+v*c)]
  for(const side of sides){
    patch(colors[side>0?0:1],9,1,(u,v)=>{
      const h=Math.sin(u*Math.PI)
      return p(.881*u-.381,.074*h+side*(.043*(1-u)+.183*h)*v)
    },side>0,8)
    patch(colors[0],3,1,(u,v)=>p(-.383-.151*u-.046*u*v,
      side*v*(.046+.149*u)-.073*u),side<0,8)
  }
  const [ex,,ez]=p(.283,.003)
  k.round(ink,ex,y+.003,ez,.031*size,.011,.031*size,7)
}

function rug(k,x,z,width,depth,c,lift=0){
  const {box}=k,vertical=width<depth,len=Math.max(width,depth),span=Math.min(width,depth)
  const stitch=(u,v,h,w,d,tint,a=0)=>box(tint,x+(vertical?v:u),h+lift,z+(vertical?u:v),
    vertical?d:w,.013,vertical?w:d,turn(a),8)
  stitch(0,0,.021,len,span,ink)
  stitch(0,0,.033,len-.083,span-.083,honey)
  stitch(0,0,.044,len-.191,span-.191,c)
  const n=Math.floor(len/.434),trim=new T.Color(c).multiplyScalar(.62).getHex()
  for(const s of sides){
    const v=s*(span/2-.217)
    stitch(0,v,.053,len-.375,.119,trim)
    for(let i=0;i<n;i++)stitch((len-.369)*((i+.5)/n-.5),v,.063,.105,.105,i%2?brass:white,.785)
    if(span>1.3)stitch(0,v-.13*s,.052,len-.638,.041,honey)
    if(span>1.6)for(let j=0;j<13;j++)stitch(s*(len/2-.035),(j/12-.5)*(span-.277),
      .046,.126+.032*Math.sin(j*7),.052,j%2?cream:honey,.084*Math.cos(j*3))
  }
  const nautical=c===blue||c===jade||c===0x46726e
  if(nautical&&span>1.4&&len>=3.72){
    const n=c===jade?1:Math.max(1,Math.floor(len/2.49))
    for(let i=0;i<n;i++){
      // The gallery desk and the three tall plinths sit on these runners.
      // Weave only between them, keeping the motifs clear of the furniture.
      if(c===blue&&vertical&&(i===n-1||i===0&&x===17.5))continue
      const t=c===blue&&!vertical?2*i-1:(i+.5-n/2)*len/n
      const colors=c===blue?[0xb1d8d3,0x69a59d]:[0xe9bd81,0xd78954]
      marquetry(k,x+(vertical?0:t),z+(vertical?t:0),.056,Math.min(c===blue&&!vertical?.81:1.127,span*.459),
        (vertical?-Math.PI/2:0)+(i%2?.131:-.104),colors)
      for(const sign of sides)stitch(t+.669*sign,0,.054,.087,.087,honey,.785)
    }
  }else if(span>1.73){
    const n=Math.max(1,Math.floor(len/1.67))
    for(let i=0;i<n;i++){
      const u=(i+.5-n/2)*len/n,r=Math.min(.501,span*.214)
      stitch(u,0,.054,r*1.287,r*1.287,trim,.785)
      stitch(u,0,.064,r,r,c,.785)
      stitch(u,0,.075,r*.266,r*.266,honey,.785)
      for(const s of sides)stitch(u+s*r*.842,0,.065,.123,.123,honey,.785)
    }
  }
}

function books({box},x,y,z,w){
  const n=Math.floor(w/.119)
  for(let i=0;i<n;i++){
    const shelf=Math.round((x+y)*7)
    const h=.259+.049*((i*3+shelf)%4),u=x+w*((i+.5)/n-.5),v=z+.025*Math.sin(i*3.89+shelf)
    box([blue,red,jade,wood,iron,honey][(i+shelf)%6],u,y+h/2,v,w/n-.012,h,.267)
    box(brass,u,y+h*.31,v+.137,w/n-.017,.028,.023)
    box(cream,u,y+h,v-.009,w/n-.032,.011,.219)
  }
}

// Recess the aquarium into the wall. The curved solid back of the tank,
// kelp and raised fish share the depth of the existing window sill.
function aquarium(k,x,z,w){
  const {box,leaf,round}=k,{eased,patch,fishRelief}=joinery(k)
  const variant=Math.floor(x/12)
  eased(ink,x,1.442,z,w,1.854,.214,.091,3)
  patch([0x287d90,0x256a81,0x307d74][variant],10,7,(u,t)=>[
    x+(u-.5)*(w-.142),.696+1.479*t,z+.125+.052*(2*u-1)**2
  ],false,10,(i,j)=>.273+.187*j+.102*Math.sin(i*.83+j*.29))
  for(const s of sides){
    eased(oak,x,1.433+s*.809,z+.116,w+.127,.157,.376,.044,3)
    box(honey,x,1.433+s*.75,z+.295,w+.126,.047,.044)
    box(wood,x+s*(w/2-.045),1.437,z+.145,.128,1.587,.173)
  }
  for(let i=0;i<17;i++){
    const u=x+(w-.395)*((i+.5)/17-.5)
    leaf(i%2?0xd4a564:0xb47659,u,.762+.042*Math.cos(i*5),z+.216,.141,.087,.078)
    if(i%3===1)continue
    const h=.29+.327*Math.sin((i+variant)*4)**2
    patch(i%2?0x94b168:0x64b589,2,5,(a,t)=>[
      u+.089*Math.sin(t*4+i)+.171*(a-.5)*(1-t*t),.763+h*t,z+.192+.024*Math.sin(a*3.14)
    ],false,11)
  }
  for(let i=0;i<3;i++){
    const u=x+(i-1)*.803,v=1.557+.194*Math.cos(i*4+variant)
    const c=[0xf6b63b,0xffefd1,0xf28452][(i+variant)%3]
    fishRelief(u,v,z+.214,i===variant?.614:.454,c)
    for(let j=0;j<3;j++){
      const r=.035-j*.008
      k.piece(new T.IcosahedronGeometry(1),0xd3f4e6,u+.279+j*.056,v+.116+j*.085,z+.254,r,r,.59*r,undefined,12)
    }
  }
}

function awardWall(k,x,z){
  // A continuous walnut breakfront replaces the window glass previously
  // hidden behind the trophies. Columns meet the 4-bay room structure.
  const {box,beam}=k
  box(0x264b4d,x+.5,1.428,z+1.037,.999,1.927,.116)
  box(ink,x+.5,2.267,z+1.192,1,.149,.426)
  box(honey,x+.5,2.35,z+1.217,1,.053,.446)
  if(x%4===0){
    for(const s of sides)beam(oak,[x+.097,2.274,z+1.28],[x+.097+s*.442,2.584,z+1.147],.066)
  }
}
function wallDecor(k,x,z,w,home,gallery){
  const {windowFrame,flowers}=k
  const {box,round,beam}=k
  // Forecast interaction spans tiles 5–7 of the town hall's north wall.
  if(!home&&!gallery&&x===HALL_FORECAST_X){
    const u=x+.5,v=z+1.06
    box(ink,u,1.57,v,2.52,1.44,.119)
    box(0x315761,u,1.57,v+.063,2.37,1.31,.029)
    for(const s of sides)box(honey,u,1.57+s*.67,v+.097,2.56,.076,.111)
    for(let i=-1;i<=1;i++){
      const px=u+i*.769
      box(cream,px,1.59,v+.118,.651,.987,.047,spin(i*-.032))
      k.leaf(red,px,2.022,v+.162,.042,.042,.038)
      box(oak,px,1.255,v+.155,.388,.027,.025)
      if(i===-1)k.leaf(0xffac2c,px,1.677,v+.182,.195,.195,.053)
      else{
        for(const [dx,dy] of [[-.122,0],[.02,.081],[.127,-.004]])
          k.leaf(blue,px+dx,1.705+dy,v+.184,.132,.122,.049)
        if(i)for(const dx of [-.147,.003,.153])
          box(glass,px+dx,1.463,v+.184,.041,.14,.036,spin(-.29))
      }
    }
    return
  }
  if(!home&&!gallery&&x>=16&&x<=34)return awardWall(k,x,z)
  // Leave each end of the aquarium free of books, and leave the lift shaft
  // and the refrigerator bank free of windows and flower boxes.
  if(gallery&&[7,19,31].includes(x)||!home&&(x>=38||!gallery&&x===14))return
  if(x%4===0){
    box(honey,x+.136,2.395,z+1.071,.271,.209,.23)
    for(const s of sides)if(x+s>0&&x+s<w-1)beam(wood,[x+.14,2.084,z+1.062],[x+.14+s*.463,2.419,z+1.062],.079)
  }else if(x%4===2&&x<w-1){
    if(gallery&&[6,18,30].includes(x)){
      aquarium(k,x+.277,z+1.034,3.087)
      return
    }
    if(home&&x+4>=w&&w>=12){
      const u=Math.min(x+.283,w-1.99)
      box(ink,u,1.144,z+1.019,1.692,2.219,.257)
      for(const s of sides)box(0xac6751,u+s*.722,1.113,z+1.141,.273,2.193,.346)
      for(const h of [.22,1.43,2.209])box(oak,u,h,z+1.166,1.858,.144,.416)
      const {eased,turned,patch}=joinery(k)
      for(const s of sides)for(let j=0;j<9;j++){
        const px=u+s*.722
        box(j%3===0?0xb05c41:0xd98154,px,.431+j*.107,z+1.323,.286,.097,.051)
      }
      eased(wood,u,1.436,z+1.183,1.922,.155,.473,.047,3)
      box(0x3b2d31,u,.799,z+1.186,1.098,.922,.057)
      eased(0x725654,u,.298,z+1.264,1.316,.113,.492,.026,6)
      for(const side of sides){
        const h=.417+.024*side
        beam(0x512e25,[u-.46,h+.047*side,z+1.269],[u+.46,h-.035*side,z+1.269],.108,.113)
        box(0xce5d28,u+side*.216,h+.036,z+1.327,.294,.041,.027)
      }
      // Tapering tongues share a fixed foot with the glowing firewood.
      for(let i=0;i<5;i++){
        const px=u-.408+.204*i
        const height=.383+.256*Math.sin(.22+.69*i)
        patch(0xe97028,8,7,(v,t)=>{
          const r=.138*(1-t)*(.74+1.1*Math.sin(t*3.15))
          return [px+r*Math.sin(tau*v)+.081*t*Math.sin(i*2.4+5*t),
            .408+height*t,z+1.28+.57*r*Math.cos(tau*v)]
        },false,9)
        box(iron,px,.479,z+1.398,.032,.313,.033)
      }
      for(const h of [.346,.572])box(iron,u,h,z+1.391,1.106,.056,.051)
      round(cream,u,1.829,z+1.151,.28,.136,.282,18,forward)
      turned(0xc48336,u,1.829,z+1.222,[[.275,-.046],[.304,-.019],[.278,.023],[.252,.02],[.249,-.034]],18,7,true)
      for(let i=0;i<12;i++){
        const a=i*tau/12
        box(i%3?wood:iron,u+.207*Math.sin(a),1.829+.207*Math.cos(a),z+1.226,
          .016,i%3?.029:.049,.014,spin(-a))
      }
      beam(iron,[u,1.829,z+1.239],[u+.143,1.943,z+1.239],.03)
      beam(iron,[u,1.829,z+1.243],[u-.098,1.921,z+1.243],.032)
      for(const s of sides){
        round(cream,u+s*.486,1.617,z+1.171,.072,.221,.061,8)
        k.leaf(light,u+s*.486,1.788,z+1.171,.034,.077,.033)
      }
      return
    }
    const u=x+.29
    k.windows.push(u)
    windowFrame(k,u,1.576,z+1,1.372)
    for(const s of sides){
      const {patch}=joinery(k)
      const tints=home?[0xc34938,0xc55537]:gallery?[0x345a78,0x427585]:[jade,0x4d887b]
      // Gathered drapes open toward the centre of each window and fall
      // over the rod, flaring again below the tiebacks.
      patch(tints[(x>>2)%2],10,6,(f,t)=>{
        const flare=Math.abs(t-.333)
        const wave=Math.cos(5*Math.PI*f)
        return [u+s*(.83-(.166+.345*flare)*f),1.002+1.17*t+.028*(1-t)*wave,
          z+1.153+(.027+.051*flare)*wave+.046*flare]
      },s>0,8)
      box(honey,u+s*.764,1.397,z+1.18,.223,.077,.114)
      round(brass,u+s*.924,2.182,z+1.121,.066,.066,.053,9,spin(tau/4))
      box(wood,u+s*.341,1.578,z+1.103,.042,.856,.039)
    }
    box(ink,u,2.182,z+1.094,1.831,.089,.149)
    if(home&&x===6){
      // The writing desk sits directly below this sill.
      box(oak,u,1.036,z+1.049,1.608,.122,.149)
    }else if(home||gallery)flowers(k,u,.775,z+1.125,1.387)
  }else if(x%4===3&&x<w-1&&(home||gallery)){
    const cx=x+(home&&x===11?.623:.567),span=home&&x===11?.716:.838
    for(const y of [.789,1.297,1.802]){
      box(wood,cx,y,z+1.131,span,.092,.292)
      if(x===7&&home&&y===1.802)shipModel(k,cx,y+.046,z+1.143,.429)
      else books(k,cx,y+.046,z+1.117,span-.031)
    }
  }
}

function cabinRoof(k,w,depth,color){
  const {box}=k,{patch,turned}=joinery(k)
  const width=w/Math.ceil(w/.33)
  // Half-round terracotta caps run down the pitch above the lower courses.
  // Keep the strips continuous so the open roof still reads at a low pitch.
  for(let i=0;i<Math.ceil(w/.33);i++){
    const x=width*(i+.5)
    patch(i%4?0xbb503b:0x9e3c34,5,2,(u,t)=>[
      x+.101*Math.cos(Math.PI*u),2.948+depth*(1-t)*.22+.071*Math.sin(Math.PI*u),depth*t
    ],false,2)
  }
  for(let i=0;i<w*2;i++){
    const x=.25+i*.5
    k.round(i%3?color:0xbe5036,x,2.923+depth*.22,.084,.126,.488,.126,10,spin(tau/4))
    box(ink,x,2.698,depth+.063,.127,.162,.208)
    box(honey,x,2.701,depth+.173,.14,.164,.033)
  }
  box(wood,w/2,2.793,depth+.119,w,.136,.217)
  if(w<12)return
  // This flue sits immediately behind the hearth, on the same centreline.
  const x=Math.min(10.283,w-1.99),z=depth-.601
  box(ink,x,3.068,z,.917,.138,.705)
  for(let i=0;i<5;i++){
    box(i%2?0xbd583a:0xd6754c,x,3.167+i*.121,z,.673,.113,.521)
    box(0xecab78,x+(i%2?-.123:.112),3.167+i*.121,z+.264,.032,.12,.02)
  }
  box(cream,x,3.768,z,.801,.136,.648)
  turned(iron,x,3.82,z,[[.226,0],[.199,.149],[.242,.17],[.235,.231],[.156,.235],[.149,.063]],12)
  k.round(0x2c242a,x,3.865,z,.184,.024,.184,12)
}

function rodStand(k,x,y,z){
  const {box,beam,round}=k
  box(wood,x,y+.028,z,.504,.089,.713)
  for(const s of sides){
    const a=x+s*.111,b=z+s*.157
    beam(ink,[a,y+.038,b],[a,y+.974,b+s*.232],.03)
    beam(honey,[a,y+.073,b],[a,y+.374,b+s*.078],.065)
    round(iron,a,y+.382,b+.087*s,.076,.094,.077,9,spin(tau/4))
    round(brass,a+.053,y+.382,b+.087*s,.06,.018,.06,9,spin(tau/4))
    beam(cream,[a,y+.891,b+s*.211],[a,y+.677,b+s*.19],.012)
    k.leaf(red,a,y+.654,b+s*.19,.039,.078,.039)
  }
}

function sidesAndTrim(k,w,d,home,gallery,{rear,west,east}){
  const {lamp,flowers}=k
  const {box}=k
  const depth=home?2:1
  for(const [x,side] of [[.508,west],[w-.511,east]]){
    const {box}=side
    for(let z=depth;z<d-1;z++){
      box(wood,x,1.328,z+.497,.793,.086,.994)
      for(const u of sides)box(honey,x+u*.38,1.396,z+.499,.06,.061,.987)
      if(home&&side===west&&z===3){
        rodStand(side,x,1.374,z+.5)
      }else if(home&&side===east&&z===4){
        side.facade(x,z+.5,-Math.PI*.37)
        shipModel(side,0,1.374,0,w>=10?1.095:.813)
        side.facade(0,0,0)
      }else if(z%4===2){
        box(oak,x,1.464,z+.503,.665,.212,.611)
        lamp(side,x,1.77,z+.49)
      }else if(z%4===0)flowerpot(side,x,1.374,z+.5)
    }
  }
  // Cutaway roof courses and cornice give the rear of the room a visible
  // outside face even when the camera is looking down at the floor.
  const roofColor=home?0xa7432d:gallery?0x3c5e79:0x536736
  for(let i=0;i<depth*4;i++){
    const z=(i+.5)/4
    rear.box(i%2?roofColor:new T.Color(roofColor).multiplyScalar(.86).getHex(),w/2,2.889+(depth-z)*.22,z,w,.113,.281,tilt(.202))
  }
  if(home)cabinRoof(rear,w,depth,roofColor)
  else for(let i=0;i<w*3;i++)rear.box(roofColor,(i+.5)/3,2.963+depth*.111,depth*.5,.078,.062,depth+.011,tilt(.218))
  for(let i=0;i<w;i++)rear.box(oak,i+.5,2.854,depth-.011,.97,.128,.095)
  for(let x=1;x<w-1;x++){
    if(!gallery&&(home?x===Math.floor(w/2):x>=3&&x<=5||x>=31&&x<=33))continue
    box(wood,x+.5,.518,d-.469,.991,.102,.771)
    for(const z of [d-.81,d-.139])box(honey,x+.5,.586,z,.99,.061,.062)
    if(x%5===1)flowers(k,x+.498,.581,d-.473,.729)
  }
}

// The landing at x=38 stays level. Only the original solid cells support
// the treads and balustrades. The second floor reverses the run of steps.
function stairs({box,beam},gallery){
  const rise=i=>.126+(gallery?6-i:i)*.173
  const at=i=>39.155+i*.278
  box(iron,40,.053,14,2,.1,5.96)
  for(let i=0;i<7;i++){
    const h=rise(i),x=at(i)
    box(ink,x,h/2,14,.28,h,5.67)
    box(i%2?0x545367:0x46465b,x,h+.012,14,.267,.075,5.67)
    box(honey,x+(gallery?.104:-.104),h+.059,14,.067,.044,5.67)
  }
  for(const z of [11.21,16.79]){
    for(let i=0;i<=6;i+=2){
      box(wood,at(i),rise(i)+.38,z,.117,.72,.117)
      box(brass,at(i),rise(i)+.81,z,.144,.114,.144)
    }
    for(const y of [.36,.734]){
      beam(y>.4?oak:ink,[at(0),rise(0)+y,z],[at(6),rise(6)+y,z],.115)
    }
  }
  box(ink,38.5,.48,15.51,.99,.96,2.97)
  box(oak,38.5,.991,15.51,.99,.099,2.97)
  for(const z of [14.2,16.81])box(brass,38.5,1.06,z,.77,.065,.111)
}

function liftBay(k,gallery){
  const {box,round,beam}=k,{turned,eased}=joinery(k)
  // A single chamber spans all three west-facing door cells. A raised
  // crosshead spans the rails and carries two rope sheaves above the car.
  box(iron,40,.337,4.5,1.98,.675,3)
  for(let j=0;j<8;j++)box(j%2?slate:0x98a8af,40,.692,3.194+.373*j,1.85,.043,.353)
  box(slate,40.925,1.025,4.5,.135,.721,3)
  box(cream,40.85,1.32,4.5,.117,.086,2.81)
  for(const z of [3.08,5.92]){
    box(honey,40,.876,z,1.98,.089,.096)
    for(const x of [39.158,40.667]){
      box(iron,x,1.541,z,.173,1.708,.124)
      box(0x93a7ad,x,1.535,z+(z<4?.078:-.078),.084,1.733,.064)
    }
    box(wood,39.927,2.339,z,1.723,.166,.184)
  }
  box(ink,39.968,2.267,4.5,.18,.179,3.093)
  for(const z of [3.573,5.427]){
    for(const s of sides)beam(iron,[39.973+s*.241,.699,z],[39.973+s*.241,2.329,z],.041)
    round(slate,39.973,2.329,z,.242,.134,.242,18,forward)
    turned(0xc48336,39.973,2.329,z,[[.226,-.084],[.271,-.081],[.265,.093],[.216,.099]],18,7,true)
    round(honey,39.973,2.329,z,.104,.207,.104,10,forward)
  }
  // Join the lift banks with pilasters and a floor-position indicator.
  for(const [z,len] of [[2,2],[6.5,1]]){
    box(cream,39.5,.592,z,3,1.184,len)
    eased(wood,39.501,1.241,z,3.006,.152,len,.043,3)
    box(ink,38,.545,z,.069,1.09,len)
    for(let j=0;j<4*len;j++)box(oak,37.966,.541,z-len/2+.125+j*.25,.052,.882,.216)
  }
  for(const z of [2.863,6.137]){
    box(wood,38.211,1.231,z,.411,2.476,.291)
    for(const y of [.171,1.193,2.332])box(honey,38.18,y,z,.516,.156,.376)
  }
  box(ink,38.18,2.431,4.5,.505,.293,3.65)
  box(honey,38.078,2.596,4.5,.387,.098,3.734)
  for(const n of [0,1]){
    const z=4.1+n*.8
    box(n===Number(gallery)?light:slate,37.933,2.421,z,.05,.224,.678)
    for(let i=0;i<=n;i++)box(iron,37.902,2.419,z+(i-n/2)*.109,.039,.159,.051)
  }
}

// Swept brass and blue bands mark the route through the two wings of the
// gallery. The inlay is flush with the planks and ends before the carpets.
function tideInlay(k,x,z){
  const {patch}=joinery(k)
  for(const side of sides)for(const [line,c] of [[0,0xad713d],[1,0x4a807c]]){
    patch(c,48,1,(u,v)=>{
      const a=side*(.083+u*.834)*Math.PI
      const r=2.706+.137*line+.074*Math.sin(10*a)+v*.061
      return [x+r*Math.cos(a),.01,z+r*Math.sin(a)]
    },side<0)
  }
  for(const sign of sides)for(let i=0;i<3;i++){
    const f=(i-1)*.24+sign*.35
    marquetry(k,x+3.586*Math.sin(f),z+sign*3.414*Math.cos(f),.011,
      i===1?.845:.593,sign<0?f:Math.PI-f,[0xc78041,0x9d5935])
  }
}

function berth(k){
  const {box}=k,{patch,sweep}=joinery(k)
  box(wood,1.514,2.071,2.274,1.029,.069,1.124)
  for(const side of sides){
    const x=1.514+side*.477
    sweep(ink,[[x,1.864,1.723],[x,2.013,2.326],[x,2.054,2.858]],.037)
  }
  for(let i=0;i<6;i++){
    const c=i%2?0x517b83:0xffdab2
    patch(c,4,6,(u,t)=>[.981+(i+u)*.178,2.248+.027*Math.sin(u*Math.PI)-.129*t*t,1.71+1.192*t],true,8)
    patch(c,6,1,(u,t)=>[.981+(i+u)*.178,2.119+.027*Math.sin(Math.PI*u)-t*(.119+.093*Math.sin(u*Math.PI)),2.902],true,8)
  }
}

function flowerpot(k,x,y,z){
  const {round,leaf}=k
  const {turned,patch}=joinery(k)
  turned(0xb45837,x,y,z,[[.198,0],[.242,.026],[.269,.12],[.339,.302],
    [.346,.372],[.386,.387],[.386,.448],[.323,.449],[.306,.407]],12)
  round(honey,x,y+.348,z,.363,.035,.369,12)
  round(ink,x,y+.394,z,.323,.015,.322,12)
  for(let i=0;i<13;i++){
    const a=i*2.4+x,s=Math.sin(a),c=Math.cos(a),len=.223+.204*(i/13)
    const point=(u,t)=>{
      const d=.026+t*len,w=(2*u-1)*.124*Math.sin(t*Math.PI)
      const h=.399+t*(.62-len)+.173*Math.sin(t*3.25)-.33*Math.abs(w)
      return [x+d*c+w*s,y+h,z+d*s-w*c]
    }
    // The rolled backs stay visible at eye height.
    patch(i%2?0x4a8d54:0x729c43,2,5,point,true)
    patch(0x47734f,2,5,point)
  }
  for(let i=0;i<4;i++){
    const u=x+.147*Math.cos(i*2.4),v=z+.138*Math.sin(i*2.4),h=y+.881+.081*Math.sin(4*i+x)
    k.beam(jade,[x,y+.408,z],[u,h,v],.021)
    for(let j=0;j<5;j++)leaf(i%3?white:0xf49a59,u+.063*Math.sin(j*1.257),h,v+.062*Math.cos(j*1.257),.067,.042,.054)
    leaf(brass,u,h+.034,v,.046,.038,.048)
  }
}

// The cutaway has shelves on its low walls and an open roof. At eye level,
// continue those walls behind the shelves and close the span with a pitched
// ceiling. Build just one extra mesh, only when the player first steps inside.
function enclosure(w,d,home,doors,bays,step){
  const k=workshop(),{box,round,beam,facade}=k
  const {sash,pull,turned}=joinery(k)
  const north=home?2:1,run=(d-north)/2,mid=north+run
  const rise=home?.68:1.98,eaves=2.8,ridge=eaves+rise
  for(const side of sides){
    const x=side<0?.1:w-.1
    box(cream,x,ridge/2,mid,.24,ridge+.16,2*run+.24)
    box(oak,x-.13*side,1.31,mid,.14,.146,2*run)
    box(wood,x-.15*side,2.41,mid,.177,.16,2*run)
    for(let z=north+.52;z<d;z+=4)
      box(wood,x-.147*side,1.95,z,.16,1.22,.161)

    const slope=tilt(side*Math.atan2(rise,run))
    const y=eaves+rise/2,z=mid+side*run/2,len=Math.hypot(run,rise)
    box(white,w/2,y,z,w,.119,len+.112,slope)
    box(ink,w/2,eaves-.093,mid+side*(run-.045),w,.183,.21)
    box(oak,w/2,eaves-.194,mid+side*(run-.073),w,.078,.183)
    for(let i=0;i<=bays;i++){
      const u=.5+i*step
      box(wood,u,y-.112,z,.188,.174,len,slope)
      beam(oak,[u,2.399,mid+side*(run-.073)],[u,eaves-.146+rise*.62/run,mid+side*(run-.62)],.108)
    }
  }
  box(ink,w/2,ridge-.143,mid,w,.28,.231)
  // Brass-rimmed pendant lamps hang above head clearance.
  for(let i=0;i<bays;i+=home?1:2){
    const x=.5+(i+.5)*step,y=ridge-(home?.68:1.17)
    round(iron,x,(y+ridge)/2,mid,.027,ridge-y,.027,8)
    turned(jade,x,y,mid,[[.31,.012],[.33,.053],[.19,.175],[.095,.222],[.084,.293],[0,.313]],16)
    round(brass,x,y+.016,mid,.338,.044,.339,16)
    turned(light,x,y,mid,[[0,-.158],[.113,-.141],[.188,-.072],[.214,.031]],16,4)
  }
  // Work in the inward-facing frame, with the door handles recessed beyond
  // the southernmost walkable points. The ground and trigger cells are intact.
  facade(0,d+.036,Math.PI)
  box(cream,-w/2,1.38,-.095,w,2.87,.19)
  box(wood,-w/2,2.41,.023,w,.16,.112)
  const span=home?1:3
  for(const x of doors){
    box(ink,-x,1.105,.006,span+.19,2.21,.061)
    for(const side of sides)box(oak,-x+side*(span/2+.055),1.125,.059,.132,2.25,.117)
    box(honey,-x,2.195,.063,span+.396,.154,.136)
    const width=home?span:span/2
    for(const side of home?[1]:sides){
      const u=-x+(home?0:side*width/2)
      box(wood,u,1.09,.042,width-.028,2.056,.047)
      sash(u,1.582,.064,width-.302,.742,2,2,glass,true)
      box(ink,u,.539,.061,width-.277,.591,.038)
      box(oak,u,.539,.082,width-.367,.505,.036)
      pull(u-side*(width/2-.137),.98,.079)
    }
  }
  for(let i=0;i<bays;i++){
    const x=.5+(i+.5)*step
    if(doors.every(u=>Math.abs(u-x)>span/2+1.07))sash(-x,1.566,0,1.469,.904,2,2,glass)
  }
  const mesh=k.finish('실내 천장과 출입문')
  mesh.material.defines.SHORE_VIEW=1
  mesh.castShadow=false
  return mesh
}

// A low wall at the camera side preserves the entrance and the walkable
// edges. Y marks both architectural walls and solid interior counters.
// A recessed chart behind the three mythic stands. The whole relief lives
// on the moving north wall, including each star and the layered shoreline.
function tideChart(k,look){
  const {box,leaf}=k,{sweep,patch}=joinery(k)
  const background=new T.Color(look?.wallDark??0x254859).lerp(new T.Color(0x081729),.62)
  const gold=0xffcd75
  const hue=new T.Color(look?.motif??0x4da6b6).lerp(background,.69)
  box(ink,17.5,1.55,.88,7.34,1.78,.258)
  box(background.getHex(),17.5,1.55,1.011,7.22,1.67,.048,undefined,13)
  for(const s of sides){
    box(oak,17.5,1.55+s*.835,1.043,7.33,.116,.157)
    box(brass,17.5,1.55+s*.76,1.088,7.16,.026,.057)
    const x=17.5+s*3.57
    box(wood,x,1.55,1.052,.186,1.62,.202)
    box(brass,x-.097*s,1.55,1.116,.031,1.57,.036)
    for(let j=0;j<5;j++)leaf(j===2?light:gold,x,1.56+.177*(j-2),1.162,.051,j===2?.113:.061,.043)
  }
  const sample=(u,i)=>{
    const h=.933+.056*i+.075*Math.sin(u*21+2*i)+.044*Math.cos(u*39-3*i)
    return [14.034+6.932*u,h+.32*Math.abs(2*u-1)**3,1.062-.007*i]
  }
  for(let i=0;i<3;i++){
    patch(hue.clone().lerp(background,.23*i).getHex(),64,1,(u,v)=>{
      const [x,y,z]=sample(u,i)
      return [x,.776+(y-.776)*v,z]
    })
    sweep(i===1?gold:hue.getHex(),Array.from({length:65},(_,n)=>sample(n/64,i)),.009,7,4)
  }
  for(let i=0;i<58;i++){
    const x=14.17+(6.63*i*.618)%6.63,y=1.38+.81*(i*.346%1)
    const r=i%7?.014:.047
    leaf(gold,x,y,1.052,r*.66,r,.018)
    if(i%7===0)leaf(white,x,y,1.054,r*1.1,r*.28,.013)
  }
  for(const s of sides){
    const x=17.5+3.45*s
    sweep(gold,[[x-.52*s,2.277,1.057],[x-.208*s,2.206,1.057],
      [x-.057*s,2.058,1.057],[x,1.754,1.057]],.015,7,6)
  }
}

function galleryProgress(k,theme,tape){
  const look=THEME_LOOK[theme?.id]
  if(look&&theme.floor){
    // Preserve the original checker tint under the room's warm falloff.
    // Very deep hues need some reflected skylight on a horizontal surface.
    const floor=[look.floorA,look.floorB].map(value=>{
      const c=new T.Color(value)
      return c.lerp(new T.Color(0x7792ba),.31*(1-T.MathUtils.smoothstep(c.g,.02,.27))).getHex()
    })
    for(const {tx:x,ty:z} of HALL2_THEME_FLOOR)
      k.box(floor[(x+z)%2],x+.5,.005,z+.5,1,.01,1)
  }
  // Low strips of yellow-black tape are painted onto the rugs. Expanding
  // the exhibition only removes the tape; these cells always remain open.
  for(const {tx,ty,w,h} of tape)for(const s of sides){
    const z=ty+h/2+s*(h/2-.215)
    k.box(0xf8bb32,tx+w/2,.088,z,w-.13,.018,.187)
    for(let x=tx+.21;x<tx+w-.11;x+=.32)
      k.box(iron,x,.101,z,.132,.013,.206,turn(-.54))
  }
}

export function room(world,{windowFrame,flowers,lamp}){
  const k=workshop(),{box,beam,facade}=k
  const {id,tiles,walls}=world,home=id.startsWith('home'),gallery=id==='hall2'
  Object.assign(k,{flowers,lamp})
  const rear=Object.assign(workshop(),{windowFrame,flowers,windows:[]}),west=workshop(),east=workshop()
  const w=tiles[0].length,d=tiles.length
  const bays=Math.round((w-1)/3.9),step=(w-1)/bays
  const lights=[]
  for(let i=0;i<bays;i+=home?1:2){
    lights.push([.5+(i+.5)*step,(d+(home?2:1))*.5,home?2.81:4.12,2])
  }
  const progress=gallery&&world.live?.gallery
  const look=THEME_LOOK[progress?.theme?.id]
  const tone=gallery?blue:home?jade:red
  const carpet=(x,z,w,d,c=tone)=>rug(k,x,z,w,d,c)
  sidesAndTrim(k,w,d,home,gallery,{rear,west,east})
  if(home){
    berth(rear)
    if(w>=10)compass(k,w===10?7.768:w-3.36,3.94,Math.min(1.98,(w-7)*.333),0xb66136)
    if(w>=12)carpet(3.43,d-3.926,3.99,1.659,0x4e718e)
    carpet(w/2,d-2.018,Math.min(5,w-3),1.8)
    carpet(4.97,3.05,2.96,2.06,0x975748)
  }else{
    if(gallery){
      tideChart(rear,look)
      if(progress)galleryProgress(k,progress.theme,progress.tape)
      for(const x of [1.163,33.254]){
        rear.box(oak,x,.814,.913,.698,.089,.466)
        rear.round(0x345d75,x,1.025,.963,.119,.36,.176,12)
        rear.round(honey,x,1.197,.963,.186,.053,.186,12)
        for(const side of sides)rear.leaf(jade,x+side*.052,1.334,.966,.099,.236,.121,spin(side*-.439))
      }
      for(const x of [4.09,30.5]){
        compass(k,x,7.996,2.45,0x285267)
        tideInlay(k,x,7.996)
      }
      carpet(17.5,3.5,7,3)
      carpet(17.5,9.5,3,9)
      carpet(26,13.5,14,1)
      carpet(34,15,2,4)
      for(let i=0;i<5;i++)carpet(8+4*i,15,3.87,1.93,0x47747b)
      // One mat per legend. The central mat rests on the blue aisle runner.
      for(const {tx,ty} of Object.values(HALL2_PEDESTALS)){
        if(ty!==3)rug(k,tx+.5,ty+.5,1.53,1.53,0x7d4b43,tx===17?.036:0)
      }
    }else{
      for(const x of [1.5,8.5])flowerpot(k,x,.862,15.5)
      compass(k,5.214,4.324,2.302,0xa9422d)
      compass(k,25.423,5.874,1.383,jade)
      carpet(12.456,13.944,3.69,4.787,0x89564a)
      carpet(19.5,9,30.86,2.74)
      carpet(25.5,3.26,19.5,2.43,0x46726e)
      for(const x of [4.5,32.5])carpet(x,14.15,2.87,7.05)
    }
    carpet(37.02,4.46,1.93,3.67,jade)
    compass(k,38.154,9.09,1.386,0x5f7663)
    stairs(k,gallery)
    liftBay(k,gallery)
  }
  // Lanterns and short jambs sit on the wall ends, never over a door tile.
  const doors=gallery?[]:home?[Math.floor(w/2)+.5]:[4.5,32.5]
  for(const x of doors){
    const span=home?1:3
    for(const s of sides){
      const u=x+s*(span/2+.165)
      box(wood,u,.623,d-.48,.308,1.236,.494)
      box(ink,u,1.24,d-.48,.367,.138,.503)
      box(light,u,1.458,d-.48,.269,.354,.325)
      lights.push([u,d-.48,2.07,0])
      box(ink,u,1.67,d-.48,.385,.094,.426)
    }
    box(honey,x,.065,d-.177,span,.052,.311)
    for(const s of sides)beam(white,[x+s*.267,.083,d-.843],[x,.083,d-.603],.074)
  }
  tiles.forEach((row,z)=>row.forEach((tile,x)=>{
    if(tile!=='wall')return
    const outer=x===0||x===w-1||z===d-1||z===0
    if(!home&&!outer&&(x>=38&&z<=6||x>=39&&z>=11||x===38&&z>=14))return
    const north=z===(home?1:0)
    const panel=north||z===0?rear:z===d-1?k:x===0?west:x===w-1?east:k
    const {box}=panel
    const desk=!home&&!outer&&x<35&&z>10
    const h=z===d-1?.39:north||z===0?2.73:outer?1.21:desk?.76:1.1
    const u=x+.5,v=z+.5
    // Set the back wall into the northern tile, leaving the baseboard and
    // lintel proud of the window recess. The shelves and hearth now end
    // before the .21-unit first-person navigation margin.
    const wall=look&&x<35?look.wall:cream
    box(desk?wood:wall,u,h*.5,north?v-.15:v,1,h,north?.7:1)
    box(desk?oak:ink,u,h+.035,v,1,.112,1.01)
    if(north){
      const hearth=home&&w>=12&&x>=9&&x<=11
      box(wood,u,.343,hearth?v-.142:v,1,.686,hearth?.727:1.02)
      box(honey,u,.696,hearth?v-.142:v,1,.111,hearth?.738:1.083)
      box(wall,u,2.57,v+.268,1,.31,.462)
      if(look&&x<35){
        box(look.wallDark,u,2.62,v+.506,.996,.144,.024)
        for(const s of sides)box(look.motif,u+s*.196,2.62,v+.532,.089,.089,.035,spin(.785))
      }
      box(oak,u,2.41,v,1,.16,1.095)
      if(x===0||x===w-1)box(wood,u+(x===0?-.4:.4),1.42,v+.31,.196,2.61,.401)
      if(gallery&&x>=14&&x<=20)return
      panel.facade(0,-.3,0)
      if(x%4===0&&(home||gallery||x<16||x>34)){
        box(wood,x+.137,1.4,z+.99,.19,2.72,.18)
        const cx=x+.137
        box(ink,cx,1.86,z+1.065,.253,.482,.174)
        panel.round(light,cx,1.866,z+1.218,.128,.317,.171,8)
        lights.push([cx,z+.903,1.6,3])
        panel.round(iron,cx,2.077,z+1.218,.208,.133,.076,8)
        panel.round(0xc48336,cx,1.669,z+1.218,.048,.094,.156,8)
        for(const dx of sides)panel.beam(iron,[cx+dx*.097,1.698,z+1.316],
          [cx+dx*.127,2.026,z+1.351],.028)
      }
      wallDecor(rear,x,z,w,home,gallery)
      panel.facade(0,0,0)
      world.drawWallFame?.(rear,x)
    }else if(desk){
      // Exposed sides face the visitor on the lower floor. Continue the
      // moulded cabinet around each return, leaving the drawers free.
      for(const [dx,dz] of [[0,-1],[-1,0],[1,0]]){
        if(tiles[z+dz]?.[x+dx]==='wall')continue
        facade(u+.5*dx,v+.5*dz,Math.atan2(dx,dz))
        box(ink,0,.424,.009,.817,.537,.019)
        box(oak,0,.424,.024,.778,.495,.028)
        box(0x984b2d,0,.421,.037,.688,.406,.017,undefined,3)
        box(wood,0,.427,.042,.631,.351,.021)
        box(honey,0,.134,.016,.964,.057,.037)
        box(honey,0,.727,.016,.964,.035,.039)
        facade(0,0,0)
      }
      if(tiles[z+1]?.[x]!=='wall'){
        box(ink,u,.414,z+.996,.824,.481,.051)
        box(oak,u,.414,z+1.024,.729,.382,.035)
        box(0xc48336,u,.494,z+1.052,.182,.052,.047)
        box(honey,u,.141,z+.996,.911,.069,.057)
      }
      box(x>=25?0xa56445:x>=20?0xc88c57:honey,u,.87,v,.994,.044,.978,undefined,3)
      if(x===20&&z===12||x===24&&z===16||x===29&&z===15)flowerpot(k,u,.89,v)
      else countertop(k,x,z)
    }else if(z===d-1||outer)box(oak,u,.137,v,z===d-1?.999:1.016,.225,z===d-1?1.016:.999)
  }))
  // Keep the original door gaps in the half-height glazed partitions.
  for(const edge of walls){
    const [x,z]=edge.slice(2).split(',').map(Number),vertical=edge[0]==='v'
    facade(vertical?x:x+.5,vertical?z+.5:z,vertical?tau/4:0)
    box(0x80b7b8,0,.321,0,1,.609,.052,undefined,1)
    box(wood,0,.126,0,1,.238,.096)
    box(honey,0,.666,0,1,.089,.113)
    for(const s of sides)box(ink,s*.478,.35,0,.042,.714,.102)
    box(0xc48336,0,.247,0,.937,.031,.075)
    if((x+z)%3===0)box(0xc48336,.478,.716,0,.092,.059,.12)
  }
  const mesh=k.finish(home?'집 내부':gallery?'전시관':'회관')
  mesh.position.y=level(home?'wood':'floor')
  mesh.material.defines.SHORE_VIEW=1
  // Keep the trim and lamps on their wall. Only the wall between the eye
  // and the floor lowers, pivoting at floor height with no change to paths.
  const panels=[rear.finish('북쪽 벽'),west.finish('서쪽 벽'),east.finish('동쪽 벽')]
  panels[0].userData.windows=rear.windows
  panels[0].userData.lights=lights
  for(const panel of panels){
    panel.material.defines.SHORE_VIEW=1
    mesh.add(panel)
  }
  let ceiling
  function orientRoom(yaw,pitch,firstPerson=false){
    if(firstPerson&&!ceiling){
      ceiling=enclosure(w,d,home,doors,bays,step)
      // Share the finished room paint and its lighting uniforms, even
      // when the ceiling is added long after the room was first drawn.
      ceiling.material.dispose()
      ceiling.material=mesh.material
      mesh.add(ceiling)
    }
    if(ceiling)ceiling.visible=firstPerson
    const lateral=Math.sin(yaw),facing=[-Math.cos(yaw),-lateral,lateral]
    const slope=Math.tan(pitch)
    let changed=false
    panels.forEach((panel,i)=>{
      // Projected floor covered by one unit of wall height.
      const cut=firstPerson?0:T.MathUtils.smoothstep(facing[i]/slope,.08,.56)
      const height=1-(i===0?.86:.77)*cut
      if(panel.scale.y!==height){panel.scale.y=height;changed=true}
    })
    return changed
  }
  return {mesh,orientRoom}
}
