import * as T from 'three'
import {regionShape} from './region-shape.mjs'
import {bandOf} from '../src/games/fishing/mine/data.ts'
import {shafts} from './light-shafts.mjs'

const mineral=[0x83e1ff,0xd895ff,0xff8341]

// Pick a real cell nearest the centre of the chamber. Its footprint follows
// the map warp and is independent of any hidden ladder or removable ore.
function centre(points){
  let x=0,z=0
  for(const [u,v] of points){x+=u;z+=v}
  x/=points.length;z/=points.length
  let best,dist=Infinity
  for(const p of points){
    const d=(p[0]-x)**2+(p[1]-z)**2
    if(d<dist){best=p;dist=d}
  }
  return best
}

function chamberBeams(world,shape,sites,band){
  const beams=[]
  if(world.id==='cave'){
    // Broad daylight through the forest mouth below the last timber arch.
    beams.push({from:[25.8,3.02,35.1],to:[23.6,.28,27.3],
      radius:[1.86,1.21],color:0xffe2a4,strength:.224})
  }else{
    const [u,v]=world.start,[x,z]=shape.point(u+.5,v+.5)
    beams.push({from:[x-.68,5.06,z-.84],to:[x+.64,.15,z+1.27],
      radius:[1.36,.87],vertical:true,color:0xffce81,strength:.169})
  }
  const lakes=Object.keys(sites).filter(k=>k!=='stone'&&sites[k].length)
  if(!lakes.length&&sites.stone.length)lakes.push('stone')
  for(const key of lakes){
    const [x,z]=centre(sites[key])
    const dry=key==='stone',hot=key==='lava'
    const color=dry?mineral[band-1]:mineral[{cavepool:0,crystal:1,lava:2}[key]]
    // A plume over a hot vent rises from the lake itself. Cool shafts
    // enter obliquely through the high bed over the other chambers.
    beams.push({from:hot?[x,.02,z]:[x+2.35,5.83,z-1.41],
      to:hot?[x-.81,4.51,z+.39]:[x-.46,.01,z+.27],vertical:true,
      radius:dry?[1.51,.96]:[2.13,1.43],color,strength:hot?.129:dry?.169:.212})
  }
  return beams
}

// One low resolution irradiance atlas per room. Every material, including
// the angler's visibility pass, samples it in the same projected world space.
// The alpha channel measures the reach of the galleries into the dark rock.
export function mineLight(scene,world,time){
  const {tiles,id}=world,shape=regionShape(id)
  const pad=6,s=5,w=(tiles[0].length+2*pad)*s,h=(tiles.length+2*pad)*s
  const field=new Float32Array(w*h*4),col=new T.Color()
  function stamp(x,z,r,light,intensity,air=0){
    const cx=(x+pad)*s-.5,cy=(z+pad)*s-.5,rad=r*s
    col.setHex(light).multiplyScalar(intensity)
    const x0=Math.max(0,Math.ceil(cx-rad)),x1=Math.min(w-1,cx+rad)
    for(let j=Math.max(0,Math.ceil(cy-rad));j<=Math.min(h-1,cy+rad);j++){
      const dy=(j-cy)/rad
      for(let i=x0;i<=x1;i++){
        const d=(i-cx)/rad,t=1.-d*d-dy*dy
        if(t<=0)continue
        const ix=(j*w+i)*4,f=t*t*t
        field[ix]+=col.r*f;field[ix+1]+=col.g*f;field[ix+2]+=col.b*f
        if(air)field[ix+3]=Math.max(field[ix+3],air*t*t*(3-2*t))
      }
    }
  }
  const sites={stone:[],cavepool:[],crystal:[],lava:[]}
  const band=id==='cave'?0:bandOf(Number(id.slice(4)))
  const pools={cavepool:[0x25dffb,.042],crystal:[0xc866ff,.051],lava:[0xff5c16,.086]}
  tiles.forEach((row,z)=>row.forEach((key,x)=>{
    if(key==='cavern')return
    const [u,v]=shape.point(x+.5,z+.5)
    sites[key]?.push([u,v])
    stamp(u,v,5.8,0,0,1)
    if(pools[key])stamp(u,v,3.83,...pools[key])
  }))
  const beams=chamberBeams(world,shape,sites,band)
  shafts(scene,time,beams)
  for(const {from,to,radius,color,strength} of beams){
    const [x,,z]=from[1]>to[1]?to:from
    stamp(x,z,radius[0]*1.61,color,2.34*strength)
  }
  for(const [x,,z,c,r] of scene.userData.sources){
    const warm=(c>>>16)>224
    stamp(x,z,warm?2.76:r*1.05,c,warm?.34:.315)
  }
  if(id==='cave'){
    // Indirect daylight and reflected fern green from the forest mouth.
    stamp(24.9,33.3,6.4,0xffdfa3,.71,1)
    stamp(24,35.5,5.2,0xb4efbb,.68,.9)
  }
  const raw=new Uint8Array(field.length)
  for(let i=0;i<field.length;i++)raw[i]=Math.min(255,Math.round(field[i]*(i%4===3?255:142)))
  const tex=new T.DataTexture(raw,w,h,T.RGBAFormat)
  tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true
  scene.userData.mineLight=tex
  const shared={
    pitTime:time,pitLevel:{value:band},pitEye:{get value(){return !!scene.userData.vault?.visible}},
    pitLight:{value:tex},pitUV:{value:new T.Vector4(s/w,s/h,pad*s/w,pad*s/h)}
  }
  const mats=new Set()
  scene.traverse(o=>{if(o.material?.isMeshStandardMaterial)mats.add(o.material)})
  for(const m of mats){
    const before=m.onBeforeCompile,program=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>program+'-pit'
    m.onBeforeCompile=function(sh,renderer){
      before.call(this,sh,renderer)
      Object.assign(sh.uniforms,shared)
      sh.fragmentShader=`
        #define PIT_ATLAS
        uniform sampler2D pitLight;
        uniform vec4 pitUV;
        uniform float pitTime,pitLevel;
        uniform bool pitEye;
      `+sh.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 pitPos=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec4 pitPoolLight=texture2D(pitLight,pitPos.xz*pitUV.xy+pitUV.zw);
        float pitHeightWeight=1.-.45*smoothstep(1.3,3.8,pitPos.y);
        float pitFlutter=.987+.028*sin(3.5*pitTime+pitPos.x+pitPos.z)+.019*sin(6.81*pitTime+pitPos.z);
        vec3 pitBounced=pitPoolLight.rgb*pitHeightWeight*pitFlutter;
        vec3 pitSlopeN=normal*mat3(viewMatrix);
        float pitGraze=1.-max(dot(normal,geometryViewDir),0.);
        float pitGroundBounce=1.17-.36*pitSlopeN.y+.67*pitGraze;
        vec3 pitResponse=.027+.84*sqrt(max(diffuseColor.rgb,vec3(0.)))+.22*pitGraze*(1.-roughnessFactor);
        // Water and lava already supply their own light at the free surface.
        outgoingLight+=pitResponse*pitGroundBounce*pitBounced*(.11+.89*smoothstep(.05,.61,pitPos.y));
        // Ripples of reflected light play on the wet cliff faces nearest
        // a basin. Keep a quiet floor for the ore and interaction markers.
        float pitBankGlow=max(max(pitBounced.r,pitBounced.g),pitBounced.b);
        if(pitBankGlow>.041 && pitSlopeN.y<.71){
          vec2 pitBank=vec2(pitPos.x+.63*pitPos.z,pitPos.y-.36*pitPos.z);
          float pitWave=sin(pitBank.x*4.3+pitTime*.73)+cos(pitBank.y*6.1+pitBank.x*.58-pitTime*.94);
          float pitShimmer=1.-smoothstep(.05,.47,abs(pitWave));
          outgoingLight+=pitBounced*pitShimmer*(.043+.173*pitGraze)*(1.-smoothstep(.68,2.83,pitPos.y));
        }
        float pitBand=pitLevel;
        if(pitBand==0.)pitBand=3.-smoothstep(8.,12.,pitPos.z)-smoothstep(18.,23.,pitPos.z);
        vec3 pitHaze=mix(vec3(.069,.162,.23),vec3(.179,.095,.241),clamp(pitBand-1.,0.,1.));
        pitHaze=mix(pitHaze,vec3(.224,.076,.055),max(0.,pitBand-2.));
        float pitLit=smoothstep(.014,.31,pitBankGlow);
        outgoingLight*=mix(vec3(.791,.824,.893),vec3(1.023),pitLit);
        float pitVeil=pitEye?.48*smoothstep(3.8,22.,length(vViewPosition)):.035;
        outgoingLight=mix(outgoingLight,pitHaze,pitVeil);
        outgoingLight*=.155+.845*pitPoolLight.a;
        #include <opaque_fragment>`)
    }
  }
}
