import * as T from 'three'

// Particles live outside the animal mesh. In the world only the faint
// backlight and the nearest sparks are drawn, never an opaque backdrop.
export function catchAura(fish,exhibit=false){
  const {profile,size,id}=fish
  if(!profile)return null
  const {tint,flash,sea,mythic}=profile
  const seedId=[...id].reduce((x,c)=>(31*x+c.charCodeAt(0))%997,1)
  const uniforms={
    phaseOffset:{value:seedId*.013},arrival:{value:1},
    tint:{value:tint},flash:{value:flash},sea:{value:sea},now:{value:0},
    hero:{value:+mythic},frost:{value:+(id==='white-dragon'||id==='snowwhite-taimen')},
    royal:{value:+(id==='dragon-king')},jade:{value:+(id==='imugi')},
    radius:{value:Math.max(.19,size.y*.47)},showcase:{value:+exhibit},
  }
  const group=new T.Group()
  group.name='물빛 · '+fish.info.name
  const common=`
    uniform vec3 tint, flash, sea;
    uniform float now, hero, frost, royal, jade, radius, showcase, phaseOffset, arrival;
  `
  const veil=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthWrite:false,transparent:!exhibit,
    vertexShader:common+`
      varying vec2 p;
      void main(){
        p=position.xy;
        if(showcase>.5){
          p*=vec2(.79,.65);
          gl_Position=vec4(position.xy,.9999,1.);
        }else{
          p*=vec2(.91,.44+radius);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,-.23,1.);
        }
      }`,
    fragmentShader:common+`
      varying vec2 p;
      void main(){
        vec2 uv=vec2(p.x,p.y*1.18);
        float d=length(uv);
        float theta=atan(uv.y,uv.x+1.e-6);
        float beams=.5+.5*cos(theta*18.+.74*sin(7.*theta-.64*now)+.4*now);
        float crest=1.-smoothstep(.0,.012,abs(d-.446));
        float mark=1.-smoothstep(.0,.0027,abs(d-.427));
        float gild=royal*(.47*mark+.15*crest)*(.61+.39*cos(30.*theta+now*.23));
        // Currents around the jade pearl and the white dragon's crest.
        float breeze=p.y+.21*sin(4.*p.x+.4*sin(now*.54))+.055*sin(8.*p.x+now*.3);
        float mist=(jade+.55*frost)*smoothstep(.08,.39,abs(p.x))*
          exp(-14.*abs(breeze))*(.53+.47*sin(89.*breeze+4.*sin(7.*p.x+now*.55)));
        vec3 magic=flash*gild+tint*mist*.25;
        float halo=exp(-4.1*d*d);
        float w=sin(3.8*theta+now*.72+.4*sin(9.*theta-now*.6));
        float ring=exp(-39.*abs(d-.417-.02*w));
        float aura=halo*(1.+.24*hero*beams*beams)+hero*ring*.15;
        if(showcase>.5){
          // Light through a moving surface. The centre stays quieter so
          // that the grooves in scales and translucent fins stay legible.
          float x=(p.x+.3+.14*cos(phaseOffset))/(1.38-p.y);
          float a=sin(x*24.+now*.28)+sin(x*38.-now*.36)+.41*sin(x*69.+now*.54);
          float shafts=pow(max(0.,a*.4),2.)*smoothstep(-.56,.64,p.y);
          vec3 water=sea*(.26+.87*(p.y+.6)+.37*halo);
          water+=mix(tint,flash,.16)*(.105*aura+.06*shafts)+vec3(.033,.061,.093)*shafts;
          water+=.012*flash*halo*(.5+.5*beams)*hero+magic;
          float ripples=sin(19.*p.x+now*.41)*cos(8.*p.y+.4*now);
          water+=.015*tint*halo*(.5+.5*ripples);
          water*=1.-.51*smoothstep(.38,1.,d);
          gl_FragColor=vec4(water,1.);
        }else{
          float reveal=sin(3.14159*arrival);
          float wave=exp(-34.*abs(d-.22-.50*arrival));
          float a=(.31+.31*hero)*aura*(1.-smoothstep(.51,.79,d));
          vec3 tintBehind=mix(tint,flash,.35*beams);
          // A dark core makes the gold scales readable against pale sand.
          tintBehind=mix(tintBehind,sea,royal*(1.-smoothstep(.29,.59,d)));
          gl_FragColor=vec4(tintBehind+magic+.4*reveal,min(.87,a+wave*reveal*.68));
        }
        #include <colorspace_fragment>
      }`
  }))
  veil.frustumCulled=false
  veil.renderOrder=exhibit?-20:1
  group.add(veil)
  // One instanced quad for the whole swirl. Particles move in depth, so
  // the dorsal spines can hide them. No per-frame JS allocation or RNG.
  const quad=new T.PlaneGeometry(2,2)
  const g=new T.InstancedBufferGeometry().copy(quad)
  quad.dispose()
  const count=exhibit?(mythic?93:54):(mythic?33:16)
  g.instanceCount=count
  const seed=new Float32Array(count*4)
  let state=seedId
  const fraction=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  for(let i=0;i<count;i++)seed.set([i,fraction(),fraction(),fraction()],i*4)
  g.setAttribute('seed',new T.InstancedBufferAttribute(seed,4))
  const sparks=new T.Mesh(g,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:common+`
      attribute vec4 seed;
      varying vec2 p;
      varying vec3 light;
      varying vec2 mode;
      void main(){
        float fleck=step(9.+hero*6.,seed.x);
        float speed=mix(.26,.68,seed.w);
        float a=seed.x*2.39996+now*speed*.44+phaseOffset;
        float t=fract(now*.105*speed+seed.y);
        float pulse=.5+.5*sin(now*(1.6+seed.z*2.)+seed.x*1.94);
        float peak=pow(pulse,4.);
        float phase=sin(3.14159*t);
        vec3 q=vec3(cos(a)*(.436+.15*seed.z),sin(a)*(radius+.069+.127*seed.w),.19*sin(2.*a));
        q.x+=.036*sin(now*.6+a*3.);
        q.y+=.038*cos(now+a*2.);
        vec3 drift=vec3((seed.z-.5)*(1.4+.27*showcase)+.047*sin(a+t*6.),
          (t-.5)*(radius*2.+.66)*(1.-2.*frost),seed.w*.58-.3);
        q=mix(q,drift,fleck);
        q.xy*=.48+.52*arrival+.20*sin(3.14159*arrival);
        float scale=mix(.018+.039*peak+.006*hero,.004+.012*seed.w+.006*peak,fleck);
        scale*=mix(1.67,1.,showcase)*(1.+.72*sin(3.14159*arrival));
        mode=vec2(fleck,mix(.43+.54*pulse,phase*(.39+.54*pulse),fleck));
        light=mix(flash,tint,smoothstep(.36,.67,seed.z));
        float turn=seed.x+.28*now;
        p=mix(position.xy,mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*position.xy,fleck);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(q+vec3(scale*position.xy,0.),1.);
      }`,
    fragmentShader:common+`
      varying vec2 p, mode;
      varying vec3 light;
      void main(){
        float r=length(p);
        float halo=pow(max(0.,1.-r),3.);
        vec2 crosshair=abs(p)*vec2(1.37,1.);
        float star=1.-smoothstep(.74,1.,sqrt(crosshair.x)+sqrt(crosshair.y));
        float snow=abs(cos(3.*atan(p.y,p.x)));
        float hexagon=1.-smoothstep(.54,.84,r+.64*(1.-snow));
        float bead=1.-smoothstep(.08,.32,r);
        float body=mix(star,mix(bead,hexagon,frost),mode.x);
        body=mix(body,1.-smoothstep(.13,.43,abs(p.x)+abs(p.y)*.52),royal*mode.x);
        float a=( .58*halo+body)*mode.y;
        gl_FragColor=vec4(mix(light,vec3(1.),.61*body)*1.46,min(1.,a));
        #include <colorspace_fragment>
      }`
  }))
  sparks.frustumCulled=false
  sparks.renderOrder=2
  group.add(sparks)
  function update(t,model,camera,age){
    uniforms.arrival.value=age==null?1:T.MathUtils.clamp((age-260)/840,0,1)
    uniforms.now.value=t
    if(!exhibit){
      group.position.copy(model.position)
      group.scale.copy(model.scale)
      group.quaternion.copy(camera.quaternion)
    }
  }
  return {group,update,dispose(){
    group.removeFromParent()
    for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose()}
    group.clear()
  }}
}
