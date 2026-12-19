// The king follows a coiled spine. The drawing plane uses X right, Y down,
// and positive depth towards the observer. Work in that frame for both LODs.
// All parts finish in a single indexed mesh through the same carving tools
// as the rest of the mythic collection.
import * as T from 'three'
const {sin,cos,PI,pow,sqrt,abs,min,max}=Math
const ivory='#fff4cf',cream='#ffe0a0',pale='#fff9eb',brass='#ffbf45'
const orange='#df5310',fire='#fd8019',amber='#ffa12b',russet='#973419'
const ochre='#b04415',wine='#631d20',ink='#271528',aqua='#24c7be'
const color=c=>new T.Color(c)
const mix=(a,b,t)=>color(a).lerp(color(b),T.MathUtils.clamp(t,0,1))
const point=([x,y,z])=>[x,-y,z]
const V=a=>new T.Vector3(...point(a))
const near=(a,b,t)=>a.map((x,j)=>x+(b[j]-x)*t)
function sample(row,t){
  const u=t*(row.length-1),i=min(Math.floor(u),row.length-2)
  return row[i]+(row[i+1]-row[i])*(u-i)
}
export const kingGirdles=Object.freeze({shoulder:.366,hip:.687})
export function dragonKing(k,pose='coiled'){
  const straight=pose==='straight'
  const high=k.detail
  const res=(a,b)=>high?a:b
  // Radius pairs describe the depth of muscle independently from its
  // lateral contour, especially at the elbow, ankle and nasal bridge.
  function form(surface,tone,path,radii,depth=radii,n=10,steps,axis=[0,1,0]){
    const len=steps??(path.length-1)*res(4,2)
    k.as(surface,()=>k.tube(path.map(point),t=>[sample(radii,t),sample(depth,t)],
      tone,len,res(n,max(5,Math.round(n*.65))),axis))
  }
  function drop(surface,tone,at,r,h=r,w=r,n=12){
    k.as(surface,()=>k.bead(tone,point(at),r,h,w,res(n,8)))
  }
  function taper(surface,c,path,r,end=.32,n=7,steps){
    form(surface,c,path,[r,end],undefined,n,steps)
  }
  function tuft(p,w,c=ivory,tip=pale,axis=[0,1,0]){
    const tone=(t,h,z)=>mix(c,tip,.18+.67*t+.18*h-.13*abs(z))
    form(3,tone,p,[.35*w,w,.76*w,.48*w,.05],[.28*w,.55*w,.46*w,.25*w,.12],9,res(11,6),axis)
  }
  // A shallow helix in depth leaves clear windows between the turns.
  const spine=[
    [432,172,76],[514,181,26],[589,206,-58],[615,246,-82],
    [589,283,-73],[522,283,-33],[448,276,33],[401,311,96],
    [421,370,136],[486,393,142],[567,379,100],[631,411,28],
    [656,466,-52],[616,515,-112],[515,548,-132],[451,615,-88],
    [401,656,-15],[347,636,60],[336,561,108],[342,485,89],
    [306,449,28],[256,456,-23],[205,493,-51],[164,486,-38],
    [107,430,25],[70,412,62],
  ]
  const curve=new T.CatmullRomCurve3(spine.map(V))
  curve.arcLengthDivisions=480
  const length=curve.getLength()
  const widths=[35,30,30,32,35,39,40,40,38,37,36,35,37,38,37,34,30,26,20,16,7]
  const start=curve.getPointAt(0)
  function section(t,extended=straight){
    const radius=sample(widths,t)
    if(extended)return {center:start.clone().add(new T.Vector3(t*length,0,0)),radius,
      d:new T.Vector3(1,0,0),up:new T.Vector3(0,1,0),side:new T.Vector3(0,0,1)}
    const center=curve.getPointAt(t),d=curve.getTangentAt(t)
    const up=new T.Vector3(0,0,1).cross(d).normalize()
    up.applyAxisAngle(d,.21*sin(t*12-.4)+.1*sin(t*23))
    return {center,d,up,side:d.clone().cross(up),radius}
  }
  // Keep the head at the origin of the neck in either pose. The existing
  // tail tuft and wisps were sculpted in the coiled frame.
  function remap(t){
    const matrix=({center,d,up,side})=>new T.Matrix4().makeBasis(d,up,side).setPosition(center)
    return matrix(section(t,true)).multiply(matrix(section(t,false)).invert())
  }
  const count=res(208,132),ringCount=res(24,16)
  const frames=Array.from({length:count+1},(_,i)=>section(i/count))
  // The same moving section is used by hide, belly, scutes and crest.
  // Interpolating the two nearest sections keeps scales embedded in bends.
  function surface(t,a,r=1){
    k.bind(t)
    const i=Math.min(count-1,Math.floor(t*count)),f=t*count-i
    const b=frames[i],e=frames[i+1],v=cos(a)*r,z=sin(a)*r
    const p=b.center.clone().addScaledVector(b.up,b.radius*v).addScaledVector(b.side,b.radius*z)
    const q=e.center.clone().addScaledVector(e.up,e.radius*v).addScaledVector(e.side,e.radius*z)
    return p.lerp(q,f).toArray()
  }
  k.patch(count,ringCount,(u,v)=>{
    const a=v*2*PI
    const shade=mix(ochre,fire,.34+.29*cos(a))
    return [surface(u,a),cos(a)<-.62?cream:shade]
  },true)
  // Staggered, domed armour. The raised gold rim turns down into a
  // warm shadow between scales. The last courses narrow with the tail.
  const courses=res(74,45),rows=res(5,4)
  const place=t=>.012+.976*(1.23*t-.23*t*t)
  for(const sign of [-1,1])for(let j=0;j<rows;j++)for(let i=0;i<courses;i++){
    const width=2.39/rows
    const glint=.5+.5*sin(2.7*i+4.11*j)
    const dye=mix(orange,amber,.13+.49*glint+.08*j)
    const tone=mix(dye,russet,.33)
    k.as((j+i)%7===0?1:0,()=>k.patch(res(4,3),res(4,3),(u,v)=>{
      const b=2*v-1
      const t=place((i+.5*(j%2)+u*(1.45-.56*b*b))/(courses+1))
      const a=width*(j+.5+b*(.54+.091*sin(PI*u)))*sign
      const h=.979+.103*(1-b*b)*pow(u,.51)+.03*sin(PI*u)-(u===1?.08:0)
      const c=u===1?ochre:u>.72?mix(dye,cream,.26):mix(tone,dye,.33+.67*u)
      return [surface(t,a,h),c]
    },sign>0))
  }
  // Segmented throat and abdominal shields.
  const belly=res(62,43)
  for(let i=0;i<belly;i++)k.as(2,()=>k.patch(3,res(7,5),(u,v)=>{
    const t=(i+.948*u+.38*sin(PI*v))/(belly+.4)
    return [surface(t,PI+(v-.5)*1.584,.976+.087*sin(PI*u)),u===0?'#ad6023':mix(cream,ivory,.82*sin(PI*v))]
  },true))
  // Swept ivory dorsal crest. Taper each blade according to local girth.
  const blades=res(48,39)
  for(let i=0;i<blades;i++){
    const t=.026+.95*i/blades
    k.bind(t)
    const {center,d,up,radius:r}=frames[Math.round(count*t)]
    const at=(x,y)=>point(center.clone().addScaledVector(d,x).addScaledVector(up,y*r).toArray())
    const length=(.75+.16*sin(i*1.74))*(1-.44*t)
    const reach=1+length
    tuft([at(-10,.79),at(3,1.05),at(14,reach-.11),at(22,reach)],min(12,r*.41),cream,pale,d.toArray())
  }
  k.bind(1)
  const tail=straight?remap(1):new T.Matrix4()
  for(let j=-3;j<=3;j++){
    const f=j/3,z=62+14*sin(2*j)
    tuft([[97,426,33],[68,409+15*f,z],[36,388+33*f,z+8],[13+21*abs(f),350+63*f+9*cos(4*j),z+17]].map(p=>point(V(p).applyMatrix4(tail).toArray())),
      14-5*abs(f),j%2?cream:'#f8eccf',pale)
  }
  // Rest coordinates about a straight spine: out from the midline,
  // down towards the belly, forwards towards the head. Both limbs of a
  // pair are instances of the same articulated chain, reflected in depth.
  const flesh=(t,y)=>mix(russet,fire,.61+.36*y+.06*cos(21*t))
  const fingers=[
    [5,-16,1,-31,4,-39,12,-43,20,-42],
    [21,-18,30,-42,38,-49,47,-48,51,-42],
    [37,-10,56,-18,66,-20,73,-15,74,-8],
    [38,8,56,18,64,25,65,34,59,43],
    [16,18,21,37,21,46,15,53,6,55],
  ]
  function limb(front,root){
    const arm=front
      ?[root,[65,13,-26],[112,12,-65],[171,55,-34],[237,77,20]]
      :[root,[64,10,33],[115,24,66],[175,78,19],[238,75,-19]]
    const turn=front?.24:-.32
    // Trace the actual swept rings so the inlay and spurs hug the skin
    // through each bend, including on the lower-resolution mesh.
    const widths=[17,29,26,18,16,19,13,10],depths=[20,28,24,17,16,16,12,10]
    const skin=k.tube(arm.map(point),t=>[sample(widths,t),sample(depths,t)],
      flesh,res(28,17),res(12,8),[0,1,0],true)
    const onArm=(t,a,r=1)=>point(skin(t,a,r))
    const wrist=arm[4]
    for(let j=-1;j<=1;j++){
      const a=(front?-1:1)*(1.6+j*.41)
      tuft([onArm(.42,a,.6),onArm(.46,a,1.09),onArm(.5,a,1.45),
        onArm(.5,a,2.14-.27*abs(j))],7,cream,pale)
    }
    if(high){
      // Gold bracers run around the wrist, aligned to the last segment.
      const v=V(arm[4]).sub(V(arm[3])).normalize(),q=V(arm[4])
      for(let j=0;j<2;j++){
        const p=(d)=>point(q.clone().addScaledVector(v,d-4-5*j).toArray())
        form(1,brass,[p(-1.6),p(0),p(1.6)],[12+j,13+j,12+j],undefined,12,3)
      }
    }
    const local=(a,b,c)=>[wrist[0]+a*cos(turn)-b*sin(turn),wrist[1]+a*sin(turn)+b*cos(turn),wrist[2]+c]
    form(0,flesh,[local(-7,0,-1),local(8,0,1),local(22,0,4),local(34,0,5)],[8,16,19,8],[8,14,12,6],12,res(12,7))
    // Five splayed digits: the thumb grips back, two reach, the last
    // pair curl in. Each nail hooks in the plane as well as in depth.
    for(const [i,[a,b,c,d,e,f,g,h,j,l]] of fingers.entries()){
      const outer=i===0||i===4,highKnuckle=outer?8:14
      const exit=local(c,d,highKnuckle)
      const first=local(a,b,6)
      const toe=[local(12+(outer?0:7),b*.36,3),first,local((a+c)*.5,(b+d)*.5-4,highKnuckle+5),
        exit,local(c+(e-c)*.42,d+(f-d)*.42,highKnuckle-3)]
      form(0,flesh,toe,[10,9,6.5,9.4,6.8],undefined,8,res(10,7))
      form(2,t=>mix(cream,pale,t),[exit,local(e,f,highKnuckle-4),local(g,h,highKnuckle-10),local(j,l,highKnuckle-17)],
        [6.6,7.1,4.5,.18],undefined,8,res(9,5))
    }
    // Tapered cloud marks follow the upper arm, tucked under the spur.
    const angle=front?1.38:-1.64
    form(3,'#9d6cbd',[onArm(.10,angle,.84),onArm(.20,angle+.34),onArm(.24,angle),
      onArm(.29,angle-.32),onArm(.34,angle+.05),onArm(.45,angle,.86)],
      [2,4.4,4,3,1],undefined,6,res(16,10))
    if(high)for(let i=0;i<4;i++){
      drop(1,brass,onArm(.2+.06*i,angle-.75,.98),4,4,4,7)
    }
  }
  for(const [name,t] of Object.entries(kingGirdles)){
    const {center,d,up,side,radius}=section(t)
    const front=name==='shoulder',socket=[radius*.52,radius*.26,0]
    for(const sign of [-1,1]){
      const joint=new T.Matrix4().makeBasis(side.clone().multiplyScalar(sign),up,d.clone().negate()).setPosition(center)
      if(!straight){
        // Articulate around the buried socket. Neither sweep nor lift can
        // move it, or change the length of a bone as the spine curls up.
        const sweep=front?(sign>0?-.50:.63):(sign>0?.17:-.52)
        const lift=front?(sign>0?.28:.90):(sign>0?.37:.25)
        const pivot=V(socket)
        joint.multiply(new T.Matrix4().makeTranslation(pivot))
          .multiply(new T.Matrix4().makeRotationY(-sweep))
          .multiply(new T.Matrix4().makeRotationZ(lift))
          .multiply(new T.Matrix4().makeTranslation(pivot.negate()))
      }
      k.bind(t)
      k.place(joint,()=>limb(front,socket))
    }
  }
  // Split the jaws at the hinge. The palate recedes into a dark throat,
  // keeping the two rows of teeth readable from the front and the sides.
  k.bind(0)
  const head=(x,y,z=0)=>[x,y,91+z]
  const blaze=(t,y)=>mix(ochre,amber,.49+.34*y+.1*sin(9*t))
  form(0,blaze,[head(364,145),head(401,149),head(431,147),head(474,159),head(505,181,-24)],
    [10,29,47,46,24],[14,40,54,51,27],22,res(26,16))
  form(6,wine,[head(365,169),head(405,178),head(437,189),head(466,190)],
    [4,7,23,12],[25,31,36,20],14,res(17,9))
  form(0,blaze,[head(332,139),head(347,142),head(377,155),head(413,153),head(442,163)],
    [4,21,17,15,22],[8,34,33,39,45],20,res(23,14))
  form(0,blaze,[head(343,226),head(362,220),head(406,215),head(445,211),head(461,180)],
    [2,13,12,16,13],[8,28,33,39,30],16,res(21,13))
  form(0,'#dc4750',[head(361,212),head(382,205),head(417,208),head(444,194)],
    [1,7,9,3],[9,17,26,13],12,res(12,7))
  tuft([head(413,219),head(376,233),head(351,248),head(320,239)],14,cream,ivory)
  for(const s of [-1,1]){
    const q=(x,y,z)=>head(x,y,z*s)
    // Elk-like antlers, darker where they branch, then ivory tips.
    const horn=(t,y)=>mix('#b2501b',t>.67?ivory:brass,.49+.29*y+.19*t)
    const lead=s>0?1:-1
    const root=q(444+lead*15,123,29)
    const stem=[root,q(447+lead*15,95,36),q(452+lead*23,65,48),q(451+lead*21,43,55),q(439+lead*22,30,60)]
    form(1,horn,stem,[15,14,11,7,.3],undefined,12,res(21,13))
    const br=q(484+lead*25,72,56)
    form(1,horn,[stem[1],br,q(497+lead*25,58,66),q(494+lead*25,42,73)],[10,10,6,.18],undefined,10,res(16,10))
    form(1,horn,[stem[2],q(429+lead*20,61,59),q(418+lead*21,49,68)],[8,6,.22],undefined,9,res(11,6))
    form(1,horn,[stem[1],q(481+lead*17,100,56),q(491+lead*22,97,55),q(501+lead*21,82,54)],[8,8,5,.14],undefined,9,res(14,8))
    for(let j=0;j<3;j++)form(1,j===1?cream:brass,[near(stem[0],stem[1],.28+j*.15),near(stem[0],stem[1],.36+j*.15)],[16-j,15.7-j],undefined,10,2)
    for(let j=0;j<6;j++){
      const base=q(442,114+j*14,30)
      const mid=q(489,119+17*j,53+j*2)
      const bent=q(549-3*j,123+21*j,67)
      const tip=q(590+18*sin(j*2.5)-j*6,99+31*j,84+j*2)
      tuft([base,mid,bent,tip],16-j*.9,j%2?cream:'#f4cd8b',pale)
    }
    tuft([q(438,171,41),q(472,200,63),q(492,228,71),q(523,237,75)],15,cream,pale)
    // The teeth sit inside the lips. The large pair curves rearwards.
    for(let i=0;i<res(4,3);i++){
      const x=363+18*i,h=168+3*sin(i)
      form(2,ivory,[q(x,h-7,23),q(x-1,h+6,24),q(x+2,h+(i===0?19:10),24),q(x+9,h+(i===0?25:12),22)],[7,5.8,3.6,.1],undefined,9,res(9,6))
      if(i<3){
        const u=x-7
        form(2,ivory,[q(u,218-i*2,23),q(u-3,206-i,25),q(u+3,199-(i===0?9:4),24)],[6,4,.15],undefined,8,res(8,5))
      }
    }
    form(0,fire,[q(345,151,24),q(384,168,31),q(422,164,39),q(449,180,42),q(444,204,38),q(406,215,32),q(362,220,22)],
      [5,8,9,14,12,8,5],undefined,10,res(31,18))
    // Recessed jade eye with a dark canthus, ivory orbital arch and
    // a split brow, swept into the mane rather than stuck on the nose.
    drop(6,ink,q(408,142,44),22,15,8,16)
    drop(1,brass,q(405,143,48),16,13,7,14)
    drop(4,aqua,q(403,143,52),13,11,6,16)
    drop(4,ink,q(401,143,56),4.2,10,3.1,14)
    drop(5,pale,q(397,139,58),3.1,3,1.8,9)
    taper(6,wine,[q(383,145,35),q(401,131,56),q(421,130,59),q(442,114,58)],5,.5)
    tuft([q(377,139,29),q(402,126,56),q(435,113,60),q(469,95,59)],12,ivory,pale)
    tuft([q(389,136,42),q(414,124,60),q(447,111,69),q(472,76,75)],8,cream,pale)
    tuft([q(414,155,43),q(448,147,61),q(472,139,71),q(494,120,76)],10)
    drop(6,wine,q(350,132,24),8,6,6,11)
    taper(1,brass,[q(341,135,23),q(348,124,27),q(359,127,28),q(363,136,30)],3,1)
    taper(1,brass,[q(347,154,29),q(371,162,35),q(401,161,40),q(428,158,41)],2.2,.3)
    taper(6,wine,[q(387,142,47),q(399,136,56),q(414,131,58),q(443,118,58)],3.3,.54)
    tuft([q(366,147,27),q(354,159,36),q(333,171,49)],5)
    tuft([q(380,220,30),q(393,230,35),q(406,229,48),q(416,234,47)],6)
    for(let j=0;j<3;j++)tuft([q(367,218,18),q(348,228+j*5,25),q(327+9*j,221+j*17,36)],6)
  }
  // A luminous tide pearl, chased in gold on both sides. Its streamers
  // curl away from the whiskers to leave a readable gap at the muzzle.
  k.bind(-1)
  const stone=[170,157,232]
  const pearlPath=Array.from({length:25},(_,i)=>[170-41*cos(i*PI/24),-157,stone[2]])
  k.as(4,()=>k.tube(pearlPath,t=>[41*sin(t*PI)],(t,y)=>mix('#f4b658',pale,.65+.36*y),res(24,12),res(28,16)))
  for(const s of [-1,1]){
    const curl=[]
    for(let j=0;j<=18;j++){
      const r=3+37*pow(j/18,2)
      const a=.65+j*.373
      curl.push([170+r*cos(a),157+r*sin(a),stone[2]+s*sqrt(41*41-r*r)])
    }
    taper(1,brass,curl,1.5,3,6,res(36,19))
  }
  drop(5,pale,[155,139,265],9,8,6)
  const trails=[
    [[178,130,76],[190,108,70],[168,72,68],[185,48,63],[221,53,69],[247,42,65],[268,21,57],[297,23,49],[317,9,39]],
    [[145,179,91],[114,202,95],[93,189,111],[81,164,123],[66,155,130],[81,130,122],[77,117,111]],
    [[195,182,92],[213,205,92],[205,228,98],[218,245,114],[244,241,128],[264,259,130],[280,251,133]],
  ]
  for(const path of trails)form(1,(t)=>mix(brass,pale,t),path.map(([x,y,z])=>[x,y,z+141]),[5,4,3,5,4,2,.28],undefined,8,res(36,21))
  taper(1,brass,[[224,51,208],[238,65,220],[264,64,235],[281,52,239],[294,54,238]],3.9,.19)
  k.bind(t=>-t)
  taper(2,ivory,[[348,145,117],[318,154,153],[287,182,173],[263,173,191],[236,185,211],[207,169,221],[183,169,222]],5.5,.45,8,res(35,20))
  k.bind(0)
  taper(2,ivory,[[345,148,69],[363,108,35],[340,94,8],[313,98,-12],[284,85,-18],[247,94,-15],[223,85,12]],5,.4,8,res(33,19))
  // Paired cloud ribbons stream away from the upper coil.
  k.bind(.097)
  const cloud=straight?remap(.097):new T.Matrix4()
  const lilac='#ae96f9'
  k.place(cloud,()=>{
    form(3,lilac,[[580,209,-47],[642,203,-32],[687,226,-43],[712,215,-51],[697,187,-59],[673,151,-60],[689,122,-71],[721,131,-62],[736,122,-51]],
      [1,5,6,5,3,.2],undefined,8,res(35,22))
    taper(3,lilac,[[681,173,-57],[722,165,-58],[751,182,-51],[784,168,-40],[803,180,-24]],4,.2,7,res(24,15))
    taper(3,lilac,[[645,204,-34],[664,252,-18],[694,256,-34],[729,238,-42],[757,243,-46]],5,.28,8,res(22,12))
  })
  const group=k.finish('dragon-king')
  const geometry=group.children[0].geometry
  if(!straight)geometry.rotateX(-.12).rotateY(.22).center()
  return group
}
