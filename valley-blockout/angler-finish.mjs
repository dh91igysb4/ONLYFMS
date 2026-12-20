import * as T from 'three'
import {homeDye,homeIds,shirtPrint} from './home-kits.mjs'

// The waterproof shell is smoother than the rib knit. A tiny amount of
// directional fuzz belongs to the textile, never the cheeks or the eyes.
export const fabric={matte:0,shell:1,knit:2,boot:3,denim:4,metal:5,jersey:6,sportSleeve:7}
export function finishAngler(mask,master,top){
  const print=shirtPrint(top)
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,metalness:0})
  material.userData.master=master
  material.customProgramCacheKey=()=>(mask?'angler-mask':'angler')+(print?'-home':'')
  material.onBeforeCompile=shader=>{
    const vary='varying float textile; varying vec3 seamP;\n'
    shader.vertexShader=vary+'attribute float fabric;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      textile=fabric; seamP=position;`)
    if(print){
      shader.uniforms.kitInk={value:print}
      shader.uniforms.club={value:homeIds.indexOf(top)}
      shader.fragmentShader='uniform sampler2D kitInk; uniform int club;\n'+shader.fragmentShader
        .replace('#include <color_fragment>','#include <color_fragment>\n'+homeDye)
    }
    shader.fragmentShader=vary+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float fibre=floor(textile+.5);
        float mr=length(fwidth(seamP));
        float closeUp=1.-smoothstep(.127,.656,mr);
        if(fibre==1.){
          float folds=sin(2.8*seamP.y+.92*sin(seamP.x*1.4));
          roughnessFactor=.475+.028*folds;
          diffuseColor.rgb*=1.+.027*folds;
        }else if(fibre==2.||fibre==4.||fibre>=6.){
          vec2 thread=seamP.xy+seamP.zz*vec2(.8,.15);
          float weave=sin(12.*thread.x+2.*cos(12.*thread.y))*cos(thread.y*10.);
          diffuseColor.rgb*=1.+.085*closeUp*weave;
          roughnessFactor=fibre>=6.?.69:.936;
        }else if(fibre==3.)roughnessFactor=.59;
        else if(fibre==5.)roughnessFactor=.32;
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        if(fibre==5.)metalnessFactor=.47;`)
      .replace('#include <opaque_fragment>',`
        float grazing=pow(1.-clamp(dot(normal,geometryViewDir),0.,1.),2.3);
        if(fibre==2.||fibre==4.)outgoingLight+=grazing*.29*sqrt(diffuseColor.rgb);
        if(fibre==1.)outgoingLight+=vec3(.14,.104,.045)*grazing;
        if(fibre==3.)outgoingLight+=vec3(.048,.065,.078)*grazing;
        if(fibre==5.)outgoingLight+=vec3(.156,.199,.208)*(.24+grazing);
        #include <opaque_fragment>
        ${mask?'gl_FragColor.a=0.;':''}`)
  }
  return material
}
