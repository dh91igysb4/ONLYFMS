// All colours in this pass are linear. Accumulate the illuminated part of
// the last few metres of air instead of painting shafts on the camera.
export const lightScatter=`
  #ifdef SUN_DEPTH
  uniform highp sampler2DShadow shadowField;
  uniform mat4 toSun;
  uniform bool hasShadow;
  #endif
  float scatteredSun(vec3 p,vec3 ray,float path){
    vec2 slope=vec2(.868,-.605);
    vec2 entry=p.xz+mapOrigin+p.y*slope;
    vec2 travel=(ray.xz+ray.y*slope)*min(path,4.6);
    #ifdef SUN_DEPTH
    vec3 sunPos=(toSun*vec4(p,1.)).xyz;
    vec3 sunStep=mat3(toSun)*ray*min(path,4.6);
    #endif
    float shaft=0.;
    for(int i=0;i<SHAFT_STEPS;i++){
      float u=(float(i)+.5)/float(SHAFT_STEPS);
      vec2 samplePos=entry-travel*u;
      float gaps=sunGap(samplePos*.48-wind(time)*.17);
      float visibility=1.;
      #ifdef SUN_DEPTH
      vec3 s=sunPos-sunStep*u;
      if(hasShadow&&all(lessThan(abs(s-.5),vec3(.5)))){
        visibility=texture(shadowField,s-vec3(0.,0.,.0002));
      }
      #endif
      shaft+=visibility*(.063+.937*smoothstep(.51,.86,gaps));
    }
    float cover=1.-smoothstep(3.9,7.1,p.y-poolHeight);
    float power=forest?.125:.04;
    return power*cover*shaft/float(SHAFT_STEPS)*smoothstep(.3,3.,path);
  }
  uniform sampler2D pavement;
  uniform bool hasPavement;
  vec3 landscapeLight(vec3 rgb,vec3 p,float eye){
    float haze=perspective?smoothstep(2.,18.,eye-focus):smoothstep(8.,38.,eye-focus);
    float lum=dot(rgb,vec3(.2126,.7152,.0722));
    float direct=(1.-air.y)*(1.-weather.w);
    float sunlit=smoothstep(.052,.455,lum);
    rgb*=mix(vec3(.816,.921,1.064),vec3(1.063,1.019,.963),sunlit);
    rgb=passingLight(rgb,p,lum);
    if(forest)rgb=mix(rgb,forestSun(rgb,p,haze,time),direct);
    rgb*=mix(vec3(1.),mix(vec3(.78,.735,.92),vec3(1.121,.923,.714),sunlit),air.x);
    if(perspective&&direct>.025){
      vec3 delta=p-origin;
      float light=scatteredSun(p,normalize(delta),length(delta));
      rgb+=vec3(1.,.821,.427)*light*direct*(1.+air.x*1.2);
    }
    // Adapt the darks while leaving bright, warm lamp panes luminous.
    float lamp=smoothstep(.32,1.16,rgb.r)*smoothstep(.04,.36,rgb.r-rgb.b);
    vec3 moon=rgb*vec3(.199,.269,.454)+vec3(.004,.011,.031);
    rgb=mix(rgb,moon,weather.w*(1.-lamp));
    if(hasPavement&&weather.w>.06){
      vec2 uv=(p.xz+8.)/64.;
      float spill=texture2D(pavement,uv).r;
      float floorLight=1.-smoothstep(.65,3.3,p.y-poolHeight);
      float intensity=smoothstep(.06,.97,weather.w)*(.93+.31*weather.x);
      rgb+=vec3(.49,.183,.052)*spill*intensity*floorLight*(.34+lum)*(1.-lamp);
    }
    vec3 distanceColor=mix(vec3(.454,.699,.819),horizonTint(),max(weather.w,air.x));
    return mix(rgb,distanceColor,haze*(perspective?.188:.068));
  }
  #ifdef HALATION
  vec3 bright(vec2 delta){
    vec3 c=texture2D(page,st+pixel*delta).rgb;
    float high=max(c.r,max(c.g,c.b));
    return min(c,vec3(2.))*smoothstep(.82,1.5,high);
  }
  vec3 glow(){
    vec2 d=vec2(.75,1.75)*clamp(.004/pixel.y,.8,3.);
    vec2 e=vec2(-d.y,d.x);
    return .029*(bright(d)+bright(-d)+bright(e)+bright(-e));
  }
  #endif
`
