import * as T from 'three'
import {fogDensity,isSnow,isWet,nightLevel,shownWeather} from '../src/games/fishing/clock.ts'
import {randomStream} from './scenery.mjs'
import {regionShape} from './region-shape.mjs'
import {mobileProfile} from './render-budget.mjs'

// Uniform channels: liquid precipitation, solid precipitation, marsh
// density and time of day. No renderer clock drives game conditions.
export function weatherState(map,cond,out=new T.Vector4()){
  if(map.indoor)return out.set(0,0,0,0)
  const wet=isWet(cond.weather),snow=isSnow(cond)||(map.snowy&&wet&&cond.weather!=='thunder')
  return out.set(wet&&!snow?1:0,snow?1:0,map.fog?fogDensity(cond):0,nightLevel(cond.gameMinute))
}

// Recycle particles outside the visible cylinder. The origin for motion
// is fixed in the world so walking/turning never drags the streaks along.
function precipitation(time,weather,airFx,center){
  const geometry=new T.InstancedBufferGeometry()
  const face=new T.PlaneGeometry()
  geometry.index=face.index
  geometry.setAttribute('position',face.attributes.position)
  geometry.instanceCount=mobileProfile?1200:2200
  const rand=randomStream(42731)
  geometry.setAttribute('seed',new T.InstancedBufferAttribute(Float32Array.from({length:4*Math.ceil(1.55*geometry.instanceCount)},rand),4))
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    defines:{RADIUS:mobileProfile?'13.5':'17.0'},
    uniforms:{time,pixelHeight:{value:1},weather:{value:weather},airFx:{value:airFx},center:{value:center}},
    vertexShader:`
      attribute vec4 seed;
      uniform float time,pixelHeight;
      uniform vec4 weather;
      uniform vec3 center,airFx;
      varying vec2 uv0;
      varying float opacity;
      void main(){
        bool snow=weather.y>.5;
        float phase=seed.w*6.283185;
        float speed=(snow?1.17+airFx.z*.56:12.6)*(.74+seed.x*.49);
        vec3 velocity=vec3(snow?.61:2.16,-speed,snow?.22:.77);
        // Snow squalls blow along the same bearing as the drifting banks.
        velocity.xz+=airFx.z*vec2(2.49,.89);
        vec3 span=vec3(2.*RADIUS,12.,2.*RADIUS);
        vec3 lower=vec3(RADIUS,3.,RADIUS);
        vec3 p=seed.xyz*span+velocity*time;
        float spin=time*(1.6+seed.z)+phase;
        if(snow)p.xz+=vec2(.33*sin(spin)+.49*cos(time*.63+seed.y*7.),.39*cos(spin*.82));
        vec3 delta=mod(p-center+lower,span)-lower;
        p=center+delta;
        vec4 eye=viewMatrix*vec4(p,1.);
        float fade=(1.-smoothstep(RADIUS-4.,RADIUS,length(delta.xz)))*smoothstep(-3.,-1.9,delta.y)
                   *(1.-smoothstep(6.,9.,delta.y))*smoothstep(.42,1.72,-eye.z);
        float size=.68+.73*seed.w;
        float unit=2.*mix(-eye.z,1.,projectionMatrix[3][3])/(pixelHeight*projectionMatrix[1][1]);
        if(snow){
          float diameter=max(.094*size,3.*unit);
          eye.xy+=position.xy*vec2(1.,.87+.23*cos(spin))*diameter;
          opacity=(.71+.22*cos(spin))*fade;
        }else{
          vec3 v=mat3(viewMatrix)*velocity;
          // Project the falling direction even when looking straight down.
          vec2 dir=v.xy+eye.xy*v.z/max(.2,-eye.z);
          vec2 axis=dir/max(.001,length(dir));
          float width=max(1.65*unit,.02*size);
          eye.xy+=size*position.y*axis*clamp(length(dir)*.027,.075,.46)
                   +position.x*vec2(-axis.y,axis.x)*width;
          opacity=(.37+.32*seed.z)*fade*min(1.,.029*size/width);
        }
        uv0=position.xy*2.;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform vec4 weather;
      varying vec2 uv0;
      varying float opacity;
      void main(){
        bool snow=weather.y>.5;
        float shape=snow?1.-smoothstep(.065,1.,dot(uv0,uv0)):
          (1.-smoothstep(.08,1.,abs(uv0.x)))*smoothstep(-1.,.69,uv0.y)*(1.-smoothstep(.75,1.,uv0.y));
        vec3 tint=snow?vec3(1.21,1.26,1.31):vec3(.64,.88,1.06);
        gl_FragColor=vec4(tint*(1.-.27*weather.w),opacity*shape);
      }`
  })
  const drops=new T.Mesh(geometry,material)
  drops.onBeforeRender=renderer=>{
    material.uniforms.pixelHeight.value=renderer.getRenderTarget()?.height??renderer.domElement.height
  }
  drops.name='강수'
  drops.renderOrder=9
  drops.frustumCulled=false
  return drops
}

// Small, depth-tested halos on the actual lamp posts, brightest in
// wet evening mist. Use the same deformation as the merged boardwalk.
function lampGlow(points,weather){
  const shape=regionShape('swamp')
  const material=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{weather:{value:weather}},
    vertexShader:`
      varying vec2 coord;
      void main(){
        vec4 eye=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        eye.xyz+=vec3(position.xy*1.72,.148);
        coord=position.xy*2.;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 coord;
      uniform vec4 weather;
      void main(){
        float r=dot(coord,coord);
        float glow=exp(-r*7.)*.45+exp(-r*48.)*1.35;
        gl_FragColor=vec4(1.,.56,.18,glow*weather.w*(.55+weather.z));
      }`
  })
  const glow=new T.InstancedMesh(new T.PlaneGeometry(),material,points.length)
  const matrix=new T.Matrix4()
  points.forEach(([x,y,z],i)=>{
    const [u,v]=shape.point(x,z)
    glow.setMatrixAt(i,matrix.makeTranslation(u,y,v))
  })
  glow.name='물안개 속 등불'
  glow.frustumCulled=false
  glow.visible=false
  return glow
}

export function liveWeather(scene,map,time){
  if(map.indoor)return null
  const weather=scene.userData.weather=new T.Vector4()
  // Rainbow, fog and blowing snow are visual states, independent of
  // wetness (including the marsh's own visibility rules).
  const airFx=scene.userData.airFx=new T.Vector3()
  const center=new T.Vector3()
  const lamps=scene.userData.marshLights
  const glow=lamps?lampGlow(lamps,weather):null
  if(glow)scene.add(glow)
  let drops
  return {
    update(cond,position){
      weatherState(map,cond,weather)
      const shown=shownWeather(cond.weather,map.snowy)
      airFx.set(shown==='rainbow'?1:0,shown==='fog'?1:0,shown==='blizzard'?1:0)
      center.copy(position)
      if(glow)glow.visible=weather.w>0
      if(weather.x||weather.y){
        if(!drops){
          drops=precipitation(time,weather,airFx,center)
          scene.add(drops)
        }
        const storm=['downpour','blizzard','thunder'].includes(cond.weather)
        const amount=cond.weather==='drizzle'?.24:storm?1.55:1
        drops.geometry.instanceCount=Math.floor((mobileProfile?1200:2200)*amount)
        drops.visible=true
      }else if(drops)drops.visible=false
    },
    hide(){
      if(drops)drops.visible=false
      if(glow)glow.visible=false
    }
  }
}

// Depth reconstruction in the existing colour pass avoids an additional
// full-size target. Match the four-to-seven tile falloff of the marsh.
export const atmosphere=`
  uniform vec4 weather;
  uniform vec3 groundFocus;
  uniform vec2 mapOrigin;
  // A single depth-aware pass across the active map and its neighbours.
  // Sample drifting banks in continuous world space; use the real viewing
  // distance at eye level, or ground distance from the player in orbit.
  vec3 mistAt(vec3 color,vec3 p,bool sky){
    float snow=airFx.z;
    vec3 mist=mix(vec3(.61,.739,.77),vec3(.722,.811,.937),snow)*(1.-.52*weather.w);
    if(sky){
      float up=smoothstep(.03,.66,normalize(p-origin).y);
      return mix(color,mist,.94-.51*up);
    }
    float reach=first?length(p-origin):length(p.xz-groundFocus.xz);
    vec2 q=p.xz+mapOrigin-wind(time)*mix(.93,12.,snow);
    float drift=.68*sunGap(q*.19)+.32*sunGap(q*vec2(.34,.59)-wind(time));
    float low=1.-smoothstep(.23,3.4+2.*snow,p.y-poolHeight+1.8-3.6*drift);
    float density=.039+low*(.027+.058*drift)+.041*snow;
    float opticalDepth=max(0.,reach-1.35)*density;
    // Avoid double obscuration in the marsh and in the snowy distance.
    float veil=(1.-exp2(-opticalDepth))*(1.-.57*weather.z)*(1.-.18*snow);
    return mix(color,mist*(.92+.14*drift),veil);
  }
  float rainRing(vec2 p,float footprint){
    vec2 cell=floor(p);
    float seed=frond(cell);
    float cycle=time*(.56+.71*seed)+seed*37.;
    vec2 hit=cell+floor(cycle)*vec2(.79,1.47);
    vec2 center=.22+.56*vec2(frond(hit+3.1),frond(hit-2.1));
    float t=fract(cycle)*(1.17+.78*frond(hit));
    vec2 v=fract(p)-center;
    float radius=(.012+.201*t)*(.64+.36*seed);
    float d=length(v)-radius;
    float w=.009+max(.008,footprint);
    float band=1.-smoothstep(.0,w,abs(d));
    band+=.35*(1.-smoothstep(.0,w,abs(d+.047)))*smoothstep(.35,.71,t);
    return band*(1.-smoothstep(.03,.98,t))*smoothstep(.0,.11,t)
      *(.67+.32*sin(v.x*52.+v.y*21.+seed*11.))*(1.-smoothstep(.026,.08,w));
  }
  vec3 weatherAt(vec3 color,vec3 p,bool sky,float footprint){
    vec3 delta=p-groundFocus;
    float range=length(delta.xz);
    float night=weather.w;
    vec3 ray=normalize(p-origin);
    float wet=weather.x+weather.y;
    vec3 normal=cross(dFdx(p),dFdy(p));
    float levelFace=smoothstep(.84,.99,normal.y/max(1.e-9,length(normal)));
    if(wet>.0){
      vec3 cloud=mix(vec3(.29,.421,.54),vec3(.64,.773,.86),weather.y)*(1.-.51*night);
      if(sky){
        color=mix(color,cloud*(1.-.34*max(0.,ray.y)),.81);
      }else{
        float air=smoothstep(1.8,26.,range);
        color*=mix(vec3(.765,.864,.979),vec3(.971,1.01,1.089),weather.y);
        if(weather.x>.0){
          float pool=1.-smoothstep(.048,.096,abs(p.y-poolHeight));
          float sheen=pow(1.-clamp(abs(ray.y),0.,1.),3.);
          color=mix(color,cloud,levelFace*(.03+.26*sheen));
          if(pool>.0&&levelFace>.0){
            vec2 local=mat2(.8,.6,-.6,.8)*p.xz;
            float ring=rainRing(local*1.19,footprint*1.19);
            ring+=.67*rainRing(p.xz*1.47,footprint*1.47);
            color+=vec3(.235,.39,.48)*ring*levelFace*pool*(1.-.4*night);
          }
        }else if(levelFace>.0&&p.y>poolHeight+.08){
          // Light dusting on level surfaces, leaving the sea and ice clear.
          float deposit=smoothstep(.34,.76,sunGap(p.xz*.68)+.13*sunGap(p.xz*3.7));
          color=mix(color,cloud,levelFace*deposit*.28*smoothstep(1.1,2.8,range));
        }
        color=mix(color,cloud,(.47+.09*weather.y)*air);
      }
    }
    if(weather.z>.0){
      vec3 mist=mix(vec3(.283,.426,.402),vec3(.112,.194,.238),night);
      if(sky)return mix(color,mist,.91-.44*smoothstep(.03,.6,ray.y));
      // Rolling low banks gather over water and break around the raised walkways.
      vec2 q=p.xz*vec2(.28,.39)-wind(time)*.74;
      float drift=.69*sunGap(q)+.31*sunGap(q*2.38+wind(time));
      float low=1.-smoothstep(.22,2.2,p.y-1.3*drift);
      float density=weather.z*(.105+.895*smoothstep(3.9,7.1,range));
      density*=.87+.36*drift+low*(drift-.16)*.84;
      density+=smoothstep(7.,23.,range)*.32;
      color+=night*vec3(.024,.032,.041)*(1.-smoothstep(3.9,7.1,range));
      color=mix(color,mist*mix(.82,1.14,drift),min(.95,density));
    }
    return color;
  }
`
