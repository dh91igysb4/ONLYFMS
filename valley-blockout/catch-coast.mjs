// Field specimens for the catch and brag views. Positive Y is dorsal and the
// camera sees the animal's left flank or its face from positive Z.
// Shape, joint lengths and markings are chosen separately from sprite colours.
import * as T from 'three'
import {enabledCatch} from './catch-active.mjs'
import {SPRITES} from '../src/games/fishing/sprites.ts'

export const coastIds='squid octopus cave-crayfish small-octopus blue-crab spoon-worm mitten-crab bullfrog softshell-turtle thousand-turtle giant-squid frog crawfish snapping-turtle cave-shrimp olm lava-crab horseshoe-crab kuruma-prawn mantis-shrimp razor-clam ghost-crab surf-clam seahorse tadpole marsh-shrimp ice-krill spider-crab firefly-squid vampire-squid giant-isopod bigfin-squid cuttlefish horsehair-crab red-snow-crab king-crab snow-crab glacier-king'.split(' ').filter(enabledCatch)
const tau=Math.PI*2,{sin,cos,pow}=Math,V=T.Vector3,sides=[-1,1]
const ink='#211827',glint='#fff7dc'
const mix=(a,b,f)=>new T.Color(a).lerp(new T.Color(b),f)

function sculpture(inlay=false){
  const xyz=[],indices=[],rgb=[]
  const finishCodes=inlay?[]:null
  let code=0
  function tag(value){code=value}
  function point(v,tone){
    xyz.push(v.x,v.y,v.z)
    finishCodes?.push(code)
    const c=new T.Color(tone)
    rgb.push(c.r,c.g,c.b)
  }
  function ring(start,n){
    for(let j=0;j<n;j++){
      const a=start+j,b=start+(j+1)%n
      indices.push(a-n,b-n,a,b-n,b,a)
    }
  }
  function patch(rows){
    const base=xyz.length/3
    let previous
    for(const [tone,material,vertices] of rows){
      tag(material)
      if(previous&&previous[1]!==material){
        // Repeat the seam for the incoming surface so a triangle never
        // interpolates between two categorical material codes.
        for(const v of previous[2])point(v,previous[0])
      }
      const start=xyz.length/3
      for(const v of vertices)point(v,tone)
      if(start!==base)ring(start,vertices.length)
      previous=[tone,material,vertices]
    }
    const n=rows[0][2].length,end=xyz.length/3-n
    for(let j=1;j<n-1;j++)indices.push(base,base+j+1,base+j,end,end+j,end+j+1)
    tag(0)
  }
  // Build on a transported local frame. The two radii allow oval, blade
  // and nearly circular cross sections along a single curved appendage.
  function loft(color,rows,n=10,hint=[0,0,1],fixedAxis){
    let b=new V(...hint).normalize()
    const spine=rows.map(([x,y,z])=>new V(x,y,z))
    const first=xyz.length/3
    for(let i=0;i<rows.length;i++){
      const d=fixedAxis??(spine[i+1]??spine[i]).clone().sub(spine[i-1]??spine[i]).normalize()
      if(Math.abs(d.dot(b))>.999)b.set(...(Math.abs(d.x)>.9?[0,1,0]:[1,0,0]))
      const u=new V().crossVectors(b,d).normalize()
      b.crossVectors(d,u).normalize()
      const [,,,r,w=r]=rows[i]
      const start=xyz.length/3
      for(let j=0;j<n;j++){
        const t=tau*j/n
        const v=spine[i].clone().addScaledVector(u,r*cos(t)).addScaledVector(b,w*sin(t))
        point(v,typeof color==='function'?color(i,t,v):color)
      }
      if(i)ring(start,n)
    }
    const last=xyz.length/3-n
    for(let j=1;j<n-1;j++)indices.push(first,first+j+1,first+j,last,last+j,last+j+1)
  }
  function smooth(color,rows,n=14,fixedAxis){
    const curve=[]
    for(let i=0;i<rows.length-1;i++){
      const a=rows[i-1]??rows[i],b=rows[i],c=rows[i+1],d=rows[i+2]??c
      curve.push(b,b.map((v,j)=>(9*(v+c[j])-a[j]-d[j])/16))
    }
    curve.push(rows.at(-1))
    loft(typeof color==='function'?(i,t)=>color(i*.5,t):color,curve,n,[0,0,1],fixedAxis)
  }
  function oval(color,x,y,z,a,h=a,w=a,rz=0,ry=0,n=10){
    const rows=[]
    const count=Math.round(n*.6)
    for(let i=0;i<=count;i++){
      const t=(i/count-.5)*Math.PI*.998
      const u=a*sin(t)
      rows.push([x+u*cos(rz)*cos(ry),y+u*sin(rz),z-u*cos(rz)*sin(ry),h*cos(t),w*cos(t)])
    }
    loft(color,rows,n,[sin(ry),0,cos(ry)])
  }
  function line(color,r,pts,end=r,n=6){
    loft(color,pts.map((v,i)=>[...v,r+(end-r)*i/(pts.length-1)]),n)
  }
  function eye(x,y,z,r,iris=glint,pupil=.71,slope=1){
    const s=Math.sign(z)||1
    oval(ink,x,y,z,r,r*.94,r*.84,0,0,12)
    oval(iris,x,y,z+s*r*.36,r*.9,r*.81,r*.65)
    oval(ink,x-r*.06,y,z+s*r*.67,r*pupil,r*pupil*slope,r*.45)
    oval(glint,x-r*.26,y+r*.28,z+s*r*(slope<.66?.98:1.08),r*.15,r*.15,r*.08,0,0,7)
  }
  function finish(id,rx=0,ry=0,rz=0,roughness=.46){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    if(inlay)geo.setAttribute('finish',new T.Float32BufferAttribute(finishCodes,1))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    geo.rotateX(rx);geo.rotateY(ry);geo.rotateZ(rz);geo.center()
    geo.computeBoundingBox()
    const d=geo.boundingBox.getSize(new V())
    const scale=1/Math.max(d.x,d.y,d.z)
    geo.scale(scale,scale,scale)
    const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness}))
    const model=new T.Group()
    model.name=mesh.name=id
    model.add(mesh)
    return model
  }
  return {loft,smooth,oval,line,eye,finish,patch,tag}
}

function cephalopod(k,id,p){
  const {oval,loft,eye,line}=k
  const oct=id.includes('octopus'),small=id==='small-octopus',giant=id==='giant-squid'
  const fire=id==='firefly-squid',vamp=id==='vampire-squid'
  const main=p.b??p.r,back=p.B??p.R??p.b,light=fire?p.c:vamp?p.r:p.s??p.w??mix(main,glint,.4)
  const mantle=id==='squid'?p.p:main,high=id==='squid'?p.P:back
  const broad=id==='bigfin-squid',short=id==='cuttlefish'
  const w=short?.168:broad?.119:small?.132:oct?.228:giant?.112:vamp?.155:.128
  const h=short?.378:oct?(small?.315:.36):giant?.53:vamp?.355:.49
  k.smooth((i,t)=>mix(mantle,high,.25+.6*(i/8)+.14*cos(t*2)),
    [[0,-.102,0,.04],[0,-.072,0,w*.7],[0,-.01,0,w*.96],[0,.067,0,w*.89],
     [0,h*.39,-.012,w],[0,h*.63,-.024,w*(oct||vamp?.99:.88)],
     [0,h*.82,-.024,w*(oct||vamp?.84:.56)],[0,h*.957,-.018,w*(oct||vamp?.47:.2)],
     [0,h,-.015,.004]],20)
  for(const s of sides){
    if(!oct){
      // Flat wings sweep from the collar to the apex. Horizontal sections
      // keep each asymmetric leading edge independent of the other wing.
      const wing=vamp?.161:giant?.146:.117
      const section=(t,inside,outside,depth)=>[s*(inside+outside)*.5,h*t,-.033-.025*sin(3*t),.5*(outside-inside),depth]
      const edge=wing+w
      const rows=broad||short?[
        section(.12,w*.72,w,.006),section(.27,w*.6,edge*.86,.021),
        section(.51,w*.52,edge,.031),section(.74,w*.37,edge*.91,.022),
        section(.92,.012,edge*.54,.015),section(.99,.002,.022,.003)
      ]:vamp?[
        section(.401,.077,.085,.003),section(.524,.068,.192,.021),
        section(.742,.081,edge*.943,.039),section(.835,.127,edge,.026),
        section(.886,.209,edge*.938,.014),section(.898,.256,.26,.002),
      ]:[
        section(.428,edge*.921,edge*.964,.003),section(.496,edge*.527,edge*.989,.014),
        section(.577,w*.32,edge*.91,.025),section(.705,w*.244,edge*.712,.03),
        section(.827,w*.153,edge*.467,.026),section(.966,.002,.028,.005)
      ]
      k.smooth((i,t)=>mix(main,high,.12+i*.131),rows,12,new V(0,1,0))
    }
    oval(mantle,s*w*.61,.007,w*.57,.072,.082,.066)
    eye(s*w*.58,.002,w*.86,giant?.068:.053,fire?p.C:vamp?'#7bd5db':glint,oct?.74:.64,oct?.587:1)
    for(let j=0;j<5;j++){
      const t=j*.102+.28
      const radius=w*(oct||vamp?.968:1.12-.49*t)
      const u=.37+.222*(j%2)
      oval(fire?p.c:mix(main,mantle,.3),s*u*radius,t*h,Math.sqrt(1-u*u)*radius-.023,.014,.017,.012)
    }
  }
  for(let j=0;j<8;j++){
    const a=(j+.5)*tau/8,dx=sin(a),dz=cos(a)
    const root=w*.55,span=oct?(small?.38:.34):vamp?.287:.189
    const length=(oct?.219:vamp?.322:.296)+.046*sin(j*4.3)
    const r=small?.034:oct?.052:.034
    function arm(t){
      const dist=root+span*t
      const curl=pow(t,2)*.105
      return [dx*dist+dz*curl*sin(6*t+j),-.05-length*t+curl*(.64+sin(j*.9+t*6.1)),dz*dist-dx*curl*sin(6*t+j)]
    }
    const rows=Array.from({length:13},(_,i)=>[...arm(i/12),r*(1.05-.987*pow(i/12,1.6))])
    loft(i=>mix(main,back,i/16),rows,8)
    if(vamp){
      const theta=a+tau/16
      loft((i,t)=>mix(main,p.d,.4+.35*cos(t)),[[.04*cos(theta),-.02,.04*sin(theta),.05],
        [.14*sin(theta),-.137,.14*cos(theta),.08,.043],[.211*sin(theta),-.215,.211*cos(theta),.09,.02],
        [.235*sin(theta),-.243,.235*cos(theta),.083,.005]],10,[sin(theta),0,cos(theta)])
    }
    for(let n=0;n<3;n++){
      const [x,y,z]=arm(.39+n*.154)
      // Place the suckers against the arm's local taper, including
      // the inside of the tight curl at the tip.
      const sr=r*(1.05-.987*pow(.39+n*.154,1.6))
      oval(light,x-dx*.18*sr,y-.38*sr,z+sr*.763,r*.282,r*.281,r*.246,0,0,7)
    }
    if(fire)oval(p.C,...arm(.96),.009,.012,.009,0,0,6)
  }
  if(!oct&&!vamp)for(const s of sides){
    const v=giant?.79:.458
    loft(main,[[s*.035,-.07,.01,.016],[s*.118,-.19,.02,.017],[s*.157,-.32,-.015,.011],
      [s*.22,-v*.87,.026,.01],[s*.251,-v*.94,.041,.028,.016],[s*.29,-v,.033,.003]],8)
  }
  return k.finish(id,.09,small?.32:.09,giant?-1.19:oct?-.05:0,.37)
}

function pincer(k,s,x,y,z,size,color,tip){
  const {loft,oval}=k
  const pt=(u,v,r,d=r)=>[x+s*u*size,y+v*size,z,r*size,d*size]
  loft((i,t)=>i<4?color:tip,[pt(-.01,-.5,.18),pt(.1,-.27,.41,.37),pt(.22,.08,.5,.42),
    pt(.39,.38,.369,.28),pt(.5,.68,.22),pt(.41,1,.12),pt(.23,1.165,.02)],12)
  loft((i,t)=>i<2?color:tip,[pt(.08,-.065,.29),pt(-.1,.3,.19),pt(-.24,.66,.123),pt(-.157,.97,.023)],10)
  oval(tip,x+s*.225*size,y+.17*size,z+.378*size,.083*size)
}

function crab(k,id,p,detail){
  const {loft,oval,line,eye}=k
  const blue=id==='blue-crab',mitt=id==='mitten-crab',lava=id==='lava-crab'
  const royal=id==='glacier-king',thorn=royal||id==='king-crab',furry=id==='horsehair-crab'
  const fine=royal&&detail
  const ghost=id==='ghost-crab',spider=id==='spider-crab'||id.endsWith('snow-crab')
  const c=p.b??p.g,hi=p.B??p.G??p.o,trim=p.o??p.h??p.w??p.y??p.s??p.d,leg=blue?p.o:hi
  const b=royal?.294:thorn?.276:furry?.249:spider?.2:blue?.338:.26
  const h=spider?.2:ghost?.121:.164
  loft((i,t)=>i===1?trim:mix(c,hi,lava?.095:.2+.23*sin(t)),[[0,-h,0,b*.41,.119],
    [0,-h*.78,0,b*.78,.169],[0,-h*.39,.002,b*.96,.2],[0,h*.1,0,b,.22],
    [0,h*.56,-.019,b*.94,.195],[0,h*.88,-.026,b*.73,.161],[0,h,-.023,b*.31,.085]],fine?36:18)
  for(const s of sides){
    for(let i=0;i<(thorn?3:4);i++){
      const reach=id==='snow-crab'?.693:id==='red-snow-crab'?.56:thorn?.58:spider?.604:ghost?.476:.495
      const high=(spider?.201:thorn?.162:.09)-i*(thorn?.094:.053)
      const x=s*(reach-.029*i),z=thorn?(i-1)*.145:(i-1.5)*.109
      loft((j,t)=>j===3||j===6?trim:leg,[[s*b*.49,-.042,z,.033],[x*.68,high-.091,z,.035],
        [x*.797,high-.011,z,.03],[x*.821,high,z,.029],[x*.873,high-.022,z,.026],
        [x*.956,-.027-i*.044,z-.029,.024],[x,-.14-i*.038,z-.041,.019],
        [x*.95,-(spider?.301:.166)-i*.046,z-.041,.003]],fine?16:8)
      oval(leg,x*.824,high-.013,z,.033,.033,.033,0,0,fine?14:8)
      if(fine){
        // A ridged guard over each knee and a faceted, gilded joint.
        k.tag(1)
        oval(trim,x*.824,high-.013,z+.022,.022,.022,.011,0,0,10)
        k.tag(4)
        oval(p.d,x*.824,high-.013,z+.029,.013,.013,.009,0,0,10)
        k.tag(2)
        for(let n=0;n<3;n++){
          const v=x*(.752+.041*n)
          loft(p.B,[[v,high-.025,z,.017],[v+s*.016,high+.046-.012*Math.abs(n-1),z,.002]],6)
        }
        k.tag(0)
      }
    }
    if(blue)for(let j=0;j<4;j++){
      loft(c,[[s*b*.78,.016,.135-j*.073,.058,.07],[s*(b+.047),.03,.114-j*.073,.002]],8)
    }
    const stalk=ghost?.219:spider?.214:.185,xx=s*b*.413
    line(c,.034,[[xx,.045,.126],[xx,stalk,.184]],.022)
    eye(xx,stalk,.187,spider?.044:.043,ghost?p.w:lava?p.O:glint,.7)
    if(spider)for(let i=0;i<6;i++){
      const a=tau*i/6
      oval(hi,s*(.112+.044*cos(a)),.028+.051*sin(a),.174-.024*cos(a),.014,.013,.018,0,0,7)
    }
    const x=s*(spider?.397:ghost?.337:.364),y=spider?.287:.158
    loft((i,t)=>i===2?trim:c,[[s*.078,-.056,.095,.047],[s*.259,-.053,.226,.056],
      [s*.317,.014,.247,.044],[x,y-.032,.235,.036]],9)
    const size=thorn?.172:ghost?(s===1?.13:.089):spider?.134:.145
    pincer(k,s,x,y,.233,size,mitt?p.h:lava?p.o:hi,lava?p.O:mitt?p.G:mix(hi,glint,.47))
    if(fine){
      // Ice-blue enamel on the palm follows the slope of the pincers.
      k.tag(1)
      oval(trim,x+s*.037,y+.012,.288,.063,.051,.016,s*.73,0,16)
      k.tag(4)
      oval(p.d,x+s*.037,y+.012,.298,.045,.036,.017,s*.73,0,16)
      k.tag(2)
      for(let n=0;n<5;n++){
        const a=n*.66-.24
        oval(p.s,x+s*(.037+.037*cos(a)),y+.012+.023*sin(a),.312,.005,.006,.005,0,0,6)
      }
      k.tag(0)
    }
    if(thorn||furry){
      k.tag(royal?2:0)
      const count=furry?23:8
      for(let i=0;i<count;i++){
        const a=(i+.5)*1.97/count,u=s*b*.83*sin(a),v=h*.88*cos(a)
        const length=furry?.022:royal?.122-.048*sin(a):.047
        loft(i%2?trim:p.d,[[u,v,.045,furry?.008:.027],[u+s*length*sin(a),v+length*cos(a),.076,.001]],7)
      }
      k.tag(0)
    }
    if(mitt)for(let j=0;j<9;j++){
      const a=tau*j/9
      oval(mix(p.h,c,.225),x+.061*cos(a),y+.054*sin(a),.266,.023,.03,.022,a,0,7)
    }
    for(let i=0;i<4;i++){
      const f=(i+1)*.164
      oval(lava?p.o:mix(hi,trim,.33),s*f*b,h*.202,.213*Math.sqrt(1-f*f),.013,.009,.012,0,0,7)
    }
    if(lava)line(p.O,.008,[[s*.198,.017,.128],[s*.14,-.026,.178],[s*.095,.002,.203],[s*.07,-.038,.21],[0,-.063,.201]])
  }
  if(fine){
    // The carapace is visible from both sides of a gallery stand.
    for(const side of sides){
      k.tag(1)
      oval(trim,0,-.023,side*.205,.081,.083,.023,0,0,16)
      k.tag(4)
      oval(p.d,0,-.023,side*.218,.065,.067,.021,0,0,16)
      k.tag(2)
      for(let i=0;i<6;i++){
        const a=i*tau/6
        line(p.s,.005,[[0,-.023,side*.241],[.049*cos(a),-.023+.049*sin(a),side*.234]],.003)
      }
      k.tag(5)
      oval(p.B,0,-.023,side*.243,.012)
      k.tag(0)
    }
  }
  return k.finish(id,.211,0,0)
}

function shrimp(k,id,p){
  const {loft,oval,line,eye}=k
  const cave=id==='cave-crayfish',cray=cave||id==='crawfish',mantis=id==='mantis-shrimp'
  const prawn=id==='kuruma-prawn',ice=id==='ice-krill',marsh=id==='marsh-shrimp',iso=id==='giant-isopod'
  const c=p.b??p.g,hi=p.B??p.G,detail=p.n??p.d,trim=cave?p.r:p.r??hi
  const rad=iso?.166:ice?.074:cave?.141:cray?.124:marsh?.103:.109
  const tip=marsh?1.975:cave?.458:cray||iso||mantis?.29:ice?.95:id==='cave-shrimp'?.682:1.125
  function center(t){return [-.065+.51*sin(tip*t)/tip,.094-.49*(1-cos(tip*t))/tip,0]}
  const sections=iso?9:6
  for(let j=sections-1;j>=0;j--){
    const t=j/sections
    const r=rad*(1-pow(t,2)*(iso?.25:.69))
    const a=1/sections
    loft((i,u)=>i===1?detail:i===2?hi:mix(c,hi,(.5+.46*cos(u))*.39),[
      [...center(t-.132*a),r*.85,r*.89],[...center(t),r,r*1.09],[...center(t+.16*a),r*1.02,r*1.07],
      [...center(t+.77*a),r*.975,r],[...center(t+1.08*a),r*.852,r*.93]],14)
  }
  const nose=iso?-.286:-.35
  loft((i,t)=>i===4?detail:mix(c,hi,.41+.408*cos(t)),[[nose,.045,0,rad*.27],[nose+.023,.062,0,rad*.751],
    [-.204,.054,0,rad],[ -.118,.084,0,rad*1.052],[-.09,.098,0,rad*.979],[-.04,.096,0,rad*.88]],16)
  const [x,y]=center(1)
  for(let i=-2;i<=2;i++){
    const a=tip+.288*i,f=iso?.077:.141
    const point=(t,r)=>[x+f*t*cos(a),y-f*t*sin(a),i*.04*t,r,r*1.4]
    loft((j,u)=>j===3?trim:c,[point(-.24,.014),point(.35,.024),point(.877,.018),point(1,.004)],7)
  }
  for(const s of sides){
    const h=mantis?.226:.081
    if(mantis)line(hi,.034,[[-.239,.018,s*.058],[-.304,h,s*.107]])
    eye(nose+.057,h,s*rad*.759,iso?.036:mantis?.062:.044,mantis?'#8ac7c2':glint,.68,mantis?.57:1)
    const reach=iso?.169:cray?.336:.34
    line(trim,iso?.013:.009,[[nose,.073,s*.03],[nose-.042,.128,s*.04],[nose-reach*.51,.235,s*.105],
      [nose-reach*.79,.258,s*.133],[nose-reach,.185,s*.166]],.002)
    if(!iso)line(c,.011,[[nose+.049,.07,s*.031],[nose-.083,.082,s*.078],[nose-.122,.064,s*.095]],.003)
    const count=iso?7:5
    for(let i=0;i<count;i++){
      const x=iso?-.159+i*.081:-.184+i*.059
      const j=.025*i
      if(iso){
        loft((j,t)=>j===3?detail:c,[[x,.02,s*.049,.033],[x-.022,-.008,s*.113,.03],
          [x-.035,-.058,s*.182,.031],[x-.04+j*.381,-.094,s*.205,.019],
          [x-.031+j*.393,-.138,s*.18,.018],[x-.042+j*.331,-.179,s*.17,.014],
          [x-.081+j*.308,-.176,s*.146,.004]],9)
      }else{
        line(i%2?c:trim,.013,[[x,.024,s*.049],[x-.043,-.037,s*.09],
          [x-.069+j,-.107,s*.11],[x-.118+j,-.163,s*.122]],.004,7)
      }
    }
    if(cray||mantis){
      for(let i=0;i<7;i++){
        const y=.014+i*.013
        const x=-.239+i*.032
        oval(trim,x,y,s*rad*(i===0?.815:i===1?.9:.961),.013,.008,.012,0,0,7)
      }
      const z=s*(cray?.212:.14)
      const armX=cray?-.509:-.412
      loft(cave?p.R:hi,[[-.185,.027,s*.052,.052],[-.211,-.074,s*.151,.043],[-.366,-.101,z,.052],[armX,-.032,z,.036]],10)
      if(cray)pincer(k,s,armX,-.023,z,.158,cave?p.r:c,cave?p.R:p.w)
      else loft(p.r,[[-.393,-.027,z,.034],[-.404,.03,z,.043],[-.406,.093,z,.023],[-.38,.14,z,.004]],10)
    }else if(!iso){
      for(let j=0;j<5;j++){
        const [x,y]=center(j*.165)
        oval(ice?trim:hi,x,y-rad*.62,s*rad*.686,.016,.034,.011,-.48,0,7)
      }
    }
  }
  if(!iso)loft(prawn?trim:hi,[[-.247,.118,0,.039],[-.328,.141,0,.027],[-.43,.179,0,.003]],8)
  return k.finish(id,iso?.53:cray?.597:.221,cray?.313:.158,iso?.006:.031)
}

function amphibian(k,id,p){
  const {oval,loft,line,eye}=k
  const bull=id==='bullfrog',tad=id==='tadpole',olm=id==='olm'
  const c=p.b??p.g,hi=p.B??p.G,belly=p.w??p.y??p.B
  if(olm||tad){
    const r=tad?.19:.072
    k.smooth((i,t)=>mix(c,hi,.35+.27*cos(t)),[[-.466,.026,0,r*.189],[-.427,.029,0,r*.737],
      [-.359,.031,.008,r],[-.23,.018,.021,r*.91],[-.122,0,.056,r*.62],[-.019,-.022,.05,r*.65],
      [.117,-.049,.013,r*.576],[.251,-.034,-.051,r*.357],[.401,.022,-.066,r*.227],[.513,.055,-.069,.003]],14)
    k.smooth(tad?mix(hi,glint,.16):hi,[[-.136,.026,.047,.038,.02],[.04,-.024,.048,tad?.143:.068,.021],[.2,-.04,-.02,tad?.134:.092,.018],
      [.329,.004,-.066,tad?.096:.069,.01],[.503,.05,-.067,.001,.001]],12)
    for(const s of sides){
      if(tad){
        eye(-.35,.093,s*r*.84,.055,'#bca969')
        line(p.d,.006,[[-.451,.012,s*.066],[-.431,-.017,s*.111],[-.396,-.028,s*.138]],.003)
      }
      else {
        oval(p.d,-.383,.042,s*.061+.005,.011)
        for(let i=0;i<3;i++){
          const a=-.291+i*.026
          line(p.r,.014,[[a,.047,.018+s*.032],[a+.021,.084,.019+s*.055],[a+.028,.141+i*.013,.018+s*.065]],.004)
          for(let j=0;j<3;j++)line(p.r,.006,[[a+.02,.083+j*.015,.018+s*.055],[a+.006,.101+j*.018,.018+s*.059]],.002)
        }
        for(const x of [-.191,.15]){
          const base=x<0?[x,-.004,.036+s*.021]:[x,-.042,.001+s*.014]
          line(c,.021,[base,[x+.022,-.081,s*.066],[x-.024,-.131,s*.094]],.016)
          for(const i of [-1,0,1])line(hi,.009,[[x-.024,-.131,s*.094],[x-.062,-.147+i*.013,s*(.097+.014*i)]],.004)
        }
      }
    }
    return k.finish(id,.09,.13)
  }
  oval(c,0,-.035,-.035,.299,bull?.283:.239,.255,0,0,16)
  oval(belly,0,-.081,.102,.249,.227,.181,0,0,16)
  loft((i,t)=>i<2?belly:mix(c,hi,i*.079),[[0,-.061,.109,.134,.122],[0,-.02,.121,.292,.217],
    [0,.03,.115,.324,.239],[0,.12,.088,.311,.234],[0,.213,.073,.237,.19],[0,.252,.039,.094,.087]],20)
  for(const s of sides){
    oval(hi,s*.175,.212,.124,.123,.132,.136,0,0,16)
    eye(s*.185,.239,.214,.077,bull?p.e:glint,.788,bull?.571:.86)
    oval(p.k,s*.049,.072,.349,.011,.008,.008)
    oval(bull?p.t:p.o,s*.23,.054,.271,.037,.022,.021,0,s*.4)
    oval(c,s*.333,-.119,-.016,.129,.234,.164,-s*.628,0,14)
    oval(hi,s*.34,-.262,.045,.138,.059,.168,-s*.213)
    loft((i,t)=>i===2?p.d:c,[[s*.208,.013,.102,.046],[s*.273,-.049,.176,.064],[s*.291,-.166,.222,.046],
      [s*.258,-.23,.293,.048],[s*.214,-.29,.321,.029]],10)
    for(const j of [-1,0,1]){
      line(hi,.021,[[s*.22,-.27,.306],[s*(.21+j*.044),-.31,.374]],.016)
      oval(hi,s*(.21+j*.044),-.307,.374,.02,.013,.022)
      oval(p.d,s*(.348+j*.031),-.066-j*.036,.132,.018,.017,.014)
    }
  }
  line(p.d,.006,[[-.238,.033,.286],[-.122,.009,.339],[0,.004,.357],[.122,.009,.339],[.238,.033,.286]])
  return k.finish(id,.167,bull?-.482:-.145,0,.51)
}

// The thousand-year turtle. Build real raised scutes on one cambered shell.
// All dimensions are in the animal's frame before orienting it for display.
function ancient(k,id,p,detail){
  const {tag,patch,loft,oval,line}=k
  const n=detail?10:6,m=detail?16:9
  const moss='#416d4c',jade='#30785e',green='#71a259',deep='#22433c',patina='#705435'
  const leaf='#a8ca6c',sun='#ffdc72',aqua='#70edc9',pearl='#fff9df'
  const center=.069,rx=.4,rz=.337
  const arch=r2=>.228*(1-.59*r2-.41*r2*r2)
  const spot=(u,v,bias=0)=>new V(center+rx*u,arch(u*u+v*v)+bias,rz*v)
  const dome=[[.59,-.127],[.87,-.089],[.992,-.044],[1.02,-.025],[1,-.012]]
  const steps=detail?14:7
  for(let i=1;i<=steps;i++){
    const r=1-i*.989/steps
    dome.push([r,arch(r*r)-.01])
  }
  tag(6)
  loft(i=>[p.s,patina,p.y,sun,patina][i]??deep,dome.map(([r,y])=>[center,y,0,rx*r,rz*r]),detail?68:40)
  tag(0)
  oval(p.s,center,-.086,0,.327,.065,.256,0,0,m+2)
  // Paired plastral plates taper toward the limb holes. Their keratin rim
  // follows the base oval, including the throat and tail ends.
  if(detail){
    const belly=(x,z)=>-.086-.065*Math.sqrt(Math.max(.001,1-x*x-z*z))
    const stations=[[-.936,.091],[-.59,.612],[-.229,.749],[.229,.749],[.59,.612],[.936,.091]]
    for(const s of sides)for(let i=0;i<stations.length-1;i++){
      const [a,v]=stations[i],[b,w]=stations[i+1]
      const q=(a+b)/2,h=s*(v+w)*.25
      const contour=[[a,0],[q-.024,0],[b,0],[b,w*s/2],[b,w*s],[q+.03,2.19*h],[a,v*s],[a,v*s/2]]
      if(s<0)contour.reverse()
      const colors=[[.988,.009,patina],[.98,-.003,p.s],[.93,-.005,'#e0bf7a'],[.82,-.007,'#f3dca5'],[.22,-.009,'#f1d595']]
      patch(colors.map(([scale,dy,c])=>[c,0,contour.map(([x,z])=>{
        const u=q+scale*(x-q),v=h+scale*(z-h)
        return new V(center+.327*u,belly(u,v)+dy,.256*v)
      })]))
    }
  }
  // Smoothed polygon edges, then a stepped bevel with gilt lip and inset jade.
  function scute(outline,shade,small=false){
    const avg=axis=>outline.reduce((a,v)=>a+v[axis],0)/outline.length
    const u=avg(0),v=avg(1)
    if(outline.reduce((a,[x,z],i)=>a+(x-u)*(outline[(i+1)%outline.length][1]-v),0)>0)outline.reverse()
    const edge=[]
    outline.forEach(([x,z],i)=>{
      const [a,b]=outline[(i+1)%outline.length]
      const points=small&&!detail?[.04]:detail&&!small?[.11,.5,.89]:[.09,.91]
      for(const t of points)edge.push([x+(a-x)*t,z+(b-z)*t])
    })
    const profile=[
      [.96,small?-.022:-.037,patina,6],[.991,.002,p.y,1],[.91,.012,sun,1],
      [.847,.009,mix(shade,deep,.46),0],
      ...(detail?[[.78,.014,shade,0],[.683,.016,mix(shade,green,.33),0],[.633,.015,mix(shade,deep,.29),0]]:[]),
      [.53,.02,shade,0],[.09,.024,mix(shade,leaf,.255),0],
    ]
    patch(profile.map(([r,h,c,f])=>[c,f,edge.map(([x,z])=>spot(u+(x-u)*r,v+(z-v)*r,h*(small?.73:1)))]))
    return [u,v]
  }
  const borders=[-.86,-.52,-.182,.182,.52,.86],waist=[.065,.196,.245,.245,.196,.065]
  const side=[.19,.338,.402,.338,.19]
  const mid=i=>(borders[i]+borders[i+1])/2
  const end=i=>[mid(i),Math.sqrt(.825**2-mid(i)**2)]
  for(let i=0;i<5;i++){
    const a=borders[i],b=borders[i+1],f=waist[i],g=waist[i+1],x=mid(i),h=side[i]
    scute([[a,-f],[a,f],[x,h],[b,g],[b,-g],[x,-h]],i%2?jade:moss)
    if(i===4)continue
    for(const s of sides){
      const [u,v]=scute([[x,h],[b,g],[mid(i+1),side[i+1]],end(i+1),[b,Math.sqrt(.825**2-b*b)],end(i)]
        .map(([t,w])=>[t,w*s]),i===1||i===2?jade:p.g)
      // Inset sun drops and curved stalks, following the slope rather than
      // floating in a horizontal plane above it.
      const q=spot(u,v,.021)
      tag(1);oval(sun,q.x,q.y,q.z,.026,.026,.027,0,0,n)
      tag(2);oval(pearl,q.x,q.y+.012,q.z+s*.012,.017,.017,.017,0,0,n)
      if(detail)for(const j of sides){
        tag(1)
        line(p.Y,.0044,[[0,0],[.065,.057],[.099,.04],[.119,-.039],[.094,-.105]]
          .map(([a,b])=>spot(u+j*a,v+s*b,.019).toArray()),.0015,6)
      }
    }
  }
  // A skirt of individual scalloped marginal plates, pointed toward the tail.
  const sectors=20
  for(let i=0;i<sectors;i++){
    const a=tau*i/sectors,dt=tau/sectors
    const knot=(d,r)=>[r*cos(a+d*dt),r*sin(a+d*dt)]
    scute([knot(-.5,.82),knot(.5,.82),knot(.5,.964),knot(0,1.019+.018*cos(a)),knot(-.5,.964)],i%2?moss:green,true)
    if(detail&&i%2===0){
      const rhombus=[[.19,0],[0,.048],[-.19,0],[0,-.048]]
      patch([[1,.005,p.y,1],[1,.02,sun,1],[.63,.026,aqua,4],[.13,.029,pearl,2]]
        .map(([scale,h,tone,code])=>[tone,code,rhombus.map(([d,r])=>spot(...knot(scale*d,.898+scale*r),h))]))
    }
  }
  // Five vertebral ornaments follow the dorsal keel, with a pearl in a lotus.
  for(let i=0;i<5;i++){
    const x=mid(i),q=spot(x,0,.014)
    if(i===2)continue
    tag(1)
    loft((j,t)=>j===0?patina:j===1?p.y:t<1.3?pearl:sun,[[q.x-.007,q.y-.015,0,.05,.052],
      [q.x,q.y+.019,0,.055,.042],[q.x+.019,q.y+.04,0,.037,.026],[q.x+.052,q.y+.065,0,.003]],n)
    for(const s of sides){
      tag(1)
      const a=spot(x,s*side[i]*.447,.017)
      oval(sun,a.x,a.y,a.z,.024,.02,.028,0,0,n)
      tag(4)
      oval(aqua,a.x,a.y+.009,a.z+s*.004,.015,.016,.02,0,0,n)
    }
  }
  for(let i=0;i<8;i++){
    const t=i*tau/8,petal=(r,y,h,w)=>[center+r*cos(t),y,r*sin(t),h,w]
    tag(i%2?1:2)
    loft(i%2?sun:pearl,[petal(.01,.248,.015,.02),petal(.052,.257,.018,.023),petal(.088,.298,.002,.003)],n,[sin(t),0,-cos(t)])
  }
  tag(4);oval('#149184',center,.284,0,.052,.055,.052,0,0,m)
  tag(5);oval(aqua,center,.312,0,.034,.029,.034,0,0,n)
  tag(0)
  // Neck rises out of the fore plastron into a broad skull and narrow
  // snorkel. A separate jaw undercuts the corners of the mouth.
  k.smooth((i,t)=>cos(t)<-.47?p.s:mix(p.g,green,.46+.398*cos(t)),[
    [-.595,.101,0,.018,.032],[-.568,.099,0,.027,.04],[-.516,.095,0,.047,.075],
    [-.458,.107,0,.083,.094],[-.398,.094,0,.084,.09],[-.341,.039,0,.062,.069],[-.27,-.043,0,.023,.042]],m+1,new V(1,0,0))
  loft(i=>i===1?pearl:p.s,[[-.572,.083,0,.006,.035],[-.536,.068,0,.017,.062],[-.481,.046,0,.022,.081],[-.401,.045,0,.031,.069]],m)
  for(const s of sides){
    const path=pts=>pts.map(([x,y,z])=>[x,y,s*z])
    tag(6)
    oval(deep,-.594,.109,.017*s,.006,.006,.009,0,0,n)
    line(deep,.004,path([[-.573,.083,.034],[-.543,.079,.056],[-.494,.069,.081],[-.452,.067,.091]]),.002)
    const eye=-.475
    tag(6);oval(deep,eye,.128,.081*s,.038,.033,.018,-.19,0,m)
    tag(1);oval(p.Y,eye,.128,.089*s,.029,.025,.016,-.19,0,m)
    tag(4);oval(ink,eye-.005,.13,.094*s,.019,.021,.015,-.19,0,m)
    tag(2);oval(pearl,eye-.012,.139,.106*s,.006,.006,.005,0,0,n)
    tag(0);line(green,.012,path([[-.512,.132,.062],[-.482,.154,.076],[-.446,.156,.081],[-.406,.144,.071]]),.005,n)
    tag(1)
    line(sun,.008,path([[-.447,.118,.091],[-.41,.113,.089],[-.378,.093,.081],[-.357,.065,.073],[-.322,.035,.062]]),.004,n)
    for(let j=0;j<3;j++)oval(p.Y,-.438+.022*j,.094-.008*j,s*(.091-.002*j),.006,.006,.005,0,0,n)
    tag(0)
  }
  if(detail){
    // A small lozenge between the eyes and paired ridges on the skull.
    tag(1)
    oval(p.y,-.441,.186,0,.039,.009,.019,.12,0,12)
    tag(4)
    oval(aqua,-.441,.191,0,.025,.009,.012,.12,0,12)
    for(const s of sides){
      tag(0)
      line(leaf,.006,[[-.49,.168,.027*s],[-.457,.182,.038*s],[-.424,.181,.04*s],[-.389,.156,.042*s]],.002,8)
    }
    tag(0)
  }
  // Swept forefeet with a flexible web, hind feet trail in the opposite
  // direction. Three distinct digits carry tapering ivory claws.
  for(const s of sides)for(const i of sides){
    const x=center+.184*i
    const toe=(a,y,z,...r)=>[x+i*a,y,s*z,...r]
    loft((j,t)=>j<2?p.g:j===2?moss:mix(green,p.g,.53+.43*sin(t)),
      [toe(-.03,-.068,.15,.074,.081),toe(.021,-.083,.222,.086,.076),
      toe(.036,-.126,.289,.067,.058),toe(.055,-.166,.345,.05,.058),
      toe(.094,-.188,.374,.031,.079),toe(.132,-.202,.396,.01,.063)],m,[1,0,0])
    if(detail){
      tag(2)
      for(const j of sides)loft(mix(leaf,p.g,.62),[
        toe(.103-.009*j,-.193,.38+.023*j,.006,.023),
        toe(.133-.011*j,-.198,.399+.025*j,.008,.028),
        toe(.155-.013*j,-.204,.408+.026*j,.003,.022)],8,[0,0,1])
      tag(0)
    }
    for(const j of [-1,0,1]){
      const head=toe(.091-.015*j,-.187,.364+.042*j,.021)
      const base=toe(.132-.022*j,-.198,.398+.047*j,.023)
      const tip=toe(.173-.029*j-.009*j*j,-.207,.418+.054*j,.017)
      loft(green,[head,base,tip],n)
      tag(2)
      loft(p.Y,[tip,toe(.194-.032*j-.009*j*j,-.211,.428+.058*j,.011),toe(.207-.041*j-.009*j*j,-.226,.434+.059*j,.001)],n)
      tag(0)
    }
    if(detail){
      tag(2)
      for(let j=0;j<4;j++){
        const a=toe(.038+j*.014,-.102-j*.016,.329+j*.019)
        oval(j===0?leaf:p.m,...a,.034,.017,.022,-.29*i,0,9)
      }
      tag(0)
      for(let j=0;j<3;j++){
        const a=toe(.062+j*.014,-.109-j*.016,.3+j*.02)
        oval(moss,...a,.023,.017,.021,-.29*i,0,9)
      }
    }
  }
  loft(moss,[[.326,-.057,0,.05],[.414,-.083,0,.043],[.468,-.081,.003,.028],[.534,-.054,.04,.001]],m)
  return k.finish(id,.56,.49)
}

function turtle(k,id,p){
  const {oval,loft,line,eye}=k
  const snap=id==='snapping-turtle'
  const c=p.g??p.b,hi=p.m??p.G??p.B,trim=p.y??p.s,shadow=p.d??p.g
  const h=snap?.241:.15
  oval(p.s,.048,-.044,0,.334,.113,.287,0,0,18)
  loft((i,t)=>i===1?trim:i===2?shadow:mix(c,hi,(i-2)*.177),[[.05,-.086,0,.304,.252],[.05,-.037,0,.383,.323],
    [.05,-.014,0,.39,.326],[.05,h*.31,0,.351,.298],[.05,h*.712,0,.261,.218],
    [.05,h*.932,0,.189,.125],[.05,h,0,.068,.044]],24)
  line(hi,.009,Array.from({length:33},(_,j)=>[.05+.349*cos(j*tau/32),h*.308,.297*sin(j*tau/32)]))
  for(let j=0;j<12;j++){
    const a=tau*j/12,dx=.389*cos(a),dz=.326*sin(a)
    if(snap)line(shadow,.008,[[.05+dx,-.015,dz],[.05+dx*.905,h*.31,dz*.903],
      [.05+dx*.67,h*.711,dz*.668],[.05+dx*.482,h*.931,dz*.382]])
    if(!snap)oval(shadow,.05+dx*.729,h*.595,dz*.739,.021,.012,.021,0,0,8)
    if(snap)loft(hi,[[.05+dx*.973,-.018,dz*.998,.031],[.069+dx*1.08,-.037,dz*1.112,.002]],7)
  }
  if(snap)for(let i=0;i<5;i++){
    const x=.05+.079*(i-2)
    loft(hi,[[x,h*.817,0,.049,.033],[x+.031,h*(1.317-.071*Math.abs(2-i)),0,.005]],7)
  }
  loft(c,[[-.541,.039,0,.019,.022],[-.47,.057,0,.064,.074],[-.393,.045,0,.087,.088],
    [-.33,.009,0,.069,.072],[-.23,-.055,0,.089,.091]],14)
  oval(p.s,-.452,.017,.001,.084,.035,.071)
  if(snap)loft(trim,[[-.469,.058,0,.047,.047],[-.525,.046,0,.027,.041],[-.532,.019,0,.01,.017]])
  else oval(c,-.525,.057,0,.041,.028,.035)
  loft(shadow,[[.298,-.062,0,.061],[.416,-.078,.012,.046],[snap?.621:.497,-.087,.051,.004]])
  for(const s of sides){
    eye(-.432,.082,s*.071,.027,glint)
    oval(shadow,-.541,.062,s*.021,.005)
    for(const i of [-1,1]){
      const x=.045+.207*i
      loft(c,[[x,-.064,s*.11,.084],[x+.036*i,-.093,s*.237,.082],[x+.05*i,-.141,s*.302,.053],
        [x-.017,-.18,s*.338,.037,.065],[x-.068,-.19,s*.343,.014,.035]],10)
      for(const n of [-1,0,1])line(trim,.011,[[x-.045,-.191,s*.347+.024*n],[x-.086,-.2,s*.353+.024*n]],.002)
    }
  }
  return k.finish(id,.515,.364)
}

function seahorse(k,id,p){
  const {oval,loft,line,eye}=k
  // Taper the entire abdomen into one prehensile spiral.
  const trunk=[[.063,.338,0,.077],[.13,.241,0,.094],[.11,.137,0,.082],
    [.031,.022,0,.113,.09],[.018,-.079,0,.134,.1],[.068,-.198,0,.097,.077],[.135,-.278,0,.054]]
  for(let i=0;i<=27;i++){
    const t=i/27,v=.318-t*1.46*tau,r=.16-.128*t
    trunk.push([-.019+r*cos(v),-.332+r*sin(v),.02*t,.052-.048*t])
  }
  loft((i,t)=>mix(i%2?p.b:p.B,p.d,.26+.23*cos(t)),trunk,14)
  for(let i=0;i<7;i++){
    const [x,y,z,r,w=r]=trunk[i]
    loft(p.d,[[x+r*.695,y,z,.036],[x+r*1.451,y+.077,z,.002]],7)
    for(const s of sides)oval(p.w,x,y,s*w*.947,.018,.018,.014,0,0,7)
  }
  oval(p.w,-.031,-.05,.001,.091,.139,.081,-.124)
  oval(p.b,-.013,.339,0,.151,.119,.106,.2,0,16)
  loft(p.B,[[-.299,.239,0,.036],[-.283,.245,0,.039],[-.27,.25,0,.026],[-.157,.286,0,.034],[-.088,.319,0,.063]])
  for(const s of sides){
    eye(-.067,.36,s*.097,.039,p.w)
    oval(p.B,.121,.042,s*.059,.111,.047,.022,.653,.051)
    for(let j=0;j<4;j++)line(p.d,.004,[[.074,.015,s*.085],[.171,.052+j*.018,s*.076]])
  }
  for(let j=0;j<4;j++)loft(p.B,[[j*.039-.049,.424,0,.026],[j*.059-.059,.487+.024*sin(j*2.21),0,.004]])
  return k.finish(id,.016,.148)
}

function horseshoe(k,id,p){
  const {oval,loft,line,eye}=k
  loft((i,t)=>i===5?p.d:mix(p.b,p.B,pow(cos(t),2)),[[0,.452,0,.034,.013],[0,.428,0,.138,.051],
    [0,.349,0,.238,.098],[0,.23,0,.317,.161],[0,.072,0,.338,.187],[0,.025,0,.336,.163],
    [0,-.018,0,.232,.126],[0,-.173,0,.163,.094],[0,-.21,0,.108,.067]],20)
  line(p.s,.012,[[0,.412,.044],[0,.327,.118],[0,.229,.164],[0,.088,.187],[0,.031,.165]])
  for(const s of sides){
    loft(p.b,[[s*.261,.106,.022,.074,.065],[s*.296,.023,.031,.055,.063],[s*.334,-.138,-.021,.006]])
    eye(s*.158,.214,.151,.027,p.s)
    for(let i=0;i<5;i++){
      const x=.236-i*.016,y=-i*.039
      loft(p.B,[[s*x,y,0,.025],[s*(x+.056),y-.059,.009,.003]],6)
      oval(p.s,s*(x-.059),y,.086,.016)
      line(p.d,.022,[[s*.031,y,-.044],[s*x,y-.027,-.12]],.009)
    }
  }
  loft(p.d,[[0,-.189,0,.037],[0,-.271,.01,.026],[.058,-.581,.082,.002]],8)
  return k.finish(id,.285,.188,-.201)
}

function mollusc(k,id,p){
  const {loft,oval,line}=k
  const worm=id==='spoon-worm',razor=id==='razor-clam'
  if(worm){
    const rows=Array.from({length:41},(_,i)=>{
      const t=i/40,r=(.147+.006*cos(i*2.7))*pow(sin(.04+t*3.07),.431)
      return [t-.5,.051*cos(5*t+1),.064*sin(t*5),r]
    })
    loft((i,t)=>mix(p.p,cos(t)<0?p.d:p.P,.6*Math.abs(cos(t))+.14*sin(i*2.7)),rows,16)
    oval(p.d,-.5,.035,0,.02,.048,.046)
    return k.finish(id,.177,.34,-.103,.277)
  }
  if(razor){
    for(const s of sides){
      loft((i,t)=>mix(p.b,i%4===0?p.d:p.B,.337+.23*cos(t)),Array.from({length:27},(_,i)=>{
        const f=i/26
        return [f*.938-.488-.037*sin(f*3.14),.038*sin(f*3.14),s*.042,.114+.017*sin(f*3.14),.061]
      }),14)
      line(p.d,.011,[[-.482,-.113,s*.039],[-.288,-.104,s*.044],[.04,-.098,s*.042],[.449,-.112,s*.041]])
      oval(p.w,.449,.015,s*.044,.056,.099,.033)
    }
    loft(p.w,[[.341,-.039,.011,.046],[.481,-.085,.019,.051],[.512,-.135,.011,.026],[.521,-.153,0,.007]])
    return k.finish(id,.292,-.391,.131)
  }
  // Slightly asymmetrical valves. Groove and shell share the same
  // parameterisation so the ribs stay seated as the halves flare outward.
  for(const s of sides){
    const shell=t=>{
      const w=.484*pow(Math.sin(.018+3.092*t),.526)*(.71+.514*t)
      const h=.227*pow(Math.sin(.018+3.092*t),.569)
      return [0,.371-.745*t,s*.019,w,h]
    }
    loft((i,u)=>mix(p.B,i%5?p.b:p.d,.308+.399*(i%5===0)),Array.from({length:31},(_,i)=>shell(i/30)),32)
    for(let i=-7;i<=7;i++){
      const a=i*.179
      line(i%2?p.b:p.B,.012,Array.from({length:18},(_,j)=>{
        const [x,y,z,w,h]=shell(j/18)
        return [x+w*sin(a),y,z+s*h*cos(a)]
      }),.007)
    }
    oval(p.w,0,.347,s*.056,.123,.059,.046)
  }
  return k.finish(id,.143,-.41,.166)
}

export function coast(id,detail=false){
  if(!coastIds.includes(id))throw new RangeError('Unknown coast catch '+id)
  const k=sculpture(id==='thousand-turtle'||id==='glacier-king'),p=SPRITES['fish-'+id].palette
  if(id==='thousand-turtle')return ancient(k,id,p,detail)
  if(/squid|octopus|cuttlefish/.test(id))return cephalopod(k,id,p)
  if(id==='horseshoe-crab')return horseshoe(k,id,p)
  if(id.endsWith('-crab')||id==='glacier-king')return crab(k,id,p,detail)
  if(/crayfish|crawfish|shrimp|prawn|krill|isopod/.test(id))return shrimp(k,id,p)
  if(/frog|olm|tadpole/.test(id))return amphibian(k,id,p)
  if(id.endsWith('-turtle'))return turtle(k,id,p)
  if(id==='seahorse')return seahorse(k,id,p)
  return mollusc(k,id,p)
}
