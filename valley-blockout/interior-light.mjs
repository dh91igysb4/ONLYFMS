import * as T from 'three'
import {shafts} from './light-shafts.mjs'
import {THEME_LOOK} from '../src/games/fishing/gallery.ts'

// Local pools of light, packed as lamp, stove, pendant and sconce.
// A room has one lookup regardless of how many lamps the owner places.
function lampField(lights,items,width,depth){
  const n=5,w=n*width,h=n*depth
  const data=new Uint8Array(w*h*4)
  function stamp(x,z,r,channel){
    const x0=Math.max(0,Math.floor((x-r)*n)),x1=Math.min(w,(x+r)*n)
    const z0=Math.max(0,Math.floor((z-r)*n)),z1=Math.min(h,(z+r)*n)
    for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
      const d=Math.max(0,1-(((i+.5)/n-x)**2+((j+.5)/n-z)**2)/(r*r))
      const ix=(j*w+i)*4+channel
      data[ix]=Math.min(255,data[ix]+Math.round(255*d*d))
    }
  }
  for(const source of lights)stamp(...source)
  for(const {furnishing,x,z} of items){
    if(furnishing==='lamp')stamp(x+.5,z+.5,2.23,0)
    if(furnishing==='stove')stamp(x+.5,z+.89,1.94,1)
  }
  const field=new T.DataTexture(data,w,h,T.RGBAFormat)
  field.magFilter=field.minFilter=T.LinearFilter
  field.needsUpdate=true
  return field
}

// The rear wall, worktops and planks are separate draw calls. Derive their
// light from the same room coordinates so it continues across joints, rugs
// and the feet of each piece of furniture without an extra light pass.
export function finishRoom(world,scene,time){
  const width=world.tiles[0].length,depth=world.tiles.length
  const home=world.id.startsWith('home'),gallery=world.id==='hall2'
  const hearth=home&&width>=12?Math.min(10.283,width-1.99):-8
  const layout={value:[width,depth,home?2:1,hearth]}
  const theme=gallery&&world.live?.gallery?.theme
  const accent={value:new T.Color(theme?.light?THEME_LOOK[theme.id].fxColor:0xffe6ad)}
  // Record only bays where the joinery actually fitted a window. Forecasts,
  // aquariums, the tide chart and trophy walls can replace entire bays.
  const panel=scene.getObjectByName('북쪽 벽'),windows=panel.userData.windows
  const mask={value:windows.reduce((bits,x)=>bits|(1<<(x>>2)),0)}
  const field={value:lampField(panel.userData.lights,world.items,width,depth)}
  panel.material.addEventListener('dispose',()=>field.value.dispose())
  const weather={value:new T.Vector2()}
  scene.userData.roomWeather=(dark,wet)=>weather.value.set(dark,Number(wet))
  const sun={get value(){
    const {x:dark,y:wet}=weather.value
    return (1-dark)*(1-.83*wet)*T.MathUtils.smoothstep(panel.scale.y,.52,.99)
  }}
  const wall=layout.value[2]-.27
  const beams=windows.map(x=>({
    from:[x,2.226,wall],to:[x-1.35,-.074,wall+5],
    radius:[.94,.636],color:0xffdf9c,strength:gallery?.128:.221
  }))
  shafts(scene,time,beams,sun)
  const seen=new Set()
  scene.traverse(mesh=>{
    const mat=mesh.material
    if(!mesh.isMesh||!mesh.geometry.attributes.paint||seen.has(mat))return
    seen.add(mat)
    const rear=mesh.name==='북쪽 벽'
    const key=mat.customProgramCacheKey(),paint=mat.onBeforeCompile
    mat.customProgramCacheKey=()=>key+'-interior-'+(gallery?'gallery':home?'home':'hall')+(rear?'-rear':'')
    mat.onBeforeCompile=(s,r)=>{
      paint(s,r)
      if(gallery)s.uniforms.exhibitLight=accent
      s.uniforms.roomSun=sun
      s.uniforms.roomWeather=weather
      s.uniforms.roomWindows=mask
      s.uniforms.roomLamps=field
      s.uniforms.roomClock=time
      s.uniforms.roomLayout=layout
      if(rear)s.vertexShader='uniform float roomClock;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        if(paint==9.){
          float tip=smoothstep(.42,1.08,position.y);
          float phase=roomClock*4.9+position.x*12.-5.*position.y;
          transformed.x+=tip*(.053*sin(phase)+.019*cos(phase*1.83));
          transformed.y+=tip*.094*cos(phase*1.43);
        }
        if(paint==11.)transformed.x+=.067*smoothstep(.76,1.38,position.y)*sin(1.41*roomClock+3.*position.x);
        if(paint==12.){
          transformed.y+=.083*sin(roomClock*2.11+position.x);
          transformed.x+=.041*sin(roomClock*1.87+position.y);
        }`)
      s.fragmentShader=`
        uniform vec3 exhibitLight;
        uniform float roomClock,roomSun;
        uniform vec2 roomWeather;
        uniform vec4 roomLayout;
        uniform int roomWindows;
        uniform sampler2D roomLamps;
        // Coordinates on the rear glazing, also used for the reflection in
        // polished boards. Increase penumbra with distance from the sill.
        float paneLight(vec2 point,float blur){
          int bay=int(floor((point.x-.29)*.25));
          if(bay<0 || bay>10 || ((roomWindows>>bay)&1)==0)return 0.;
          vec2 q=abs(point-vec2(2.29+float(bay)*4.,1.576));
          vec2 edge=1.-smoothstep(vec2(.63,.407)-blur,vec2(.63,.407)+blur,q);
          float bar=min(abs(q.x-.341),min(q.x,q.y));
          float crossbar=smoothstep(.012,.043+blur*.7,bar);
          return edge.x*edge.y*(.42+.58*crossbar);
        }
      `+s.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 indoorP=cameraPosition-vViewPosition*mat3(viewMatrix);
        float fromWall=indoorP.z-roomLayout.z;
        float y=indoorP.y-.65;
        float reach=min(min(indoorP.x,roomLayout.x-indoorP.x)-.88,min(fromWall,roomLayout.y-indoorP.z-.75));
        float wallShade=.31*(1.-smoothstep(.0,1.54,reach))*(1.-smoothstep(.16,1.51,y));
        outgoingLight*=vec3(.923,.905,.898)-vec3(.88,.94,1.)*wallShade;
        float night=roomWeather.x;
        vec4 lamps=texture2D(roomLamps,indoorP.xz/roomLayout.xy);
        if(coating!=4.){
          outgoingLight*=mix(vec3(.836,.853,.928),vec3(.308,.375,.579),night);
          float sconce=lamps.a*max(0.,1.-.51*(y-1.87)*(y-1.87));
          float down=.26+.74*max(0.,worldN.y);
          float pendant=lamps.b*down*(.118+.29*night);
          float table=lamps.r*max(0.,1.-.36*(y-.96)*(y-.96));
          float light=sconce*sconce*(.69+.37*night)+table*(.24+.25*night)+pendant;
          outgoingLight+=vec3(1.,.551,.183)*(.092+.84*base)*light;
        }
        ${home?`
          float pulse=.93+.11*sin(4.7*roomClock)+.07*sin(8.2*roomClock);
          float fire=lamps.g*max(0.,1.-.68*(y-.41)*(y-.41));
          outgoingLight+=vec3(.98,.221,.027)*fire*pulse*(.13+.37*base)*(1.+.53*night);
        `:''}
        vec2 glaze=indoorP.xy-vec2(0.,.65);
        float run=fromWall+.27;
        if(run>0. && run<5.3){
          vec2 aperture=glaze+run*vec2(.27,.46);
          float cover=paneLight(aperture,.016+.031*run);
          float incidence=max(0.,dot(worldN,vec3(.24,.409,-.89)));
          vec3 morning=vec3(1.,.817,.487);
          outgoingLight+=roomSun*morning*cover*(.066+1.31*base)*(.17+incidence);
          if(coating==3. && worldN.y>.7){
            // Break the reflection across the actual bevels and fibres.
            vec3 bounce=reflect(-geometryViewDir,normal)*mat3(viewMatrix);
            if(bounce.z<-.1){
              vec2 image=glaze-bounce.xy*(run/bounce.z);
              float varnish=paneLight(image,.19+.064*run);
              outgoingLight+=roomSun*vec3(.849,.89,1.)*varnish*(.041+.164*sheen);
            }
          }
        }
        if(fromWall<5.3){
          ${gallery?`
            // Moving caustics from the two recessed aquariums.
            vec2 pool=vec2(min(abs(indoorP.x-6.277),abs(indoorP.x-30.277))*.59,fromWall*.58);
            float tint=1.-smoothstep(.38,1.33,dot(pool,pool));
            float crest=sin(indoorP.x*7.31+roomClock*.78)+cos(y*9.+fromWall*6.74-roomClock*1.13);
            float lace=1.-smoothstep(.05,.43,abs(crest));
            outgoingLight+=vec3(.023,.42,.51)*tint*(.34+.28*lace)*(.28+.58*base);
          `:''}
          ${home?`
            vec3 fireOffset=vec3(indoorP.x-roomLayout.w,y-.61,.69*fromWall);
            float warmth=max(0.,1.-.49*dot(fireOffset,fireOffset));
            outgoingLight+=vec3(.93,.244,.029)*warmth*warmth*pulse*(.21+.77*base)*(1.+.58*night);
          `:''}
        }
        ${gallery?`
          if(indoorP.x<34.96){
            vec2 p=indoorP.xz;
            float breath=sin(.82*roomClock+3.2*p.x+1.9*p.y);
            if(coating==13.){
              float shiver=.5+.5*sin(p.x*3.3+.41*roomClock+.94*y);
              outgoingLight=base*(.44+.48*shiver)+exhibitLight*(.018+.015*breath);
            }
            // Soft pools in world space, including the rug pile and raised
            // plinths. No per-plinth shadow maps or point lights.
            float dais=step(2.,p.y)*step(p.y,5.);
            float col=dais>.5?clamp(round((p.x-15.5)/2.),0.,2.)*2.+15.5:
                (p.x<18.?clamp(round((p.x-8.5)/3.),0.,2.)*3.+8.5:clamp(round((p.x-21.5)/3.),0.,1.)*3.+21.5);
            float row=dais>.5?3.5:(p.y<9.?7.5:10.5);
            vec2 q=p-vec2(col,row);
            float dist=dot(q,q);
            float fade=1.-smoothstep(.1,1.91,dist);
            float spill=(.16+.53*max(0.,worldN.y))*(.97+.03*breath);
            outgoingLight+=exhibitLight*(.075+.74*base)*fade*spill;
            outgoingLight*=1.-.44*(1.-smoothstep(.15,.51,dist))*(1.-smoothstep(.03,.29,y));
          }
        `:''}
        ${rear?`
          if(coating==1. && fromWall<.15){
            float high=smoothstep(1.11,2.04,localP.y);
            vec2 horizon=vec2(localP.x*3.7+roomClock*.06,localP.y*5.2);
            float leaves=pigment(horizon)+.34*pigment(horizon*2.3);
            float shade=smoothstep(.57,.99,leaves)*(1.-high);
            vec3 sky=mix(vec3(.31,.486,.291),vec3(.669,.863,1.),high)*(1.-.63*shade);
            vec3 pane=mix(sky,vec3(.068,.139,.30)*(.45+.55*high),night);
            outgoingLight=.34*outgoingLight+pane*(.73-.19*roomWeather.y)+roomSun*vec3(.46,.34,.164)*(1.-.65*shade);
          }
          if(coating==9.){
            float yellow=1.-smoothstep(.58,.98,localP.y+.044*sin(roomClock*5.3+localP.x*17.));
            outgoingLight=mix(vec3(1.,.106,.006),vec3(1.91,1.06,.18),yellow);
          }
          if(coating==10.){
            float ray=sin(7.*localP.x-2.1*localP.y+.67*roomClock)+.56*sin(13.*localP.x+.35*roomClock);
            outgoingLight+=vec3(.035,.141,.188)*smoothstep(.76,2.21,localP.y)*(.71+.52*ray);
          }
          if(coating==12.)outgoingLight+=vec3(.18,.31,.29);
        `:''}
        #include <opaque_fragment>`)
    }
  })
}
