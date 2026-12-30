// The spray pass and the water surface use the same centres and phases in
// projected metres. No CPU-side approximation of the GPU hash is needed.
export const drips=`
  float dripKey(vec2 p){
    return fract((p.x*47.+p.y*13.+p.x*p.y*37.+29.)/127.);
  }
  vec2 dripCentre(vec2 cell){
    return 3.3*(cell+.29+.42*vec2(dripKey(cell+17.),dripKey(cell+6.)));
  }
  float dripPhase(vec2 cell,float clock){return fract(.30*clock+dripKey(cell));}
`

// The three basins share the same sloped banks. The water surface is kept
// horizontal, with the last opaque shore samples blending into the silt.
export const basinPaint=`
#ifdef UNDERGROUND
  ${drips}
  // Gap between two closest cooling centres in a gently sheared lattice.
  // The edge is rounded on world-space derivatives, also at maximum zoom.
  vec2 faults(vec2 st) {
    vec2 base=floor(st);
    float a=6.,b=6.,dye=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 cell=base+vec2(float(i),float(j));
      vec2 delta=cell+.1+.8*vec2(coastHash(cell),coastHash(cell+4.72))-st;
      float d=dot(delta,delta);
      if(d<a){b=a;a=d;dye=coastHash(cell+10.);}
      else b=min(b,d);
    }
    return vec2(sqrt(b)-sqrt(a),dye);
  }

  vec3 hotBasin(vec2 p,float t,float edge,float bank,float footprint){
    vec2 advect=vec2(.061,-.038)*t;
    float bend=coastNoise(p*.56-advect);
    float froth=coastNoise(p*3.17+advect);
    vec2 q=mat2(.62,.19,-.24,.88)*p+vec2(.087,.045)*t;
    q+=vec2(.61,-.88)*bend+.12*froth+.079*sin(3.8*q.yx+.42*t);
    vec2 cell=faults(q);
    float width=.038+.194*bend+cell.y*.163;
    float flux=1.-smoothstep(.02,width+.8*footprint,cell.x);
    float heart=1.-smoothstep(.001,.056+footprint,cell.x);
    float split=coastNoise(p*vec2(.37,.63)+vec2(.06,.024)*t);
    float band=smoothstep(.27,.75,split);
    flux*=.33+.67*band;
    float heat=.27+.25*sin(bend*5.4+.42*t)+.34*froth+.29*cell.y-.38*bank;
    float scale=smoothstep(.11,.41,cell.x+.14*bend-.23*heat);
    float crust=clamp(scale*(.4+.4*band)+bank*.381+.74*(1.-edge)+.23*(1.-band),0.,1.);
    vec3 plates=mix(vec3(.029,.008,.017),vec3(.218,.021,.011),heat+.08);
    vec3 embers=mix(vec3(.59,.036,.006),vec3(1.03,.251,.015),smoothstep(.16,.91,heat));
    vec3 lava=mix(embers,plates,crust);
    lava=mix(lava,vec3(1.,.175,.009),smoothstep(.52,.81,split)*bend*edge);
    lava+=vec3(.146,.048,.002)*smoothstep(.52,.75,froth)*heat;
    // A moving band of heat breaks the cooling crust into bright veins.
    float pulse=.5+.5*sin(.81*t+6.28*cell.y+4.3*split);
    vec3 molten=vec3(1.21,.244+.544*heart,.019+.17*heart)*(.94+.31*pulse);
    return mix(lava,molten,flux*edge*(1.-bank*.49));
  }
  vec3 seepPool(vec2 p,float t,float edge,float bank,float violet,vec3 eye,vec3 ripples,float footprint){
    vec3 pigment=mix(vec3(.005,.061,.126),vec3(.054,.014,.154),violet);
    vec3 lip=mix(vec3(.09,.52,.536),vec3(.402,.189,.658),violet);
    float fresnel=.065+.79*pow(1.-clamp(dot(eye,ripples),0.,1.),4.);
    float shore=clamp(bank*.663+(1.-edge)*.71,0.,1.);
    vec2 drift=p+vec2(.061,-.037)*t;
    float pocket=coastNoise(drift*.51);
    vec2 uv=p+refract(-eye,ripples,.75).xz*(1.8-1.64*shore)+.19*pocket;
    float depth=smoothstep(.23,.97,(1.-shore)*1.09+.47*(pocket-.5));
    float caustic=sin(uv.x*4.1+sin(uv.y*2.1+.72*t)+.48*t)+sin(uv.y*4.5+sin(uv.x*2.8-.57*t));
    float lace=1.-smoothstep(.04,.32+2.*footprint,abs(caustic));
    float ridge=coastNoise(uv*vec2(2.7,4.2));
    vec3 pool=mix(lip,pigment,depth)*(.81+.27*pocket+.25*ridge);
    pool+=lip*lace*(.206-.15*depth);
    float glimmer=coastNoise(mat2(2.92,1.07,-2.46,12.31)*p+vec2(.31,-.56)*t);
    float ripple=smoothstep(.71,.95,glimmer)*(1.-smoothstep(.045,.117,footprint));
    pool+=(.14+lip)*ripple*(.36+.34*shore);
    // Small rings from intermittent drops. Offset and phase are unique per
    // cell so the dripping water does not beat in unison.
    vec2 centre=floor(p/3.3);
    float phase=dripPhase(centre,t);
    vec2 offset=p-dripCentre(centre);
    float d=length(offset);
    float ring=abs(d-phase*.89);
    float ring2=abs(d-phase*.89+.148);
    float foam=1.-smoothstep(.004,.026+footprint,min(ring,ring2*1.4));
    float broken=coastNoise(uv*5.67);
    float glint=foam*(1.-phase)*smoothstep(.19,.62,broken)*step(.455,dripKey(centre+77.));
    vec3 reflection=mix(lip*.69,vec3(.045,.073,.147),smoothstep(.33,.64,ridge));
    #ifdef PIT_ATLAS
      // Trace a reflected ray to the crystal and lamp height in the same
      // projected illumination atlas as the walls. Ripples break its image.
      vec3 ray=reflect(-eye,ripples);
      vec2 reflected=p+ray.xz*(2.57/max(.21,ray.y));
      vec4 tunnel=texture2D(pitLight,reflected*pitUV.xy+pitUV.zw);
      vec3 vault=mix(vec3(.012,.014,.03),reflection*.57,tunnel.a);
      reflection=vault+tunnel.rgb*(.59+.68*broken);
      fresnel=.128+fresnel*.908;
    #endif
    float edgeFoam=1.-smoothstep(.02,.14,abs(edge-.68+.083*broken));
    return mix(pool,reflection,fresnel)+(.64*glint+.31*edgeFoam)*(.19+lip);
  }
#endif
`
