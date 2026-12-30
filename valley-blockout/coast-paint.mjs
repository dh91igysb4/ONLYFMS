import * as T from 'three'

// Linear albedos for the shared coastal palette, specified here in sRGB.
export const shoreColors={
  trail:0xe8bc7f, trailLight:0xf2d49b, rut:0xd69f61, sand:0xf8dfac, wet:0xe7b878,
  grassShade:0x80b952, field:0xb6d85c, turf:0x6aa055,
  ocean:0x2c86bd, shelf:0x36abc7, shoal:0x60d6c9, wash:0x92e7d8, white:0xf4ffef
}
export const colorDefs=Object.entries(shoreColors).map(([key,hex])=>{
  const rgb=new T.Color(hex).toArray().map(n=>n.toFixed(6))
  return 'const vec3 tile_'+key+'=vec3('+rgb.join(',')+');'
}).join('\n')

const shared='uniform float seasonTime; varying vec2 shoreUV; varying vec4 coastMask; varying vec3 flowField;\n'
// A continuous wave field across streamed maps. The phase is shared by the
// displaced silhouette and the analytic slopes used for refraction.
export const swell=`
  vec2 seaPoint(vec2 p){
    #ifdef SHARED_EDGE
      return p+walkOrigin;
    #else
      return p;
    #endif
  }
  const mat2 waveVectors=mat2(2.1,-.84,.71,3.1);
  const vec2 amplitudes=vec2(.008,.009);
  vec2 swellPhase(vec2 p,float t){
    return waveVectors*p+vec2(1.44,2.17)*t;
  }
  float waveHeight(vec2 p,float t){
    return dot(sin(swellPhase(seaPoint(p),t)),amplitudes);
  }
  float runupAt(float x,float t){
    return .061*sin(.83*x+t*1.72)+.034*sin(2.2*x-t*2.3);
  }
`
export const motifs=swell+`
  float coastHash(vec2 p){
    vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
  }
  float coastNoise(vec2 p){
    vec2 b=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
    return mix(mix(coastHash(b),coastHash(b+vec2(1.,0.)),f.x),
               mix(coastHash(b+vec2(0.,1.)),coastHash(b+1.),f.x),f.y);
  }
  // The visible pigment and the surface gradient use the same strata. With
  // heights in tiles the ridges keep their depth as the orbit lens changes.
  // Solve in the local tangent plane so a sloping bank keeps its incline.
  vec3 groundNormal(vec3 pos,vec3 n,float height){
    vec3 x=dFdx(pos),y=dFdy(pos);
    vec3 u=cross(y,n),v=cross(n,x);
    float det=dot(x,u);
    vec3 slope=(dFdx(height)*u+dFdy(height)*v)*sign(det)/max(.00000001,abs(det));
    // Limit the gradient at silhouettes and discontinuities in the masks.
    return normalize(n-slope*inversesqrt(1.+4.*dot(slope,slope)));
  }
  // Broad, overlapping swathes of sunlit grass and a softer verge. The masks
  // follow the same banks and bends as the continuous walking surface.
  float meadow(vec2 p){
    return .72*coastNoise(mat2(.14,.09,-.09,.14)*p)+.28*coastNoise(p*.38+2.7);
  }
  // The high frequency bands are evaluated in tile units and fade below
  // the pixel footprint. The broad worn centre stays legible in overview.
  vec3 fieldPaint(vec2 p,float patchTone,float road,float sand,float edge,float footprint,out float height){
    float aa=min(.13,footprint*.61);
    float detail=1.-smoothstep(.036,.146,footprint);
    float grit=coastNoise(p*6.43)-.5;
    float fleck=coastNoise(mat2(14.,9.,-8.,23.)*p)-.5;
    float verge=road+.21*grit+.12*detail*fleck;
    vec3 grass=mix(tile_grassShade,tile_field,patchTone);
    grass=mix(grass,tile_turf,.31*smoothstep(.13,.49,road));
    vec3 path=mix(tile_trail,tile_trailLight,patchTone);
    path=mix(tile_rut,path,smoothstep(.44,.84,road));
    float earth=smoothstep(.35-aa,.57+aa,verge);
    // Warm clay breaks through the compacted surface in clusters. A
    // bed of inset gravel has a dark lip and a sun-facing shoulder.
    float drift=coastNoise(p*1.56+.22*patchTone);
    float ruts=coastNoise(p*vec2(2.23,4.46)+.47*drift);
    float wear=.57*drift+.43*ruts;
    vec2 grain=mat2(6.4,3.1,-2.6,5.6)*p;
    vec2 cell=floor(grain);
    float seed=coastHash(cell);
    vec2 q=fract(grain)-.5+.49*(vec2(coastHash(cell+3.1),coastHash(cell-7.2))-.5);
    q.x+=.38*q.y;
    q.y*=1.44;
    float stone=smoothstep(.39,.79,seed+.74*(wear-.5))*detail;
    float flecks=stone*(1.-smoothstep(.09,.24+.45*aa,length(q)));
    float bed=stone*(1.-smoothstep(.11,.302+.56*aa,length(q-vec2(.054,-.049))));
    path*=.676+.493*wear+.141*detail*fleck;
    path+=vec3(.064,.029,.004)*smoothstep(.32,.86,wear);
    path*=1.-.41*bed;
    path+=flecks*vec3(.32,.255,.166)*(.57+2.1*q.y);
    // Low groups of leaf tips pick up the light between the larger tufts.
    // The crown and the recessed grass roots share a patch boundary.
    float crown=smoothstep(.32,.71,drift+.53*grit+.29*detail*fleck);
    grass=mix(grass*vec3(.67,.755,.83),grass*vec3(1.19,1.09,.92),crown);
    grass+=vec3(.173,.164,.017)*flecks*smoothstep(.31,.8,drift);
    grass*=.888+.198*drift+.15*grit;
    vec3 field=mix(grass,path,earth);
    // Small islands of exposed soil at the turf edge.
    field*=1.-.055*(1.-smoothstep(.02,.155+aa,abs(verge-.34)));
    field*=1.+(.106-.048*earth)*grit+.064*detail*fleck;
    float comb=sin(p.y*21.+p.x*3.7+drift*5.5+.56*grit);
    vec3 beach=mix(tile_sand,tile_wet,smoothstep(.009,.39,edge))*(.929+.11*patchTone);
    beach*=.871+.186*wear+.077*grit+detail*(.139*fleck+.064*comb);
    beach*=1.+(.305*flecks-.308*bed)*(1.-edge);
    float strand=smoothstep(.28-aa,.63+aa,sand+.13*grit);
    float gravel=.015*flecks-.006*bed;
    float turf=.029*crown+.015*grit+.006*detail*fleck;
    float clay=-.032*road+.042*(wear-.5)+gravel+.004*detail*fleck;
    float dune=.051*(drift-.5)+.011*grit+.007*detail*(comb+fleck)+gravel;
    height=mix(mix(turf,clay,earth),dune,strand);
    return mix(field,beach,strand);
  }
  // A low frequency swell carries shorter ripples. The tangent of the
  // nearest obstruction deflects the flow, splitting the crest into eddies.
  vec3 waveNormal(vec2 p,float t,float footprint,float eyeHeight){
    // An irregular wind field replaces equally spaced crests. At grazing
    // angles the pixel covers many more wavelets, so resolve their mean.
    float detail=1.-smoothstep(.018,.099,footprint);
    float gust=coastNoise(p*.64+vec2(-.17,.092)*t);
    vec2 q=p+vec2(.17,.41)*gust+flowField.xy*.226;
    vec2 drift=vec2(coastNoise(mat2(1.28,.2,-.55,1.46)*q+vec2(.26,.2)*t),
                    coastNoise(mat2(.81,-.37,.24,2.18)*q-vec2(.19,.58)*t))-.5;
    vec2 slope=cos(swellPhase(p,t))*amplitudes;
    vec2 wind=drift*vec2(.121,.184)+vec2(-.041,.074)*(gust-.5);
    wind-=slope*waveVectors;
    // Short capillary waves ride across the long swell and curl around
    // pilings. Integrate them out as the pixel footprint gets wider.
    vec2 cap=cos(mat2(3.8,12.7,15.8,-8.3)*q+drift*3.1+t*vec2(-2.1,2.84));
    wind+=detail*(.019+.028*gust)*vec2(.72*cap.y,.83*cap.x-.36*cap.y);
    wind+=flowField.xy*.073*sin(13.*flowField.z+2.8*t);
    float strength=(.26+.74*detail)*smoothstep(.014,.29,eyeHeight);
    return normalize(vec3(wind*strength,1.).xzy);
  }
  // Crossed wave trains concentrate light into moving arcs on the bed.
  // Bend the second train with the first to avoid a regular lattice.
  float caustic(vec2 bed,float t,float footprint){
    vec2 a=mat2(5.74,-3.45,2.17,7.28)*bed;
    vec2 b=a+1.43*sin(a.yx*.61+vec2(.76,-.65)*t);
    vec2 c=sin(b+1.09*sin(b.yx*.88+vec2(-.83,.44)*t)+vec2(.39,.47)*t);
    float focus=abs(c.x+c.y+.43*sin(b.x-b.y+.71*t));
    float w=.1+4.5*footprint;
    return (1.-smoothstep(.01,w,focus))*(.13/w)*(1.-smoothstep(.058,.16,footprint));
  }
  // A refracted ray lands on the coloured shoal. The seabed is part of
  // the same opaque mesh, avoiding a second pass and sorting underwater
  // objects against the visible deck, player or shore contact shadows.
  vec3 seaPaint(vec2 p,float edge,float aa,float footprint,vec3 body,float shallows,
      float foam,vec3 eye,vec3 n){
    float t=seasonTime;
    float eddy=smoothstep(.04,.94,flowField.z);
    vec2 q=p+.337*flowField.xy+.083*vec2(-flowField.y,flowField.x)*cos(t*2.4);
    float swell=sin(dot(q,vec2(1.77,.63))+.89*t)+.48*sin(dot(q,vec2(-.91,2.54))-1.32*t);
    float current=coastNoise(q*vec2(.26,.49)+vec2(.056,-.074)*t);
    float bank=clamp(shallows*.78+.28*(current-.5)+.25*eddy+.7*(1.-edge),0.,1.);
    vec3 lagoon=body*vec3(.96,1.25,1.095)+vec3(.019,.063,.031);
    vec3 water=mix(body,lagoon,smoothstep(.06,.98,bank));
    water*=mix(vec3(.55,.73,.93),vec3(1.04,1.08,1.01),.84*bank+.16*current);
    water*=.883+.234*current;

    float depth=mix(2.66,.14,bank);
    vec3 bent=refract(-eye,n,.7502);
    vec2 bed=p+bent.xz*depth/max(.4,-bent.y);
    float bottom=coastNoise(bed*2.7);
    float fine=1.-smoothstep(.065,.19,footprint);
    float through=exp(-.94*depth)*foam;
    vec3 floorTone=mix(vec3(.089,.451,.403),vec3(.53,.806,.544),bottom);
    water=mix(water,floorTone,through*.63);
    water+=through*caustic(bed,t,footprint)*vec3(.52,.63,.418);
    // Angle-dependent sky, with white glints confined to brief wavelets.
    float fresnel=.037+.78*pow(1.-clamp(dot(n,eye),0.,1.),4.);
    vec3 reflected=reflect(-eye,n);
    vec3 sky=mix(vec3(.91,.9,.79),vec3(.18,.5,.82),smoothstep(0.,.87,reflected.y));
    water=mix(water,sky,fresnel*.91);
    // Broad faces pick up sky and short, broken arcs catch the light.
    // Filter each arc over a projected pixel, even in the birds-eye lens.
    float scatter=coastNoise(q*vec2(3.86,4.38)+vec2(.21,.63)*t);
    float arc=sin(q.y*6.81+.76*swell+1.21*t+3.6*current-5.6*n.z+.57*scatter);
    float gate=smoothstep(.657,.94,scatter+.097*swell+.16*(current-.5));
    float glint=(1.-smoothstep(.011,.17+5.3*footprint,abs(arc)))*gate/(1.+17.*footprint);
    float face=smoothstep(-.11,.1,n.z-.43*n.x+.046*arc)-.5;
    water*=1.+.22*face+.066*fine*(scatter-.5);
    water=mix(water,tile_white,glint*(.2+.52*fine));

    // Break the wave lip with shallow backwash and denser lace at the feet
    // of the posts. The broad dark core is the submerged footing.
    float lace=coastNoise(q*4.7+vec2(t*.26,-t*.44))-.5;
    float froth=coastNoise(13.69*q+2.23*n.xz+vec2(.29,-.42)*t)-.5;
    float lip=edge-.069*swell-.235*lace-.101*fine*froth;
    float wash=1.-smoothstep(.54,.931,lip);
    float crest=(1.-smoothstep(.494-aa,.653+aa,lip))*smoothstep(-.48,.016,lace+.7*fine*froth);
    float breaker=abs(lip-.752-.014*sin(t*1.64));
    float fringe=(1.-smoothstep(.011,.059+aa,breaker))*smoothstep(-.32,.303,lace);
    float rim=flowField.z+.043*swell+.15*lace;
    float curl=1.-smoothstep(.011,.1+footprint,abs(rim-.76));
    float wake=eddy*(1.-smoothstep(.017,.108+footprint,abs(rim-.35-.095*sin(2.3*t+lace))));
    float fray=smoothstep(-.31,.16,lace+.15*sin(15.*p.y-t*2.6));
    water*=1.-.32*smoothstep(.57,1.17,flowField.z);
    water=mix(water,tile_wash,foam*max(wash*.62,eddy*.26));
    return mix(water,tile_white,foam*max(max(crest,fringe*.79),max(.44*wake,.93*curl)*fray));
  }
`
export function coastPaint(clock){
  // The baked vertex colours remain available when exporting a plain GLB.
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.89})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seasonTime=clock
    shader.vertexShader=shared+swell+'attribute vec4 coast; attribute vec3 flow;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      shoreUV=position.xz;
      transformed.y+=smoothstep(.56,.97,coast.x)*waveHeight(position.xz,seasonTime);
      coastMask=coast;flowField=flow;`)
    // Supply albedo and roughness before lighting so all surfaces receive
    // the same sky fill, directional light and filtered shadows as the props.
    shader.fragmentShader=shared+colorDefs+'\n'+motifs+shader.fragmentShader
      .replace('#include <color_fragment>',`
        vec2 p=seaPoint(shoreUV);
        float edge=coastMask.x;
        float aa=min(.14,.55*fwidth(edge));
        float footprint=length(fwidth(p));
        float runup=runupAt(p.x,seasonTime);
        float wet=smoothstep(.384-aa,.496+aa,edge+runup);
        float damp=smoothstep(.004,.183,edge+.15*runup)*(1.-wet);
        vec3 wave=vec3(0.,1.,0.);
        vec3 ground=vec3(0.);
        float relief=0.;
        if(wet<1.)ground=fieldPaint(p,meadow(p),coastMask.w,coastMask.z,edge,footprint,relief);
        ground*=vec3(1.)-vec3(.234,.255,.217)*damp;
        if(wet>0.){
          bool isBrook=coastMask.z<0.;
          vec3 eye=normalize((isOrthographic?vec3(0.,0.,1.):vViewPosition)*mat3(viewMatrix));
          wave=waveNormal(p,seasonTime,footprint,eye.y);
          vec3 body=isBrook?tile_shelf:mix(tile_ocean,tile_shoal,coastMask.y*.81);
          vec3 water=seaPaint(p,edge,aa,footprint,body,isBrook?.49:coastMask.y,isBrook?.48:.89,eye,wave);
          ground=mix(ground,water,wet);
        }
        diffuseColor.rgb=ground;`)
      // The opaque terrain owns this pixel. Send a continuous surface mask
      // through spare alpha so even sunlit white crests reflect the sky.
      .replace('#include <opaque_fragment>',`
        #include <opaque_fragment>
        gl_FragColor.a=1.-.5*wet;`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.43,damp);
        roughnessFactor=mix(roughnessFactor,.286+.13*smoothstep(.025,.16,footprint),wet);`)
      .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        normal=groundNormal(-vViewPosition,normal,relief);
        normal=normalize(mix(normal,mat3(viewMatrix)*wave,wet));`)
  }
  return mat
}

export function landscapePaint(mesh,plants=false){
  // All outdoor props come from workshop(), so they already have the same
  // matte base and light rig as the buildings. Foliage adds leaf transmission.
  mesh.material.roughness=plants?.8:.87
  if(plants)mesh.material.defines.SOFT_FOLIAGE=1
  return mesh
}
