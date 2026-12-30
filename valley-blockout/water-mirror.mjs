// Trace in the existing opaque depth buffer. The same projection works
// for the player, terrain and adjacent scenes; no duplicate scene draws.
export const waterMirror=`
  uniform mat4 worldToClip;
  vec3 mirrorAt(vec3 water,vec3 p,vec3 ray,float scale,float alpha){
    float ice=1.-smoothstep(.09,.45,alpha);
    vec2 q=p.xz+mapOrigin;
    float t=time*(1.-ice);
    float drift=sunGap(q*vec2(1.1,2.7)+.15*t);
    float swell=sin(q.x*4.+q.y*7.+t+drift*2.)*.45+sin(q.y*21.-2.1*t+drift*4.)*.32;
    float chop=sunGap(q*vec2(7.,25.)+.38*t)-.5;
    vec2 wave=vec2(swell+chop,chop-.28*swell)*mix(.038,.004,ice);
    vec3 bounce=reflect(ray,normalize(vec3(wave.x,1.,wave.y)));
    float graze=1.-clamp(-ray.y,0.,1.);
    float amount=mix(.22,.28,ice)+.36*graze*graze;
    float horizon=smoothstep(.82,.997,dot(bounce,arc));
    float spark=pow(max(0.,dot(bounce,arc)),197.);
    float sunlight=.14*horizon+spark*(.81+chop);
    vec3 glow=mix(vec3(1.,.923,.69),vec3(2.3,.763,.185),air.x);
    glow=mix(glow,vec3(.46,.7,1.),weather.w);
    // Keep the white line and the float readable when the reflected
    // direction coincides with the key light on the water material.
    float peak=max(.46,max(water.r,max(water.g,water.b)));
    float excess=peak-.46;
    water*=(.46+.63*excess/(.63+excess))/peak;
    water+=glow*sunlight*(1.-air.y)*(1.-.5*ice);
    if(bounce.y<.065||ray.y>-.09||scale>.145)return water;

    // March with shorter steps near the contact line. Correct the first
    // crossing against the previous depth so vertical piers stay attached.
    vec4 start=worldToClip*vec4(p,1.);
    vec4 stepClip=worldToClip*vec4(bounce,0.);
    float reach=min(9.5,4.1/bounce.y);
    float last=0.,distanceLeft=0.;
    for(int i=1;i<=REFLECTION_STEPS;i++){
      float u=float(i)/float(REFLECTION_STEPS);
      float travel=reach*u*(.22+.78*u);
      vec4 screen=start+travel*stepClip;
      vec2 uv=.5+.5*screen.xy/screen.w;
      if(any(greaterThan(abs(uv-.5),vec2(.5)))||screen.w<=0.)break;
      float offset=distanceAt(texture2D(depth,uv).r)-screen.w;
      if(offset<=0.){
        float hit=mix(last,travel,distanceLeft/max(.0001,distanceLeft-offset));
        screen=start+stepClip*hit;
        uv=.5+.5*screen.xy/screen.w;
        float d=texture2D(depth,uv).r;
        #if REFLECTION_STEPS > 5
        // A thin tree crown can sit in front of a distant bank. Subdivide
        // the bracket once more to avoid intermittent holes at its edges.
        float gapToHit=distanceAt(d)-screen.w;
        if(gapToHit>.0){last=hit;distanceLeft=gapToHit;}
        else{travel=hit;offset=gapToHit;}
        hit=mix(last,travel,distanceLeft/max(.0001,distanceLeft-offset));
        screen=start+stepClip*hit;
        uv=.5+.5*screen.xy/screen.w;
        d=texture2D(depth,uv).r;
        #endif
        vec3 pos=positionAt(uv,d);
        float mismatch=abs(distanceAt(d)-screen.w);
        float weight=(1.-smoothstep(.15,.6,mismatch))*smoothstep(.016,.077,pos.y-p.y);
        weight*=(1.-smoothstep(.46,.5,max(abs(uv.x-.5),abs(uv.y-.5))));
        weight*=1.-smoothstep(.32,1.,hit/reach);
        vec3 reflected=texture2D(page,uv).rgb*vec3(.79,.94,1.);
        return mix(water,reflected,amount*weight*(1.-smoothstep(.076,.145,scale)));
      }
      last=travel;
      distanceLeft=offset;
    }
    return water;
  }
`
