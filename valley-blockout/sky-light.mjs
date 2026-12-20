// Rendered only behind the outdoor scene, in linear colour. Both the
// cloud projection and the moving pool of shade use the same wind vector.
export const weatherLight=`
  uniform float elevation;
  uniform vec3 airFx;
  vec2 wind(float seconds){return vec2(.104,.037)*seconds;}
  float skyField(vec2 a){
    mat2 spin=mat2(1.732,1.,-1.,1.732);
    float f=.59*sunGap(a);
    a=spin*a+7.2;
    f+=.27*sunGap(a);
    a=spin*a+13.9;
    f+=.14*sunGap(a);
    return f;
  }
  vec3 daylight(vec3 ray){
    float h=ray.y;
    vec2 dir=ray.xz/max(.0001,length(ray.xz));
    // A low sun (12 degrees) leaves room for the bow above the mountains.
    vec3 sun=normalize(vec3(-.81,mix(.91,.216,airFx.x),.61));
    float light=max(0.,dot(ray,sun));
    float low=1.-smoothstep(.0,.51,h);
    vec3 sky=mix(vec3(.078,.342,.726),vec3(.759,.906,.982),low);
    sky+=vec3(1.,.66,.34)*(.34*pow(light,9.)+1.4*pow(light,226.));
    // A thin lower cloud shelf and a higher layer with a warm rim.
    vec2 p=ray.xz*(1.29/max(.09,h+.077))-wind(time)*.078;
    float f=skyField(p);
    float curl=skyField(p*2.61+f*.84+.006*time);
    float body=smoothstep(.485,.69,.73*f+.27*curl)*smoothstep(.027,.20,h);
    vec3 cloud=mix(vec3(.693,.798,.896),vec3(1.15,1.045,.904),
      smoothstep(.26,.71,1.-curl+.26*light+.2*h));
    sky=mix(sky,cloud,.87*body);
    if(airFx.x>.5){
      // A 42-degree bow around the antisolar point, fixed in world space.
      float cone=dot(ray,-sun);
      float band=(cone-.7193)/.0467; // cos(44) to cos(40), red to violet
      vec3 pigment=mix(vec3(1.2,.125,.086),vec3(1.19,.891,.081),smoothstep(.1,.35,band));
      pigment=mix(pigment,vec3(.076,.93,.318),smoothstep(.35,.52,band));
      pigment=mix(pigment,vec3(.081,.395,1.12),smoothstep(.52,.72,band));
      pigment=mix(pigment,vec3(.55,.141,.86),smoothstep(.72,.92,band));
      float glow=smoothstep(-.11,.16,band)*(1.-smoothstep(.82,1.14,band));
      sky=mix(sky,pigment,glow*(.45-.12*body));
    }
    // World-direction noise stays continuous when yaw wraps past north.
    float ridge=skyField(dir*8.2);
    float hill=.02+(.128+elevation*.095)*ridge+.014*sin(dot(dir,vec2(8.,12.)));
    float nearHill=-.024+.101*skyField(dir*18.+1.9)+.015*cos(dir.x*16.);
    float ledges=skyField(dir*31.+h*vec2(17.,38.));
    sky=mix(sky,mix(vec3(.335,.557,.701),vec3(.61,.75,.815),ledges),
      1.-smoothstep(hill-.002,hill+.002,h));
    sky=mix(sky,mix(vec3(.157,.362,.473),vec3(.312,.536,.563),ledges),
      1.-smoothstep(nearHill-.002,nearHill+.002,h));
    return sky;
  }
  vec3 passingLight(vec3 rgb,vec3 world,float lum){
    vec2 p=(world.xz+world.y*vec2(.868,-.605)-wind(time)*2.1);
    float clearing=sunGap(p*.106);
    float sky=smoothstep(.19,.77,clearing);
    // Diffuse skylight remains cool beneath the cloud, with warm direct
    // light on the transparent edges. Leave reflected highlights intact.
    vec3 sun=mix(vec3(.765,.842,.927),vec3(1.111,1.067,1.008),sky);
    return rgb*mix(sun,vec3(1.),smoothstep(.57,1.31,lum));
  }
`
