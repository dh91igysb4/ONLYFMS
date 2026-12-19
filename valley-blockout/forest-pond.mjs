import * as T from 'three'
import {workshop} from './hall.mjs'
import {joinery} from './architecture.mjs'
import {randomStream} from './scenery.mjs'
import {regionShape} from './region-shape.mjs'

const {sin,cos,PI}=Math,tau=2*PI
// Lily pads curl up at the radial notch. Each face has its own thickness
// at the rim, and the flower cups gradually open in three whorls.
export function waterLily(bloom=true,quality='game'){
  const k=workshop(),{patch,sweep}=joinery(k,quality)
  const hi=quality==='master'
  const n=hi?56:24
  for(const [x,z,r,angle,pigment] of [[0,0,.348,.14,0x699438],[.435,.118,.197,-1.92,0x9ebc46],[-.18,-.307,.166,1.63,0x508639]]){
    function point(u,v){
      const a=u*(tau-.39)+angle+.195
      const span=r*(.052+.948*v)*(1+.026*sin(a*6.))
      return [x+sin(a)*span,.023+.039*v*v*(.75+.25*cos(a*3+angle)),z+cos(a)*span*.867]
    }
    patch(pigment,n,hi?5:2,point,true,0,(i,j)=>.59+.42*j/(hi?5:2)+.057*cos(i*PI))
    patch(0x48652d,n,1,(u,v)=>{const [x,y,z]=point(u,1);return [x,y-.027*v,z]},true)
    k.round(pigment,x,.021,z,.046,.01,.046,9)
    if(hi||r>.31)for(let i=0;i<7;i++){
      const u=.04+.151*i
      sweep(0x96b94f,[.051,.42,.92].map(v=>point(u,v)),.004,0,3)
    }
  }
  if(bloom){
    k.round(0x718635,-.065,.072,.031,.032,.129,.019,7)
    for(let row=0;row<3;row++){
      const cnt=8-row
      for(let i=0;i<cnt;i++){
        const a=tau*i/cnt+row*1.239
        patch([0xf27b94,0xffbdc2,0xffefdb][row],hi?7:3,hi?8:4,(u,v)=>{
          const w=2*u-1,side=w*.066*sin(PI*(.02+.94*v))**.68
          const f=.019+(.212-.059*row)*v
          return [sin(a)*f+cos(a)*side-.065,.093+row*.013+.043*v+(.039+.031*row)*v*v+.028*w*w,
            cos(a)*f-sin(a)*side+.031]
        },true)
      }
    }
    for(let i=0;i<9;i++)k.leaf(0xffb332,-.065+.037*sin(i*.71),.162+.022*sin(i),.031+.037*cos(i*.71),.02,.041,.02)
  }
  const m=k.finish(bloom?'연분홍 수련':'어린 수련잎')
  m.material.side=T.DoubleSide
  return m
}
// Both pairs of wings hinge at the thorax. Use a tapered abdomen with
// segmented colour bands so close-up views also work with no texture.
export function dragonfly(quality='game'){
  const k=workshop(),hi=quality==='master'
  const {patch,sweep}=joinery(k,quality)
  const axis=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI/2)
  k.round(0xb6321d,0,0,-.103,.02,.37,.041,hi?14:7,axis)
  for(let i=0;i<6;i++)k.round(0xfb7a2f,0,0,-.251+.042*i,.025+.002*i,.029,.026+.002*i,8,axis)
  const bulb=new T.SphereGeometry(1,hi?16:9,hi?10:6)
  k.piece(bulb,0xd6502b,0,0,.087,.068,.073,.111)
  k.piece(bulb,0xbe3627,0,0,.178,.055,.044,.045)
  for(const s of [-1,1]){
    k.piece(bulb,0x203945,s*.039,0,.186,.044,.052,.05)
    k.piece(bulb,0x99e1c3,s*.043,.022,.214,.02,.02,.024)
    for(let j=0;j<2;j++){
      const wing=(u,v)=>[s*(.023+v*(.361+j*.038)),.018+.067*v+.027*sin(PI*v)+.012*u,
        .043+j*.083+v*(.248*j-.153)+(.056+v*.013)*(2*u-1)*sin(PI*(.02+.966*v))**.55]
      patch(j?0xbaeae0:0xffe9b1,hi?5:2,hi?12:5,wing,s<0)
      sweep(0xab8549,[.02,.26,.61,.96].map(v=>wing(.942,v)),.0034,0,3)
      if(hi)for(const v of [.246,.399,.547,.695]){
        sweep(0xceac62,[.08,.62,.936].map(u=>wing(u,v+u*.13)),.00129,0,3)
      }
      patch(0x7c3529,1,2,(u,v)=>wing(.7+.28*u,.719+.087*v),s<0)
    }
  }
  const m=k.finish('고추잠자리')
  m.material.side=T.DoubleSide
  m.castShadow=false
  return m
}
export function wingBeat(m,time){
  const base=m.material.onBeforeCompile
  m.material.customProgramCacheKey=()=>'forest-dragonfly'
  m.material.onBeforeCompile=(s,r)=>{
    base(s,r);s.uniforms.driftTime=time
    s.vertexShader='uniform float driftTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.y+=max(0.,abs(position.x)-.071)*.54*sin(47.*driftTime+position.z*3.);`)
  }
}
export function pondLife(scene,time){
  const shape=regionShape('forest')
  const rand=randomStream(59251)
  for(const bloom of [true,false]){
    const src=waterLily(bloom)
    const pads=bloom?[[11.29,24.78,1.12],[15.64,28.1,1.32],[17.49,26.22,.96],[9.46,27.22,.87]]:
      [[10.36,25.14,.84],[12.02,24.69,.68],[9.89,27.74,.78],[8.85,27.1,.68],[16.54,27.89,.95],[16.37,28.32,.53],[14.98,28.39,.74],[17.77,26.93,.71],[17.22,25.68,.61],[12.59,28.41,.61],[12.26,28.13,.48]]
    const batch=new T.InstancedMesh(src.geometry,src.material,pads.length)
    batch.name=src.name;batch.receiveShadow=batch.castShadow=true
    pads.forEach(([x,z,r],i)=>{
      const [u,v]=shape.point(x,z)
      batch.setMatrixAt(i,new T.Matrix4().makeRotationY(rand()*tau).scale(new T.Vector3(r,r,r)).setPosition(u,.008,v))
    })
    scene.add(batch)
  }
  const insect=dragonfly()
  wingBeat(insect,time)
  const flyers=[insect,insect.clone()]
  scene.add(...flyers)
  return t=>{
    for(const [i,m] of flyers.entries()){
      const a=.73*t+4.5*i+.66*sin(t*1.58+2.7*i)
      const [x,z]=shape.point(11.27+4.28*i+1.04*sin(a),26.03+.91*cos(a*.79))
      m.position.set(x,.614+.126*cos(2.4*a)+.12*sin(2.51*t),z)
      m.rotation.set(.1*cos(a),a+PI*.5,.19*cos(a*1.32))
      m.scale.setScalar(i?.68:.71)
    }
  }
}

// Each blade bows away from its shoot and twists around its rib. Amber
// seed heads taper to a point above a separate, gently bent stalk.
export function bulrush(k,variant,seeds,quality='game'){
  const master=quality==='master',roll=randomStream(545512+variant*932)
  const {patch,sweep,turned}=joinery(k,quality)
  const greens=[0x617e3c,0x91a543,0xbbc457,0x62974f,0x789944]
  for(let j=0;j<11;j++){
    const a=j*2.4+roll()*.53,r=.21*roll(),x=sin(a)*r,z=cos(a)*r
    const h=.41+roll()*.48,w=.034+roll()*.031,bend=.18+.23*roll(),twist=.6-roll()*1.2
    patch(greens[j%5],2,master?9:4,(u,v)=>{
      const spread=.066*v+bend*v*v
      const width=(u*2-1)*w*(.08+.92*Math.pow(1-v,.61))
      const spin=a+twist*v
      return [x+spread*sin(a)+cos(spin)*width,
        -.059+h*v*(1.44-.47*v)-.093*v**5-.015*Math.abs(u-.5),
        z+spread*cos(a)-sin(spin)*width]
    },false,0,(u,v)=>.613+.51*v/(master?9:4)-.12*Math.abs(u-1))
    if(j>1||!seeds)continue
    const y=.624+roll()*.328
    const d=(j-.51)*.21
    sweep(0x96a343,[[x,-.07,z],[x+d*.44,y*.49,z-.062],[x+d,y+.036,z-.059]],.018)
    turned(j?0x914b24:0xa6552c,x+d,y,z-.059,[[.009,0],[.044,.032],[.043,.221],[.027,.263],[.001,.29]],7)
    k.round(0xffcb70,x+d,y+.296,z-.059,.009,.092,.005,6)
  }
}

// Fallen leaves catch on path shoulders and in root hollows. Sample only
// real grass, so the painted verge and physical walkway stay registered.
export function pathLitter(scene,world){
  const k=workshop(),r=randomStream(726634),grass=new Set(['lawn','trail','flowers'])
  const {patch}=joinery(k)
  const dyes=[0xd79a39,0xe7bd54,0x9f5f26,0xb58337,0xb5b640,0xe8d283]
  for(let i=0;i<365;i++){
    const x=1+46*r(),z=6.5+24.5*r(),u=Math.floor(x),v=Math.floor(z)
    if(!grass.has(world.tiles[v][u]))continue
    if(![[1,0],[0,1],[-1,0],[0,-1]].every(([a,b])=>grass.has(world.tiles[v+b]?.[u+a])))continue
    const lane=world.tiles[v][u]==='trail'
    if(lane&&r()<.58)continue
    const n=lane?2:3+Math.floor(4*r())
    for(let j=0;j<n;j++){
      const a=r()*tau,b=.56*r(),l=.092+.158*r(),w=l*.253
      const X=x+b*sin(j*2.399),Z=z+b*cos(j*2.399)
      patch(dyes[Math.floor(r()*dyes.length)],2,2,(u,v)=>{
        const d=w*(u*2-1)*(.117+sin(v*PI))
        return [X+d*cos(a)+l*v*sin(a),.753+.023*Math.abs(2*v-1)+.021*Math.abs(2*u-1),Z-d*sin(a)+l*v*cos(a)]
      },true)
    }
  }
  const leaves=k.finish('길섶의 마른 잎')
  leaves.material.side=T.DoubleSide
  leaves.castShadow=false;leaves.userData.terrain=true
  scene.add(leaves)
}

// Sparse windfall at the deciduous trees. Derive release points from the
// projected tree matrices and use the grove clock, including pause/resume.
export function driftingLeaves(scene,time){
  const tree=new T.Matrix4(),sources=[],rand=randomStream(779824)
  for(const m of scene.children){
    const variant=m.geometry?.userData.groveVariant
    if(!m.isInstancedMesh||!(variant===3||variant===4))continue
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,tree)
      const a=tree.elements
      if(a[5]<.62||a[14]<6||rand()>.75)continue
      sources.push([a[12],a[13]+3.04*a[5],a[14],rand()])
    }
  }
  if(!sources.length)return
  const blade=new T.BufferGeometry()
  blade.setAttribute('position',new T.Float32BufferAttribute([
    0,.01,-.099, -.046,.008,-.018, .002,.026,.014, .052,0,-.02, 0,-.012,.093
  ],3))
  blade.setIndex([0,1,2,0,2,3,1,4,2,2,4,3])
  const mat=new T.ShaderMaterial({
    uniforms:{clock:time},side:T.DoubleSide,vertexShader:`
    uniform float clock;
    varying vec3 dye;
    void main(){
      vec4 a=instanceMatrix[3];
      float h=instanceMatrix[1].y;
      float seed=instanceMatrix[0].x;
      float t=fract(clock*(.098+.054*seed)+seed);
      float w=seed*46.+t*17.;
      float angle=w+.85*cos(2.*w);
      vec3 p=vec3(position.x*cos(angle)+position.z*sin(angle),position.y+position.z*sin(1.65*w)*.63,position.z*cos(angle)-position.x*sin(angle));
      p*=smoothstep(.0,.093,t)*(1.-smoothstep(.67,.963,t));
      p+=vec3(.62*sin(w*.68)+1.26*t,.21*sin(w)-t*h,.48*cos(w*.57));
      dye=mix(vec3(.749,.329,.039),vec3(.996,.836,.094),seed);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(a.xyz+p,1.);
    }`,fragmentShader:`varying vec3 dye;void main(){gl_FragColor=vec4(dye,1.);}`
  })
  const leaves=new T.InstancedMesh(blade,mat,sources.length)
  leaves.name='바람에 지는 잎'
  sources.forEach(([x,y,z,seed],i)=>leaves.setMatrixAt(i,
    new T.Matrix4().makeScale(seed,y-.78,1).setPosition(x,y,z)))
  leaves.frustumCulled=false
  scene.add(leaves)
}
