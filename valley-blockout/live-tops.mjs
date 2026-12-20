// In workshop units, +Z faces forward. Sleeves, elbow and body are separate
// patterns so a coat follows the same cast and tool motion as the bare arm.
import * as T from 'three'
import {TOP_ART} from '../src/games/fishing/wearArt.ts'
import {fabric} from './angler-finish.mjs'

const {PI,sin,cos,abs,min,max}=Math
const TAU=2*PI,mix=(a,b,t)=>a+(b-a)*t
const sides=[-1,1],skin=0xffcca0,brass=0xe5ac57,silver=0xbfc8c6
// The windbreaker is integral to sprites.ts (PLAYER j/J/z) so TOP_ART has
// a null entry. Keep those three swatches without bundling every map sprite.
const original={body:'#eaa53c',shade:'#bf7a25',zip:'#fbf1d6'}
const blend=(a,b,t)=>new T.Color(a).lerp(new T.Color(b),t).getHex()

// Sample a closed sheet once, then separate the panels by dye. Keeping the
// same positions and normals at paint boundaries prevents cracks, floating
// decal layers and faceted edges on the checked shirts.
export function fabricSheet(k,rows,finish,dye,folds,divisions){
  const n=divisions*(k.master?2:1)
  const ys=[rows[0][0]],points=[],indices=[],dyes=new Map()
  for(let i=1;i<rows.length;i++){
    const low=rows[i-1][0],high=rows[i][0],steps=Math.ceil((high-low)*(k.master?3:1.5))
    for(let j=1;j<=steps;j++)ys.push(mix(low,high,j/steps))
  }
  function surface(a,y,lift=0){
    let i=1
    while(i<rows.length-1&&y>rows[i][0])i++
    const [bottom,x,z]=rows[i-1],[top,u,v]=rows[i]
    const t=(y-bottom)/(top-bottom),[ease,hem]=folds(a,y)
    return [(mix(x,u,t)+ease+lift)*sin(a),y+hem,(mix(z,v,t)+ease+lift)*cos(a)]
  }
  for(const [j,y] of ys.entries())for(let i=0;i<n;i++){
    points.push(...surface(i*TAU/n,y))
    if(!j)continue
    const a=j*n+i,b=j*n+(i+1)%n
    const color=dye((i+.5)*TAU/n,(ys[j-1]+y)*.5)
    if(!dyes.has(color))dyes.set(color,[])
    dyes.get(color).push(a-n,b-n,a,b-n,b,a)
    indices.push(a-n,b-n,a,b-n,b,a)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(indices);g.computeVertexNormals()
  if(dyes.size===1)k.add(g,dyes.keys().next().value,finish)
  else{
    const {position,normal}=g.attributes
    for(const [color,triangles] of dyes){
      const part=new T.BufferGeometry(),p=[],norm=[],local=new Map()
      part.setIndex(triangles.map(i=>{
        if(!local.has(i)){
          local.set(i,local.size)
          p.push(position.getX(i),position.getY(i),position.getZ(i))
          norm.push(normal.getX(i),normal.getY(i),normal.getZ(i))
        }
        return local.get(i)
      }))
      part.setAttribute('position',new T.Float32BufferAttribute(p,3))
      part.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
      k.add(part,color,finish)
    }
    g.dispose()
  }
  return surface
}

function dyeFor(art,side=0){
  if(side&&art.sleeve)return a=>art.sleeve[Number(sin(a)*side<-.75)]
  const {body,pattern,alt}=art
  if(!pattern)return ()=>body
  return (a,y)=>{
    // Continue horizontal stripes onto the shoulder in its rest position.
    const h=y+(side?8.02:0)
    const course=Math.floor(h/1.44)
    // Preserve both sprite shades on the inward-facing sleeve panels.
    const alternate=alt[Number(sin(a)*side<-.75)]
    if(pattern==='stripeH')return course&1?body:alternate
    if(pattern==='stripeV')return Math.floor(a*(side?6:16)/TAU+.5)&1?alternate:body
    const column=Math.floor(a*(side?6:16)/TAU)
    return (column+Math.floor(h/1.97))&1?alternate:body
  }
}

// Raised hems, pockets and lapels use the torso's angular coordinates.
function tailor(k,at){
  function panel(color,center,half,lo,hi,lift=.13,finish=fabric.knit,puff=.028){
    const n=k.master?16:8,m=Math.ceil((hi-lo)*(k.master?3:1.6))+2
    const p=[],tri=[]
    for(let j=0;j<=m;j++){
      const v=j/m,y=mix(lo,hi,v)
      const mid=typeof center==='number'?center:center(v)
      const width=typeof half==='number'?half:half(v)
      for(let i=0;i<=n;i++){
        const u=i/n*2-1,a=mid+width*u*(1-.065*(v*2-1)**8)
        const turn=max(u**8,(2*v-1)**8)
        p.push(...at(a,y,lift-.036*turn+puff*(1-u*u)*sin(v*PI)))
        if(i&&j){
          const d=j*(n+1)+i
          tri.push(d-n-2,d-n-1,d-1,d-n-1,d,d-1)
        }
      }
    }
    // Return the perimeter into the underlying shell, including thick flaps.
    const rim=[]
    for(let i=0;i<n;i++)rim.push(i)
    for(let j=0;j<m;j++)rim.push(j*(n+1)+n)
    for(let i=n;i>0;i--)rim.push(m*(n+1)+i)
    for(let j=m;j>0;j--)rim.push(j*(n+1))
    const base=p.length/3
    for(const [i,index] of rim.entries()){
      const a=base+2*i,b=base+2*((i+1)%rim.length)
      const [x,y,z]=p.slice(index*3,index*3+3)
      p.push(x,y,z,.85*x,y,.85*z)
      tri.push(a,a+1,b,b,a+1,b+1)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setIndex(tri);g.computeVertexNormals()
    k.add(g,color,finish)
  }
  function thread(color,radius,coords,finish=fabric.knit){
    k.type(finish)
    k.seam(color,radius,coords.map(c=>at(...c)))
  }
  function stud(a,y,color,z=.22,r=.2){
    k.add(new T.SphereGeometry(1,k.master?16:9,k.master?10:6)
      .scale(r,r,.12).rotateY(a).translate(...at(a,y,z)),color,fabric.metal)
  }
  return {at,panel,thread,stud}
}

function neckline(k,art,high=false){
  k.type(fabric.matte)
  k.form(skin,[[9.32,2.49,2.52],[10.46,2.79,2.82],[11.56,2.78,2.84],[12.3,3.05,3.11]])
  const trim=art.collar??art.shade
  k.type(fabric.knit)
  const h=high?1.02:0
  k.form(trim,[[9.55,3.66,3.52],[9.97,4.38,3.93],[10.33,4.27,3.78],
    [10.82+h,3.78,3.45],[11.02+h,3.52,3.34],[11.06+h,2.58,2.73]],.011)
}

function zipper(k,t,art){
  const {panel,thread,stud,at}=t
  panel(art.shade,0,.086,-1.03,10.23,.121)
  const zip=Array.from({length:16},(_,i)=>[0,mix(-1,10.1,i/15),.206])
  thread(art.zip,.156,zip,fabric.shell)
  stud(0,8.74,art.shade,.341,.29)
  k.type(fabric.metal)
  k.oval(art.zip,...at(.017,8.27,.434),.175,.444,.125,.16)
}

function stormCoat(k,t,art){
  const {thread,at}=t
  zipper(k,t,art)
  const edge=blend(art.body,art.zip,.44)
  // A rolled hood folds behind the neck with its lining open to the sky.
  k.type(fabric.shell)
  k.oval(art.body,0,7.65,-4.42,4.72,3.83,2.35)
  k.seam(art.shade,.09,[[0,7.48,-6.76],[0,6.46,-6.65],[0,5.37,-6.3],[0,4.36,-5.594]])
  k.oval(0x94572a,0,10.33,-5.04,3.69,1.36,1.27)
  k.seam(edge,.454,[[-4.37,10.15,-2.78],[-4.2,9.79,-4.98],[-2.77,8.64,-6.13],
    [0,7.78,-6.78],[2.77,8.64,-6.13],[4.2,9.79,-4.98],[4.37,10.15,-2.78]])
  for(const s of sides){
    thread(art.shade,.336,[[.438*s,.52,.099],[.64*s,2.07,.094],[.849*s,3.59,.107]],fabric.shell)
    thread(edge,.187,[[.393*s,.684,.339],[.6*s,2.19,.337],[.811*s,3.63,.297]],fabric.shell)
    thread(art.zip,.102,[[.5*s,10.36,.497],[.426*s,9.34,.228],[.39*s,8.39,.226],[.435*s,7.38,.255]])
    k.type(fabric.boot)
    k.oval(0x34505c,...at(s*.435,7.4,.257),.178,.342,.18)
  }
}

function vest(k,t,id,art){
  const {thread,panel,stud}=t,donor=id==='patron-vest',moss=id==='moss-vest'
  const binding=donor?art.zip:art.shade
  zipper(k,t,art)
  for(const s of sides){
    const a=.522*s
    panel(art.shade,a,.359,-.39,3.84,.177,fabric.denim,.2)
    panel(art.body,a,.324,-.207,3.69,.29,fabric.denim,.217)
    panel(binding,a,.367,2.71,4.04,.523,fabric.denim,.091)
    stud(a,3.12,donor?brass:silver,.642,.226)
    thread(binding,.107,[[s*.842,9.62,.148],[s*.862,7.86,.14],[s*1.163,5.02,.097]])
    if(donor){
      panel(art.zip,v=>s*(.26+.36*v),.076,5.14,10.2,.179)
      panel(art.zip,v=>PI+s*(.06+.73*v),.049,5.52,9.76,.359)
    }
  }
  if(!donor){
    panel(art.shade,-.51,.288,5.51,8.31,.227,fabric.denim,.216)
    panel(moss?art.sleeve[0]:art.body,-.51,.31,7.57,8.75,.412,fabric.denim)
    stud(-.51,8,silver,.479)
    // Brass D-ring and a folded canvas tab on the opposite breast.
    panel(art.zip,.49,.092,7.25,8.78,.24)
    thread(brass,.096,[[.38,7.27,.317],[.603,7.27,.317],[.61,6.75,.424],
      [.49,6.32,.434],[.364,6.75,.424],[.38,7.27,.317]],fabric.metal)
  }
  panel(binding,PI,.918,5.25,5.73,.144)
  panel(art.body,PI,.904,5.66,8.24,.197,fabric.denim,.12)
}

function formal(t,id,art){
  const {panel,stud,thread}=t
  if(id==='gold-robe'){
    // Overlap the two diagonal panels. The embroidered sash is tied at
    // the waist rather than adding a floating buckle to the front.
    panel(art.shade,v=>.42-.993*v,.155,4,10.35,.146)
    panel(art.zip,v=>-.57+1.18*v,.19,2.89,10.35,.273)
    panel(art.alt[0],v=>-.541+1.18*v,.061,2.89,10.35,.36)
    for(const s of sides){
      panel(art.zip,s*PI/2,1.65,1.98,3.44,.24,fabric.knit,.075)
      panel(art.alt[0],s*PI/2,1.64,2.41,2.93,.344)
    }
    for(const s of sides)thread(art.alt[0],.171,[[-.351,2.66,.54],[-.362+s*.19,3.16,.558],
      [-.351+s*.33,2.54,.525],[-.351+s*.043,2.46,.57],[-.318+s*.083,1.44,.487],[-.323+s*.154,-.61,.398]])
    return
  }
  if(id==='suit'){
    panel(art.zip,0,v=>.036+.498*v,3.86,10.55,.126)
    panel(0x7f3038,0,v=>.124-v*.071,4.19,9.82,.207)
    panel(0x923a3c,0,v=>.072+.086*v,8.85,9.93,.266)
    for(const s of sides){
      panel(art.shade,v=>s*(.072+.46*v),v=>.043+.203*v,3.42,10.26,.273,fabric.knit)
      panel(0x3a3a45,v=>s*(.352+.157*v),v=>.245-.174*v,7.52,10.21,.372)
      panel(art.shade,.679*s,.268,1.02,1.47,.173)
    }
    panel(art.zip,-.692,.135,5.88,6.29,.151)
    panel(art.shade,-.692,.218,5.48,6,.19)
    for(const y of [.43,2.42])stud(.009,y,0x555362,.211,.246)
  }else{
    panel(art.shade,0,.085,-.68,10.2,.143)
    for(const s of sides)panel(art.alt[0],v=>s*(.47-.119*v),v=>.027+.289*v,7.27,10.23,.265)
    for(const h of [1,3.26,5.52,7.78])stud(0,h,0xf2d5b2,.214,.18)
    panel(art.shade,-.603,.258,4.38,6.92,.157,fabric.knit,.081)
    panel(art.alt[0],-.603,.269,6.32,7.17,.287)
    stud(-.603,6.68,brass,.404,.144)
  }
}

// Fold-over collars, contrast binding and inset necks on the home shirts.
function footballNeck(t,id,art){
  const {panel,thread}=t
  const polo=id==='kit-red'||id==='kit-claret'
  const white='#fffdf6',ink='#181921'
  if(polo){
    panel(art.shade,0,.08,8.16,10.08,.155)
    for(const s of sides){
      panel(id==='kit-red'?art.body:art.collar,v=>s*(.435-.138*v),v=>.012+.307*v,8.21,10.52,.28)
      if(id==='kit-red'){
        for(const [offset,color] of [[0,art.collar],[.079,ink],[.158,art.collar]]){
          thread(color,.079,Array.from({length:9},(_,i)=>{
            const v=i/8
            return [s*(.444+.155*v-offset),8.29+2.06*v+offset*4*(1-v),.338]
          }))
        }
      }
    }
  }else if(id==='kit-royal'){
    for(const s of sides)panel(white,v=>s*.65*v,.047,8.5,10.14,.155)
  }else if(id==='kit-redwhite'){
    thread(white,.074,Array.from({length:17},(_,i)=>[(i-8)*.071,9.53+.37*((i-8)/8)**2,.17]))
  }
  if(id!=='kit-white')for(const s of sides)for(let j=-1;j<=1;j++){
    const tone=id==='kit-stripes'?art.collar:white
    const path=Array.from({length:12},(_,i)=>{
      const v=i/11
      return [s*(Math.PI/2+.19*j),10.5-2.35*v,.096]
    })
    thread(tone,.119,path)
  }
}

function makeShirt(k,id,art){
  const match=id.startsWith('kit-'),utility=id.endsWith('vest'),lava=id==='lava-suit'
  const rain=id==='windbreaker',robe=id==='gold-robe',loose=id==='sweat'
  const bottom=robe?-2.89:rain?-1.97:match?-.88:utility||lava?-1.41:-1.14
  const width=utility||loose?.26:id==='suit'?-.12:0
  const finish=rain||lava?fabric.shell:utility?fabric.denim:fabric.knit
  const waist=robe?.53:rain?.24:0
  const trim=art.hem??(id==='marine'?art.alt[0]:art.shade)
  const dye=dyeFor(art),band=bottom+(art.hem||loose?.747:.439)
  // Sew the ribbing directly between rings of the garment. A separate
  // cylindrical band would poke through the waist folds in alternate arcs.
  const body=fabricSheet(k,[
    [bottom-.09,3.69,2.53],[bottom,5.57+waist,4.44+waist],[bottom+.116,6.01+waist,4.71+waist],
    [band-.083,6.09+waist,4.77+waist],[band,6.05+waist,4.74+waist],[band+.073,6+waist,4.69+waist],
    [.29,6.072,4.82],[.71,6.16+width,4.88+width],
    [1.34,5.93+width,4.74+width],[2.48,5.68+width,4.52+width],[4.87,5.71+width,4.63+width],
    [6.31,5.92+width,4.78+width],[7.85,6.22+width,4.84+width],[8.88,6.03,4.55],
    [9.69,5.42,4.16],[10.19,4.49,3.64],[10.68,2.52,2.64]
  ],match?fabric.jersey:finish,(a,h)=>{
    if(h<bottom)return art.shade
    if(h<band)return trim
    if(!match&&art.collarFull&&h>=9.44)return art.collar
    return dye(a,h)
  },(a,h)=>{
    const pleat=.075*sin(6*a+.46*h)+.055*sin(10*a-.67*h)
    const tuck=max(0,1-abs(h-.74)/1.4)
    const ease=max(0,1-h/2.5)*sin(2*a)**2
    return [pleat+.183*tuck*cos(3.14*h+3*a)+.28*ease,.153*tuck*sin(3*a)+.082*ease]
  },48)
  const t=tailor(k,body)
  neckline(k,id==='kit-red'?{...art,collar:art.body}:art,rain||utility||lava||robe)
  if(match)footballNeck(t,id,art)
  else if(rain)stormCoat(k,t,art)
  else if(utility)vest(k,t,id,art)
  else if(id==='suit'||id==='flannel'||robe)formal(t,id,art)
  else if(lava){
    zipper(k,t,art)
    for(const s of sides){
      t.panel(art.sleeve[0],s*.589,.329,4.22,7.94,.18,fabric.denim)
      t.panel(art.zip,s*.589,.331,6.907,7.54,.24)
      t.panel(art.sleeve[0],v=>PI+s*(.49+.503*v),.139,-.78,9.74,.15)
    }
    t.panel(art.zip,PI,.913,5.77,6.52,.249)
  }else{
    // Bias-cut shoulder tapes meet the front and back of the ribbed neck.
    const {thread}=t
    for(const s of sides)for(const back of [true,false]){
      const tape=Array.from({length:9},(_,i)=>{
        const v=i/8,a=s*(.716+.609*v)
        return [back?PI-a:a,10.31-(art.collarFull?1.96:4.35)*v,.064]
      })
      thread(art.collarFull?art.collar:art.shade,art.collarFull?.129:.068,tape)
    }
    if(art.zip)t.panel(art.zip,0,.084,bottom+.13,10.31,.161)
    if(loose)thread(art.shade,.1,[[-.226,9.94,.145],[0,8.52,.126],[.226,9.94,.145]])
  }
  k.type(fabric.matte)
}

function makeSleeve(k,s,id,art,cuff){
  const sport=id.startsWith('kit-'),short=sport||id==='tee'
  const finish=id==='windbreaker'?fabric.shell:id==='lava-suit'?fabric.denim:fabric.knit
  const robe=id==='gold-robe',rain=id==='windbreaker'
  const seam=art.sleeve?.[1]??art.shade
  const edge=art.sleeve?.[1]??art.collar??(id==='marine'?art.alt[0]:seam)
  const collar=art.collarFull?art.collar:art.body
  const dye=dyeFor(art,s)
  if(short){
    // Two tapered pieces overlap around the hinge so an exposed elbow
    // remains rounded even when a rod is lifted overhead.
    k.type(fabric.matte)
    if(cuff){
      k.form(skin,[[-4.68,1.31,1.38],[-3.79,1.29,1.41],[-2.34,1.52,1.61],
        [-1.43,1.65,1.71],[-.09,1.61,1.63],[.78,1.45,1.48],[1.36,.86,.91],[1.59,.21,.23]])
      return
    }
    k.form(skin,[[-6.43,.31,.34],[-6.19,.94,1],[-5.57,1.43,1.54],[-4.99,1.57,1.63],
      [-4.35,1.63,1.75],[-3.49,1.71,1.83],[-2.87,1.62,1.66]])
  }
  const start=short?(sport?-4:-3.48):-6.44
  const rows=cuff?[
    [-4.04,1.64,1.76],[-3.74,1.85,1.94],[-3.38,2.01,2.12],[-2.74,1.9,2.02],
    [-2.12,1.93,2],[-1.38,1.82,1.99],[-.37,1.89,1.94],[.31,1.72,1.79],
    [1.17,1.23,1.26],[1.59,.51,.52],[1.68,.023,.024]
  ]:[
    ...(short?[[start,1.94,2.05],[start+.51,2.08,2.16]]:
      [[start,.136,.14],[-6.18,.924,1.01],[-5.84,1.41,1.49],[-5.14,1.81,1.87],
      [-4.68,1.88,1.99],[-4.02,1.96,2.08],[-3.57,1.92,2.05]]),
    [-2.74,2.04,2.23],[-1.16,2.12,2.28],[0,2.11,2.22],[.72,1.926,2.06],
    [1.32,1.57,1.69],[1.79,1.081,1.212],[2,.454,.48],[2.05,.022,.021]
  ]
  const upper=fabricSheet(k,rows,sport?fabric.sportSleeve:finish,(a,y)=>{
    if(!sport&&art.collarFull&&!cuff&&y>.67)return collar
    return dye(a,y+(cuff?-4.96:0))
  },(a,y)=>{
    const crease=max(0,1-abs(y+(cuff?2.8:3.47))/1.53)
    const ripple=.049*sin(5*a+s*y*.71)+.092*crease*sin(s*4*a-2.94*y)
    const flare=robe&&cuff?.64*max(0,-y/4):0
    return [ripple*min(1,(y-rows[0][0])*2,(rows.at(-1)[0]-y)*2)+flare,.109*crease*sin(s*a+.42*y)]
  },24)
  k.type(finish)
  if(sport){
    const white='#fffdf6'
    const stripes=id==='kit-red'?[art.body,white,'#181921',white,art.body]:
      id==='kit-claret'?[art.collar,art.body,art.collar]:
      id==='kit-stripes'?[art.collar,art.alt[0],art.collar]:
      id==='kit-white'?['#121d41',art.body]:[white,art.body,white,art.body]
    const step=.73/stripes.length
    stripes.forEach((c,i)=>{
      const y=start-.146+i*step
      k.form(c,[[y,2.218,2.33],[y+step,2.218,2.33]])
    })
    if(id!=='kit-white')for(const j of [-1,0,1]){
      const tone=id==='kit-stripes'?art.collar:white
      const line=Array.from({length:14},(_,i)=>{
        const v=i/13
        return upper(s*(Math.PI/2+.292*j),1.945-v*3.16,.063)
      })
      k.seam(tone,.153,line)
    }
  }else if(short){
    k.form(edge,[[start-.157,1.89,1.97],[start-.074,2.13,2.29],
      [start+.38,2.19,2.31],[start+.504,2.085,2.24]])
  }else if(cuff){
    const spread=robe?.66:0
    k.form(id==='suit'?art.zip:edge,[[-4.81,1.42,1.53],[-4.64,1.68+spread,1.8+spread],
      [-3.92,1.79+spread,1.97+spread],[-3.69,1.87+spread,2.05+spread]],.013)
    if(rain||robe||id==='lava-suit'){
      k.form(art.zip,[[-4.52,1.73+spread,1.86+spread],[-4.39,1.81+spread,1.97+spread],
        [-4.16,1.83+spread,1.98+spread],[-4.12,1.74+spread,1.91+spread]])
    }else if(id==='suit'||id==='flannel')for(const y of [-3.31,-2.78]){
      k.type(fabric.metal)
      k.oval(silver,...upper(s*PI*.5,y,.066),.127,.176,.167)
    }
  }
}

// Deliberately independent of body shape, outfit ownership and gear. The
// original wardrobe controls which piece comes here, including peer outfits.
export function topStyle(top){
  const id=typeof top==='string'&&Object.hasOwn(TOP_ART,top)?top:'windbreaker'
  const art=TOP_ART[id]??original
  return {
    coat:k=>makeShirt(k,id,art),
    basicSleeve:(k,s)=>makeSleeve(k,s,id,art,false),
    basicCuff:(k,s)=>makeSleeve(k,s,id,art,true)
  }
}
