import * as T from 'three'
import {fabric} from './angler-finish.mjs'

// Skin, ear / nose, hair, lifted strands, eye colour, lower lip.
export const tones={
  B:[0xf1b487,0xd78a61,0x493029,0x674131,0x493326,0x8a473b],
  C:[0xf5bd92,0xe89a70,0x643424,0x945235,0x335145,0xa74c3b],
  D:[0xd89766,0xc17652,0x42312e,0x624c40,0x443624,0x6e3429],
  E:[0xf4c496,0xe09b72,0x282534,0x443443,0x423231,0x924f43],
  F:[0xdd986d,0xcc7753,0x783b2b,0xa65232,0x4f3326,0x81392d]
}
// Width of jaw, cheek, eye separation from centre, eyelid span, rise,
// depth below lid, outer tilt, eyebrow rake and distance above the mouth.
const form={
  B:[4.86,5.59,1.72,1.022,.339,.292,-.006,.021,4.31],
  C:[3.86,5.23,1.756,1.079,.553,.408,.133,.042,4.38],
  D:[5.04,5.81,1.896,1.05,.347,.269,.098,.201,4.56],
  E:[4.73,5.72,1.757,.996,.31,.246,-.151,-.147,4.11],
  F:[4.18,5.27,1.715,1.123,.39,.285,.204,.219,4.52]
}
const V=(...p)=>new T.Vector3(...p)
const {sin,cos,PI,sqrt,pow,abs,max,min}=Math
const lerp=(a,b,t)=>a+(b-a)*t
const clamp=T.MathUtils.clamp
const tint=(a,b,t)=>new T.Color(a).lerp(new T.Color(b),t).getHex()

// The same dye and highlights go into the crown, fringe, eyebrows and beard.
export function hairTones(hex){
  const sample=Object.values(tones).find(t=>t[2]===hex)
  if(sample)return [hex,sample[3]]
  const colour=new T.Color(hex),hsl=colour.getHSL({})
  colour.setHSL(hsl.h,hsl.s*.91,min(1,hsl.l*1.45+.026))
  return [hex,colour.getHex()]
}
function grid(w,h,point,flip=false){
  const g=new T.BufferGeometry(),pos=[],idx=[]
  for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
    pos.push(...point(i/w,j/h))
    if(!i||!j)continue
    const d=j*(w+1)+i,a=d-w-2,b=a+1,c=d-1
    idx.push(a,b,d,a,d,c)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setIndex(flip?idx.reverse():idx)
  g.computeVertexNormals()
  return g
}

// Tapered lofts allow locks, brow hair and lid lines to follow arbitrary
// facial contours. The ribbon axis is reprojected along the spline.
export function curl(k,tone,path,r,d,axis=[0,0,1],shape=[.18,.94,.83,.04]){
  const curve=new T.CatmullRomCurve3(path.map(p=>V(...p)))
  const n=k.master?12:8,m=k.master?18:11,points=[],idx=[]
  let back=V(...axis)
  for(let i=0;i<=m;i++){
    const t=i/m,mid=curve.getPoint(t),tan=curve.getTangent(t)
    const right=V().crossVectors(tan,back).normalize()
    back=V().crossVectors(right,tan).normalize()
    const f=t*(shape.length-1),j=min(shape.length-2,Math.floor(f)),s=lerp(shape[j],shape[j+1],f-j)
    for(let a=0;a<n;a++){
      const theta=2*PI*a/n
      const p=mid.clone().addScaledVector(right,s*r*cos(theta)).addScaledVector(back,s*d*sin(theta))
      points.push(p.x,p.y,p.z)
      if(i){
        const u=i*n+a,v=i*n+(a+1)%n
        idx.push(u-n,u,v-n,v-n,u,v)
      }
    }
  }
  for(let j=1;j<n-1;j++)idx.push(0,j,j+1,m*n,m*n+j+1,m*n+j)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(idx);g.computeVertexNormals()
  k.add(g,tone,fabric.matte)
}

export function coiffure(k,id,hair,gloss,hat){
  const {oval}=k
  const crop=id==='F',braid=id==='C',beard=id==='D',hood=id==='E'
  // The cap is lower over the occipital bone. Keep it behind the jaw and
  // finish the lower outline with overlapping locks at the nape.
  oval(hair,0,5.72,-2.02,5.79,4.86,4.12)
  for(let j=-4;j<=4;j++){
    const a=j*.34,s=sin(a),c=cos(a),end=1.62+.6*abs(s)+.38*cos(j*3.6)
    curl(k,j%3?hair:gloss,[[5.14*s,8.7,-1.1-4.8*c],[5.13*s,5.4,-1.01-4.82*c],
      [4.98*s,3.05,-.67-4.8*c],[4.67*s-.28*c,end,-.31-4.8*c]],1.24,.54,[s,0,-c])
  }
  for(const s of [-1,1]){
    curl(k,hair,[[s*4,8.6,2.8],[s*4.92,6.56,2.29],[s*5.04,5.4,2.6],[s*5.07,3.28,2.21]],.74,.54,[s*.86,0,.5],[.4,1,.93,.13])
    curl(k,beard?0x9d8c7d:gloss,[[s*5.36,7.2,1.06],[s*5.64,5.44,1.31],[s*5.53,4.12,1.29]],.66,.28,[s,0,.42])
  }
  const swept=(p,r,c=hair)=>curl(k,c,p,r,.52)
  if(id==='B'){
    swept([[3.02,8.21,3.88],[1.36,7.43,4.76],[-1.71,7.13,5.16],[-4.44,5.95,3.51]],1.06)
    swept([[2.96,8.2,4.29],[.13,7.12,5.32],[-1.76,6.45,5.04],[-2.93,6.23,4.69]],.43,gloss)
    swept([[2.51,8.45,4.29],[3.69,6.99,4.01],[4.96,5.38,2.28]],.9)
  }else if(crop||braid){
    for(const s of [-1,1]){
      swept([[s*.18-.84,8.31,4.96],[s*2.48-.5,7.52,4.91],[s*4.31,6.16,3.64],[s*5.63,4.52,1.13]],braid?1.04:.75)
      swept([[s*3.12,7.55,4.53],[s*4.46,5.63,3.52],[s*4.92,4.34,2.7],[s*4.73,2.75,2.44]],.487,gloss)
    }
    if(braid){
      for(const s of [-1,1]){
        const path=t=>[s*(5.07+.46*sin(t*PI)),3.7-6.6*t,-1.3+5.34*t]
        for(let j=0;j<6;j++){
          const a=j/6,b=(j+1)/6
          const [x,y,z]=path((a+b)/2)
          const r=.96-.34*b
          oval(j%2?hair:gloss,x,y,z,r,1.14,r,s*(j%2?-.53:.52))
          oval(j%2?gloss:hair,x+s*.28,y+.1,z+.28,r*.74,.83,r*.68,s*(j%2?-.62:.68))
        }
        const [x,y,z]=path(1)
        oval(0x245965,x,y-.05,z,.68,.44,.66)
        curl(k,hair,[[x,y,z],[x-.13*s,y-.69,z+.21],[x+.47*s,y-1.69,z+.57]],.75,.63)
      }
    }else if(hat&&hat!=='F'){
      // A cap with no opening at the back needs a low tie at the nape.
      const y=hat==='C'?3.32:4.74
      oval(0x244655,0,y,-5.59,1.33,1.05,.93)
      for(let i=-2;i<=2;i++)curl(k,i%2?gloss:hair,[
        [i*.39,y,-5.36],[i*.64,y+.13,-6.87],[i*.79,y-1.77,-7.94],
        [i*.76+.39,y-3.84,-8.12],[i*.51+1.26,y-5.81+.24*i,-7.38]
      ],.88,.82,[.25,1,-.51],[.41,1.11,1.02,.71,.05])
    }else{
      oval(0x244655,0,7.65,-6.31,1.49,1.48,.99)
      for(let i=-2;i<=2;i++)curl(k,i%2?gloss:hair,[
        [i*.41,7.64,-6.22],[i*.67,8.11,-7.96],[i*.8,6.44,-9.53],[i*.72+.63,3.54,-9.8],[i*.59+1.33,1.04+.3*i,-9.07]
      ],.91,.93,[.25,1,-.51],[.4,1.14,1.02,.7,.05])
    }
  }else if(hood){
    oval(hair,0,7.82,3.78,4.51,1.53,1.91)
    for(let i=-2;i<=2;i++){
      const x=i*1.62,z=5.31-.097*x*x
      swept([[x-.33,8.9,z-.71],[x-.26,7.45,z-.18],[x+.31,6.94,z],[x+.78,5.91+.31*sin(i*2.13),z-.24]],1.13,i===-1?gloss:hair)
    }
  }else{
    for(const s of [-1,1])swept([[s*1.1,8.8,4.21],[s*3.42,7.86,3.86],[s*5.31,6.03,1.97]],.93)
  }
}

// Cheek fullness, nose radius, muzzle depth, lip height, smile.
const profiles={
  B:[.721,1.061,1.04,1.828,.045],
  C:[.786,.822,.959,1.918,.305],
  D:[.744,1,1,1.88,.063],
  E:[.873,.917,1.045,1.591,-.036],
  F:[.709,.941,1.052,1.813,.129]
}

export function fitFace(k,id,base=false,custom=null,includeHair=true){
  const {oval,seam}=k
  const shape=custom?.shape??id,eyes=custom?.eyes??id,brows=custom?.brows??id
  const hairId=custom?.hair??id,mouthId=custom?.mouth??id,noseId=custom?.nose??id
  const [skin,warm,,,,lip]=tones[custom?.skin??id]
  const [hair,gloss]=hairTones(custom?.hairColor??tones[hairId][2])
  const iris=custom?.irisColor??tones[eyes][4]
  const [jaw,width]=form[shape],forehead=5.53
  const [cheek,,muzzle]=profiles[shape]
  const nose=profiles[noseId][1],mouthH=profiles[mouthId][3],smile=profiles[mouthId][4]
  const old=eyes==='D',hood=id==='E'&&!base
  const specs=custom?.glasses??hood,beard=custom?.beard??(id==='D')
  const freckles=custom?.freckles??(id==='C'||id==='F')
  const tune=key=>(custom?.[key]??0)/5
  const [,,spacing,radius,upper,lower,slope,,height]=form[eyes]
  const zoom=1+tune('eyeSize')*.248
  const space=spacing+tune('eyeGap')*.422
  // The medial corners stop short of the bridge, even for enlarged eyes.
  const span=min(space-.43,radius*zoom)
  const rise=upper*zoom,down=lower*zoom,tilt=slope+tune('eyeTilt')*.32
  const eye=clamp(height+tune('eyeY')*.558,3.64,4.99)
  const rake=form[brows][7]+tune('browTilt')*.386
  const rows=[[-.39,1.32,1.56,.58],[.02,jaw*.65,3.41,.61],[1,jaw,4.41,.5],
    [2.28,lerp(jaw,width,cheek),4.99*muzzle,.38],[3.53,width,5.26,.21],
    [4.7,width+.032,5.19,.12],[6.33,forehead,5.16,0],[7.81,5.24,4.89,-.09],
    [9.42,4.01,3.98,-.11],[10.22,2.02,2,-.12],[10.43,.12,.17,-.12]]
  const shell=new T.CatmullRomCurve3(rows.map(r=>V(...r.slice(0,3))))
  const sections=Array.from({length:41},(_,i)=>{
    const pt=shell.getPoint(i/40)
    const j=min(rows.length-2,Math.floor(i/4))
    return [pt.x,pt.y,pt.z,lerp(rows[j][3],rows[j+1][3],i/4-j)]
  })
  function front(x,y){
    let j=1
    while(j<40&&sections[j][0]<y)j++
    const [h,w,d,z]=sections[j-1],[a,b,c,e]=sections[j],t=(y-h)/(a-h)
    return lerp(z,e,t)+lerp(d,c,t)*sqrt(max(.004,1-(x/lerp(w,b,t))**2))
  }
  k.type(fabric.matte)
  const face=grid(k.master?84:56,40,(u,v)=>{
    const [y,w,d,z]=sections[Math.round(v*40)],a=(u-.5)*2*PI
    return [w*sin(a),y,z+d*cos(a)]
  })
  // Soft colour at the cheekbone and temples, baked into the skin.
  // No face decals to stretch when turning the head.
  k.add(face,skin)
  const col=face.attributes.color,pos=face.attributes.position
  const flesh=new T.Color(skin),blush=new T.Color(warm),tone=new T.Color()
  for(let i=0;i<pos.count;i++){
    const x=abs(pos.getX(i)),y=pos.getY(i),z=pos.getZ(i)
    const flush=Math.exp(-((x-2.86)**2*.68+(y-3.06)**2*1.33))*min(1,max(0,z*.45))
    const edge=.17*(1-min(1,max(0,(y+.14)*.79)))
    tone.copy(flesh).lerp(blush,.27*flush+edge)
    col.setXYZ(i,tone.r,tone.g,tone.b)
  }
  oval(skin,0,-.17,-.08,2.29,1.42,2.17)
  const ink=old?0x302422:0x281e24
  const browColor=custom?tint(hair,ink,.25):hair
  const browThickness=custom?{B:.191,C:.132,D:.297,E:.174,F:.201}[brows]:
    old?.303:id==='C'?.148:.192
  const lidThickness=(old?.145:.113)*sqrt(zoom)
  const contour=[-.999,-.7,-.34,0,.38,.71,.999]
  const exponent=custom?{B:.64,C:.62,D:.75,E:.87,F:.69}[eyes]:.69
  const arcAt=t=>pow(max(0,1-t*t),exponent)
  const arch={B:.067,C:.327,D:.117,E:.145,F:.18}[brows]
  const offset={B:1.127,C:1.176,D:1.028,E:1.202,F:1.155}[brows]
  const hairline={B:6.149,C:6.684,D:6.777,E:5.883,F:6.091}[hood?'E':hairId]
  for(const s of [-1,1]){
    if(!hood){
      const x=s*(width-.17)
      oval(warm,x,3.32,-.08,1.035,1.35,.89,-.27*s)
      oval(skin,x,3.44,.11,1.01,1.29,.92,-.27*s)
      oval(warm,x+s*.31,3.5,.858,.48,.72,.20,-.29*s)
      oval(skin,x+s*.17,3.17,.935,.29,.32,.173)
    }
    // The corners of the almond are stitched flush to the cheek. Iris
    // patches are clipped analytically to each aperture, with no decals.
    function point(t,v,bias=0){
      const arc=arcAt(t),x=s*(space+t*span)
      const y=eye+tilt*t+arc*lerp(-down,rise,v)
      return [x,y,front(x,y)+.044+arc*(.06+.1*4*v*(1-v))+bias]
    }
    const patch=(c,fn)=>k.add(grid(26,8,fn,s<0),c)
    patch(old?0xe0c4a3:0xffedd4,(u,v)=>point(1.994*u-.997,v))
    const pupil=(tone,r,h,depth)=>patch(tone,(u,v)=>{
      const a=1.9998*u-.9999,t=a*r-.064
      const d=Math.min(.5,h*sqrt(max(0,1-a*a)))
      return point(t,.5+d*(2*v-1),depth)
    })
    const irisWidth=custom?{B:.49,C:.523,D:.43,E:.464,F:.441}[eyes]:old?.45:.53
    pupil(iris,irisWidth,.79,.024)
    pupil(ink,custom?irisWidth*.593:old?.32:.376,.648,.042)
    const glint=point(-.053-s*.158,.742,.058)
    oval(old?0xa48366:0xcfb9a2,...glint,.066*zoom,.057*zoom,.027)
    curl(k,ink,contour.map(t=>point(t,1,.062)),lidThickness,.108,[0,0,1],[.42,1.04,.98,.47])
    curl(k,old?gloss:lip,contour.map(t=>point(t,.01,.038)),.051,.059)

    // Move the entire arch when just one end meets a lash or the fringe.
    // A per-point clamp alone can make the eyebrow double back on itself.
    const lift=t=>{
      if(!custom)return eye+(old?.951:1.214)+rake*t+.142*(1-t*t)+(id==='F'?s*.102:0)
      const peak=brows==='F'?1-abs(t-.36):1-t*t
      return eye+offset+tune('browY')*.511+rake*t+arch*peak+(brows==='F'?s*.154:0)
    }
    const lowerBound=t=>{
      const u=clamp((.118+t*(span+.125))/span,-1,1)
      return eye+tilt*u+arcAt(u)*rise+browThickness+lidThickness+.091
    }
    const floor=max(...contour.map(t=>lowerBound(t)-lift(t)))
    const ceiling=hairline-browThickness-max(...contour.map(lift))
    const correction=max(floor,min(0,ceiling))
    const brow=contour.map(t=>{
      const x=s*(space+.118+t*(span+.125))
      const y=custom?max(lowerBound(t),min(hairline-browThickness*.48,lift(t)+correction)):lift(t)
      return [x,y,front(x,y)+.066]
    })
    const browEnds=custom?{
      B:[.63,1,.96,.32],C:[.45,.99,.73,.05],D:[.79,1,.97,.21],
      E:[.27,.92,.98,.16],F:[.49,.99,.93,.04]
    }[brows]:[.67,1,.88,.17]
    curl(k,browColor,brow,browThickness,.144,[0,0,1],browEnds)
    if(old||eyes==='F'||eyes==='E'){
      const crease=[-.774,-.43,0,.43,.91].map(t=>{
        const [x,y]=point(t,1)
        const h=y+.216+.093*(1-t*t)
        return [x,h,front(x,h)+.026]
      })
      curl(k,warm,crease,.051,.037)
    }
    if(freckles){
      const dy=min(0,eye-down-abs(tilt)-3.51)
      for(const [x,y,r] of [[2.12,3.18,.081],[2.62,3.35,.098],[2.96,3.03,.065],[3.37,3.19,.066]])
        oval(0xb96d49,s*x,y+dy,front(x,y+dy)+.021,r,r,r)
    }
    if(old)for(const offset of [.72,1.03]){
      const h=eye-offset+min(0,tilt)
      const line=[2.32,2.88,3.21].map((x,i)=>{
        const u=x+space-1.896
        return [s*u,h+.06*i,front(u,h+.06*i)+.02]
      })
      curl(k,0xaf654b,line,.065,.044)
    }
  }
  if(custom){
    const tipY=min(3.128+.385*tune('noseY'),eye-.48)
    const bottom=sculptNose(k,noseId,1+.306*tune('noseSize'),tipY,eye,front,flesh,blush)
    const lips=sculptMouth(k,mouthId,1+.334*tune('mouthSize'),mouthH+.44*tune('mouthY'),
      smile+.409*tune('smile'),bottom,beard,front,lip,warm)
    if(beard)trimBeard(k,front,lips,bottom,hair,gloss,width,jaw)
  }else{
    // Original reference models keep their original proportions.
    k.form(skin,[[2.67,.29,.2,5.27],[2.92,old?.91:.59*nose,.54,5.34],
      [3.23,old?.94:.58*nose,old?.91:.67*nose,5.41],[3.68,.43,.43,5.29],[4.43,.315,.34,5.18],[5.1,.37,.24,5.04]])
    oval(warm,0,3.11,old?5.756:5.29+.341*nose,old?.88:.568*nose,.394*nose,old?.66:.49*nose)
    const mouth=[-1,-.67,0,.63,1].map(t=>{
      const x=t*(old?1.34:id==='E'?.827:1.136),y=mouthH+smile*t*t+(id==='F'?.238*t:.016*t)
      return [x,y,front(x,y)+.047]
    })
    curl(k,lip,mouth,.124,.113,[0,0,1],[.51,.92,1,.6])
  }
  if(!custom&&old){
    k.form(hair,[[-1.02,.7,1.11,2.09],[-.76,2.46,2.55,1.73],[-.03,4.01,3.38,1.64],
      [1.21,5.23,4.39,1.005],[1.51,5.311,4.19,.94]])
    for(const s of [-1,1]){
      curl(k,hair,[[s*5.51,4.39,1.49],[s*5.34,2.16,2.17],[s*4.51,1.46,3.2],[s*2.57,.44,4.14]],1.17,.75,[s*.61,0,.78],[.34,.88,1,.61])
      for(let i=0;i<4;i++){
        const x=s*(4.98-.94*i),z=2.53+.83*i
        curl(k,i===1?0x92806a:gloss,[[x,2.89-i*.38,z],[x,1.25-i*.39,z+.54],[x-s*.9,.1-.32*i,z-.29]],.54,.39)
      }
      for(let j=0;j<3;j++){
        const x=s*(.29+.518*j)
        curl(k,j===1?gloss:hair,[[x,1.461,4.86],[x*1.2,.58,5.31-j*.056],[x*1.11,-.28,4.82],[x*.96,-.85+.12*j,3.589]],.467,.336)
      }
      curl(k,0x594036,[[0,2.62,5.65],[s*.91,2.54,5.72],[s*1.85,2.23,5.34],[s*3.11,1.51,4.68]],.512,.37,[0,0,1],[.58,1,.92,.18])
    }
  }
  if(includeHair)coiffure(k,hood?'E':hairId,hair,gloss,base?null:id)
  if(specs&&custom)eyeglasses(k,eye,space,span,rise,down,tilt,width)
  else if(specs){
    const frame=0x413334
    for(const s of [-1,1]){
      k.add(new T.TorusGeometry(1.47,.125,8,52).rotateY(.158*s).translate(1.84*s,4.21,5.79),frame,fabric.metal)
      seam(frame,.128,[[3.21*s,4.35,5.57],[4.61*s,4.61,4.49],[5.63*s,4.85,1.3]])
      oval(0xd8a260,s*3.31,4.29,5.56,.154,.175,.16)
    }
    seam(frame,.126,[[-.39,4.22,6.04],[0,4.43,6.11],[.39,4.22,6.04]])
  }
}

// Width, projection, vertical reach, bridge width and alar fullness. The
// loft starts and ends just inside the sampled cheek, even on a narrow jaw.
const bridges={
  B:[.646,.733,.452,.328,.075],
  C:[.472,.559,.376,.244,.056],
  D:[.923,.942,.491,.387,.175],
  E:[.561,.637,.363,.288,.118],
  F:[.512,.879,.515,.204,.042]
}
function sculptNose(k,id,size,y,eye,front,skin,warm){
  const [w,d,h,root,wing]=bridges[id]
  const radius=w*size,depth=d*size,height=h*size
  const bottom=y-height,top=eye+.742
  const peak=id==='E'?.28:id==='F'?-.14:0
  const taper=min(1,(top-y)/(height*2.2))
  const sections=[
    [bottom,.27*radius,0],[y-.91*height,.6*radius,.29],[y-.69*height,.91*radius,.691],
    [y-.41*height,radius,.888],[y+peak*height,.946*radius,1],
    [y+.45*height,.832*radius,.887],[y+.791*height,.68*radius,.664],
    [y+1.12*height,.56*radius,.526],[y+1.39*height,.49*radius,.42],
    [lerp(y+1.39*height,top,.51),root,.207],[top,1.23*root,0]
  ]
  const n=k.master?28:18
  const surface=grid(n,(sections.length-1)*(k.master?3:2),(u,v)=>{
    const f=v*(sections.length-1),i=min(sections.length-2,Math.floor(f))
    const [a,b,c]=sections[i],[p,q,r]=sections[i+1],t=f-i
    const x=(u*2-1)*lerp(b,q,t),level=lerp(a,p,t)
    const bell=pow(4*u*(1-u),.71)
    const nostril=wing*size*Math.exp(-((abs(u*2-1)-.756)**2*29+((level-y)/height+.392)**2*4))
    const nose=depth*lerp(c,r,t)*bell+nostril*bell
    return [x,level,front(x,level)-.031+nose*lerp(1,taper,v*v)]
  })
  k.add(surface,skin.getHex(),fabric.matte)
  const col=surface.attributes.color,pos=surface.attributes.position,tone=new T.Color()
  for(let i=0;i<pos.count;i++){
    const t=(pos.getY(i)-y)/height,x=pos.getX(i)/radius
    const flush=.967*Math.exp(-((t+.24)**2*.987+x*x*.324))
    tone.copy(skin).lerp(warm,flush)
    col.setXYZ(i,tone.r,tone.g,tone.b)
  }
  return bottom
}

function sculptMouth(k,id,size,level,smile,noseBottom,beard,front,lip,warm){
  const [width,radius,curve]={
    B:[1.098,.102,.015],C:[1.201,.117,.014],D:[1.273,.167,.012],
    E:[.757,.112,.014],F:[1.065,.128,.244]
  }[id]
  const w=width*size,r=radius*sqrt(size)
  const centre=min(level,noseBottom-r-(beard?.337:.154))
  const at=t=>{
    const x=t*w
    const y=clamp(centre+smile*t*t+curve*t,1.019,noseBottom-r-.136+.594*x*x)
    return [x,y,front(x,y)+.046]
  }
  const contour=[-1,-.76,-.486,-.21,0,.21,.486,.76,1]
  const points=contour.map(at)
  curl(k,lip,points,r,.113,[0,0,1],[.53,.955,1,.962,.59])
  if(id==='C'||id==='D'){
    const lower=contour.map(t=>{
      const [x,h]=at(t*.79),y=h-r*1.1
      return [x,y,front(x,y)+.051]
    })
    curl(k,tint(lip,warm,.604),lower,r*.626,.099)
  }
  return {at,w,r,low:min(...points.map(p=>p[1]))-r}
}

// Trim the centre of the beard to the current lip and flare the corners into
// the natural jawline. The moustache grows around the chosen nose profile.
function trimBeard(k,front,lips,bottom,hair,gloss,width,jaw){
  const line=clamp(lips.low-.148,.69,1.536)
  const edge=front(0,line)+.248
  const side=jaw+.287
  const grey=tint(gloss,0xb49e8a,.342)
  k.form(hair,[[-1.018,.71,1.08,2.064],[-.734,2.383,2.624,1.684],
    [-.024,jaw*.811,3.375,1.649],[line*.71,side*.976,edge-1.16,1.087],
    [line,side,edge-.878,.878]])
  for(const s of [-1,1]){
    const cheek=[
      [s*(width-.16),4.13,1.419],[s*(width-.408),2.341,2.016],
      [s*(jaw-.36),1.332,3.066],[s*2.34,.47,4.038]
    ]
    curl(k,hair,cheek,1.092,.836,[s*.61,0,.78],[.36,.917,1,.62])
    for(let i=0;i<4;i++){
      const x=s*(jaw-.086-.891*i),z=2.371+.752*i
      curl(k,i===1?grey:gloss,[[x,2.784-i*.38,z],[x,1.129-i*.36,z+.53],
        [x-s*.9,.064-.289*i,z-.261]],.56,.421)
    }
    for(let i=0;i<3;i++){
      const x=s*(.294+.538*i)
      curl(k,i===1?gloss:hair,[[x,line-.01,edge-.127],[x*1.206,line*.438,edge+.065-i*.067],
        [x*1.124,-.266,4.838],[x*.91,-.819+.11*i,3.654]],.472,.342)
    }
    const centre=lips.at(0)[1]+lips.r
    const start=lerp(centre,bottom,.658)
    const end=max(centre,lips.at(s)[1]+lips.r)+.197
    const lock=(x,y)=>[x,y,front(x,y)+.211]
    const locks=[lock(-s*.073,start),lock(s*lips.w*.547,lerp(start,end,.374)+.068),
      lock(s*lips.w,end),[s*(lips.w+.791),line+.494,4.958],
      [s*(lips.w+1.412),line-.12,4.277]]
    curl(k,tint(hair,gloss,.472),locks,clamp((bottom-centre)*.618,.177,.481),.331,
      [0,0,1],[.663,.941,.657,1,.091])
  }
}

// Centre each frame on the pupil and leave room above the upper lash.
// A separate bridge reaches forward over the nose, with hinges at the rim.
function eyeglasses(k,y,space,span,rise,down,tilt,width){
  const frame=0x413334
  const rx=span+.385,ry=clamp(max(rise,down)+abs(tilt)*.462+.699,1.12,1.504)
  const x=max(space,rx+.269)
  const depth=6.075,turn=.176,dx=rx*cos(turn),dz=rx*sin(turn)
  k.type(fabric.metal)
  for(const s of [-1,1]){
    const rim=new T.TorusGeometry(rx,.11,8,k.master?64:42)
      .scale(1,ry/rx,1).rotateY(s*turn).translate(s*x,y,depth)
    k.add(rim,frame)
    k.seam(frame,.106,[[s*(x+dx),y,depth-dz],[s*(x+dx+.389),y,depth-dz-.139],
      [s*(width-.341),lerp(y,4.52,.37),4.161],[s*(width+.084),4.525,1.149],
      [s*(width+.069),4.331,-.087]])
    k.oval(0xd8a260,s*(x+dx),y,depth-dz,.149,.152,.146)
  }
  const gap=x-dx
  k.seam(frame,.115,[[-gap,y,depth+dz],[0,y+.216,depth+.595],[gap,y,depth+dz]])
}
