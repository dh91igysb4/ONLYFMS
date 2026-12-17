import * as T from 'three'
import type {keeperGear} from './gear.ts'
import type {Body} from './anatomy.ts'
import {type Vec, sides} from './constants.ts'

const navy=0x101933, ink=0x081226, white=0xf8faf7, mint=0x64ffcf
const axis=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const xyz=(p:Vec)=>axis(p.x,p.y,p.z)
type Ring=[y:number,halfWidth:number,depth:number,forward?:number,side?:number]

// Profiles are in metres, in the local frame of each joint. Build them once,
// then move only the joint transforms and the two glove centres per frame.
function tailor(keeper:boolean,gear?:ReturnType<typeof keeperGear>){
  const shirt=keeper?0x5736d9:0xdc182c, inset=keeper?0x37218f:0x951026
  const trim=keeper?mint:0xffd68c, shorts=keeper?navy:0xf4f6ef
  const skin=keeper?0xc98768:0xe6aa85, shade=keeper?0x925039:0xb97554, hair=0x19151a
  const positions:number[]=[],colors:number[]=[],faces:number[]=[],bones:number[]=[],weights:number[]=[]
  const joints:T.Bone[]=[]
  const joint=()=>{const b=new T.Bone();joints.push(b);return b}
  const color=new T.Color()
  function vertex(x:number,y:number,z:number,c:number,light=1){
    positions.push(x,y,z)
    color.setHex(c).multiplyScalar(light)
    colors.push(color.r,color.g,color.b)
    bones.push(joints.length-1,0,0,0);weights.push(1,0,0,0)
  }
  // Stitch consecutive elliptical sections with smoothly varying radii.
  function shell(c:number,rings:Ring[],n=16,cloth=false){
    const start=positions.length/3
    for(let r=0;r<rings.length;r++){
      const [y,w,d,z=0,x=0]=rings[r]
      for(let i=0;i<n;i++){
        const t=i*2*Math.PI/n
        const fold=cloth?1+.019*Math.sin(t*9+y*41)+.012*Math.sin(t*6+y*67):1
        vertex(x+Math.sin(t)*w*fold,y,z+Math.cos(t)*d*fold,c,
          (r===0||r===rings.length-1?.79:1)*(cloth?1+(fold-1)*3:1))
        if(r){
          const a=start+(r-1)*n+i,b=start+(r-1)*n+(i+1)%n
          faces.push(a,b,a+n,b,b+n,a+n)
        }
      }
    }
    for(let i=1;i<n-1;i++){
      const end=start+(rings.length-1)*n
      faces.push(start,start+i+1,start+i,end,end+i,end+i+1)
    }
  }
  function oval(c:number,x:number,y:number,z:number,w:number,h:number,d:number,n=10){
    shell(c,[-1,-.76,-.39,0,.39,.76,1].map(t=>{
      const k=Math.sqrt(Math.max(.001,1-t*t))
      return [y+t*h,w*k,d*k,z,x]
    }),n)
  }
  function band(c:number,y:number,h:number,w:number,d=w,z=0){
    shell(c,[[y,w,d,z],[y+h,w,d,z]])
  }
  // Thin printed and stitched strips on the fabric, outside its surface.
  function strip(c:number,x:number,y:number,z:number,w:number,h:number,shift=0){
    shell(c,[[y,w,.0015,z,x],[y+h,w,.0015,z,x+shift]],8)
  }

  // Joined sections for garments and facial relief. Keep a single draw call.
  function surface(rows:number,n:number,point:(r:number,t:number)=>void){
    const start=positions.length/3
    for(let r=0;r<=rows;r++)for(let j=0;j<n;j++){
      point(r/rows,j*2*Math.PI/n)
      if(r){
        const a=start+(r-1)*n+j,b=start+(r-1)*n+(j+1)%n
        faces.push(a,b,a+n,b,b+n,a+n)
      }
    }
  }
  function profile(rings:Ring[],y:number){
    let i=1
    while(i<rings.length-1&&rings[i][0]<y)i++
    const a=rings[i-1],b=rings[i],f=(y-a[0])/(b[0]-a[0])
    return [1,2,3,4].map(k=>(a[k]??0)*(1-f)+(b[k]??0)*f)
  }
  // A tapered strand or stitch following a curved seam.
  function cord(c:number,w:number,points:number[][],taper=false){
    const start=positions.length/3
    const path=points.map(p=>axis(...p))
    let u=axis(0,0,1)
    for(let i=0;i<path.length;i++){
      const tangent=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(0,i-1)]).normalize()
      if(Math.abs(u.dot(tangent))>.98)u=axis(1)
      const v=axis().crossVectors(tangent,u).normalize()
      u.crossVectors(v,tangent)
      const radius=w*(taper?.12+.88*Math.sin(Math.PI*i/(path.length-1)):1)
      for(let j=0;j<6;j++){
        const t=Math.PI*j/3
        const p=path[i].clone().addScaledVector(u,radius*Math.cos(t)).addScaledVector(v,radius*Math.sin(t))
        vertex(p.x,p.y,p.z,c)
        if(i){
          const a=start+6*(i-1)+j,b=start+6*(i-1)+(j+1)%6
          faces.push(a,b,a+6,b,b+6,a+6)
        }
      }
    }
  }
  const bell=(v:number)=>Math.exp(-v*v)
  const line=(steps:number,f:(t:number)=>number[])=>Array.from({length:steps+1},(_,i)=>f(i/steps))

  // Only the inside of the compression sleeve is visible past the elbow
  // from the keeper's eyes. Continue it behind the near plane during dives.
  const sleeves=keeper?sides.map(()=>{
    const b=joint()
    shell(navy,[[0,.086,.083],[.12,.083,.081],[.215,.073,.074],
      [.276,.062,.064],[.333,.053,.055],[.363,.052,.052],[.377,.043,.044]],20,true)
    band(inset,.19,.021,.079,.08)
    band(trim,.206,.006,.080,.081)
    return b
  }):[]
  const sleeveCount=faces.length
  // Fallback fingers are articulated in shape,
  // with separate padded phalanges and a curved, opposing thumb.
  const wrists=sides.map(side=>{
    const forearm=joint()
    if(gear){
      const hand=joint()
      return {forearm,hand,grip:gear.fit(side,forearm,hand)}
    }
    const fabric=keeper?navy:skin
    shell(fabric,[[-.037,.032,.034],[.006,.054,.052],[.058,.061,.058],
      [.118,.052,.05],[.20,.041,.04],[.263,.034,.036],[.33,.033,.033]])
    if(keeper){
      band(inset,.12,.096,.052,.052)
      band(trim,.212,.009,.048)
      // The closure wraps the forearm so it stays attached as the wrist flexes.
      shell(white,[[.246,.041,.042],[.257,.048,.046],[.308,.051,.044],[.348,.041,.036]])
      band(inset,.26,.041,.052,.047)
      band(trim,.269,.016,.053,.048)
      strip(navy,0,.269,-.049,.012,.016,.007)
    }
    const hand=joint()
    const palm=keeper?white:skin
    if(keeper){
      oval(inset,0,.002,-.028,.057,.06,.013)
      for(const s of sides)strip(trim,s*.014,-.026,-.039,.005,.05,-s*.012)
    }
    for(let j=0;j<4;j++){
      const x=(j-1.5)*(keeper?.033:.022)*side
      const radius=keeper?.017:.011,tip=[.135,.145,.136,.115][j]*(keeper?1:.82)
      shell(palm,[[.03,radius,radius*1.1,0,x*.78],[.061,radius,radius*1.16,.004,x],
        [tip-.032,radius*.96,radius,.012,x*1.17],[tip-.012,radius*.93,radius,.021,x*1.21],
        [tip,radius*.58,radius*.62,.027,x*1.22]],10)
      if(keeper){
        oval(navy,x,.061,-.012,.013,.029,.007)
        oval(trim,x*1.16,tip-.034,-.004,.012,.014,.005)
      }
    }
    const k=-side
    if(keeper)shell(palm,[[-.048,.018,.02,.008,.039*k],[-.017,.024,.025,.018,.068*k],
      [.018,.021,.022,.03,.084*k],[.041,.018,.018,.045,.088*k],[.052,.01,.01,.05,.087*k]],10)
    else shell(skin,[[-.036,.012,.014,.006,.023*k],[-.019,.018,.019,.012,.041*k],
      [.014,.016,.017,.019,.056*k],[.034,.012,.012,.028,.056*k]],10)
    return {forearm,hand}
  })
  const eyeCount=faces.length
  const spine=joint()
  shell(shorts,[[-.094,.119,.098],[-.039,.188,.135],[.05,.174,.123],[.122,.168,.109]],20,true)
  const torso:Ring[]=[[.075,.175,.116],[.10,.19,.125],[.14,.179,.119],[.20,.17,.114],
    [.26,.175,.117],[.32,.189,.123],[.39,.215,.132,.005],[.436,.221,.13,.005],
    [.485,.218,.111],[.509,.205,.098],[.546,.13,.082],[.561,.086,.078]]
  // Position the lettering and the seams on the same wrinkled surface.
  function jersey(y:number,t:number,offset=0){
    const [w,d,z]=profile(torso,y)
    const x=Math.sin(t),f=Math.cos(t)
    const seam=bell((y-.17)/.09)
    const crease=.003*Math.sin(11*t+17*y)+seam*(.0036*Math.sin(y*120+4*x)+.0017*Math.sin(y*185-6*x))
      +.003*bell((y-.337+.16*Math.abs(x))/.021)*x*x
    const pec=.011*bell((Math.abs(x)-.44)/.35)*bell((y-.403)/.05)
    return [x*(w+crease+offset),y,z+f*(d+crease+offset+pec)]
  }
  surface(68,96,(r,t)=>{
    const y=.075+.486*r,f=Math.abs(Math.cos(t))
    const [x,,z]=jersey(y,t)
    const panel=f<.28+.12*Math.cos(11*y)
    const knit=Math.sin(86*y+9*Math.abs(x))*.045+Math.cos(32*t)*.022
    const light=.86+.19*r+knit+.07*Math.sin(120*y+4*Math.sin(t))*bell((y-.17)/.09)
    vertex(x,y,z,panel?inset:shirt,light)
  })
  for(const k of sides){
    for(const face of [0,Math.PI]){
      cord(trim,.0026,line(35,r=>{
        const y=.098+.38*r
        return jersey(y,face+k*(1.27-.13*Math.cos(11*y)),.002)
      }))
      cord(inset,.005,line(18,r=>jersey(.36+.19*r,face+k*(1.06-.46*r),.002)))
    }
  }
  // Heat-pressed lettering. Wrap the print round the back and chest.
  const font:Record<string,string>={
    F:'111100110100100',M:'101111101101101',S:'111100111001111',
    G:'111100101101111',K:'101101110101101',C:'111100100100111',
    '1':'010110010010111','9':'111101111001111'
  }
  function print(word:string,y:number,size:number,back:boolean,c:number){
    const step=size/5
    for(let l=0;l<word.length;l++)for(let j=0;j<15;j++){
      if(font[word[l]][j]!=='1')continue
      const start=positions.length/3
      for(let row=0;row<=4;row++)for(let col=0;col<=4;col++){
        const h=y+(4-Math.floor(j/3)+row/4)*step
        const x=(l*4+j%3+col/4-(word.length*4-1)/2)*step
        const [px,,pz]=jersey(h,(back?Math.PI:0)-Math.asin(x/profile(torso,h)[0]),.0025)
        vertex(px,h,pz,c)
        if(row&&col){
          const i=start+row*5+col
          faces.push(i-6,i-1,i-5,i-1,i,i-5)
        }
      }
    }
  }
  print(keeper?'GK':'FC',.446,.033,true,white)
  print(keeper?'1':'9',.203,.207,true,white)
  print('FMS',.299,.059,false,white)
  oval(inset,.094,.417,.132,.026,.031,.006,16)
  oval(trim,.094,.417,.137,.02,.024,.004,16)
  strip(inset,.094,.402,.142,.005,.031)
  for(let i=0;i<3;i++)strip(white,-.117+.012*i,.409,.136,.004,.011+.005*i,.009)
  band(inset,.544,.017,.103,.093)
  band(trim,.559,.005,.099,.09)
  shell(skin,[[.526,.085,.072],[.578,.067,.063],[.62,.062,.063],[.676,.071,.07,.011]],24)
  const head=joint()
  // Evaluate all details against the same facial surface in metres.
  const skull:Ring[]=[[-.119,.003,.003,.064],[-.116,.024,.026,.058],[-.109,.043,.052,.04],
    [-.092,.06,.078,.018],[-.071,.071,.086,.007],[-.052,.074,.092,.002],
    [-.028,.081,.099],[.004,.082,.101],[.037,.083,.103],[.068,.083,.101],
    [.094,.073,.085],[.116,.05,.064],[.13,.001,.001]]
  // Round the transitions between cross sections, especially at the cheekbones.
  function headSection(y:number){
    const sample=(offset:number)=>profile(skull,T.MathUtils.clamp(y+offset,-.119,.13))
    const lo=sample(-.004),hi=sample(.004)
    return sample(0).map((v,i)=>(lo[i]+2*v+hi[i])/4)
  }
  function face(x:number,y:number,f:number,d:number,o:number){
    const u=Math.abs(x),front=Math.max(0,f)
    const eye=bell((u-.032)/.023)*bell((y+.002)/.014)
    const cheek=bell((u-.046)/.024)*bell((y+.026)/.019)
    const brow=bell((u-.031)/.028)*bell((y-.015)/.011)
    const chin=bell(x/.031)*bell((y+.10)/.015)
    const muzzle=bell(x/.034)*bell((y+.064)/.018)
    const fold=bell((u-.019+.48*(y+.042))/.004)*bell((y+.055)/.015)
    const nose=.016*bell(x/.010)*bell((y+.016)/.034)
      +.016*bell(x/.012)*bell((y+.034)/.011)+.012*bell((u-.012)/.007)*bell((y+.04)/.007)
    const relief=.003*cheek+.004*brow-.005*eye+.007*muzzle+.007*chin+nose
      -.0013*fold-.0017*bell(x/.003)*bell((y+.054)/.006)
      -.001*bell((u-.054)/.016)*bell((y+.057)/.017)
    const z=o+d*(f>0?f**.68:f)+relief*front
    return {z,eye,cheek,fold,nose}
  }
  function depth(x:number,y:number){
    const [w,d,o]=headSection(y)
    return face(x,y,Math.sqrt(Math.max(0,1-(x/w)**2)),d,o).z
  }
  surface(144,184,(r,t)=>{
    const y=-.119+.249*r,[w,d,o]=headSection(y)
    const x=w*Math.sin(t),f=Math.cos(t),u=Math.abs(x)
    const {z,eye,cheek,fold,nose}=face(x,y,f,d,o)
    const front=Math.max(0,f)
    const jaw=T.MathUtils.smoothstep(-y+.48*u,.078,.108)
    const beard=(keeper?.41:.12)*(jaw+.54*bell((y+.056)/.006)*bell(x/.025))*front
    const grain=Math.sin(4781*x+3721*y+19*Math.cos(1873*y+81*t))
    const blush=front*(.10*cheek+3*nose+.08*eye)
    const shadow=front*(.23*eye+.10*fold+.15*bell((y+.046)/.005)*bell(x/.019))
    vertex(x,y,z,skin,.99+.041*grain-shadow-beard*(1+.38*grain))
    colors[colors.length-2]*=1-blush
    colors[colors.length-1]*=1-.65*blush+.3*beard
  })
  // Open patches let the lids crop the iris and the lips taper into the cheeks.
  function patch(cols:number,rows:number,point:(s:number,r:number)=>void){
    const start=positions.length/3
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      point(i/cols*2-1,j/rows)
      if(i&&j){
        const b=start+j*(cols+1)+i,a=b-cols-2
        faces.push(a,a+1,b,a,b,b-1)
      }
    }
  }
  for(const k of sides){
    oval(skin,k*.081,-.016,-.006,.013,.031,.017,16)
    oval(shade,k*.09,-.016,.003,.005,.019,.011)
    cord(skin,.003,line(18,r=>[k*.092,-.012+.024*Math.cos(4*r),.014*Math.sin(4*r)]))
    const aperture=(s:number,r:number)=>{
      const x=k*.032+.015*s,a=1-s*s
      const y=-.002+.00055*k*s+a*(.008*r-.0036)
      return [x,y,depth(x,y)+.00065+.004*a*(1-.26*(2*r-1)**2)]
    }
    patch(48,18,(s,r)=>{
      const [x,y,z]=aperture(s,r)
      const radius=Math.hypot(x-k*.0315,y+.0015)
      const c=radius<.0025?0x100e0f:radius<.005?0x563829:radius<.0058?0x241b18:0xd4c6b8
      vertex(x,y,z,c,.93-.37*r*r-.28*s*s)
    })
    const [x,y,z]=aperture(-.12,.66)
    oval(white,x,y,z+.00025,.00078,.00065,.00042)
    for(const top of [0,1]){
      patch(36,7,(s,r)=>{
        const [x,y0,z]=aperture(s,top),q=top?r:1-r
        const y=y0+(top?1:-1)*q*.006*(1-s*s)
        vertex(x,y,T.MathUtils.lerp(z,depth(x,y)-.0005,q)+.0012*Math.sin(q*Math.PI),skin,.73+.2*q)
      })
      cord(top?0x43271f:0x915345,top?.00085:.00046,line(28,r=>aperture(2*r-1,top)),true)
    }
    patch(40,6,(s,r)=>{
      const a=s*k,x=k*.035+.023*s
      const y=.014+.0024*Math.sin(2.9*a+.75)+(.0032+.00045*Math.sin(63*s))*(2*r-1)*(1-a*a)*(.9-.45*a)
      vertex(x,y,depth(x,y)+.0008,0x483127,.86+.42*Math.sin(87*s+5*r)+1.3*r*r)
    })
    const nx=k*.0105
    oval(0x512c24,nx,-.043,depth(nx,-.043),.0039,.0015,.0016)
  }
  const lipLine=(s:number)=>-.067+.0006*Math.cos(5*s)-.0011*bell(s/.19)
  patch(56,22,(s,r)=>{
    const x=.025*s,a=1-s*s
    const y=lipLine(s)+a*(r<.5?.014:.011+.004*bell((Math.abs(s)-.27)/.18))*(r-.5)
    const fullness=.0032*Math.abs(Math.sin(2*Math.PI*r))**.65
    vertex(x,y,depth(x,y)+a*(.00055+fullness),r>.5?0x994f42:0xbb7060,.92-.18*s*s)
  })
  cord(0x592e28,.00075,line(36,r=>{
    const s=r*2-1,x=.025*s,y=lipLine(s)
    return [x,y,depth(x,y)+.001]
  }),true)
  // A close fade at the temples, graduating into a swept, textured crown.
  function scalp(r:number,t:number){
    const f=Math.cos(t),s=Math.sin(t)
    const base=.008+.055*f-.017*s*s+.002*Math.sin(8*t)+.001*Math.sin(19*t)
    const y=base+(.145-base)*r
    const [w,d,z]=headSection(y-.015*r)
    const swept=T.MathUtils.smoothstep(y,.066,.145)
    const lift=(.002+.006*r+.002*Math.sin(32*t+5*r)*r)*(1-r**8)
    const taper=1-r**60
    return [s*(w*taper+lift)-.012*swept,y,
      z+(f>0?f**.68:f)*(d*taper+lift)+.008*swept]
  }
  surface(38,152,(r,t)=>{
    const [x,y,z]=scalp(r,t)
    vertex(x,y,z,r<.09?0x392921:hair,.85+.28*Math.sin(32*t+5*r)+.14*Math.cos(67*t-3*r))
  })
  for(let i=0;i<158;i++){
    const t=2*Math.PI*i/158
    cord(i%3?hair:0x302320,.00155,line(10,r=>scalp(.007+.958*r+.009*Math.sin(i*91),t+.67*r+.02*Math.sin(7*r+i))),true)
  }
  const limbs=sides.map(side=>{
    const clavicle=joint(),upper=joint()
    shell(keeper?navy:skin,[[.106,.064,.067],[.193,.061,.064],[.285,.057,.052],[.364,.05,.05],[.399,.028,.03]])
    // The shoulder seam follows the collar. Progressively transfer weight
    // to the humerus so the sleeve stretches as the arm is raised.
    const cap:Ring[]=[[-.063,.032,.05,0,side*.047],[-.049,.062,.076,0,side*.031],
      [-.022,.08,.09,0,side*.016],[.018,.086,.095,0,side*.007],
      [.062,.084,.091],[.132,.077,.084],[.19,.074,.076],[.209,.076,.079]]
    surface(28,32,(r,t)=>{
      const y=-.063+.272*r,[w,d,,shift]=profile(cap,y)
      const fold=1+.012*Math.sin(8*t+35*y)+.015*Math.cos(6*t-57*y)
      vertex(shift+w*Math.sin(t)*fold,y,d*Math.cos(t)*fold,shirt,.97+(fold-1)*2)
      const mix=T.MathUtils.smoothstep(y,-.05,.126)
      bones[bones.length-3]=joints.length-2
      weights[weights.length-4]=mix
      weights[weights.length-3]=1-mix
    })
    band(inset,.185,.023,.078,.08)
    band(trim,.203,.009,.079,.081)
    const thigh=joint()
    shell(shorts,[[-.056,.083,.105],[.032,.112,.122],[.105,.107,.113],[.159,.099,.105],
      [.216,.103,.111],[.264,.101,.109]],18,true)
    band(keeper?inset:shirt,.247,.018,.105,.113)
    cord(trim,.0025,line(12,r=>[side*(.108-.009*r),.028+.214*r,.019]))

    const shin=joint()
    // A single continuous skin from shorts to sock. Both bones use
    // the same bind origin at the hip, with the pivot 448 mm below it.
    const leg:Ring[]=[[.18,.092,.095],[.268,.089,.097],[.315,.082,.09,.003],
      [.371,.066,.076,.004],[.404,.062,.068],[.436,.064,.066],
      [.46,.062,.064],[.49,.056,.06,-.002],[.542,.056,.061,-.004]]
    surface(48,40,(r,t)=>{
      const y=.18+.362*r,[w,d,z]=profile(leg,y),f=Math.cos(t),x=Math.sin(t)
      const patella=bell((y-.441)/.032)*bell(x/.54)*Math.max(0,f)
      const quad=bell((y-.363)/.043)*bell((x-side*.52)/.44)*Math.max(0,f)
      const crease=bell((y-.451)/.009)*Math.max(0,-f)
      vertex(w*x,y,z+f*d+.010*patella+.008*quad+.004*crease,skin,
        .97-.11*patella-.14*crease+.04*quad-.09*bell((y-.475)/.011))
      const flex=T.MathUtils.smoothstep(y,.385,.509)
      bones[bones.length-3]=joints.length-2
      weights[weights.length-4]=flex
      weights[weights.length-3]=1-flex
    })
    const sockStart=positions.length
    shell(keeper?navy:white,[[.054,.066,.069],[.09,.065,.072,-.007],[.148,.069,.078,-.015],
      [.212,.061,.061,-.01],[.319,.044,.05],[.39,.042,.047],[.457,.045,.046]])
    band(keeper?inset:shirt,.055,.038,.069,.074,-.005)
    band(trim,.073,.008,.07,.075,-.005)
    band(white,.322,.02,.046,.052)
    for(let j=0;j<5;j++)band(keeper?0x1d2944:0xe2e6ed,.355+j*.013,.006,.044,.049)
    for(let i=sockStart+1;i<positions.length;i+=3)positions[i]+=.448
    const boot=joint()
    // Cross sections run heel-to-toe, with a medial arch and a sloped instep.
    const last:Ring[]=[[-.077,.004,.005,-.035],[-.069,.036,.048,-.022],[-.049,.045,.065,-.011],
      [-.015,.049,.071,-.006],[.027,.048,.066,-.01],[.06,.045,.053,-.021,-side*.004],
      [.095,.048,.043,-.031,-side*.006],[.137,.056,.035,-.042,-side*.006],
      [.17,.051,.029,-.046,-side*.011],[.199,.034,.022,-.05,-side*.015],[.211,.002,.004,-.049,-side*.017]]
    const leather=keeper?0xafff45:0xff5731
    function shoe(z:number,t:number,pad=0){
      const [w,h,y,x]=profile(last,z)
      const f=Math.cos(t)
      return [x+(w+pad)*Math.sin(t),y+(h+pad)*Math.sign(f)*Math.abs(f)**.52,z]
    }
    surface(55,36,(r,t)=>{
      const [x,y,z]=shoe(-.077+r*.288,-t)
      vertex(x,y,z,y<-.062?ink:z<-.025?navy:leather,.93+.06*Math.sin(350*z+4*t))
    })
    band(ink,.016,.034,.049,.05)
    band(trim,.046,.005,.05,.051)
    band(ink,.05,.003,.047,.048)
    for(const k of sides){
      cord(white,.003,line(30,r=>shoe(-.054+.238*r,k*2.26,.002)))
      for(let j=0;j<3;j++)cord(ink,.005,line(10,r=>shoe(.019+j*.019+.049*r,k*(.92+.99*r),.002)),true)
      for(let j=0;j<6;j++){
        cord(ink,.0019,line(8,r=>shoe(.03+j*.015+.014*r,k*(.59-1.18*r),.003)))
      }
      for(const z of [-.044,-.009,.092,.13,.164]){
        const x=k*.029-(z>.07?side*.008:0)
        shell(ink,[[-.098,.007,.009,z,x],[-.094,.009,.01,z,x],[-.073,.012,.015,z,x],[-.065,.012,.015,z,x]],10)
        shell(leather,[[-.099,.007,.009,z,x],[-.094,.008,.01,z,x]],10)
      }
    }
    return {clavicle,upper,thigh,shin,boot,side}
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4))
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  const figure=new T.SkinnedMesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.78}))
  figure.add(...joints)
  const skeleton=new T.Skeleton(joints)
  figure.bind(skeleton)
  figure.castShadow=figure.receiveShadow=true
  figure.frustumCulled=false
  return {figure,skeleton,spine,head,wrists,limbs,eyeCount,skin,sleeves,sleeveCount}
}

// Local Y follows each segment, local Z faces forward. Rebuild an orthogonal
// frame instead of accumulating rotations, so paused and replayed frames match.
export function player(keeper:boolean,gear?:ReturnType<typeof keeperGear>){
  const {figure,skeleton,spine,head,wrists,limbs,eyeCount,skin,sleeves,sleeveCount}=tailor(keeper,gear)
  const mesh=new T.InstancedMesh(new T.SphereGeometry(1,16,12),
    new T.MeshStandardMaterial({color:keeper?white:skin,roughness:.57}),2)
  mesh.frustumCulled=false
  mesh.castShadow=mesh.receiveShadow=true
  mesh.add(figure)
  // The procedural palm centres are also used as replay/pose anchors.
  if(gear)mesh.material.visible=false
  mesh.addEventListener('dispose',()=>{skeleton.dispose();gear?.dispose()})
  const matrix=new T.Matrix4()
  const up=axis(0,1,0)
  const size=keeper?axis(.069,.074,.036):axis(.049,.058,.027)
  function orient(b:T.Bone,y:T.Vector3,front:T.Vector3){
    const x=axis().crossVectors(y,front)
    if(x.lengthSq()<1e-6)x.crossVectors(y,Math.abs(y.y)<.9?up:axis(1))
    x.normalize()
    const z=axis().crossVectors(x,y)
    b.quaternion.setFromRotationMatrix(matrix.makeBasis(x,y,z))
  }
  function segment(b:T.Bone,a:Vec,end:Vec,base:number,front:T.Vector3){
    b.position.copy(a)
    const line=xyz(end).sub(b.position)
    const span=line.length()
    b.scale.y=Math.max(.1,span/base)
    orient(b,span>1e-6?line.normalize():up,front)
    return line
  }
  function draw(body:Body,eye=false,target?:Vec,hold=0,ready=0){
    const forward=xyz(body.forward).normalize()
    const facing=axis(Math.sin(body.yaw??0),0,Math.cos(body.yaw??0))
    // Body-space cues keep the dive identical at any replay speed.
    const bank=keeper?T.MathUtils.smoothstep(Math.abs(body.across.y),.12,.97):0
    const settle=bank*(1-T.MathUtils.smoothstep(body.hip.y,.29,.62))
    const direction=-Math.sign(body.across.y)
    const vertical=xyz(body.chest).sub(xyz(body.hip)).normalize()
    figure.geometry.setDrawRange(eye?0:sleeveCount,eye?eyeCount:Infinity)
    if(!eye){
      spine.position.copy(body.hip)
      orient(spine,vertical,forward)
      // Lead with the chest, then roll onto the flank as the hip touches down.
      spine.rotateY(direction*(.15*bank-.27*settle))
      spine.rotateX(.085*settle)
      head.position.copy(body.head)
      head.quaternion.copy(spine.quaternion)
      head.rotateX(-.145*(1-bank))
      head.rotateZ(direction*(.23*bank+.12*settle))
      if(target){
        const gaze=xyz(target).sub(head.position).normalize()
        const turn=new T.Quaternion().setFromUnitVectors(forward,gaze)
        const angle=2*Math.acos(Math.min(1,Math.abs(turn.w)))
        const amount=Math.min(.76,.85/Math.max(angle,.001))
        head.quaternion.premultiply(new T.Quaternion().slerp(turn,amount))
      }
    }
    for(let i=0;i<2;i++){
      const {clavicle,upper,thigh,shin,boot,side}=limbs[i],{hand,forearm}=wrists[i]
      const a=body.arms[i],l=body.legs[i]
      if(!eye){
        // Set the sleeve cap into the shoulder instead of above the trapezius.
        const shoulder=xyz(a.joint).addScaledVector(vertical,-.022*(1-bank))
        const arm=segment(upper,shoulder,a.mid,.365,forward)
        const raised=T.MathUtils.smoothstep(arm.dot(vertical),-.35,.88)
        orient(clavicle,vertical.clone().negate(),forward)
        clavicle.quaternion.slerp(upper.quaternion,.23+.77*raised)
        // As the arm turns overhead the inside seam changes sides in arm space.
        const seam=axis(side,0,0).applyQuaternion(clavicle.quaternion)
        clavicle.position.copy(shoulder).addScaledVector(vertical,-.023*(1-raised))
          .addScaledVector(seam,-side*.03*raised)
          .addScaledVector(xyz(body.across),-side*.028*raised)
        segment(thigh,l.joint,l.mid,.448,forward)
        const calf=segment(shin,l.mid,l.end,.448,forward)
        shin.position.addScaledVector(calf,-.448*shin.scale.y)
        boot.position.copy(l.end)
        const footUp=up.clone().lerp(calf.negate(),.47).normalize()
        orient(boot,footUp,forward)
        // Release the toe after push-off. Bring the sole back level near turf.
        const lift=T.MathUtils.smoothstep(l.end.y,.11,.4)
        boot.rotateY(side*(.12+.17*bank))
        const plant=-.82*Math.atan2(footUp.z,footUp.y)
        boot.rotateX(T.MathUtils.lerp(plant,.14+bank*(side===direction?.52:.29),lift))
        boot.rotateZ(direction*bank*(.22+.62*lift))
      }
      if(eye&&sleeves[i]){
        // Roll the shoulder anchors around the eye as the torso banks.
        // A world-down offset puts the upper sleeve through the near plane.
        const right=axis(facing.z,0,-facing.x)
        const headOffset=xyz(body.head).sub(xyz(body.hip)).dot(right)
        const start=xyz(body.hip).addScaledVector(right,.70*headOffset).addScaledVector(facing,-.36)
        start.y=Math.max(.40,body.head.y-.048)
        start.addScaledVector(xyz(body.across),.27*side).addScaledVector(vertical,-.32)
        segment(sleeves[i],start,a.mid,.365,forward)
      }
      const restPalm=axis(-.43*side,-.82,.38).applyAxisAngle(axis(0,1,0),body.yaw??0)
      const reach=segment(forearm,a.mid,a.end,.365,forward.clone().lerp(restPalm,ready))
      hand.position.copy(a.end)
      const glove=body.gloves?.[i]
      if(keeper&&glove){
        orient(hand,xyz(glove.fingers),xyz(glove.palm))
        wrists[i].grip?.(Math.min(1,hold*2.4)+.12*settle*(1-hold))
      }else{
        const palm=forward.clone().addScaledVector(xyz(body.across),-side*.34)
        orient(hand,reach.clone().addScaledVector(palm,-.35*reach.dot(palm)).normalize(),palm)
      }
      mesh.setMatrixAt(i,matrix.compose(hand.position,hand.quaternion,size))
    }
    mesh.instanceMatrix.needsUpdate=true
  }
  return {mesh,draw}
}
