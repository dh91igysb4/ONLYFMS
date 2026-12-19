import * as T from 'three'
import {THEME_LOOK} from '../src/games/fishing/gallery.ts'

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
      s.fragmentShader='uniform vec3 exhibitLight;uniform float roomClock;uniform vec4 roomLayout;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 indoorP=cameraPosition-vViewPosition*mat3(viewMatrix);
        float fromWall=indoorP.z-roomLayout.z;
        float y=indoorP.y-.65;
        float reach=min(min(indoorP.x,roomLayout.x-indoorP.x)-.88,min(fromWall,roomLayout.y-indoorP.z-.75));
        float wallShade=.31*(1.-smoothstep(.0,1.54,reach))*(1.-smoothstep(.16,1.51,y));
        outgoingLight*=vec3(.923,.905,.898)-vec3(.88,.94,1.)*wallShade;
        if(fromWall<5.3){
          float bay=floor((indoorP.x-.29)/4.)*4.+2.29;
          bool windowBay=bay>1. && bay<roomLayout.x-1. && abs(bay-roomLayout.w)>1.;
          ${gallery?'windowBay=windowBay && bay<38. && abs(mod(bay,12.)-6.)>1.;':home?'':'windowBay=windowBay && (bay<14. || (bay>34. && bay<38.));'}
          if(windowBay){
            // Diffuse skylight, softened through the gathered curtains.
            vec2 aperture=vec2(indoorP.x-bay+.27*fromWall,y+.46*fromWall-1.54);
            float cover=(1.-smoothstep(.48,1.03,abs(aperture.x)))*(1.-smoothstep(.4,.77,abs(aperture.y)));
            float mullion=smoothstep(.01,.133,min(abs(aperture.x),abs(aperture.y)));
            outgoingLight+=(.05+.54*base)*vec3(1.,.93,.76)*cover*(.54+.46*mullion)*max(.0,worldN.y);
          }
          float post=mod(indoorP.x+1.863,4.)-2.;
          vec3 lampOffset=vec3(post,y-1.87,fromWall);
          float lamp=max(0.,1.-dot(lampOffset,lampOffset)*.63);
          ${!home?'if(indoorP.x>37.7)lamp=0.;':''}
          ${!home&&!gallery?'if(indoorP.x>15. && indoorP.x<35.)lamp=0.;':''}
          outgoingLight+=lamp*lamp*vec3(.63,.32,.073)*(.1+.78*base);
          ${home?`
            vec3 fireOffset=vec3(indoorP.x-roomLayout.w,y-.61,.69*fromWall);
            float warmth=max(0.,1.-.49*dot(fireOffset,fireOffset));
            float breath=.93+.11*sin(4.7*roomClock)+.07*sin(8.2*roomClock);
            outgoingLight+=vec3(.84,.214,.021)*warmth*warmth*breath*(.21+.77*base);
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
