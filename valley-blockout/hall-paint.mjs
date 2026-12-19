import * as T from 'three'

// The vertex finish index stays constant over a triangle. One opaque draw
// is enough for panes, tiles, timber, lights, plaster, stone, metal and cloth.
export function paintedHall(){
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.79})
  mat.customProgramCacheKey=()=>'painted-workshop'
  mat.onBeforeCompile=shader=>{
    const shared=`
      varying vec3 localP;
      varying vec4 edge;
      varying float finishID;
    `
    shader.vertexShader=shared+`
      attribute vec4 boxEdges;
      attribute float paint;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      localP=position;
      edge=boxEdges;
      finishID=paint;
    `)
    shader.fragmentShader=shared+`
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
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        #ifndef SOFT_FOLIAGE
          float coating=floor(finishID+.5);
          vec2 plane=localP.xz+localP.y*vec2(.38,.86);
          float footprint=length(fwidth(localP));
          float closeDetail=1.-smoothstep(.025,.098,footprint);
          float grain=0.;
          vec2 margin=edge.zw-abs(edge.xy);
          float patina=1.-smoothstep(.0,.04+footprint,min(margin.x,margin.y));
          if(coating==0.){
            float wash=pigment(plane*3.41);
            diffuseColor.rgb*=1.+closeDetail*(.09*(wash-.5)+.056*(pigment(plane*26.)-.5));
          }else if(coating==1.)roughnessFactor=.26;
          else if(coating==2.){
            float slip=pigment(plane*vec2(4.5,3.4));
            diffuseColor.rgb*=.92+.14*slip;
            roughnessFactor=.52+.15*slip;
          }else if(coating==3.){
            // Longitudinal grain meanders around the growth rings. Keep
            // high-frequency fibres out of the distant roof railings.
            vec2 uv=edge.z>edge.w?edge.xy:edge.yx;
            // Turned posts have no box UVs. Follow their height instead.
            if(edge.z==2.&&edge.w==2.)uv=vec2(localP.y,localP.x+.69*localP.z);
            float phase=dot(localP,vec3(1.8,2.2,1.31));
            uv.y+=.012*closeDetail*sin(phase*2.25+uv.y*26.);
            float rings=uv.y*49.+1.75*sin(uv.x*3.+uv.y*8.+dot(localP,vec3(.9,.6,1.7)));
            float b=pigment(vec2(2.3*uv.x,rings*1.45));
            float veins=pigment(vec2(uv.x*4.73+phase,uv.y*136.+2.1*b));
            grain=.56*cos(rings+.84*b)+.61*(b-.5)+.71*(veins-.5);
            grain*=1.-smoothstep(.026,.058,footprint);
            roughnessFactor=.67+.115*grain+.054*patina;
            diffuseColor.rgb*=1.+closeDetail*.213*grain;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.44,.205),.16*patina*closeDetail);
          }else if(coating==5.){
            diffuseColor.rgb*=.965+.05*pigment(plane*4.)+.016*closeDetail*fleck(floor(plane*68.));
            roughnessFactor=.94;
          }else if(coating==6.){
            // Sedimentary lines bend through a chipped edge. The base of
            // a skerry holds water; exposed planes dry out first.
            float strata=pigment(plane*3.7);
            float strut=localP.y-.17*localP.x+.098*localP.z+.071*strata;
            float line=1.-smoothstep(.028,.103+footprint*.86,abs(fract(strut*5.34)-.5));
            float sediment=pigment(plane*19.);
            float damp=1.-smoothstep(.06,.38,localP.y+.084*strata);
            diffuseColor.rgb*=mix(vec3(.69,.78,.85),vec3(1.11,1.06,1.01),strata);
            diffuseColor.rgb*=1.02+closeDetail*(.21*(sediment-.5)-.116*line)-.34*damp;
            roughnessFactor=.88-.53*damp-.11*strata;
          }else if(coating==7.){
            float oxidation=pigment(plane*11.6);
            roughnessFactor=.28+.24*oxidation-.087*patina;
            diffuseColor.rgb+=closeDetail*(.055*patina+.024*oxidation);
          }
          else if(coating>=8.){
            float dye=pigment(plane*9.);
            vec2 weave=sin((plane+vec2(0.,localP.y*.28))*192.);
            float warp=weave.x*weave.y*(1.-smoothstep(.007,.023,footprint));
            diffuseColor.rgb*=.895+.18*dye+.098*warp;
            roughnessFactor=.89;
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
        #ifndef SOFT_FOLIAGE
          vec3 dpX=dFdx(-vViewPosition),dpY=dFdy(-vViewPosition);
          vec2 uvX=dFdx(edge.xy),uvY=dFdy(edge.xy);
          vec2 bevelWidth=vec2(clamp(min(edge.z,edge.w)*.38,.002,.047));
          vec2 span=bevelWidth+.43*(abs(uvX)+abs(uvY));
          vec2 roll=sign(edge.xy)*bevelWidth/span*(1.-smoothstep(vec2(0.),span,margin));
          vec3 east=cross(dpY,normal),north=cross(normal,dpX);
          vec3 bend=east*dot(uvX,roll)+north*dot(uvY,roll);
          // Anisotropic relief along timber fibres is band-limited in
          // the same pixel footprint as the grain colour.
          if(coating==3.)bend+=grain*.073*(east*(edge.z>edge.w?uvX.y:uvX.x)+north*(edge.z>edge.w?uvY.y:uvY.x));
          normal=normalize(normal+bend/max(1e-9,abs(dot(dpX,east))));
        #endif
      `)
      .replace('#include <opaque_fragment>',`
        vec3 base=diffuseColor.rgb;
        float facing=saturate(dot(normal,geometryViewDir));
        float sheen=(1.-facing)*(1.-facing);
        vec3 worldN=transformDirectionByInverseViewMatrix(normal,viewMatrix);
        #ifdef SOFT_FOLIAGE
          float green=smoothstep(.0,.068,base.g-max(base.r,base.b));
          float nearLeaf=1.-smoothstep(.014,.043,length(fwidth(localP)));
          // Cambium and moss at the root flare, broken facets on the leaves.
          float bark=smoothstep(.014,.084,base.r-base.g)*(1.-smoothstep(.2,.53,base.g));
          vec2 vein=vec2(localP.x+localP.z*.73,localP.y);
          float rib=pigment(vein*vec2(26.,2.78)+.32*sin(localP.y*6.1));
          float growth=pigment(vein*4.3);
          float moss=1.-smoothstep(.08,.54,localP.y-.23*growth);
          outgoingLight*=1.+nearLeaf*(bark*(.42*(rib-.5)+.148*(growth-.5))+green*.165*(growth-.5));
          outgoingLight+=nearLeaf*bark*moss*vec3(.009,.032,.003);
          float top=smoothstep(-.69,.99,worldN.y);
          vec3 lightDir=normalize(vec3(-.68,.91,.64));
          vec3 viewWorld=transformDirectionByInverseViewMatrix(geometryViewDir,viewMatrix);
          float through=pow(clamp(dot(-viewWorld,lightDir)+.36,0.,1.),3.);
          vec3 leafTint=mix(vec3(.79,.92,1.03),vec3(1.09,1.04,.91),top);
          outgoingLight*=mix(vec3(1.),leafTint,green);
          outgoingLight+=green*base.g*(vec3(.1,.064,.007)*top+vec3(.074,.096,.04)*sheen+
            vec3(.32,.21,.016)*through*(1.-facing));
        #else
          if(coating==1.||coating==7.){
            vec3 reflected=transformDirectionByInverseViewMatrix(reflect(-geometryViewDir,normal),viewMatrix);
            float horizon=smoothstep(-.17,.59,reflected.y+.056*localP.y);
            vec3 sky=mix(vec3(.021,.078,.111),vec3(.29,.58,.72),horizon);
            if(coating==1.){
              // Opaque panes mirror daylight. A local reflection drifts as
              // the camera turns and disappears into the recessed gasket.
              float u=dot(localP,vec3(.59,.46,.34))+reflected.x*.53+.34*reflected.z;
              float haze=.7*smoothstep(.07,.84,pigment(vec2(u*1.6,2.4*reflected.y)))+.3;
              float streak=1.-smoothstep(.0,.085+footprint,abs(fract(u*.78)-.5));
              vec3 enamel=mix(vec3(.016,.062,.085),sky*(.53+.23*streak),haze);
              outgoingLight=(.33*outgoingLight+enamel*(.74+.35*sheen))*(1.-.32*patina);
            }else outgoingLight+=sky*(.24+.53*sheen)*(.28+base);
          }else if(coating==4.)outgoingLight=vec3(1.,.66,.186)+.21*outgoingLight;
          else if(coating>=8.)outgoingLight+=vec3(.13,.106,.082)*sheen;
        #endif
        #include <opaque_fragment>
      `)
  }
  return mat
}
