import * as T from 'three'
import {joinery} from './architecture.mjs'
import {workshop} from './hall.mjs'
import {leaflet} from './flora-sculpt.mjs'
const {PI,sin,cos}=Math,turn=2*PI
const timber=0x96502b,dark=0x583527,edge=0xe0a354,brass=0xe9ae4e,iron=0x35435b,linen=0xf8e3ba
const spin=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),a)
const tilt=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),a)

// Two iron-bound felloes carry sixteen independent scoops. The back face
// of each blade overlaps both rings; one cross-dowel holds it in place.
export function millWheel(){
  const k=workshop(),{sweep,turned}=joinery(k)
  for(const side of [-1,1]){
    const z=side*.245
    const circle=(rad,v)=>Array.from({length:49},(_,i)=>[rad*cos(turn*i/48),rad*sin(turn*i/48),v])
    sweep(dark,circle(.921,z),.082,3,7)
    sweep(timber,circle(.951,z+side*.041),.053,3,7)
    sweep(iron,circle(.998,z),.022,7)
    for(let j=0;j<8;j++){
      const a=j*turn/8,c=cos(a),s=sin(a)
      k.beam(timber,[c*.138,s*.138,z],[c*.955,s*.955,z],.084,.104)
      k.beam(edge,[c*.195,s*.195,z+.049],[c*.889,s*.889,z+.049],.023,.021)
      k.round(brass,.928*c,.928*s,z+side*.095,.036,.046,.031,8,tilt(PI/2))
    }
  }
  for(let i=0;i<16;i++){
    const a=turn*i/16,c=cos(a),s=sin(a)
    k.box(i%3?0xb77840:0xd59b55,1.064*c,1.064*s,0,.21,.071,.751,spin(a+.28))
    k.box(0x80452e,1.145*c-.028*s,1.145*s+.028*c,0,.044,.097,.775,spin(a+.28))
    k.round(iron,1.036*c,1.036*s,0,.023,.807,.023,7,tilt(PI/2))
  }
  turned(timber,0,0,0,[[.015,-.42],[.184,-.4],[.192,-.29],[.144,-.19],[.138,.24],[.224,.27],[.212,.34],[.141,.382],[0,.382]],18,3,true)
  for(const [z,r,h,c] of [[.343,.185,.055,iron],[.385,.116,.057,brass],[.417,.069,.03,dark]])
    k.round(c,0,0,z,r,h,r,10,tilt(PI/2))
  return k.finish('물레방아 바퀴')
}
function vessel(k,x,y,z,s){
  const {turned,sweep}=joinery(k)
  turned(0xab6439,x,y,z,[[0,0],[.222,0],[.264,.398],[.245,.416],[.222,.408],[.207,.062],[0,.062]].map(p=>p.map(t=>t*s)),16,3)
  for(const h of [.043,.349])k.round(iron,x,y+s*h,z,(.232+.104*h)*s,.035*s,(.232+.104*h)*s,16)
  sweep(dark,Array.from({length:10},(_,i)=>[x+.267*s*cos(PI*i/9),y+s*(.35+.26*sin(PI*i/9)),z]),.019*s,7)
}
export function cabinCraft(k,type){
  const {box,beam,leaf,round}=k,{eased,sweep,turned,sash}=joinery(k)
  const snow=type==='lodge',x=snow?0:-.67,w=snow?4.44:3.27,h=snow?2.21:2.37
  // Return gable, back window and mortised corners face the reverse camera.
  for(const s of [-1,1]){
    const u=x+s*(w*.5-.053)
    box(dark,u,h*.5,-1.387,.169,h,.17)
    box(timber,u,h*.5,-1.47,.112,h,.063)
    beam(dark,[u,h-.59,-1.441],[u-.52*s,h-.145,-1.441],.088)
    k.facade(x+s*(w*.5+.028),-.19,s*PI/2)
    sash(0,1.28,0,.84,.78,2,2,snow?0xffdc70:0x427c8b)
    box(dark,0,.812,.086,1.18,.093,.288)
    for(let j=0;j<6;j++){
      if(snow)leaf(0xf1f8fc,j*.187-.47,.89,.134,.142,.063,.15)
      else leaflet(k,j%2?0x577634:0x839e47,j*.168-.417,.885,.173,j*.81,.72,.238,.109)
    }
    k.facade(0,0,0)
  }
  k.facade(x,-1.44,PI)
  for(let i=0;i<11;i++)box(i%2?timber:0xaa6436,0,h+.151*i,0,w*(1-i/11),.168,.14)
  sash(.14,1.31,.031,.96,.93,3,2,snow?0xffdc70:0x427c8b)
  k.facade(0,0,0)
  // Small relief hung below the ridge and a sprung metal bracket.
  const sign=snow?0x9e392b:0x387471
  eased(dark,x,h+.329,1.442,1.164,.447,.125,.063,3)
  eased(sign,x,h+.333,1.514,1.078,.349,.043,.035,3)
  for(const s of [-1,1])round(brass,x+s*.431,h+.336,1.552,.027,.04,.027,8,tilt(PI/2))
  if(snow){
    for(const a of [0,PI/3,-PI/3])box(linen,x,h+.329,1.557,.032,.299,.028,spin(a))
    for(const s of [-1,1]){
      const u=1.918+s*.139
      const p=[[u-.079,.013,1.94],[u,.262,1.798],[u-.147,1.445,1.412],[u-.16,1.669,1.53]]
      sweep(s===1?0xb53829:0xe7b152,p,.061,3,8)
      box(iron,u-.053,.695,1.697,.167,.226,.095,tilt(-.25))
    }
    for(let j=0;j<6;j++)leaf(0xe2edfd,-2.18+j*.199,.218,1.475,.34,.235+.092*sin(j),.23)
    for(const s of [-1,1])for(let j=0;j<9;j++){
      const t=j/8
      round(0xcde4ed,s*2.611,2.045-.134*cos(j*4),-1.51+t*2.82,.013,.19+.263*(1+cos(j*4))*.5,.057,6)
    }
  }else{
    for(const s of [-1,1])for(let j=0;j<5;j++)leaflet(k,0xffc657,x+s*(.037+j*.039),h+.241+j*.035,1.568,s*1.2,.59,.105,.036)
    for(const s of [-1,1])beam(dark,[1.69+.72*s,.073,1.292],[1.69+.42*s,.412,1.417],.125)
    vessel(k,-2.151,.015,1.439,.81)
    for(let i=0;i<3;i++){
      const a=-1.42+i*.354,b=.17+i*.035
      turned(i%2?linen:0xd6af76,a,0,-1.592,[[0,0],[.18,0],[.243,b],[.207,b+.123],[.064,b+.25],[.128,b+.31],[0,b+.31]],10)
      round(timber,a,b+.239,-1.592,.089,.042,.076,8)
    }
  }
}

export function watchKit(k){
  const {eased,turned,sweep}=joinery(k)
  // Field desk, open notebook, countersunk map and a brass spotting scope.
  const u=.326
  for(const x of [-.18,.93])for(const z of [-.735,-.246])k.box(dark,x,.582,z,.091,.795,.094)
  eased(0xc48846,u,1,-.476,1.41,.119,.718,.036,3)
  eased(0x406563,.343,1.076,-.437,.637,.047,.436,.027,3)
  for(const s of [-1,1])k.box(linen,.343+.139*s,1.106,-.437,.259,.016,.388)
  for(let j=0;j<3;j++)k.box(0x77522c,.439,1.119,-.563+.062*j,.134,.008,.011)
  k.box(iron,-.598,1.32,-.895,1.018,.72,.062)
  k.box(0xe5c78a,-.598,1.32,-.85,.918,.617,.036)
  sweep(0x4a8984,[[-.916,1.196,-.826],[-.651,1.239,-.826],[-.681,1.435,-.826],[-.341,1.482,-.826]],.037)
  const x=.584,z=.712
  for(let j=0;j<3;j++)k.beam(dark,[x+.329*sin(2.094*j),.214,z+.302*cos(2.094*j)],[x,1.216,z],.055)
  k.round(iron,x,1.278,z,.078,.217,.078,10)
  turned(brass,x,1.39,z,[[0,-.291],[.067,-.291],[.067,-.137],[.11,-.113],[.128,.179],[.156,.189],[.159,.264],[0,.264]],18,7,true)
  k.round(0x225261,x,1.39,z+.274,.134,.034,.133,16,tilt(PI/2))
  vessel(k,-.937,.228,.646,.884)
  for(const s of [-1,1])for(let j=0;j<4;j++)k.round(0xca9957,1.19*s,1.513+j*.054,.97,.122,.045,.122,9)
}
export function campGear(k){
  const {sweep,eased}=joinery(k)
  for(const side of [-1,1]){
    const p=[side*1.61,.03,1.234]
    sweep(linen,[[0,2.1,1.324],[side*.53,1.536,1.38],[side*.87,.816,1.39],p],.033,3)
    for(let j=0;j<5;j++){
      const h=.427+.317*j
      k.beam(0x884a30,[side*(1.68-h*.747),h,1.282],[side*(1.581-h*.74),h-.12,1.303],.041)
    }
  }
  eased(0x396561,-.427,.323,1.287,.583,.619,.466,.122,3)
  eased(0xa45b36,-.427,.214,1.528,.473,.264,.081,.074,3)
  for(const s of [-1,1])eased(dark,-.427+.17*s,.367,1.576,.047,.384,.05,.015)
  k.round(0xbb8b56,-.42,.662,1.306,.144,.81,.144,10,spin(PI/2))
  vessel(k,.145,.01,1.142,.73)
  // Suspend all five bulbs from a single tied line between two tent poles.
  for(const side of [-1,1])k.beam(dark,[side*.912,.01,1.349],[side*.911,2.164,1.345],.048)
  sweep(dark,Array.from({length:15},(_,j)=>{
    const t=(j-7)*.13
    return [t,1.984+.193*t*t,1.345]
  }),.021)
  for(let i=-2;i<=2;i++){
    const s=i*.39
    sweep(dark,[[s,1.984+.193*s*s,1.345],[s+.068,1.912-.12*s*s,1.36]],.012)
    k.leaf(i%2?0xe1ae38:0xbcd4b8,s+.068,1.854-.12*s*s,1.36,.058,.071,.059)
  }
}
export function springCraft(k){
  const {sweep}=joinery(k)
  for(const s of [-1,1])for(let j=0;j<3;j++)
    k.round(0x794c2f,s*1.295,.785+j*.051,-.533,.128,.048,.126,12)
  for(let j=0;j<4;j++)k.round(0x8f7636,0,1.088-.047*j,-.218+.354*j,.151,.043,.151,12,tilt(1.71))
  for(const s of [-1,1]){
    const points=Array.from({length:12},(_,j)=>{
      const t=j/11
      return [s*.027*sin(t*2),.937-1.775*t*t,1.17+.237*t]
    })
    sweep(s===1?0x68c4d4:0x9adbe5,points,.057,0)
  }
  vessel(k,-.884,.018,.163,1.12)
  for(let j=0;j<4;j++){
    const a=j*1.56
    k.leaf(0xe0f4f5,.156*sin(a),-.699,1.419+.143*cos(a),.112,.089,.126)
  }
}
