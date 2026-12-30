import * as T from 'three'
import {leafLighting,leafSurface} from './flora-paint.mjs'

// Bind once before the first render. Each resident map owns its lighting.
// Changing hour, weather or the visible LOD never rebuilds a material.
const clearDay={value:new T.Vector2()}
export function installWindowLight(scene){
  if(!scene.userData.outdoors)return
  const weather={value:new T.Vector2()}
  const sources=new Map(),pos=new T.Vector3()
  scene.traverse(mesh=>{
    const {geometry,material,userData}=mesh
    const paint=geometry?.attributes.paint
    if(!paint||!material?.isMeshStandardMaterial||material.defines.SOFT_FOLIAGE)return
    // A stage-four lighthouse has panes where the unfinished lantern
    // will go. Keep them unlit until the building itself turns it on.
    const a=userData.item
    if(a?.kind==='beacon'&&a.stage===4)return
    if(material.defines.SHORE_VIEW||paint.array.includes(1))material.userData.windowWeather=weather
    if(mesh.isInstancedMesh||!material.userData.windowWeather||a?.kind==='boat')return
    if(!paint.array.includes(1)&&!paint.array.includes(4))return
    // A pane can contain dozens of triangles. Collect one source per half
    // tile from the finished mesh so the light follows the actual facade.
    mesh.updateWorldMatrix(true,false)
    for(let i=0;i<paint.count;i++){
      const finish=paint.getX(i)
      if(finish!==1&&finish!==4)continue
      pos.fromBufferAttribute(geometry.attributes.position,i).applyMatrix4(mesh.matrixWorld)
      const x=Math.round(pos.x*2),z=Math.round(pos.z*2)
      const key=x+z*256
      if(!sources.has(key)||finish===4)sources.set(key,{x:x*.5,z:z*.5,lamp:finish===4})
    }
  })
  if(sources.size)scene.userData.pavement=lightPavement(sources)
  scene.userData.windowLight=(dark,wet)=>weather.value.set(dark,wet)
}

// Low-frequency light under the windows. Bake once, then read one byte per
// texel instead of adding point lights to every material in town.
function lightPavement(sources){
  const size=256,data=new Uint8Array(size*size)
  for(const {x,z,lamp} of sources.values()){
    const cx=(x+8)*4,cz=(z+8)*4
    for(let j=Math.max(0,cz-13);j<Math.min(size,cz+13);j++){
      for(let i=Math.max(0,cx-13);i<Math.min(size,cx+13);i++){
        const r2=(i+.5-cx)**2+(j+.5-cz)**2
        const light=lamp?Math.exp(-r2/37):.46*Math.exp(-r2/76)
        const k=j*size+i
        data[k]=Math.min(255,data[k]+Math.round(54*light))
      }
    }
  }
  const tex=new T.DataTexture(data,size,size,T.RedFormat)
  tex.magFilter=tex.minFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

// The vertex finish index stays constant over a triangle. One opaque draw
// is enough for panes, tiles, timber, lights, plaster, stone, metal and cloth.
export function paintedHall(){
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.79})
  mat.customProgramCacheKey=()=>'painted-workshop'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.windowWeather=mat.userData.windowWeather??clearDay
    const shared=`
      varying vec3 localP;
      varying vec4 edge;
      varying float finishID;
    `
    shader.vertexShader=shared+`
      #ifndef SOFT_FOLIAGE
        attribute vec4 boxEdges;
      #endif
      attribute float paint;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      localP=position;
      finishID=paint<16.?paint:0.;
      #ifdef SOFT_FOLIAGE
        edge=paint<16.?vec4(0.):vec4((floor(paint/16.)-8.)/7.,mod(paint,16.)/15.,1.,0.);
      #else
        edge=boxEdges;
      #endif
    `)
    shader.fragmentShader=shared+`
      uniform vec2 windowWeather;
      float fleck(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1213,.1099,.0917));
        q+=dot(q,q.yzx+17.97);
        return fract((q.x+q.y)*q.z);
      }
      float pigment(vec2 p){
        vec2 b=floor(p),u=smoothstep(vec2(0.),vec2(1.),fract(p));
        return mix(mix(fleck(b),fleck(b+vec2(1.,0.)),u.x),
          mix(fleck(b+vec2(0.,1.)),fleck(b+1.),u.x),u.y);
      }
    `+shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>',leafLighting)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float relief=0.,reliefFade=1.;
        float footprint=length(fwidth(localP));
        float coating=floor(finishID+.5);
        #ifdef SOFT_FOLIAGE
          ${leafSurface}
        #else
          vec2 plane=localP.xz+localP.y*vec2(.38,.86);
          float closeDetail=1.-smoothstep(.025,.098,footprint);
          float fineDetail=1.-smoothstep(.006,.028,footprint);
          reliefFade=closeDetail;
          vec2 margin=edge.zw-abs(edge.xy);
          float patina=1.-smoothstep(.0,.04+footprint,min(margin.x,margin.y));
          if(coating==0.){
            float wash=pigment(plane*3.41);
            float tooth=pigment(plane*23.)-.5;
            diffuseColor.rgb*=1.+.14*(wash-.5)+.11*closeDetail*tooth;
            relief=.0028*tooth;
          }else if(coating==1.){
            roughnessFactor=.19+.16*patina;
          }else if(coating==2.){
            // Cloudy slip and fine pits below the glaze on each clay tile.
            float slip=pigment(plane*vec2(4.5,3.4));
            float pock=pigment(plane*22.+.71*slip)-.5;
            float glaze=smoothstep(.19,.87,slip+.32*closeDetail*pock);
            diffuseColor.rgb*=.887+.21*glaze+.17*closeDetail*pock;
            roughnessFactor=.673-.298*glaze+.054*closeDetail*pock;
            relief=.0045*pock+.002*slip;
          }else if(coating==3.){
            // Longitudinal grain meanders around the growth rings. Keep
            // high-frequency fibres out of the distant roof railings.
            vec2 uv=edge.z>edge.w?edge.xy:edge.yx;
            // Turned posts have no box UVs. Follow their height instead.
            if(edge.z==2.&&edge.w==2.)uv=vec2(localP.y,localP.x+.69*localP.z);
            // Shift the root of the knot per board, using the transverse
            // coordinate so the fibres remain continuous over the face.
            float phase=dot(localP,vec3(1.8,2.2,1.31));
            float origin=dot(edge.zw,vec2(6.1,10.7))+.059*phase;
            vec2 whorl=vec2(fract(uv.x*.636+origin)-.5,uv.y+.031*sin(origin));
            whorl*=vec2(1.9,3.2);
            float knot=1.-smoothstep(.0,.227,length(whorl));
            uv.y+=.012*sin(phase*2.25+uv.y*26.)+.094*knot*whorl.y;
            float rings=uv.y*49.+1.75*sin(uv.x*3.+uv.y*8.+phase);
            float b=pigment(vec2(2.3*uv.x,rings*1.45));
            float veins=pigment(vec2(uv.x*4.73+phase,uv.y*136.+2.1*b));
            float raised=.51*cos(rings+.84*b)+.48*(b-.5)-.88*knot*knot;
            float grain=closeDetail*(raised+.84*fineDetail*(veins-.5));
            roughnessFactor=.636-.123*grain+.073*patina;
            diffuseColor.rgb*=1.+.274*grain;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.44,.205),.12*patina*closeDetail);
            relief=.0037*raised;
          }else if(coating==5.){
            float plaster=pigment(plane*3.4);
            float spackle=pigment(plane*31.+plaster)-.5;
            float grain=fineDetail*(pigment(plane*97.)-.5);
            diffuseColor.rgb*=.948+.099*plaster+.091*closeDetail*spackle+.065*grain;
            roughnessFactor=.91+.068*closeDetail*spackle;
            relief=.0035*spackle;
          }else if(coating==6.){
            // Sedimentary lines bend through a chipped edge. The base of
            // a skerry holds water; exposed planes dry out first.
            vec2 stoneUV=mat2(.8,.6,-.6,.8)*plane;
            stoneUV+=.106*sin(stoneUV.yx*vec2(3.8,2.54)+localP.y);
            float strata=pigment(stoneUV*3.7);
            float strut=localP.y-.17*localP.x+.098*localP.z+.071*strata;
            float line=1.-smoothstep(.028,.103+footprint*.86,abs(fract(strut*5.34)-.5));
            float sediment=pigment(stoneUV*14.+.74*strata);
            float damp=1.-smoothstep(.06,.38,localP.y+.084*strata);
            diffuseColor.rgb*=mix(vec3(.69,.78,.85),vec3(1.11,1.06,1.01),strata);
            diffuseColor.rgb*=1.02+closeDetail*(.21*(sediment-.5)-.116*line)-.34*damp;
            roughnessFactor=.88-.53*damp-.11*strata;
            // Keep the narrow deposit out of the normal. A single seam
            // can become thinner than a pixel on a distant cave wall.
            relief=.006*(strata-.5)+.0026*(sediment-.5);
          }else if(coating==7.){
            float oxidation=pigment(plane*11.6);
            float scuff=pigment(plane*vec2(7.4,108.))-.5;
            roughnessFactor=.24+.28*oxidation-.087*patina+.18*fineDetail*scuff;
            diffuseColor.rgb+=closeDetail*(.055*patina+.024*oxidation);
            relief=.0011*scuff;
            reliefFade=fineDetail;
          }
          else if(coating>=8.){
            float dye=pigment(plane*9.);
            vec2 weave=sin((plane+vec2(0.,localP.y*.28))*192.);
            float warp=weave.x*weave.y;
            reliefFade=fineDetail;
            diffuseColor.rgb*=.895+.18*dye+.098*fineDetail*warp;
            roughnessFactor=.89;
            relief=.0006*warp;
          }
        #endif
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        #ifndef SOFT_FOLIAGE
          if(coating==7.)metalnessFactor=.62;
        #endif
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // Lift the same ridges used by the albedo in the actual lighting
        // normal. Screen gradients work on curved geometry and packed LODs
        // without extra tangent buffers. Apply the footprint fade *after*
        // differentiating to avoid undefined second derivatives.
        vec3 dpX=dFdx(-vViewPosition),dpY=dFdy(-vViewPosition);
        vec3 east=cross(dpY,normal),north=cross(normal,dpX);
        float determinantN=dot(dpX,east);
        vec3 slopeN=(east*dFdx(relief)+north*dFdy(relief))*sign(determinantN);
        float areaN=max(1e-10,abs(determinantN));
        vec3 bend=-slopeN*reliefFade*inversesqrt(areaN*areaN+5.*dot(slopeN,slopeN));
        #ifndef SOFT_FOLIAGE
          vec2 uvX=dFdx(edge.xy),uvY=dFdy(edge.xy);
          vec2 bevelWidth=vec2(clamp(min(edge.z,edge.w)*.38,.002,.047));
          vec2 span=bevelWidth+.43*(abs(uvX)+abs(uvY));
          vec2 roll=sign(edge.xy)*bevelWidth/span*(1.-smoothstep(vec2(0.),span,margin));
          bend+=(east*dot(uvX,roll)+north*dot(uvY,roll))/areaN;
        #endif
        normal=normalize(normal+bend);
        #ifndef SOFT_FOLIAGE
          if(coating==2.||coating==3.||coating==6.){
            float skyward=transformDirectionByInverseViewMatrix(normal,viewMatrix).y;
            float rain=windowWeather.y*smoothstep(-.18,.84,skyward);
            roughnessFactor=mix(roughnessFactor,.26,.69*rain);
            diffuseColor.rgb*=1.-.16*rain;
          }
        #endif
      `)
      .replace('#include <opaque_fragment>',`
        vec3 base=diffuseColor.rgb;
        float facing=saturate(dot(normal,geometryViewDir));
        float sheen=(1.-facing)*(1.-facing);
        vec3 worldN=transformDirectionByInverseViewMatrix(normal,viewMatrix);
        #ifdef SOFT_FOLIAGE
          float top=smoothstep(-.69,.99,worldN.y);
          vec3 leafTint=mix(vec3(.72,.88,1.09),vec3(1.13,1.047,.89),top);
          outgoingLight*=mix(vec3(1.),leafTint,green);
          outgoingLight+=canopy*base.g*vec3(.074,.096,.04)*sheen;
        #else
          if(coating==1.||coating==7.){
            vec3 reflected=transformDirectionByInverseViewMatrix(reflect(-geometryViewDir,normal),viewMatrix);
            float horizon=smoothstep(-.42,.43,reflected.y+.077*localP.y);
            vec3 sky=mix(vec3(.033,.098,.119),vec3(.32,.609,.79),horizon);
            #if NUM_DIR_LIGHTS > 0
              vec3 keyRay=directionalLights[0].direction;
              float sunspot=saturate(dot(reflect(-geometryViewDir,normal),keyRay));
              sky+=directionalLights[0].color*.155*pow(sunspot,47.);
            #endif
            sky*=1.-.77*windowWeather.x;
            if(coating==1.){
              // Window-space light sits behind the moving sky reflection.
              // Shade the rebate, with a narrow gathered curtain at each side.
              vec2 pane=edge.xy/max(vec2(.001),edge.zw);
              float u=dot(localP,vec3(.59,.46,.34))+reflected.x*.53+.34*reflected.z;
              float haze=.7*smoothstep(.07,.84,pigment(vec2(u*1.6,2.4*reflected.y)))+.3;
              float streak=1.-smoothstep(.0,.085+footprint,abs(fract(u*.78)-.5));
              float high=.5+.5*pane.y;
              float room=pigment(vec2(localP.x+.43*localP.z,localP.y)*.78);
              float border=1.-smoothstep(.69,1.,max(abs(pane.x),abs(pane.y)));
              float curtain=smoothstep(.48,.91,abs(pane.x)+.21*high);
              float folds=.5+.5*sin(pane.x*28.);
              float lamp=.48+.32*room+.14*border-.18*curtain*(1.+.41*folds*closeDetail);
              vec3 enamel=mix(vec3(.021,.066,.083),sky*(.75+.26*streak),haze);
              vec3 day=.33*outgoingLight+enamel*(.86+.39*sheen)+vec3(.021,.056,.074)*high;
              vec3 glow=mix(vec3(.75,.222,.049),vec3(1.95,1.13,.37),high)*lamp;
              float dark=smoothstep(.07,.83,windowWeather.x)*(1.-smoothstep(.45,.93,abs(worldN.y)));
              outgoingLight=mix(day,glow+.18*enamel,dark)*(1.-.33*patina);
            }else outgoingLight+=sky*(.24+.53*sheen)*(.28+base);
          }else if(coating==4.)outgoingLight=vec3(1.,.66,.186)+.21*outgoingLight;
          else if(coating>=8.)outgoingLight+=vec3(.13,.106,.082)*sheen;
        #endif
        #include <opaque_fragment>
      `)
  }
  return mat
}
