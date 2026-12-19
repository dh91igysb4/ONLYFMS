import * as T from 'three'
import {workshop} from './hall.mjs'
import {weatheredStone} from './strata.mjs'
import {randomStream} from './scenery.mjs'

const {sin,cos,PI,abs,max,min}=Math
const rock=[0x696171,0x8b7569,0x71636a,0x66596a,0x897565]
const moss=[0x699946,0x84ad43,0x5d8935,0x82b24d]
const pick=(a,r)=>a[Math.floor(r()*a.length)]
const q=new T.Quaternion(),axis=new T.Vector3(0,0,1)
const ease=(x,a,b)=>T.MathUtils.smoothstep(x,a,b)

// Geological courses are irregular lobes with a weathered lip and a
// rounded shoulder. Their grass caps follow exactly the same section.
function ledge(k,r,x,z,w,d,bottom,top,green=true){
  const phase=r()*6.28,n=k.master?30:15
  function course(tint,lo,hi,profile,stone){
    const p=[],indices=[]
    profile.forEach(([v,s],i)=>{
      for(let j=0;j<n;j++){
        const a=j*2*PI/n,f=(.954+.071*sin(3*a+phase)+.039*cos(5*a-phase))/Math.pow(cos(a)**4+sin(a)**4,.205)
        const rake=stone?1-v:0
        const shift=.108*sin(phase+4*a)*rake+.06*sin(a*7-3*phase)
        const u=cos(a)*(f+shift)*s,depth=sin(a)*(f+shift)*s
        const wave=.096*sin(2*a+phase)+.061*cos(5*a)+.076*sin(a+phase)
        const dip=stone?.12*sin(phase+2*a)*sin(v*PI):0
        const y=lo+(hi-lo)*v+wave*(stone?v:1)*s+dip
        p.push(w*(u+.16*rake*sin(phase)),y,d*(depth+.122*rake*cos(phase)))
        if(i){
          const p=i*n+j,b=i*n+(j+1)%n
          indices.push(p-n,p,b,b,b-n,p-n)
        }
      }
    })
    const cap=p.length/3,last=cap-n
    p.push(0,lo,0,0,hi+.019,0)
    for(let i=0;i<n;i++)indices.push(cap,i,(i+1)%n,cap+1,last+(i+1)%n,last+i)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setIndex(indices);g.computeVertexNormals()
    k.piece(g,tint,x,0,z,1,1,1,undefined,stone?6:0,i=>{
      const tier=Math.floor(i/n)
      return stone?[.58,.72,.84,.69,.9,1.02,1.08,1.16][tier]??1:[.48,.7,1,1.12,1.13][tier]??1
    })
  }
  const fault=.515+.17*sin(phase)
  course(pick(rock,r),bottom,top,[[0,.935],[.14,1.055],[fault-.061,.953],[fault,.816],
    [fault+.048,1.011],[.836,.929],[.962,.894],[1,.772]],true)
  if(!green)return
  course(pick(moss,r),top-.165,top+.088,[[0,.81],[.21,.919],[.68,.946],[.92,.84],[1,.675]],false)
  // Smaller tufts spill across the irregular meeting line of neighbouring ledges.
  const patch=randomStream(1+Math.round(phase*1024))
  for(let j=0;j<6;j++){
    const a=phase+patch()*2*PI,s=.28+patch()*.546
    const u=x+w*s*cos(a),v=z+d*s*sin(a),h=.1+patch()*.061
    k.leaf(j%2?0x6d9c35:0x82b04a,u,top+.043,v,.161+patch()*.15,h,.196+patch()*.102)
    if(j%3===0)k.leaf(0x93be54,u+.125,top+.08,v+.113,.157,h,.129)
  }
  // Trailing groundcover rooted along just a few fractures in the rim.
  for(let i=0;i<4;i++){
    const a=r()*6.28,s=.825+.082*r(),u=x+cos(a)*w*s,v=z+sin(a)*d*s
    const h=.223+.63*r(),c=pick(moss,r)
    k.leaf(c,u,top-.056,v,.244,.162,.248)
    for(let j=0;j<4;j++){
      const u0=u+.091*cos(j*1.53),v0=v+.081*sin(j*1.53)
      k.leaf(j%2?0x45793c:c,u0,top-.04-h*j*.218,v0,.152-.017*j,.192-.02*j,.134-.017*j)
    }
    if(i===0||r()<.34){
      for(let j=-2;j<=2;j++){
        const theta=j*.46
        k.leaf(j%2?0xb0ce54:0x71a33a,u+.18*sin(theta),top+.12,v+.032*j,
          .061,.243-.015*j,.051,q.setFromAxisAngle(axis,-theta))
      }
      if(r()<.62)k.leaf(0xffc356,u,top+.275,v,.072,.061,.072)
    }
  }
}
function cliffs(master){
  const k=workshop(),r=randomStream(32573)
  k.master=master
  // A continuous bank above the falls. The high western crown breaks
  // into shorter ledges towards the downstream swimming hole.
  for(const [start,end] of [[5,22.03],[24.97,43]]){
    for(let a=start;a<end;){
      const target=1.29+r()*2.07,width=end-a<target+.74?end-a:target
      const x=a+width*.5
      const rise=3.51+1.28*Math.exp(-((x-20)**2)/24)+1.66*Math.exp(-((x-27.5)**2)/9)
      ledge(k,r,x,2.26,width*.62,1.468,.37,rise+.55*r())
      a+=width
    }
  }
  // The sloped bed reaches the spillway. Both a flow-facing lip and a
  // deep rock back remain visible through the two cracks in the curtain.
  ledge(k,r,23.53,1.683,1.872,1.991,.29,3.038,false)
  ledge(k,r,23.527,3.94,1.76,1.078,-.18,3.112,false)
  ledge(k,r,23.608,4.89,1.774,.608,-.22,2.21,false)
  for(const [a,b,d] of [[5,9,4.73],[9,12,5.61],[12,18,4.87],[18,22.1,5.91],
    [24.94,28,5.949],[28,33.47,4.804],[37.55,43,4.972]]){
    for(let x=a;x<b;){
      const target=1.23+r()*1.4,w=b-x<target+.65?b-x:target,u=x+w*.5
      const height=2.43+.66*r()+.38*sin(.84*u)+.71*Math.exp(-((u-19.1)**2)/8)
      const z=d-1.15+.14*sin(u*6)
      ledge(k,r,u,z,.64*w,1.156,.29,height)
      if(abs(u-23.5)>2.3){
        weatheredStone(k,pick(rock,r),u+.11,.36,z+.869,.562+.23*r(),height*.486,.42,r(),r()*16)
      }
      x+=w
    }
  }
  // Offset read-through shelves, wet boulders and a split lip on the
  // right. The opposite abutment has an asymmetric, taller spire.
  for(const band of [
    [21.05,3.31,1.32,1.46,5.486],[21.471,4.55,.732,1.123,4.29],
    [20.58,5.38,.826,.764,2.453],[21.67,5.496,.575,.751,1.069],
    [25.79,3.151,.992,1.584,4.971],[25.62,4.625,.814,1.279,3.642],
    [26.495,5.217,1.039,.815,1.978],[24.87,5.241,.483,.664,1.739]
  ])ledge(k,r,...band.slice(0,4),-.185,band[4])
  for(const [x,z,w,h,d] of [
    [22.03,5.53,.395,1.22,.616],[24.093,4.42,.31,3.777,.428],[24.53,5.443,.37,1.46,.53],
    [21.49,6.127,.426,.696,.622],[25.129,6.27,.597,.804,.524],[25.72,6.248,.424,.592,.379],
    [20.92,6.567,.306,.342,.259],[24.97,6.94,.275,.468,.285],[21.68,7.114,.295,.467,.27]
  ])weatheredStone(k,pick(rock,r),x,-.165,z,w,h,d,r()*.5,r()*16)
  for(const [x,z,w,h,d] of [
    [20.68,5.81,.667,1.898,.49],[21.22,5.976,.499,1.427,.393],
    [24.859,5.967,.481,1.546,.476],[25.798,5.688,.563,1.689,.532],
    [26.67,5.774,.702,1.338,.386],[27.32,5.726,.621,1.999,.422],
    [21.66,1.044,.647,4.247,.482],[22.258,1.389,.621,3.861,.499],
    [24.981,.958,.61,4.149,.606],[24.583,1.49,.439,3.865,.454],
    [23.312,.327,.256,3.738,.334]
  ])weatheredStone(k,pick(rock,r),x,-.04,z,w,h,d,r()*.57,r()*16)
  return k.finish('forest-cliffs')
}

// A vaulted gallery with a blind turn into shadow, inset stone voussoirs,
// weathered timber shoring and two independently supported oil lamps.
function gate(exit,master){
  const k=workshop(),r=randomStream(419)
  k.master=master
  const {box,beam,round,piece}=k
  k.facade(exit.x+.5,exit.z-.024,0)
  const dark=0x302638,iron=0x293842,wood=0xad6032
  for(const side of [-1,1]){
    ledge(k,r,side*1.825,-1.083,1.094,1.57,.225,side<0?3.604:4.02)
    ledge(k,r,side*1.815,.135,.757,.785,.34,side<0?2.287:1.841)
    weatheredStone(k,0x786257,side*1.426,.432,.562,.401,.962,.511,.026,5+r()*7)
  }
  ledge(k,r,0,-2.49,1.616,.95,.224,4.123)
  ledge(k,r,.08,-.773,1.506,.891,3.172,4.238)
  box(0x54403c,0,.464,-.172,2.536,.52,1.812)
  box(0x161321,0,1.804,-1.179,2.117,2.391,.174)
  box(dark,0,3.145,-.665,2.273,.464,1.463)
  for(const s of [-1,1]){
    box(dark,.961*s,1.859,-.71,.38,2.358,1.492)
    for(let j=0;j<4;j++){
      const w=.433+r()*.088
      box(j%2?0xa28a74:0x968374,s*(.849+w*.5),.91+.416*j,.045,w,.405,.727)
    }
  }
  // Individually bevel each wedge so light catches the edge of the arch.
  const start=2.368
  for(let i=0;i<11;i++){
    const theta=PI/11,l=theta*i+.018,h=l+theta-.036
    const out=i===5?1.49:1.351+.056*r()
    const path=new T.Shape()
    path.moveTo(.867*cos(l),.867*sin(l))
    path.lineTo(out*cos(l),out*sin(l))
    path.lineTo(out*cos(h),out*sin(h))
    path.lineTo(.867*cos(h),.867*sin(h))
    path.closePath()
    const g=new T.ExtrudeGeometry(path,{depth:i===5?.861:.795,bevelSegments:master?5:2,bevelSize:.014,bevelThickness:.02})
    piece(g,i===5?0xd5b789:i%2?0x9e8a7d:0xb29b85,0,start,-.384,1,1,1,undefined,6)
  }
  for(const z of [-.954,.104]){
    const tint=z<0?0x492f2f:wood
    for(const s of [-1,1]){
      box(tint,.824*s,1.681,z,.178,1.972,.207)
      beam(tint,[s*.816,2.417,z],[s*.445,2.908,z],.181,.244)
      for(const y of [.867,2.11])box(iron,s*.824,y,z,.193,.081,.223)
    }
    box(tint,0,2.931,z,1.096,.198,.246)
  }
  for(const s of [-1,1]){
    const x=s*1.088
    beam(wood,[x,2.227,.269],[x,2.227,.813],.096)
    round(iron,x,2.077,.753,.023,.295,.023,6)
    round(iron,x,1.93,.753,.21,.167,.064,8)
    round(0xffdc70,x,1.702,.753,.134,.305,.156,8)
    for(let j=0;j<4;j++)round(iron,x+.144*sin(j*PI/2),1.69,.753+.144*cos(j*PI/2),.013,.316,.014,5)
    round(iron,x,1.528,.753,.162,.055,.18,8)
  }
  for(let j=0;j<6;j++){
    const t=.319*j-1.05
    box(j<3?0x473437:0x855637,0,.746,t,1.438,.051,.107)
  }
  for(const s of [-1,1])box(iron,s*.348,.786,-.224,.047,.049,1.848)
  // Buttresses bury the rear seam of the gallery in the bank.
  for(const side of [-1,1]){
    weatheredStone(k,0x74625d,side*1.67,.215,-2.311,.811,2.77,.691,side*.5,6+side)
    weatheredStone(k,0x827169,side*2.674,.215,-1.47,.468,1.562,.866,side*.21,5+side)
  }
  return k.finish('forest-cave')
}

// Use distance along the flow as a material coordinate. The lip winds
// across the weir, so two adjacent runs never share an identical drop.
export function waterfall(time,master){
  const p=[],c=[],jet=[],idx=[],r=randomStream(124)
  function put(x,y,z,tint,u,v,kind){
    p.push(x,y,z);c.push(tint.r,tint.g,tint.b);jet.push(u,v,kind)
  }
  const white=new T.Color(0xecfff5),deep=new T.Color(0x288ea5),cyan=new T.Color(0x57ccde)
  const tint=new T.Color()
  function patch(nx,ny,vertex,round=false){
    const base=p.length/3
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      // Suppress the two unreferenced pole vertices of a spray droplet.
      // They otherwise export as zero-length normals in a GLB.
      if(round&&i===nx&&j===ny)continue
      const a=base+j*(nx+1)+i-(round?1:0),b=a+nx+1
      if(!round||i||j)vertex(i/nx,j/ny)
      if(i<nx&&j<ny){
        if(!round||j!==0)idx.push(a,b,a+1)
        if(!round||j!==ny-1)idx.push(b,b+1,a+1)
      }
    }
  }
  for(const [left,right,recession] of [[21.93,24.064,0],[24.064,25.114,.21]]){
    // Close both banks and the underside with the same parametric curve.
    const across=master?76:38,back=master?20:10,n=across+4+back
    patch(n,master?80:40,(u,v)=>{
      const i=u*n
      const s=i>across+4?(n-i)/back:min(1,max(0,(i-2)/across)),x=left+(right-left)*s
      const edge=abs(2*s-1),fold=min(1,max(0,abs(i-across*.5-2)-across*.5)*.5)
      const t=max(0,(v-.45)/.55),up=min(1,v/.45)
      const lip=4.62+.077*sin(x*4)+.052*cos(x*9)
      const z=-1.83+(lip+1.83)*up+t*(2.014-recession+.076*cos(5*x)-.071*edge)-fold*.148*t
      const flute=.023*cos(x*14)+.035*sin(x*7.8)+.012*cos(27*x)
      const y=3.421-.059*up-.193*t-3.31*t*t+flute*up*(1-t)*ease(up,.35,1)-fold*.207
      const pinch=(.195*sin(t*PI)+.039*t)*(s-.5)
      const run=6.45*up+4.2*t
      tint.copy(deep).lerp(cyan,.48+.35*up+flute)
      tint.lerp(white,min(.96,.088+.18*edge**9+.43*ease(t,.51,1)+.24*ease(up,.79,1)+flute*1.71))
      put(x-pinch+.09*t*sin(x*3.24),y,z+flute*t,tint,x,run,0)
    })
  }
  // An aerated pool breaks into incomplete reflected crests and bubbles.
  patch(master?120:72,master?15:9,(u,v)=>{
    const a=u*PI*2,d=(.005+.995*v)*(1+.066*sin(a*9)+.034*sin(a*23))
    const x=23.47+1.939*d*cos(a),z=6.62+.983*d*sin(a)
    tint.copy(white).lerp(cyan,ease(v,.24,.89)).lerp(deep,.46*ease(v,.8,1))
    put(x,.046+.129*(1-v)+.024*cos(a*11)*v,z,tint,a,d,1)
  })
  for(let i=0;i<27;i++){
    const a0=r()*PI,rad=.86+r()*.97,stride=.106+r()*.573
    patch(9,1,(u,v)=>{
      const a=a0+stride*u,d=rad+(.009+.05*sin(u*PI))*v
      tint.copy(cyan).lerp(white,.11+.69*sin(u*PI))
      put(23.48+1.52*d*cos(a),.033+.022*sin(u*PI),6.55+d*sin(a),tint,a,d,1)
    })
  }
  for(let i=0;i<89;i++){
    const x=21.991+r()*2.97,z=6.54+.363*r()-.12*sin(3*x)
    const seed=r()*6.28,d=i<47?.09+r()*.162:.016+.031*r()
    const y=d>.06?.122:.197+.351*r()
    tint.copy(white).lerp(cyan,r()*.26)
    patch(master?14:7,master?10:5,(u,v)=>{
      const a=u*2*PI,b=(v-.5)*PI
      put(x+d*cos(a)*cos(b),y+d*sin(b),z+d*sin(a)*cos(b),tint,seed,d,2)
    },true)
  }
  const g=new T.BufferGeometry()
  for(const [name,list] of [['position',p],['color',c],['stream',jet]])
    g.setAttribute(name,new T.Float32BufferAttribute(list,3))
  g.setIndex(idx);g.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.456})
  mat.onBeforeCompile=s=>{
    s.uniforms.forestTime=time
    const inputs='uniform float forestTime; varying vec3 jet,riverPoint;\n'
    s.vertexShader=inputs+'attribute vec3 stream;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      jet=stream;riverPoint=position;
      if(stream.z<.5){
        float a=sin(7.*stream.x-4.9*forestTime+2.22*stream.y);
        float lip=smoothstep(6.0,7.1,stream.y);
        transformed.y+=.017*a*(1.-lip)*smoothstep(2.,5.,stream.y);
        transformed.z+=.036*a*lip;
      }else if(stream.z>1.5){
        float a=stream.x+forestTime*(6.+sin(stream.x*2.));
        transformed.y+=(.115+.13*(1.-smoothstep(.03,.1,stream.y)))*sin(a);
        transformed.x+=.044*cos(a);
        transformed.z+=.087*sin(a+1.);
      }`)
    s.fragmentShader=inputs+`
      float cascadeHash(vec2 p){
        vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float turbulenceAt(vec2 p){
        vec2 b=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
        return mix(mix(cascadeHash(b),cascadeHash(b+vec2(1.,0.)),f.x),
                   mix(cascadeHash(b+vec2(0.,1.)),cascadeHash(b+1.),f.x),f.y);
      }
    `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(jet.z<.5){
        float descent=smoothstep(2.2,6.8,jet.y);
        float flow=jet.y-forestTime*3.12;
        float f=jet.x+.039*sin(flow*2.+jet.x);
        vec2 run=vec2(riverPoint.x,riverPoint.z-riverPoint.y-2.1*forestTime);
        float streak=turbulenceAt(run*vec2(3.3,.52));
        float spray=turbulenceAt(run*vec2(.89,1.54));
        vec3 channel=mix(vec3(.084,.51,.74),vec3(.48,.93,.94),streak);
        channel=mix(channel,vec3(.91,1.,.87),smoothstep(.69,1.04,streak+.34*spray));
        float filaments=turbulenceAt(vec2(f*10.55,flow*.92));
        float bands=turbulenceAt(vec2(f*3.91,flow*.62));
        float fizz=.22*sin(flow*6.+f*11.1)*smoothstep(7.,10.5,jet.y);
        float whiteness=smoothstep(.495,.87,.48*filaments+.52*bands+fizz);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.91,1.,.96),.91*whiteness);
        diffuseColor.rgb*=.93+.18*bands;
        diffuseColor.rgb=mix(channel,diffuseColor.rgb,descent);
      }else if(jet.z<1.5){
        float wave=jet.y*18.-forestTime*3.5+sin(jet.x*11.+forestTime);
        float bubbles=smoothstep(.52,.97,sin(wave)+.26*sin(jet.x*21.));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.99,.96),.58*bubbles);
      }
      totalEmissiveRadiance+=.21*diffuseColor.rgb*max(smoothstep(2.7,6.8,jet.y),step(.5,jet.z));`)
      .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        // Both halves share a calm upper surface up to the dividing rock.
        if(jet.z<.5){
          vec3 levelNormal=mat3(viewMatrix)*vec3(0.,1.,0.);
          normal=normalize(mix(levelNormal,normal,smoothstep(4.1,6.39,jet.y)));
        }`)
  }
  const mesh=new T.Mesh(g,mat)
  mesh.name='forest-waterfall';mesh.receiveShadow=true
  return mesh
}

export function forestFalls(scene,time,exit={x:35,z:5},quality='game'){
  const master=quality==='master'
  const models=[cliffs(master),gate(exit,master),waterfall(time,master)]
  for(const m of models){
    m.userData.terrain=true
    scene.add(m)
  }
  return models
}
