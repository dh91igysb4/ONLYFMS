// The workshop keeps one byte of paint per vertex even when the runtime
// drops box UVs on plants. Reserve 0..15 for the regular finishes. A blade
// uses the upper nibble for signed lateral distance (8 is the midrib) and
// the lower nibble for base-to-tip distance. Bake before rotating the shoot.
export function markBlade(shape){
  const p=shape.attributes.position
  const codes=new Uint8Array(p.count)
  for(let i=0;i<p.count;i++){
    const x=Math.min(1,Math.max(-1,p.getX(i))),t=Math.min(1,Math.max(0,p.getZ(i)))
    codes[i]=(8+Math.round(7*x))*16+Math.round(15*t)
  }
  shape.userData.bladePaint=codes
  return shape
}

export const leafSurface=`
  float blade=edge.z;
  float green=smoothstep(.003,.055,diffuseColor.g-.88*diffuseColor.r)*
    (1.-smoothstep(.0,.091,diffuseColor.b-.96*diffuseColor.g));
  float wood=(1.-blade)*smoothstep(.016,.091,diffuseColor.r-diffuseColor.g)*
    (1.-smoothstep(.16,.36,diffuseColor.g));
  float canopy=max(green,blade);
  vec2 garden=localP.xz+localP.y*vec2(.51,.94);
  float growth=pigment(garden*4.28);
  float leafy=1.-smoothstep(.027,.097,footprint);
  float vein=0.;
  // Derivatives must be uniform across the fragment quad, including
  // back-facing borders and the small leaflets of the willows.
  vec2 spanUV=fwidth(edge.xy);
  if(blade>.5){
    float across=abs(edge.x),tip=edge.y;
    float side=tip*5.4-across*(1.1+.61*tip);
    float band=1.-smoothstep(.042,.173,spanUV.y+.29*spanUV.x);
    float rib=1.-smoothstep(.012,.077+spanUV.x,across);
    float finer=1.-smoothstep(.024,.123+spanUV.y*3.,abs(fract(side)-.5));
    vein=rib*(1.-smoothstep(.063,.29,spanUV.x))*(1.-.68*tip)+
      .51*finer*band*(1.-across)*smoothstep(.04,.24,tip);
    // A thicker base, a waxy midrib and warm, young tips. Petals keep
    // their original dye, with the same translucency as a folded leaf.
    diffuseColor.rgb*=.77+.39*tip+.13*across+.14*leafy*(growth-.5);
    diffuseColor.rgb+=vein*mix(vec3(.069,.051,.018),vec3(.067,.077,.009),green);
    relief=.0022*(1.-smoothstep(.0,.102,across));
    reliefFade=1.-smoothstep(.063,.29,spanUV.x);
    roughnessFactor=.59+.11*growth-.16*vein;
  }else if(wood>.01){
    vec2 side=localP.xz+.031*sin(localP.y*4.1+localP.zx*6.3)+growth*.037;
    float furrow=pigment(vec2(side.x*22.,localP.y*2.78))+
      pigment(vec2(side.y*24.,localP.y*3.57))-.95;
    float fissure=1.-smoothstep(.0,.149,abs(furrow+.227));
    float ridges=wood*(.54*furrow-.23*fissure+.19*(growth-.5));
    float moss=wood*(1.-smoothstep(.08,.49,localP.y-.29*growth+.11*furrow));
    diffuseColor.rgb*=1.+leafy*ridges;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.043,.107,.022),moss*.63);
    relief=.017*ridges;
    reliefFade=leafy;
    roughnessFactor=.92;
  }else{
    float stipple=pigment(garden*15.+.74*growth);
    float curl=green*(.27*(growth-.5)+leafy*.36*(stipple-.5));
    diffuseColor.rgb*=1.+curl;
    relief=.016*green*(.27*(growth-.5)+.36*(stipple-.5));
    reliefFade=leafy;
  }
  // The green and red channels transmit much more strongly than blue.
  // Keep resting buds dense while letting light pass through the tips.
  vec3 tint=mix(diffuseColor.rgb,vec3(diffuseColor.g*.88,diffuseColor.g,.08*diffuseColor.g),green);
  vec3 leafThrough=tint*canopy*mix(.22,.66+.26*edge.y,blade)*(1.-.52*vein);
`

// Extend the existing standard light equation. The incident colour already
// includes the light's attenuation and shadow map. No new shadow samples,
// copies of the sun direction, or emission from leaves in the dark.
export const leafLighting=`
  #include <lights_physical_pars_fragment>
  #ifdef SOFT_FOLIAGE
    void lightLeaf(IncidentLight sun,vec3 p,vec3 n,vec3 eye,vec3 coat,
        PhysicalMaterial mat,inout ReflectedLight result,vec3 thin){
      RE_Direct_Physical(sun,p,n,eye,coat,mat,result);
      float back=saturate(.24-.76*dot(n,sun.direction));
      float forward=saturate(dot(-eye,sun.direction)*.72+.28);
      float scatter=back*(.39+.89*forward*forward);
      result.directDiffuse+=thin*sun.color*(scatter*RECIPROCAL_PI);
    }
    #undef RE_Direct
    #define RE_Direct(light,p,n,v,c,m,r) lightLeaf(light,p,n,v,c,m,r,leafThrough)
  #endif
`
