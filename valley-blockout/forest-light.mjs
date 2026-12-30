// Use the actual world-space bank, ground wear and camera direction. The
// forest has still water in the reed beds, fast water below the northern lip
// and a darker channel wrapping around the south of the map.
export const understory=`
  vec3 forestFloor(vec2 p,float tone,float road,float edge,float footprint,out float height){
    float fine=1.-smoothstep(.046,.158,footprint);
    float clump=coastNoise(p*1.53+.28*coastNoise(p*3.1));
    float grit=coastNoise(p*9.57)-.5;
    float moss=coastNoise(mat2(.79,.32,-.32,.79)*p);
    float dapple=smoothstep(.26,.86,tone*.79+.32*moss+.12*(clump-.5));
    vec3 loam=mix(vec3(.112,.245,.097),vec3(.46,.61,.134),dapple);
    float patches=smoothstep(.43,.64,moss+.23*grit);
    loam=mix(loam,vec3(.28,.479,.115),.26*patches);
    float duff=coastNoise(p*vec2(4.84,7.8));
    float wear=road+.32*(clump-.5)+.24*grit+.18*(duff-.5);
    float border=.09+min(.154,.75*footprint);
    float pass=smoothstep(.436-border,.436+border,wear);
    vec3 soil=mix(vec3(.358,.158,.062),vec3(.789,.499,.235),
      smoothstep(.35,1.2,wear+.26*tone));
    // Soil islands on the verge and a lighter pair of worn wheel tracks.
    soil*=.974+.092*coastNoise(p*2.14)+.044*sin(road*16.)*fine;
    vec3 tint=mix(loam,soil,pass);
    tint*=mix(vec3(1.),vec3(.72,.73,.725),smoothstep(.015,.41,edge));
    float mound=.053*(clump-.5)+.024*patches+.018*(duff-.5);
    height=mix(mound,-.045*road+.021*(clump-.5),pass)+.011*grit*fine;
    return tint*(1.+.112*grit+.086*(duff-.5)+.081*(clump-.5));
  }
  float rise(vec2 p,vec2 origin,float seed,float footprint){
    float t=fract(seed+.258*seasonTime);
    float d=length(p-origin);
    float ripple=.024*sin(11.*p.x+seasonTime*.68)*sin(14.*p.y-seasonTime);
    float dx=abs(d-.07-.76*t+ripple);
    float w=clamp(footprint*.7,.006,.132);
    return (1.-smoothstep(.007,.017+w,dx))*sin(t*3.141593)/(1.+9.*w);
  }
  // A pair of small fish below the rippled surface. The head leads
  // each closed curve and the travelling wave grows towards the tail.
  float pondFish(vec2 p,float t,vec2 radius,vec2 hub,float phase){
    float a=.42*t+phase+.19*sin(.68*t+phase);
    vec2 q=p-hub-radius*vec2(cos(a),sin(a));
    vec2 dir=normalize(radius*vec2(-sin(a),cos(a)));
    float x=dot(q,dir),y=dot(q,vec2(-dir.y,dir.x));
    y+=.034*sin(16.*x+5.9*t+phase)*smoothstep(.03,.24,-x);
    float body=length(vec2(x,y*2.61));
    float fin=max(abs(y)-.071+.62*(x+.268),abs(x+.216)-.062);
    float d=min(body-.164,fin);
    return 1.-smoothstep(-.012,.023,d);
  }
  vec3 forestWater(vec2 p,float edge,float aa,float footprint,vec3 body,float bank,
      float foam,vec3 eye,vec3 n){
    float t=seasonTime;
    float pond=(1.-smoothstep(18.7,21.,p.x))*smoothstep(17.,20.,p.y)*(1.-smoothstep(29.6,31.8,p.y));
    float basin=1.-smoothstep(11.8,14.,p.y);
    float drift=coastNoise(p*vec2(.6,1.17)+vec2(-.056,.093)*t);
    float depth=clamp(1.-.78*bank-.36*flowField.z+.27*(drift-.5)-.55*(1.-edge),.04,1.);
    vec3 clear=mix(vec3(.034,.32,.38),vec3(.019,.26,.195),pond);
    vec3 deep=mix(clear,vec3(.024,.351,.355),basin);
    vec3 shallow=mix(vec3(.113,.581,.528),vec3(.177,.519,.281),pond);
    vec3 color=mix(shallow,deep,smoothstep(.06,.95,depth));
    vec3 ray=refract(-eye,n,.75);
    vec2 bed=p+ray.xz*depth/max(.4,-ray.y);
    if(pond>.01){
      vec2 pos=p+.39*ray.xz+1.33*n.xz;
      float fish=pondFish(pos,t,vec2(1.44,.52),vec2(14.74,25.78),1.16)
                +pondFish(pos,t,vec2(1.82,.739),vec2(14.75,25.83),.739);
      color*=1.-.46*pond*fish;
    }
    float sand=coastNoise(bed*vec2(4.32,5.53)+.17*drift);
    color=mix(color,vec3(.621,.615,.291),.36*(1.-smoothstep(.03,.48,depth))*sand);
    color+=vec3(.117,.184,.083)*caustic(bed,t,footprint)*(1.-depth)*(.42+.57*drift);
    // Broken, cool reflections of the leafy bank with the sky showing
    // through the middle. Keep most of the body colour at steep pitch.
    vec3 bounce=reflect(-eye,n);
    vec2 up=p+.93*bounce.xz/max(.24,bounce.y)+7.3*n.xz;
    float branch=coastNoise(up*vec2(.681,.517));
    float leaf=coastNoise(up*3.26);
    float opening=smoothstep(.318,.809,.59*branch+.258*leaf+.52*depth-.23*bank);
    float rim=pow(1.-clamp(dot(eye,n),0.,1.),3.);
    vec3 reflected=mix(vec3(.016,.093,.085),vec3(.49,.881,.891),opening);
    color=mix(color,reflected,.203+.43*rim);
    float edgeBand=(1.-smoothstep(.50,.60+aa,edge))*(.62+.38*drift);
    color=mix(color,vec3(.057,.197,.132),edgeBand*.61);
    float line=abs(edge-.693+.04*sin(t*1.14+p.x*4.));
    color+=vec3(.12,.216,.157)*(1.-smoothstep(.01,.064+aa,line))*sand;
    float ring=rise(p,vec2(14.26,25.57),.26,footprint)+rise(p,vec2(16.59,26.68),.84,footprint);
    float sun=smoothstep(.64,.94,drift)*smoothstep(.49,.71,leaf);
    color+=vec3(.47,.536,.353)*(pond*.46*ring*smoothstep(.16,.66,leaf)+.35*sun);
    return color*(.957+.085*drift);
  }
`

// A canopy pattern in sun space. The same patches fall across the ground,
// hero, shelter and foliage and stay put when the camera orbits.
export const canopyLight=`
  float frond(vec2 p){
    vec3 s=fract(p.xyx*vec3(.1031,.1173,.0973));
    s+=dot(s,s.yzx+33.33);
    return fract((s.x+s.y)*s.z);
  }
  float sunGap(vec2 p){
    vec2 q=floor(p),t=smoothstep(vec2(0.),vec2(1.),fract(p));
    return mix(mix(frond(q),frond(q+vec2(1.,0.)),t.x),
               mix(frond(q+vec2(0.,1.)),frond(q+1.),t.x),t.y);
  }
  vec3 forestSun(vec3 rgb,vec3 world,float haze,float clock){
    vec2 p=world.xz+world.y*vec2(.857,-.604);
    float clearing=sunGap(p*.197);
    vec2 gust=.047*vec2(sin(.83*clock+p.y),sin(1.36*clock+p.x*.78));
    float gaps=sunGap(mat2(.748,.672,-.672,.748)*(p+gust));
    float fleck=sunGap(p*2.76+gust*3.);
    float pattern=.39*clearing+.38*gaps+.23*fleck;
    float light=smoothstep(.412,.675,pattern);
    float canopy=1.-smoothstep(2.,5.6,world.y);
    vec3 beam=mix(vec3(.733,.86,.937),vec3(1.189,1.088,.964),light);
    rgb*=mix(vec3(1.),beam,.345+.655*canopy);
    rgb+=vec3(.052,.04,.011)*smoothstep(.578,.752,pattern)*canopy;
    return mix(rgb,vec3(.35,.59,.54),haze*.109);
  }
`
