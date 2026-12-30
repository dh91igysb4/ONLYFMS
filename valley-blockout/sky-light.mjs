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
  // arc is a world-space direction. air holds the sunset and cloud weights.
  uniform vec3 arc;
  uniform vec2 air;
  vec3 horizonTint(){
    return mix(mix(vec3(.71,.864,.965),vec3(1.2,.47,.204),air.x),
      vec3(.079,.145,.259),weather.w);
  }
  // Use a continuous directional projection rather than a screen overlay.
  float stars(vec3 ray){
    vec2 p=ray.xz*(185./(ray.y+1.));
    vec2 cell=floor(p);
    float seed=frond(cell);
    vec2 offset=.5+.69*(vec2(frond(cell+.7),frond(cell-1.6))-.5);
    float spot=1.-smoothstep(.01,.147,length(fract(p)-offset));
    float flicker=.86+.14*sin(seed*872.+time*1.43);
    return spot*max(0.,seed-.90)*9.*flicker;
  }
  vec3 daylight(vec3 ray){
    float h=ray.y,night=weather.w;
    vec2 dir=ray.xz/max(.0001,length(ray.xz));
    vec3 sun=arc;
    float light=clamp(dot(ray,sun),0.,1.);
    float low=1.-smoothstep(-.055,.62,h);
    vec3 zenith=mix(vec3(.043,.251,.635),vec3(.186,.145,.397),air.x);
    zenith=mix(zenith,vec3(.004,.013,.055),night);
    vec3 sky=mix(zenith,horizonTint(),low*low);
    if(night>.0&&h>.11)sky+=vec3(.82,.91,1.)*stars(ray)*night*smoothstep(.11,.38,h);
    vec3 shine=mix(mix(vec3(1.,.81,.5),vec3(1.5,.51,.161),air.x),vec3(.46,.695,1.),night);
    float halo=.32*pow(light,8.)+.71*pow(light,98.)+1.3*pow(light,1030.);
    sky+=shine*halo*(1.-.8*night);
    float disc=smoothstep(.99889,.99916,light);
    sky+=mix(vec3(3.6,3.1,2.3),vec3(.7,.84,1.),night)*disc;
    vec2 p=ray.xz*(1.23/max(.092,h+.09))-wind(time)*.078;
    float f=skyField(p);
    float curl=skyField(p*2.61+f*.84+.006*time);
    float cloudDepth=.67*f+.33*curl+.155*air.y;
    float body=smoothstep(.475,.65,cloudDepth)*smoothstep(.036,.188,h);
    float rim=smoothstep(.445,.538,cloudDepth)*(1.-smoothstep(.538,.63,cloudDepth));
    float inner=smoothstep(.49,.83,cloudDepth);
    vec3 cloud=mix(vec3(1.17,1.085,.948),vec3(.491,.637,.806),inner);
    cloud=mix(cloud,mix(vec3(1.52,.68,.294),vec3(.44,.248,.401),inner),air.x);
    cloud=mix(cloud,vec3(.067,.113,.21)*(1.-.64*inner),night);
    sky=mix(sky,cloud,body*.96)+shine*rim*pow(light,3.)*.46*(1.-.87*night);
    sky=mix(sky,vec3(.391,.521,.671)*(1.-night*.86),air.y*.61);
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
    // Layer distant ranges, broken rock faces and a snow line on high peaks.
    float ridge=skyField(dir*8.2);
    float hill=.023+(.131+elevation*.103)*ridge+.014*sin(dot(dir,vec2(8.,12.)));
    float nearHill=-.024+.103*skyField(dir*18.+1.9)+.015*cos(dir.x*16.);
    float ledges=skyField(dir*31.+h*vec2(17.,38.));
    float crag=sunGap(dir*101.+h*vec2(-32.,73.));
    hill+=.012*(crag-.5);
    vec3 peak=mix(vec3(.229,.403,.571),vec3(.599,.717,.811),ledges);
    float snow=smoothstep(.129,.144,h+.052*(crag-.5)+.047*(ledges-.5));
    peak=mix(peak,vec3(.92,.95,1.),snow*.9);
    peak=mix(peak,horizonTint(),.31+.19*air.x);
    vec3 treeLine=mix(vec3(.067,.183,.268),vec3(.243,.435,.46),ledges+.2*crag);
    treeLine=mix(treeLine,vec3(.361,.214,.255),air.x*.76);
    sky=mix(sky,peak*mix(vec3(1.),vec3(.08,.132,.211),night),1.-smoothstep(hill-.002,hill+.002,h));
    sky=mix(sky,treeLine*mix(vec3(1.),vec3(.063,.104,.161),night),1.-smoothstep(nearHill-.002,nearHill+.002,h));
    return sky;
  }
  vec3 passingLight(vec3 rgb,vec3 world,float lum){
    vec2 p=world.xz+mapOrigin+world.y*vec2(.868,-.605)-wind(time)*2.1;
    float clearing=sunGap(p*.106);
    float sky=smoothstep(.19,.77,clearing);
    // Diffuse skylight remains cool beneath the cloud, with warm direct
    // light on the transparent edges. Leave reflected highlights intact.
    vec3 sun=mix(vec3(.629,.741,.874),vec3(1.16,1.089,1.011),sky);
    sun=mix(sun,vec3(1.),max(weather.w,air.y));
    return rgb*mix(sun,vec3(1.),smoothstep(.57,1.31,lum));
  }
`
