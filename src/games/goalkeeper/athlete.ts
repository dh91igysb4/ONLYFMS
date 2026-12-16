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
  shell(shirt,[[.084,.175,.124],[.101,.192,.126],[.129,.182,.123],[.162,.176,.116],
    [.18,.182,.122],[.214,.176,.116],[.25,.184,.124],[.304,.193,.131],[.377,.217,.134,.006],
    [.446,.228,.13,.005],[.495,.218,.115],[.53,.174,.096],[.558,.104,.084]],32,true)
  // Contrasting side panels, shoulder piping and a small original crest.
  for(const k of sides){
    shell(inset,[[.096,.013,.044,0,.18*k],[.21,.014,.044,0,.17*k],
      [.34,.015,.047,0,.195*k],[.44,.015,.051,0,.21*k]],12)
    for(const z of [-1,1]){
      shell(trim,[[.424,.008,.003,z*.10,k*.167],[.485,.008,.003,z*.106,k*.14],
        [.528,.008,.003,z*.093,k*.095]],8)
    }
  }
  shell(white,[[.39,.005,.004,.124,.092],[.407,.023,.005,.134,.092],[.443,.025,.005,.134,.092]],10)
  strip(inset,.092,.408,.14,.012,.025)
  strip(trim,-.107,.418,.138,.014,.011,.024)
  strip(white,-.061,.304,.14,.062,.011)
  strip(white,.071,.304,.14,.048,.011)
  // Back number follows the slight curve between the shoulders.
  strip(white,0,.207,-.138,.023,.212)
  strip(white,0,.207,-.138,.058,.023)
  strip(white,-.049,.372,-.138,.014,.047,.043)
  band(inset,.54,.024,.111,.098)
  band(trim,.558,.009,.108,.094)
  shell(skin,[[.552,.082,.071],[.61,.067,.066],[.688,.075,.074,.011]])
  const head=joint()
  shell(skin,[[-.114,.038,.04,.048],[-.101,.055,.06,.029],[-.075,.073,.079,.014],
    [-.039,.086,.093,.008],[-.015,.092,.104,.002],[.018,.09,.103],[.048,.091,.108],
    [.092,.081,.086],[.124,.045,.05]],24)
  for(const k of sides){
    oval(skin,k*.09,-.014,-.007,.015,.036,.019)
    oval(shade,k*.096,-.014,.004,.008,.021,.012)
    oval(shade,k*.036,.001,.096,.022,.012,.006)
    oval(0xc59983,k*.035,-.001,.1,.015,.005,.003)
    oval(hair,k*.034,-.002,.103,.006,.006,.003)
    strip(hair,k*.024,.014,.105,.012,.006,.017*k)
    oval(hair,k*.083,.036,.002,.012,.049,.056)
  }
  shell(skin,[[-.047,.017,.009,.106],[-.04,.015,.018,.111],[-.022,.011,.013,.108],[.021,.008,.006,.1]],12)
  oval(0x814134,0,-.068,.097,.024,.005,.004)
  // Short tapered cut with a swept crown and a darker nape.
  shell(hair,[[-.082,.046,.045,-.045],[-.025,.083,.068,-.05],[.035,.094,.102,-.012],
    [.073,.101,.119,-.002],[.122,.085,.096,.009,-.009],[.143,.039,.06,.013,-.023]],24)
  for(let i=-3;i<=3;i++)oval(i%2?0x251e1d:hair,i*.021,.102-i*i*.002,.067,.033,.037,.053)
  const limbs=sides.map(side=>{
    const upper=joint()
    shell(keeper?navy:skin,[[.106,.064,.067],[.193,.061,.064],[.285,.057,.052],[.364,.05,.05],[.399,.028,.03]])
    shell(shirt,[[-.063,.028,.051],[-.035,.069,.088],[.013,.089,.093],
      [.061,.085,.091],[.132,.081,.084],[.19,.074,.076],[.209,.076,.079]],18,true)
    band(inset,.185,.023,.078,.08)
    band(trim,.203,.009,.079,.081)
    const thigh=joint()
    shell(skin,[[.178,.088,.09],[.274,.083,.086],[.359,.064,.07],[.429,.061,.069],[.487,.039,.04]])
    shell(shorts,[[-.056,.083,.105],[.032,.112,.122],[.105,.107,.113],[.159,.099,.105],
      [.216,.102,.107],[.264,.099,.105]],18,true)
    band(keeper?inset:shirt,.247,.015,.103,.108)
    const shin=joint()
    shell(skin,[[-.04,.05,.058],[0,.062,.068],[.086,.056,.061],[.119,.055,.062]])
    shell(keeper?navy:white,[[.054,.066,.069],[.09,.065,.072,-.007],[.148,.069,.078,-.015],
      [.212,.061,.061,-.01],[.319,.044,.05],[.39,.042,.047],[.457,.045,.046]])
    band(keeper?inset:shirt,.055,.038,.069,.074,-.005)
    band(trim,.073,.008,.07,.075,-.005)
    band(white,.322,.02,.046,.052)
    const boot=joint()
    shell(keeper?mint:ink,[[-.074,.054,.132,.051],[-.059,.06,.143,.058],[-.033,.062,.139,.055],
      [-.012,.058,.114,.038],[.019,.054,.08,.007],[.065,.046,.057,-.004]],18)
    band(keeper?white:trim,-.083,.014,.06,.144,.058)
    for(const k of sides)for(const z of [-.036,.092,.146])oval(ink,k*.031,-.088,z,.008,.014,.009,6)
    for(let i=0;i<4;i++)oval(keeper?ink:white,0,.024-.009*i,.072+.014*i,.033,.005,.006,8)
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
    const vertical=xyz(body.chest).sub(xyz(body.hip)).normalize()
    figure.geometry.setDrawRange(eye?0:sleeveCount,eye?eyeCount:Infinity)
    if(!eye){
      spine.position.copy(body.hip)
      orient(spine,vertical,forward)
      head.position.copy(body.head)
      head.quaternion.copy(spine.quaternion)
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
        segment(upper,a.joint,a.mid,.365,forward)
        segment(thigh,l.joint,l.mid,.448,forward)
        const calf=segment(shin,l.mid,l.end,.448,forward)
        boot.position.copy(l.end)
        const footUp=up.clone().lerp(calf.negate(),.47).normalize()
        orient(boot,footUp,forward)
        boot.rotateY(side*.12)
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
      wrists[i].grip?.(.18*relaxed + hold)
      mesh.setMatrixAt(i,matrix.compose(hand.position,hand.quaternion,size))
    }
    mesh.instanceMatrix.needsUpdate=true
  }
  return {mesh,draw}
}
