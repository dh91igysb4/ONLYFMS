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
  const skin=keeper?0xc88a65:0xe6aa85, shade=keeper?0x925039:0xb97554, hair=0x19151a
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
  const skull:Ring[]=[[-.119,.001,.001,.068],[-.115,.031,.034,.054],[-.103,.051,.061,.034],
    [-.079,.069,.081,.012],[-.055,.076,.089,.005],[-.028,.083,.101,.001],
    [.004,.083,.102],[.037,.086,.104],[.068,.085,.101],
    [.094,.073,.085],[.116,.05,.064],[.13,.001,.001]]
  surface(100,136,(r,t)=>{
    const y=-.119+.249*r,[w,d,o]=profile(skull,y)
    const x=w*Math.sin(t),f=Math.cos(t),u=Math.abs(x)
    const eye=bell((u-.034)/.022)*bell((y+.002)/.012)
    const cheek=bell((u-.046)/.027)*bell((y+.029)/.021)
    const brow=bell((u-.032)/.029)*bell((y-.015)/.01)
    const mouth=bell(x/.037)*bell((y+.065)/.016)
    const chin=bell(x/.032)*bell((y+.099)/.013)
    const nose=.013*bell(x/.011)*bell((y+.018)/.031)
      +.017*bell(x/.011)*bell((y+.035)/.011)+.012*bell((u-.012)/.007)*bell((y+.041)/.006)
    const lid=.003*bell((y+.008)/.003)*bell((u-.033)/.019)
    const relief=.004*cheek+.004*brow-.004*eye+.005*mouth+.006*chin+nose+lid
    const jaw=T.MathUtils.smoothstep(-y+.35*u,.072,.105)
    const beard=keeper?jaw*.55+.18*bell((y+.054)/.005)*bell(x/.023):jaw*.14
    const noise=Math.sin(109*t+942*y+17*Math.sin(161*y+34*t))*Math.cos(4711*y-38*t)
    vertex(x,y,o+d*(f>0?Math.pow(f,.74):f)+relief*Math.max(f,0),skin,
      (.98+.033*noise-.18*eye+.03*cheek-beard*(1+.32*noise))*(y<-.103?.86:1))
  })
  for(const k of sides){
    oval(skin,k*.084,-.016,-.006,.013,.032,.019,16)
    oval(shade,k*.092,-.016,.003,.006,.02,.011)
    cord(skin,.003,line(14,r=>[k*.095,-.012+.024*Math.cos(4*r),.014*Math.sin(4*r)]))
    oval(shade,k*.034,-.003,.091,.015,.006,.005,16)
    oval(0xb9a18c,k*.034,-.002,.093,.013,.004,.003,20)
    oval(0x482c21,k*.033,-.002,.095,.0048,.0048,.002,14)
    oval(0x120f11,k*.033,-.002,.097,.0027,.0027,.001)
    oval(white,k*.033-.001,.0001,.098,.0007,.0007,.0005)
    cord(0x48291e,.0012,line(14,r=>[k*(.019+.029*r),-.004+.005*Math.sin(Math.PI*r)+.002*r,.097-.005*r*r]),true)
    cord(0x34231d,.0028,line(14,r=>[k*(.013+.046*r),.009+.004*Math.sin(3.2*r),.107-.019*r*r]),true)
    oval(0x572f27,k*.01,-.044,.111,.003,.0014,.002)
    cord(0x995642,.0026,line(12,r=>[k*.025*r,-.064+.002*Math.sin(5*r),.102-.008*r*r]),true)
  }
  oval(0xae654f,0,-.07,.1,.019,.003,.003,20)
  cord(0x562a24,.0011,line(20,r=>[(r-.5)*.05,-.067+.001*Math.cos(12*r),.104-.009*(2*r-1)**2]),true)
  // A close fade at the temples, graduating into a swept, textured crown.
  function scalp(r:number,t:number){
    const f=Math.cos(t),s=Math.sin(t)
    const base=.006+.055*f-.019*s*s+.003*Math.sin(8*t)+.003*Math.sin(19*t)
    const y=base+(.145-base)*r
    const [w,d,z]=profile(skull,Math.min(.129,y-.016*r))
    const lift=(.003+.006*r+.003*Math.sin(32*t+5*r)*r)*(1-r**8)
    return [s*(w+lift)-.013*r,y,z+f*(d+lift)+.012*r]
  }
  surface(38,96,(r,t)=>{
    const [x,y,z]=scalp(r,t)
    vertex(x,y,z,r<.09?0x392921:hair,.85+.28*Math.sin(32*t+5*r)+.14*Math.cos(67*t-3*r))
  })
  for(let i=0;i<92;i++){
    const t=2*Math.PI*i/92
    cord(i%3?hair:0x302320,.0028,line(10,r=>scalp(.015+.96*r,t+.67*r+.02*Math.sin(7*r+i))),true)
  }
  const limbs=sides.map(side=>{
    const upper=joint()
    shell(keeper?navy:skin,[[.106,.064,.067],[.193,.061,.064],[.285,.057,.052],[.364,.05,.05],[.399,.028,.03]])
    shell(shirt,[[-.034,.028,.047],[-.012,.064,.081],[.025,.082,.092],
      [.061,.085,.091],[.132,.081,.084],[.19,.074,.076],[.209,.076,.079]],18,true)
    band(inset,.185,.023,.078,.08)
    band(trim,.203,.009,.079,.081)
    const thigh=joint()
    shell(skin,[[.178,.09,.095],[.23,.089,.092,.001],[.266,.088,.096,.002],[.296,.086,.095,.005],[.33,.078,.087,.009],[.38,.065,.073],[.418,.061,.069,.003],[.453,.06,.068,.006],[.475,.052,.061,.004],[.498,.037,.041]],24)
    shell(shorts,[[-.056,.083,.105],[.032,.112,.122],[.105,.107,.113],[.159,.099,.105],
      [.216,.103,.111],[.264,.101,.109]],18,true)
    band(keeper?inset:shirt,.247,.018,.105,.113)
    cord(trim,.0025,line(12,r=>[side*(.108-.009*r),.028+.214*r,.019]))

    const shin=joint()
    shell(skin,[[-.042,.047,.05],[0,.059,.065],[.036,.059,.067],[.086,.056,.061],[.119,.055,.062]],24)
    shell(keeper?navy:white,[[.054,.066,.069],[.09,.065,.072,-.007],[.148,.069,.078,-.015],
      [.212,.061,.061,-.01],[.319,.044,.05],[.39,.042,.047],[.457,.045,.046]])
    band(keeper?inset:shirt,.055,.038,.069,.074,-.005)
    band(trim,.073,.008,.07,.075,-.005)
    band(white,.322,.02,.046,.052)
    for(let j=0;j<5;j++)band(keeper?0x1d2944:0xe2e6ed,.355+j*.013,.006,.044,.049)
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
    return {upper,thigh,shin,boot,side}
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
      const {upper,thigh,shin,boot,side}=limbs[i],{hand,forearm}=wrists[i]
      const a=body.arms[i],l=body.legs[i]
      if(!eye){
        // Set the sleeve cap into the shoulder instead of above the trapezius.
        const shoulder=xyz(a.joint).addScaledVector(vertical,-.022*(1-bank))
        segment(upper,shoulder,a.mid,.365,forward)
        segment(thigh,l.joint,l.mid,.448,forward)
        const calf=segment(shin,l.mid,l.end,.448,forward)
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
        const start=xyz(body.head).addScaledVector(xyz(body.across),.235*side)
        start.y-=.26
        start.z=body.hip.z-.36
        segment(sleeves[i],start,a.mid,.365,forward)
      }
      const restPalm=axis(-.43*side,-.82,.38)
      const reach=segment(forearm,a.mid,a.end,.365,forward.clone().lerp(restPalm,ready))
      hand.position.copy(a.end)
      const palm=forward.clone().addScaledVector(xyz(body.across),-side*.34)
      // A relaxed wrist points forward and down in the ready stance. Let the
      // forearm straighten through contact instead of rotating the whole hand up.
      const open=keeper?T.MathUtils.smoothstep((a.end.x-body.chest.x)*side,.25,.56):0
      const relaxed=open*(1-T.MathUtils.smoothstep(Math.abs(vertical.x),.05,.38))
        *(1-T.MathUtils.smoothstep(a.end.y-body.chest.y,-.16,.1))
      const fingers=reach.clone().addScaledVector(palm,-.35*reach.dot(palm)).addScaledVector(up,-.73*relaxed).normalize()
      if(ready>0){
        // Open the fingers toward the pitch, with the thumbs facing inwards.
        palm.lerp(restPalm,ready)
        const lift=reach.addScaledVector(up,.40).addScaledVector(xyz(body.across),-.135*side)
        fingers.lerp(lift.normalize(),ready).normalize()
      }
      // Blend into a cradle only after a confirmed catch. The glove origin
      // always stays at the exact palm centre used by the match simulation.
      if(hold>0){
        const inward=xyz(body.across).multiplyScalar(-side)
        palm.lerp(inward,.88*hold)
        fingers.lerp(vertical,.60*hold).normalize()
      }
      orient(hand,fingers,palm)
      wrists[i].grip?.(.18*relaxed + hold + .12*settle*(1-hold))
      mesh.setMatrixAt(i,matrix.compose(hand.position,hand.quaternion,size))
    }
    mesh.instanceMatrix.needsUpdate=true
  }
  return {mesh,draw}
}
