import * as T from 'three'
import {enabledCatch} from './catch-active.mjs'
import {SPRITES} from '../src/games/fishing/sprites.ts'

// In order, body plan, depth in thousandths of length, six swatches from
// the original sprite (back, flank, low flank, belly, fin, accent), markings.
// Each specimen is built in the round. Its two sides share the same markings.
const plates=`anchovy shoal 151 btswtw line
goby goby 216 dbtwtd sand
horse-mackerel jack 228 gGswyy shoulder
mackerel tuna 196 gGswgx waves
mullet shoal 226 gGswgl flutes
rockfish reef 338 dbBsBd cloud
red-seabream bream 378 drRsrb dots
seabass bass 278 gGswgd spots
yellowtail jack 239 bBswyy line
grouper reef 387 dbBwfd cloud
pale-chub shoal 174 bsSwfp chevron
dark-chub shoal 189 bbswfd line
skin-carp carp 278 dgGwfd scales
aucha-perch reef 302 dbBwfn spots
sweetfish trout 184 bBswby shoulder
catfish cat 204 dbBwfm smoke
mandarin-fish reef 329 bBBwfd rosette
golden-mandarin reef 352 bBBwfY rosette
crucian carp 344 dbBwfd scales
carp carp 305 dbBwfm scales
bluegill bream 422 dbbyfn bars
loach cat 117 dbbwbm line
snakehead long 217 dbBwfd rings
stream-minnow shoal 208 dbbwfd dots
lenok trout 237 bBBwfr spots
century-snakehead long 248 dbBwfg rings
rainbow-trout trout 232 bBBwfp rainbow
largemouth-bass bass 285 bBBwfd dash
smelt shoal 147 vlsSfs line
masu-salmon trout 222 bBBwfn parr
skygazer shoal 214 gsSwfg flutes
israeli-carp carp 362 bBBwfc coins
silver-king-trout trout 279 bBSwfY stars
blind-fish tetra 215 rpPwfr simple
crystal-fry tetra 173 fcClfl diamond
bat-catfish cat 255 vbBwmV rings
ember-carp carp 317 doOwry blaze
clownfish bream 389 ooooox clown
butterflyfish sail 487 yYYwyn mask
blue-damsel sail 369 nNNnyc line
mahi long 256 gGywgb spots
mudskipper goby 235 dbBwfs spots
grass-goby goby 191 dbtwTd bars
grenadier-anchovy shoal 165 bsSSby simple
king-croaker bass 287 dgGwry scales
bitterling tetra 325 vbBBpv dash
dark-sleeper goby 248 dbBwFd cloud
paradise-fish sail 315 bBBorr paradise
bullhead cat 221 bYywyb cloud
char trout 208 gGGoop spots
gold-minnow shoal 192 byYwfy line
spring-crucian carp 374 drRyfy bars
burbot long 190 dbBwbd cloud
snow-trout trout 243 bsSwbp stars
spring-tetra tetra 248 ccCscr neon
taimen trout 209 dbBwrR parr
snowwhite-taimen trout 255 sWwwiy stars
skipjack tuna 243 nNssNd flutes
amberjack jack 281 dgGwyd mask
black-rockfish reef 308 gbBggy bars
bluefin tuna 289 nNsSny finlets
greenling reef 271 dbBwfd bars
halfbeak long 124 dbBwfr simple
dace shoal 215 dbBwfr line
sand-gudgeon goby 184 bBBwfd spots
korean-piscivorous-chub shoal 235 dbBwfo chevron
medaka shoal 162 bBBwfn simple
koi carp 291 bbbbfr koi
korean-shiner shoal 228 bBBwfn line
spined-loach cat 125 dbbwfd spots
torrent-catfish cat 227 dbBwfd bars
slender-catfish cat 169 dbBwfd smoke
sculpin goby 249 dbBwfd cloud
golden-trout trout 239 dbBwfr rainbow
yellow-perch bass 304 bBBwfn bars
topmouth-gudgeon shoal 216 bBBwfn line
pike long 165 bBBwfy spots
silver-carp carp 321 dbBwfd simple
gar long 133 dbBwfd dots
stalactite-fish reef 273 dbBwfd bars
glowmoss-fish tetra 205 fbbwfg stars
ember-goby goby 212 fbBbfo blaze
amethyst-carp carp 313 dbBwfV diamond
gizzard-shad shoal 257 bBBwfn shoulder
big-eyed-herring shoal 217 bBBwfb simple
chum-salmon trout 246 gbBwfr parr
blue-tang sail 414 bBBnyn tang
parrotfish bream 349 bBBByp scales
needlefish long 111 bBBwfb simple
remora long 176 bBswfn line
napoleonfish bream 392 dbBBfy waves
giant-trevally jack 341 dbBwfd dots
chinese-minnow shoal 172 bBBwfn line
bichir long 172 dbBwfd bars
stickleback shoal 218 bBBwfr throat
arapaima long 211 bBBwfr scales
frost-minnow shoal 165 bBBwfn diamond
glacier-trout trout 235 dbBwfs stars
ice-catfish cat 207 dbBwfm stars
guppy tetra 195 bBBwpy guppy
neon-tetra tetra 224 cCbwfr neon
rainbowfish sail 289 bbgyfo rainbow
doctor-fish shoal 198 bBBwfn shoulder
arowana long 247 dbBwfr coins
scorpionfish reef 382 dbBwfd cloud
black-porgy bream 361 dbBwfd bars
rock-bream bream 401 bbbwfn bands
lake-minnow shoal 180 dbbwfd line
ladislavia shoal 164 dbbwfk dots
pungtungia carp 222 dbbwfk line
black-pungtungia carp 245 kdbwfk bars
liobagrus cat 204 kBbwfm cloud
kkuguri goby 162 dBbwfd sand
dark-bitterling tetra 344 kBbwvp dash
rock-gudgeon goby 205 dBbwfd bars
kawamebari bass 317 dBbwfd rosette
eoreumchi carp 266 dBbwfd spots
striped-loach cat 122 dbbwfk line
moon-eoreumchi carp 282 dBbwfy stars
filefish sail 435 dBbwfd sand
surfperch bream 373 dBbwfd bars
wrasse trout 264 ggbwfr line
rabbitfish bream 387 dBbwfd dots
damselfish sail 403 kBbwfk bands
opaleye bream 359 dBbwfw shoulder
eel-catfish cat 139 kBbwfy line
scribbled-filefish sail 412 kBbwfc waves
bulgyhead reef 366 hBbwfh cloud
kingfish jack 235 kBbwfy line
sevenband reef 358 dBbwfk bars
storm-kingfish jack 246 kBbwfy chevron
herring shoal 201 kBbwfb flutes
atka-mackerel bass 253 dBbwfd bars
sand-lance long 095 kBbwfw line
sandfish goby 211 dBbwfd sand
smelt-ice shoal 143 gbbwfw simple
pacific-cod bass 266 dBbwfm cloud
pollock bass 219 dBbwfd dash
sablefish bass 228 kBBwfk flutes`.split('\n').map(line=>line.split(' '))
const designs=new Map(plates.map(([id,plan,size,keys,pattern])=>[id,{plan,h:+size/2000,keys,pattern}]))
export const finfishIds=[...designs.keys()].filter(enabledCatch)

// Nose to tail wrist at tenth-length stations. Forehead slope, depth,
// flattening and the size of the caudal fork vary independently.
const shapes={
  shoal:[.54,.102,[0,.67,.89,.98,1,.97,.85,.68,.49,.27,.21]],
  jack:[.55,.164,[0,.63,.92,1,.99,.89,.73,.55,.34,.16,.12]],
  tuna:[.68,.154,[0,.54,.82,.95,1,.96,.81,.62,.39,.18,.105]],
  long:[.73,.028,[0,.52,.77,.89,.96,1,.97,.9,.76,.49,.29]],
  carp:[.53,.105,[0,.56,.81,.94,1,.97,.87,.72,.54,.35,.265]],
  trout:[.61,.065,[0,.64,.83,.95,1,.98,.89,.75,.57,.34,.23]],
  cat:[1.02,.025,[0,.81,.98,1,.91,.79,.67,.53,.43,.32,.25]],
  tetra:[.55,.101,[0,.75,.93,1,.98,.92,.8,.61,.43,.27,.21]],
  goby:[.86,.018,[0,.89,1,.99,.91,.81,.71,.6,.49,.355,.27]],
  reef:[.56,.026,[0,.66,.89,.97,1,.95,.85,.72,.53,.34,.246]],
  bream:[.42,.074,[0,.57,.81,.954,1,.966,.846,.74,.54,.29,.195]],
  sail:[.36,.045,[0,.59,.89,.995,1,.964,.86,.66,.44,.22,.145]],
  bass:[.61,.054,[0,.63,.835,.945,1,.96,.84,.72,.51,.29,.19]],
}
const {sin,cos,PI,abs,pow,sqrt,max,min}=Math,tau=PI*2
const {clamp,smoothstep,lerp}=T.MathUtils
const mix=(a,b,f)=>a.clone().lerp(b,clamp(f,0,1))
function curve(samples,t){
  const v=clamp(t,0,1)*(samples.length-1),i=Math.floor(v),a=v-i
  const b=samples[i],c=samples[i+1]??b
  const l=.5*(c-(samples[i-1]??b)),r=.5*((samples[i+2]??c)-b)
  return lerp(b,c,a*a*(3-2*a))+a*(1-a)*((1-a)*l-a*r)
}

// Grow all patches into a single indexed, vertex-coloured surface.
export function sculpt(legend=false){
  const positions=[],colors=[],indices=[],finishes=[]
  let surface=0
  function tag(type){surface=type}
  function grid(n,m,fn,flip=false,closed=false){
    const start=positions.length/3,stride=closed?m:m+1
    for(let i=0;i<=n;i++)for(let j=0;j<stride;j++){
      const [x,y,z,c]=fn(i/n,j/m)
      positions.push(x,y,z)
      colors.push(c.r,c.g,c.b)
      if(legend)finishes.push(surface)
      if(i&&j<m){
        const a=start+(i-1)*stride+j,b=a+stride,d=j+1===stride?a+1-stride:a+1,c=d+stride
        if(flip)indices.push(a,d,b,b,d,c)
        else indices.push(a,b,d,b,c,d)
      }
    }
  }
  function bead(col,[x,y,z],w,h=w,d=w,n=8){
    grid(Math.ceil(n*.63),n,(u,v)=>{
      const a=PI*(u-.5),b=tau*v
      return [x+w*cos(a)*sin(b),y+h*sin(a),z+d*cos(a)*cos(b),col]
    },true,true)
  }
  function vein(col,points,r,n=5){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    const sections=path.computeFrenetFrames(n,false)
    grid(n,5,(u,v)=>{
      const i=Math.round(u*n),s=r*(1-.76*u)
      const p=path.getPointAt(u).addScaledVector(sections.normals[i],s*cos(tau*v)).addScaledVector(sections.binormals[i],s*sin(tau*v))
      return [p.x,p.y,p.z,col]
    },true,true)
  }
  function finish(id){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    if(legend)g.setAttribute('finish',new T.Float32BufferAttribute(finishes,1))
    g.setIndex(indices)
    g.computeVertexNormals()
    const model=new T.Group()
    model.name=id
    const fish=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.39,metalness:.085}))
    model.add(fish)
    return model
  }
  return {grid,bead,vein,finish,tag}
}

export function finfish(id,detail=false){
  const spec=designs.get(id)
  if(!spec)throw new RangeError('Unknown finfish: '+id)
  if(heraldry.has(id))return legendary(id,spec.h,detail)
  const {plan,h,keys,pattern}=spec
  const {grid,bead,vein,finish}=sculpt()
  const palette=SPRITES['fish-'+id].palette
  const pigment=k=>new T.Color(palette[k])
  const [back,flank,low,belly,fin,accent]=[...keys].map(pigment)
  const ivory=new T.Color(0xfff9e8),iris=new T.Color(0xf3c978),ink=new T.Color(0x131a25)
  const [width,fork,stations]=shapes[plan]
  const guppy=id==='guppy',paradise=id==='paradise-fish',cat=plan==='cat',goby=plan==='goby'
  const reef=plan==='reef',tuna=plan==='tuna',jack=plan==='jack',sail=plan==='sail',long=plan==='long'
  const jaw=id==='gar'?.162:id==='needlefish'?.217:id==='halfbeak'?.19:id==='pike'?.077:0
  const tailLength=guppy?.319:paradise?.294:jack||tuna?.204:long?.149:.192
  const span=1-tailLength-jaw,X=t=>-.5+jaw+span*t
  const bump=(t,x,r)=>Math.exp(-(((t-x)/r)**2))
  const hook=['arowana','skygazer','chum-salmon','largemouth-bass'].includes(id)
  const filefish=id.endsWith('filefish'),cod=id==='pacific-cod'||id==='pollock'
  const hump=id==='bulgyhead'||id==='napoleonfish'||id==='mahi'
  const beak=filefish||id==='parrotfish'||id==='butterflyfish'
  const nose=h*(hook?.32:beak?-.35:cat||goby?-.04:plan==='carp'?-.31:hump?-.38:-.14)
  function depth(t){
    const snub=(goby||cat||hump||id==='clownfish'||id==='parrotfish')
    const blunt=snub?.35:reef||hook?.49:.62
    const crown=(hump?.166*bump(t,.215,.128):0)+(filefish?-.37*bump(t,.138,.138):id==='butterflyfish'?-.234*bump(t,.101,.114):0)
    return h*(t<.099?stations[1]*pow(max(0,t*10),blunt):curve(stations,t))*(1+crown)
  }
  function mid(t){
    return nose*bump(t,0,.172)+(hump?.175:plan==='carp'?.114:goby||cat?-.062:.034)*h*sin(PI*t)
      +(hump?.235*h*bump(t,.21,.138):0)
  }
  const breadth=t=>depth(t)*width*(1+(cat||goby?.4:.1)*bump(t,.154,.14)-.29*t)
  const outer=(t,f,s,pad=0)=>[X(t),mid(t)+depth(t)*f,s*(breadth(t)*sqrt(max(0,1-f*f))+pad)]
  const dark=mix(back,ink,.48),bright=mix(fin,ivory,.44)
  function pigmentAt(t,y){
    let c=mix(mix(flank,back,smoothstep(y,.1,.92)),low,1-smoothstep(y,-.44,.38))
    const dog=pattern==='clown',wave=sin(t*25+1.1*sin(y*7))
    const band=(x,w)=>1-smoothstep(abs(y-x),w,w+.08)
    if(dog)c.copy(flank)
    else c.lerp(belly,1-smoothstep(y,-.93,-.36))
    switch(pattern){
      case 'waves':
        c.lerp(accent,.78*smoothstep(sin(t*69+1.1*sin(8*y)),.05,.92)*smoothstep(y,id==='mackerel'?.08:-.65,.5))
        break
      case 'line': case 'rainbow': case 'neon':
        if(pattern==='neon'){
          c.lerp(accent,(1-smoothstep(y,-.34,.02))*smoothstep(t,.24,.53))
          c.lerp(pigment('c'),band(.105,.127))
        }else c.lerp(accent,band(.022+.053*sin(t*6),pattern==='rainbow'?.159:.082)*.98)
        break
      case 'flutes':
        c.lerp(accent,.68*smoothstep(cos(y*20),.24,.97)*(1-smoothstep(y,.06,.51)))
        break
      case 'bands':case 'bars':case 'parr':case 'chevron':case 'cloud':
        {
          const bars=pattern==='bands',dots=pattern==='parr',camouflage=pattern==='cloud'
          const w=sin((t+(bars?-.043*y:dots?0:pattern==='chevron'?.066*abs(y):.022*wave))*(bars?40:48))
          const mask=dots?band(0,.28):bars?1:smoothstep(y,-.84,.25)
          c.lerp(camouflage?dark:accent,(bars?.99:.76)*mask*smoothstep(w,bars?-.2:-.46,.52)*(bars?1:smoothstep(t,.105,.35)))
        }
        break
      case 'dash':c.lerp(accent,band(-.04,.16)*(.74+.25*wave));break
      case 'mask':
        if(jack)c.lerp(accent,1-smoothstep(abs(t-.16+.102*y),.06,.101))
        else c.lerp(accent,1-smoothstep(abs(t-.18+.069*y),.038,.085))
        break
      case 'throat':c.lerp(accent,(1-smoothstep(t,.19,.52))*(1-smoothstep(y,-.6,.0)));break
      case 'paradise':c.lerp(accent,smoothstep(sin(t*49+.8*y),-.25,.51)*.92);break
      case 'tang':
        c.lerp(flank,1)
        c.lerp(accent,max(smoothstep(y,.29,.47),band(.04+.233*cos(6*t),.131)*smoothstep(t,.27,.47)))
        break
      case 'clown':{
        const edge=min(abs(t-.249+.036*y),abs(t-.527-.051*cos(3*y)),abs(t-.863+.016*y))
        c.lerp(ink,1-smoothstep(edge,.062,.075))
        c.lerp(ivory,1-smoothstep(edge,.045,.056))
        break
      }

      case 'blaze':
        c.lerp(accent,smoothstep(.14*wave+.2*sin(t*41)-abs(y-.09),-.12,.02))
        break
      case 'smoke':c.lerp(accent,.25*smoothstep(wave,.2,1));break
      case 'guppy':c.lerp(pigment('o'),smoothstep(wave,-.2,.74));break
    }
    if(id==='blue-damsel')c.lerp(accent,band(.65,.07))
    return c
  }
  // Carry mesh rings along white-band boundaries instead of letting the
  // topography of a regular grid stair-step across a high-contrast stripe.
  const vivid=['bands','waves','paradise','tang','neon'].includes(pattern)
  grid(pattern==='clown'?76:vivid?84:46,vivid||pattern==='clown'?38:28,(u,v)=>{
    const y=sin(tau*v)
    let t=u
    if(pattern==='clown'){
      const a=.249-.036*y,b=.527+.051*cos(3*y),c=.863-.016*y
      const stations=[0,a-.089,a-.078,a-.061,a-.044,a,a+.044,a+.061,a+.078,a+.089,
        b-.089,b-.078,b-.061,b-.044,b,b+.044,b+.061,b+.078,b+.089,
        c-.089,c-.078,c-.061,c-.044,c,c+.044,c+.061,c+.078,c+.089,1]
      const p=u*19
      // Give the first and last stations extra samples near the mouth.
      if(p<4)t=stations[1]*pow(p/4,1.36)
      else{
        const z=(p-4)*27/15+1,l=Math.min(27,Math.floor(z))
        t=lerp(stations[l],stations[l+1],z-l)
      }
    }
    return [X(t),mid(t)+depth(t)*y,breadth(t)*cos(tau*v),pigmentAt(t,y)]
  },false,true)
  grid(1,28,(u,v)=>[X(1),mid(1)+u*depth(1)*sin(tau*v),u*breadth(1)*cos(tau*v),fin],true,true)

  if(pattern==='koi'){
    // Patches follow the actual flank and bridge the backbone continuously.
    const patches=[
      [.128,1.47,.106,1.06,accent],[.367,1.04,.154,1.39,accent],
      [.604,1.77,.092,1.44,pigment('n')],[.783,1.59,.086,2.33,accent],
      [.457,-.6,.087,.65,pigment('n')],[.281,2.9,.061,.53,pigment('n')],
      [.604,-.35,.076,.51,accent],[.505,3.54,.075,.62,accent],
    ]
    for(const [a,b,rx,ry,tint] of patches){
      grid(5,23,(u,v)=>{
        const r=u*(.91+.112*sin(tau*v*3+b)+.053*cos(tau*v*7+a))
        const t=a+rx*r*cos(tau*v),angle=b+ry*r*sin(tau*v)
        return [X(t),mid(t)+(depth(t)+.002)*sin(angle),(breadth(t)+.002)*cos(angle),tint]
      },false,true)
    }
  }

  // Hollow leading rays and a rippled web. A closed cross section around
  // every ray gives the dorsal and caudal fins a glancing edge from above.
  function blade(n,fn,color=fin,thick=.01,trim=bright){
    grid(n,10,(u,v)=>{
      const t=.5-.5*cos(tau*v)
      const [x,y,z]=fn(u,t)
      const ridge=.66+.33*cos(u*tau*n/3)
      const width=sin(tau*v)*thick*ridge*sin(u*PI)
      let c=mix(color,trim,(.079+.186*t)*ridge+.16*t)
      if(t>.96||u===0||u===1)c=mix(color,pattern==='clown'?ink:dark,pattern==='clown'?.92:.37)
      if(guppy&&n>15)c=mix(accent,pigment('P'),smoothstep(sin(26*u+3*t),-.6,.39))
      return [x,y,z+width,c]
    },false,true)
  }
  const broad=pattern==='clown'||cat||goby||long||reef
  const tailH=guppy?.191:paradise?.196:max(.069,h*(long?1.15:jack||tuna?1.28:plan==='shoal'?1.44:broad?.733:.887))
  const tailTint=id==='blue-tang'||id==='mahi'||id==='amberjack'?pigment('y'):fin
  blade(22,(v,t)=>{
    const f=1-v*2,q=abs(f)
    const end=broad?.499-.049*q*q:.502-(tuna||jack?.835:1)*fork*(1-pow(q,1.54))-.014*pow(q,12)
    const st=.908+.044*q
    const z=.012*t*sin(f*3)+t*t*.005*cos(f*19)
    const sweep=(jack||tuna?.014:.038)*sin(t*PI)*q
    return [lerp(X(st),end,t)-sweep,lerp(mid(st)+depth(st)*.91*f,tailH*f,t),z]
  },tailTint,.015,accent)
  function crest(a,b,rise,lean,spines=0,under=false,color=fin){
    const sign=under?-1:1,n=spines?spines*2:12
    blade(n,(q,t)=>{
      const u=under?1-q:q
      const k=lerp(a,b,u),root=outer(k,sign*.82,1)[1]
      const spikes=spines?(.81-.19*cos(u*tau*spines)):.96
      const arc=pow(max(0,sin(u*PI)),.47)*lerp(1.29,.69,u)
      return [X(k)+lean*t*pow(max(0,sin(u*PI)),.5),root+t*sign*(depth(k)*.18+rise*spikes*arc),0]
    },color,min(.016,h*.118),bright)
  }
  const height=clamp(h*.63,.048,.104)
  if(filefish){
    crest(.284,.344,.176,.054,1)
    crest(.512,.877,.075,.053)
  }else if(cod){
    for(const t of [.264,.483,.701])crest(t,t+.175,height*(1.14-t*.55),.042)
    vein(belly,[outer(.074,-.91,1),[-.46,nose-.104,0],[-.473,nose-(id==='pollock'?.118:.157),0]],.004)
  }else if(id==='bichir'||id==='stickleback'||id==='stalactite-fish'){
    const n=id==='stickleback'?3:8
    for(let i=0;i<n;i++)crest(.26+i*.58/n,.26+(i+1)*.58/n,height*(1.24-.38*i/n),.027,1)
  }else if(tuna||jack){
    crest(.274,.508,height*1.25,.019,1)
    crest(.554,.761,height*1.07,.064)
  }else if(reef||goby||plan==='bass'){
    crest(.247,.559,height*(reef?1.13:1),.038,reef?8:goby?4:2)
    crest(.538,.822,height*(goby?.81:.71),.051,reef?5:0)
  }else if(long||sail){
    crest(id==='mahi'?.17:id==='pike'||id==='gar'||id==='arowana'?.68:.249,.913,height*(sail?1.26:.66),sail?.069:.042,paradise?9:0)
  }else if(cat){
    crest(.276,.433,height,.063)
    if(id==='bullhead')crest(.607,.884,height*.66,.044)
  }else if(plan==='bream'||plan==='carp'){
    crest(hump?.189:.265,.848,height*.93,.063,plan==='bream'&&!['parrotfish','clownfish'].includes(id)?10:0)
  }else{
    crest(.392,.658,height,.072)
    if(plan==='trout'||plan==='tetra')crest(.78,.87,.026,.023)
  }
  crest(cat?.39:sail?.35:.603,cat?.948:tuna?.763:.862,height*(sail?1.12:.82),.057,0,true)
  if(tuna)for(let i=0;i<5;i++){
    const k=.762+.039*i
    for(const under of [true,false])crest(k,k+.04,.029-i*.003,.024,0,under,accent)
  }

  const eyeX=cat?.128:goby?.12:id==='butterflyfish'?.156:.158
  const eyeY=id==='mudskipper'?.919:goby?.61:cat?.256:.299
  const eyeR=clamp(h*.204,.019,.031)*(id==='big-eyed-herring'||id==='medaka'||id==='mudskipper'?1.41:cat?.72:1)
  const jawColor=mix(belly,iris,.35)
  for(const s of [-1,1]){
    // Pectoral fan anchored behind the gill cover with a curved leading edge.
    const length=goby||id==='bat-catfish'?.202:jack||id==='bluefin'?.219:.139
    const spread=cat||goby?.109:.053
    blade(10,(q,t)=>{
      const u=.5-q,r=outer(.296,-.15+.63*u,s)
      return [r[0]+length*t*(1-1.9*u*u+.54*u),r[1]+t*(u*.028-h*(jack?.06:.33)),r[2]+s*(pow(t,1.6)*spread-.009)]
    },fin,.011,bright)
    blade(7,(q,t)=>{
      const u=1-q,p=outer(.431+.074*u,-.813,s)
      return [p[0]+.086*t*(1-u*.42),p[1]-height*(.98-.4*u)*t,p[2]+s*.034*t]
    },fin,.008)
    // Gill cover and jaw hinge lie along the flank, not flat planes.
    const arc=[.61,.33,.04,-.25,-.55,-.78].map(y=>outer(.278-.073*y*y,y,s,.0004))
    vein(dark,arc,.0048)
    if(id!=='blind-fish'){
      const [x,y,z]=outer(eyeX,eyeY,s)
      const r=eyeR
      bead(dark,[x,y,z],r*1.19,r*1.19,r*.64,12)
      bead(id==='bat-catfish'?pigment('e'):mix(iris,ivory,.46),[x,y,z+s*r*.264],r,r,.61*r,12)
      bead(ink,[x-r*.104,y,z+s*r*.516],r*.699,r*.733,.575*r,12)
      bead(ivory,[x-r*.331,y+r*.288,z+s*r*1.029],r*.177,r*.177,r*.152)
    }
    const mouthEnd=hook?.213:reef||cat||long?.17:beak?.073:.103
    const lip=[0,.08,.23,.57,1].map(t=>outer(.0001+t*mouthEnd,-.24+.142*t+.124*cos(PI*t),s,.0016))
    if(!jaw&&(beak||reef||hook||hump||plan==='carp')){
      const tint=beak?ivory:mix(flank,belly,.29)
      vein(tint,lip.map(([x,y,z])=>[x-.001,y-.0065,z]),clamp(h*.083,.006,.014))
      vein(mix(tint,flank,.77),lip.map(([x,y,z])=>[x,y+.005,z]),clamp(h*.051,.003,.008))
    }
    vein(dark,lip,reef||hook||beak?.0058:.0047)
    if(cat||['carp','koi','arowana','burbot','amethyst-carp','ember-carp'].includes(id)){
      const reach=cat?.196:.069
      vein(jawColor,[outer(.039,-.17,s),[-.498,nose-.015,s*.069],[-.525,nose-.056,s*.088],[-.487+reach*.54,nose-reach*.64,s*.115]],.0062,9)
      if(cat)vein(flank,[outer(.067,.067,s),[-.48,nose+.021,s*.161],[-.386,nose+.009,s*.213],[-.218,nose-.123,s*.253]],.0069,9)
    }
    if(jaw){
      const gap=.008
      for(const dir of [-1,1]){
        if(id==='halfbeak'&&dir===1)continue
        const y=nose+dir*gap
        if(s===1){
          bead(dir===1?back:belly,[X(0)-jaw*.448,y,0],jaw*.55,.009,id==='pike'?.033:.012)
          if(id==='halfbeak')bead(pigment('r'),[-.475,y,0],.025,.0094,.011)
        }
      }
    }
    if(pattern==='shoulder'||id==='bluegill'||id==='sweetfish'){
      bead(accent,outer(.305,.27,s,.001),.024,.029,.009)
    }
    if(pattern==='mask'&&!jack){
      bead(ink,outer(.66,.287,s,.002),.059,.064,.021,12)
      bead(iris,outer(.66,.287,s,.019),.034,.037,.009,12)
    }
    // Fine markings are conformed to curved flank patches so they survive
    // steep viewing angles. No billboards, UV maps or projected sprites.
    const mark=['spots','rosette','dots','stars','diamond','scales','coins','rings','sand','rainbow','parr','cloud'].includes(pattern)
    if(mark){
      const scales=pattern==='scales'||pattern==='coins',ring=pattern==='rings'||pattern==='rosette'
      const n=ring?6:pattern==='coins'?5:9
      const bands=ring||pattern==='coins'?2:3
      for(let j=0;j<bands;j++)for(let i=0;i<n;i++){
        const phase=sin(i*3.83+j*6.117)
        const t=.319+((i+.49*(j%2))/(n-.12))*.568
        const y=ring?j*.651-.285+.105*phase:scales?j*.394-.323:-.32+.415*j+.154*phase
        const size=ring?.036+.007*phase:scales?.024:.012+.005*phase
        const sy=ring?.272:scales?.19:min(.196,size/h)
        const color=pattern==='parr'?pigment('r'):id==='rainbow-trout'?dark:scales?mix(flank,accent,.54):accent
        grid(2,pattern==='diamond'?4:8,(u,v)=>{
          const r=ring?(.39+u*.61)*(1+.173*sin(3*tau*v+6*phase)):scales?.37+.63*u:u
          const a=scales?PI*(v-.5):tau*v
          return [...outer(t+r*size*cos(a),clamp(y+r*sy*sin(a),-.9,.939),s,.0022),
            mix(color,scales?ivory:flank,u*(scales?.55:.21))]
        },s<0,!scales)
      }
    }
  }
  if(id==='remora'){
    bead(dark,[X(.172),mid(.172)+depth(.172),0],.088,.019,.035)
    for(let i=-4;i<5;i++)bead(low,[X(.172)+i*.016,mid(.172)+depth(.172)+.015,0],.004,.004,.026)
  }
  return finish(id)
}

// Legend shapes use a measured back and throat profile instead of scaling
// a common spindle. Each swatch set starts from the original sprite.
const heraldry=new Map([
  ['moon-eoreumchi',.65,-.14,.807,[0,.51,.8,.956,1,.941,.812,.653,.47,.34,.25],'dBbwfy',0xfff5a4,0x353468],
  ['storm-kingfish',.67,.036,.754,[0,.56,.798,.924,1,.978,.84,.676,.458,.306,.18],'kBbwly',0xffec7d,0x142757],
  // id, half-width/depth, lip height, caudal root, cross sections, pigment keys, trim, shadows
  ['grouper',.62,-.04,.791,[0,.665,.91,1,1,.962,.831,.648,.472,.319,.278],'dbBwfm',0xffca82,0x412431],
  ['golden-mandarin',.51,.092,.803,[0,.525,.826,.945,1,.971,.827,.688,.509,.337,.232],'dbBwfY',0xfff090,0xa33f0c],
  ['century-snakehead',.88,.039,.815,[0,.767,.878,.947,.978,1,.938,.855,.745,.529,.414],'dbBwfS',0xa8ff96,0x081c24],
  ['silver-king-trout',.605,-.064,.816,[0,.582,.824,.951,1,.962,.851,.718,.583,.389,.282],'bBSwfp',0xfff5d4,0x274279],
  ['king-croaker',.62,-.245,.809,[0,.751,.904,1,.956,.883,.794,.659,.503,.341,.263],'dgGwry',0xfff599,0x9e341e],
  ['snowwhite-taimen',.671,.045,.768,[0,.472,.687,.813,.927,1,.983,.814,.578,.327,.222],'sWwwiI',0xdaffff,0x1466a6],
].map(([id,...style])=>[id,style]))

function legendary(id,h,fine){
  const {tag,grid,vein,bead,finish}=sculpt(true)
  const [width,jaw,span,stations,keys,shine,shadow]=heraldry.get(id)
  const palette=SPRITES['fish-'+id].palette,color=x=>new T.Color(x)
  const [back,flank,low,belly,fin,accent]=[...keys].map(key=>color(palette[key]))
  const gilt=color(shine),dark=color(shadow),ink=color(0x0b1122),white=color(0xfffdf0)
  const rock=id==='grouper',sun=id==='golden-mandarin',moss=id==='century-snakehead'
  const rose=id==='silver-king-trout'||id==='moon-eoreumchi',fire=id==='king-croaker',ice=id==='snowwhite-taimen'||id==='storm-kingfish'
  const silver=rose||ice,reef=rock||sun
  const gold=sun||fire?1:2
  const X=t=>-.5+t*span
  const bell=(x,r)=>Math.exp(-((x/r)**2))
  const mid=t=>h*(jaw*bell(t,.142)+(rock?.145:sun?.134:fire?.13:moss?-.075:.079)*sin(PI*t)
    +(sun?.19:rock?.096:0)*bell(t-.356,.159)-(ice?.073:0)*bell(t-.17,.13))
  const depth=t=>h*(t<.1?stations[1]*pow(max(0,t)*10,moss?.345:rock||fire?.44:.583):curve(stations,t))
  const breadth=t=>depth(t)*width*(1+(moss?.27:.064)*bell(t-.126,.136)-.29*t)
  // Conform accessories to the changing elliptical section, including the
  // narrowing caudal peduncle, instead of projecting details onto a side plane.
  const skin=(t,a,s,off=0)=>[X(t),mid(t)+(depth(t)+off)*sin(a),s*(breadth(t)+off)*cos(a)]
  const outer=(t,y,s,off)=>skin(t,Math.asin(clamp(y,-1,1)),s,off)
  const hue=(t,y)=>{
    const wave=sin(7*y+17*t)
    const base=mix(flank,low,1-smoothstep(y,-.34,.28))
    base.lerp(mix(back,dark,silver?.55:.36),smoothstep(y,.02,.933))
    base.lerp(belly,1-smoothstep(y,-.88,-.424))
    const band=(f,d)=>smoothstep(cos(f),d,.87)*smoothstep(y,-.65,.08)*smoothstep(t,.155,.35)
    if(rock)base.lerp(dark,band(34*t+.58*wave+1.19*y,.12)*.88)
    if(moss){
      base.lerp(dark,band(39*t-2.28*abs(y)+.42*wave,-.35))
      base.lerp(color(palette.g),bell(y-.123-.04*wave,.141)*.64)
    }
    if(rose)base.lerp(mix(accent,color(0xe97193),.4),bell(y+.02-.076*sin(7*t),.278)*smoothstep(t,.14,.34))
    if(ice)base.lerp(fin,smoothstep(y,.21,.874)*(.43+.17*wave))
    if(fire)base.lerp(dark,band(49*t-5*y,.31)*.50)
    if(sun)base.lerp(dark,band(45*t+wave,.43)*.46)
    return base
  }
  grid(fine?72:48,fine?40:26,(t,v)=>{
    const a=tau*v
    return [...skin(t,a,1),hue(t,sin(a))]
  },false,true)
  grid(1,fine?40:26,(u,v)=>[X(1),mid(1)+u*depth(1)*sin(tau*v),u*breadth(1)*cos(tau*v),fin],true,true)

  // Scale tiles follow local meridians. Overlap the next row by a third,
  // tuck the leading edge under the preceding row, curl and polish the rim.
  const rows=fine?(reef?10:8):6,cols=fine?(moss||rock?17:23):14
  for(const s of [-1,1]){
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const a0=(j+.5)*2.45/rows-1.074
      const lost=.094*max(0,-a0)
      const start=.296-.049*a0*a0+lost
      const delta=(.951-start)/cols
      const t0=start+delta*(i+.47*(j%2))
      const phase=sin(37*j+2.8*i)+.37*cos(j*6+i)
      const angle=a0+.049*sin(5*t0-.47)
      const caustic=(i+3*j)%13===1
      const gleam=caustic?.372:.067
      const dye=hue(t0,sin(angle))
      dye.multiplyScalar(.86+.103*phase)
      if(rock&&caustic)dye.lerp(accent,.55)
      if(moss&&caustic)dye.lerp(gilt,.55)
      if(ice&&j>rows/2&&phase>.4)dye.lerp(dark,.26)
      tag(caustic?5:gold)
      grid(fine?4:3,fine?6:4,(u,v)=>{
        // The tapered trailing edge is supported by the plate beneath it.
        const w=v*2-1,r=1-w*w
        const a=angle+w*1.412/rows
        const t=t0+delta*(-.18+u*(.952+.53*r)-.18*a)
        const relief=(.004+.0026*r)*(.42+.74*depth(t)/h)*(u-.186)
        let c=mix(dye,dark,.395*(1-u)+.11*w*w)
        if(u>.99)c=mix(dye,gilt,gleam+.115*r)
        return [...skin(t,a,s,relief),c]
      },s<0)
    }
    // Rosettes, jade eyespots and starry dorsal marks have their own relief
    // on the scale rows. Keep both flanks paired around the spine.
    for(let j=0;j<(reef||silver?3:1);j++)for(let i=0;i<(silver?12:6);i++){
      const f=sin(i*4.61+j*6.97)
      const t0=.353+(.483*(i+.426*(j%2)))/(silver?11:5)
      const a0=(silver?.247:rock||sun?-.28:.246)+j*(silver?.28:.484)+.09*f
      const size=(rock?.014:sun?.029:moss?.036:fire?.014:ice?.011:.0075)*(1+.238*f)
      const ring=sun||moss
      const tone=rock?ink:moss?color(palette.g):sun?dark:fire?gilt:ice?white:mix(ink,dark,.54)
      tag((i+j)%5===1?5:ring?1:ice||fire?2:6)
      // Fold the perimeter down and embed it into the flank. The stripes
      // stay attached in end-on views even over highly curved shoulders.
      grid(ring?5:2,fine?14:8,(u,v)=>{
        const theta=tau*v,shape=ice?1+.181*cos(4*theta):1+.137*sin(theta*3+f)
        const rad=(ring?curve([.418,.448,.592,.787,.976,1],u):u===.5?.892:u)*shape
        const t=t0+size*cos(theta)*rad
        const a=a0+size/h*1.185*rad*sin(theta)
        const c=ring?mix(tone,gilt,u>=.8?.674:u<=.21?.44:.028):tone
        const height=u===1||ring&&u===0?-.002:(.0061+sin(PI*u)*.00065)*(.46+depth(t)/h)
        return [...skin(t,a,s,height),c]
      },s<0,true)
    }
  }

  // A fluted membrane with a structural ray on each scallop and a bright
  // leading edge. The profile turns through a full section at the tip.
  const finBase=mix(fin,dark,fire?.27:ice||sun?.37:.44)
  const tip=moss?color(palette.g):fire?color(0xff9751):rock?accent:ice?color(0x58d8ff):rose?accent:gilt
  function fan(count,map,side,thick){
    const s=side??1
    const samples=fine?6:4
    tag(3)
    grid(samples*count,fine?16:10,(q,v)=>{
      const t=.5-.5*cos(tau*v),rib=.5+.5*cos(q*count*tau)
      const [x,y,z]=map(q,t)
      const c=mix(finBase,fin,.69*t+.29*rib)
      c.lerp(tip,.27*t*t+.19*rib)
      if(t>.93)c.lerp(gilt,.66)
      if(t>.71&&t<.91)c.lerp(dark,.48)
      const edge=sin(tau*v)*thick*(.43+.61*rib)*min(1,14*q,14*(1-q))
      return [x,y,z+s*edge,c]
    },s<0,true)
    for(let j=0;j<=count;j+=fine?1:2){
      const q=j/count
      tag(!j||j===count?1:gold)
      const bright=mix(fin,gilt,!j||j===count?.91:.58)
      for(const f of side||j===0||j===count?[s]:[-1,1]){
        const pts=[0,.18,.44,.72,.91,1].map(t=>{
          const [x,y,z]=map(q,t)
          return [x,y,z+f*thick*(j&&j<count?.97:0)*sqrt(4*t*(1-t))]
        })
        vein(bright,pts,thick*(!j?.566:.362),fine?9:5)
      }
    }
  }
  const rays=rock?10:moss?11:9
  fan(rays,(q,t)=>{
    const f=1-2*q,k=abs(f),st=.908+.037*k
    const height=h*(reef?.828:moss?.962:fire?1.038:ice?1.319:1.011)
    const scallop=1-cos(q*tau*rays)
    const recess=reef?.049*k*k:moss?.061*pow(k,2.5):fire?.041*bell(k-.54,.326):
      rose?.034*(1-k*k)+.022*pow(k,12):.081-.063*pow(k,1.41)
    const end=.506-recess-(ice?.014:rose?.003:.006)*scallop
    return [lerp(X(st),end,t)-.018*k*sin(t*PI),lerp(mid(st)+depth(st)*.889*f,height*f*(1-(ice?.046:0)*scallop),t),
      .026*t*sin(f*PI)+.005*t*t*sin(16*f)]
  },null,.011)
  function crest(first,last,rise,lean,rays,spikes,under=false){
    const d=under?-1:1
    fan(rays,(q,t)=>{
      const v=under?1-q:q,k=lerp(first,last,v)
      const tipHeight=pow(max(0,sin(PI*v)),.54)*lerp(1.46,.63,v)*(1-spikes*(1-cos(v*rays*tau)))
      const lift=.174*depth(k)+rise*tipHeight
      const x=X(k)+lean*t*pow(max(0,sin(v*PI)),.7)
      return [x,mid(k)+d*(.823*depth(k)+t*lift),.008*sin(v*7)*t]
    },null,.008)
  }
  if(reef||fire){
    crest(.247,.572,sun?.137:rock?.104:.114,sun?.041:.065,rock?7:6,.179)
    crest(.533,.829,sun?.088:.078,.062,7,.068)
  }else if(moss){
    crest(.237,.917,.078,.051,16,.079)
  }else{
    crest(ice?.321:.365,ice?.669:.626,ice?.137:.092,ice?.119:.054,7,ice?.146:.038)
    crest(.758,.864,ice?.056:.032,ice?.047:.023,3,ice?.092:.028)
  }
  crest(moss?.421:ice?.621:.588,.867,ice?.086:.077,ice?.078:.054,moss?12:6,ice?.102:.038,true)
  for(const s of [-1,1]){
    fan(6,(q,t)=>{
      const u=.5-q,p=outer(.316,-.18+.377*u,s)
      const arc=1-.274*q-.267*q*q+.124*sin(q*PI)-.032*(1-cos(6*q*tau))
      return [p[0]+t*(moss?.138:ice?.234:.178)*arc,p[1]-t*(.014+(ice?.046:.076)*q+.026*sin(PI*q))+.015*sin(t*PI),
        p[2]+s*(.079*pow(t,1.5)+.019*sin(PI*t)-.012)]
    },s,.007)
    fan(4,(q,t)=>{
      const p=outer(.413+.062*(1-q),-.813,s)
      return [p[0]+(.129-.053*(1-q))*t,p[1]-(.067+.037*q)*t,p[2]+s*(.068*t-.007)]
    },s,.006)
  }

  // Overlapping operculum and cheek, swept lip, orbit, iris and cornea.
  for(const s of [-1,1]){
    const edge=(v)=>.302-.086*v*v+.023*v
    const cheek=(u,v,off=0)=>{
      const y=1.53*v-.876,t=lerp(.127+.023*y,edge(y),u)
      return outer(t,y,s,.016*pow(max(0,sin(PI*v)),.8)*u+off)
    }
    tag(0)
    grid(fine?12:8,fine?20:12,(u,v)=>{
      const y=1.53*v-.876,c=hue(lerp(.127,edge(y),u),y)
      c.lerp(accent,(rose||fire?.51:.24)*bell(y+.08,.304))
      if(u>.899)c.lerp(gilt,.37)
      return [...cheek(u,v),c]
    },s<0)
    tag(6)
    const points=Array.from({length:11},(_,i)=>i/10)
    vein(mix(ink,dark,.42),points.map(v=>cheek(1,v,.0006)),.0057,13)
    tag(gold)
    vein(mix(gilt,accent,.35),points.map(v=>cheek(.92,v,.0031)),.005,13)
    tag(2)
    vein(mix(gilt,flank,.36),points.map(v=>cheek(.32+.31*sin(PI*v),v*.606,.002)),.004,9)
    const ex=rock?.151:moss?.139:.146,ey=moss?.452:sun?.372:.308
    const [x,y,z]=outer(ex,ey,s,.0026)
    const r=rock?.032:ice?.021:moss?.023:.026
    const iris=moss?gilt:silver?color(0x8de7ff):color(0xffcd64)
    const n=fine?20:12
    tag(6)
    bead(mix(dark,ink,.59),[x,y,z],r*1.249,r*1.19,r*.65,n)
    tag(1)
    bead(iris,[x,y,z+s*r*.269],r,r*.976,r*.609,n)
    tag(4)
    bead(ink,[x-r*.089,y,z+s*r*.544],r*.709,r*.747,r*.572,n)
    tag(5)
    bead(white,[x-r*.377,y+r*.312,z+s*r*1.036],r*.154,r*.149,r*.084)
    bead(iris,[x+r*.209,y-r*.33,z+s*r*.995],r*.073)
    tag(gold)
    const brow=points.map(v=>[x+r*(v*2.566-1.224),y+r*(.651+.531*sin(v*PI)+v*.263),z+s*r*(.18+.146*v-.61*(1-4*v*(1-v)))])
    vein(mix(flank,gilt,.58),brow,.0071,11)
    const hinge=rock?.217:fire?.115:sun?.173:moss?.204:ice?.203:.154
    const lip=points.map(v=>outer(hinge*v*v,-.228-.064*v+.098*cos(2*PI*v),s,v?.002:0))
    const flesh=rock?accent:mix(flank,belly,.53)
    tag(0)
    vein(flesh,lip.map(([x,y,z])=>[x-.002,y-.006,z]),reef||moss?.013:.008,12)
    vein(mix(flank,dark,.12),lip.map(([x,y,z])=>[x,y+.006,z]),.007,12)
    tag(6)
    vein(mix(ink,dark,.5),lip.map(([x,y,z])=>[x-.002,y,z+.003*s]),.0044,12)
    bead(dark,outer(.056,.273,s,.001),.0058,.0038,.0031)
  }
  return finish(id)
}
