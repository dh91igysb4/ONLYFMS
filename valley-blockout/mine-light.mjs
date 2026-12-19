import * as T from 'three'
import {regionShape} from './region-shape.mjs'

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
  const pools={cavepool:[0x25dffb,.042],crystal:[0xc866ff,.051],lava:[0xff5c16,.086]}
  tiles.forEach((row,z)=>row.forEach((key,x)=>{
    if(key==='cavern')return
    const [u,v]=shape.point(x+.5,z+.5)
    stamp(u,v,5.8,0,0,1)
    if(pools[key])stamp(u,v,3.83,...pools[key])
  }))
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
  const shared={pitTime:time,pitLight:{value:tex},pitUV:{value:new T.Vector4(s/w,s/h,pad*s/w,pad*s/h)}}
  const mats=new Set()
  scene.traverse(o=>{if(o.material?.isMeshStandardMaterial)mats.add(o.material)})
  for(const m of mats){
    const before=m.onBeforeCompile,program=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>program+'-pit'
    m.onBeforeCompile=function(sh,renderer){
      before.call(this,sh,renderer)
      Object.assign(sh.uniforms,shared)
      sh.fragmentShader='uniform sampler2D pitLight; uniform vec4 pitUV; uniform float pitTime;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 pitPos=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec4 poolLight=texture2D(pitLight,pitPos.xz*pitUV.xy+pitUV.zw);
        float heightWeight=1.-.45*smoothstep(1.3,3.8,pitPos.y);
        float flutter=.987+.028*sin(3.5*pitTime+pitPos.x+pitPos.z)+.019*sin(6.81*pitTime+pitPos.z);
        vec3 bounced=poolLight.rgb*heightWeight*flutter;
        vec3 slopeN=normal*mat3(viewMatrix);
        float graze=1.-max(dot(normal,geometryViewDir),0.);
        float groundBounce=1.17-.36*slopeN.y+.67*graze;
        vec3 response=.027+.84*sqrt(max(diffuseColor.rgb,vec3(0.)))+.22*graze*(1.-roughnessFactor);
        // Water and lava already supply their own light at the free surface.
        outgoingLight+=response*groundBounce*bounced*(.11+.89*smoothstep(.05,.61,pitPos.y));
        outgoingLight*=.155+.845*poolLight.a;
        #include <opaque_fragment>`)
    }
  }
}
