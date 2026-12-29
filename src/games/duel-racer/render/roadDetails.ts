// 미터 단위의 도로 좌표. 차선을 그린 뒤 도색과 바닥 양쪽에 풍화·퇴적을 적용한다.
export const SAND = /* glsl */ `
  float wind = texture2D(roadGrain, road * vec2(0.0014,0.00045)).r;
  float rippleSand = texture2D(roadGrain, vec2(road.x - 0.54*road.y, road.y) * vec2(0.004,0.08)).r;
  float dusty = 1.0 - smoothstep(0.4, 5.6, shoulder - wind*3.4 + 1.6*patchiness + grooves);
  float fan = smoothstep(0.42, 0.92, wind + 0.63*patchiness) * (0.52 + 0.5*rippleSand);
  dusty = clamp(dusty * (0.75 + 0.45*rippleSand) + fan * 0.76 + 0.08 * grit - 0.14 * wear, 0., 1.);
  float traces = smoothstep(0.65, 0.92, abs(sin(road.x * 1.48 + 0.7 * wind + road.y * 0.02)));
  vec3 sand = vec3(0.83,0.414,0.155) * (0.82 + grit*0.54 + rippleSand*0.24);
  diffuseColor.rgb = mix(diffuseColor.rgb, sand, dusty);
  diffuseColor.rgb *= 1.0 - 0.16 * traces * fan;
  totalEmissiveRadiance *= 1.0 - dusty * 0.92;
`

export const COAST = /* glsl */ `
  // 이음매를 따라 박힌 강철판과 저녁 하늘이 비치는 매끄러운 타이어 자국
  float metal = (1.0 - smoothstep(0.05,0.115,seam)) * (1.0 - smoothstep(0.055,0.3,fwidth(road.y)));
  float flecks = texture2D(roadGrain,road * vec2(0.035,0.012)).r;
  float streaks = clamp(0.49 + grooves*0.85 + grit + 0.42*wear + 0.47*patchiness,0.,1.);
  float shine = haze*haze * (0.065 + 0.24 * streaks + 0.25 * metal);
  #if NUM_DIR_LIGHTS > 0
    float gold = saturate(dot(reflect(-normalize(vViewPosition), normal), directionalLights[0].direction));
    totalEmissiveRadiance += vec3(1.0,0.455,0.154) * pow(gold, 23.0) * shine * 2.35;
  #endif
  float salt = (1.0 - smoothstep(0.0, 2.05, shoulder + 1.65 * patchiness)) * flecks;
  diffuseColor.rgb += vec3(0.135,0.126,0.11) * salt;
  totalEmissiveRadiance += vec3(0.49,0.195,0.28) * shine * (1.0-ink);
`

export const HIGHWAY = /* glsl */ `
  float rib = abs(mod(road.y + 16.0,32.0) - 16.0);
  float join = (1.0 - smoothstep(0.0,0.095,rib)) * (1.0 - smoothstep(0.07,0.28,fwidth(road.y)));
  float segment = 1.0 - smoothstep(1.8, 2.0, abs(mod(road.y, 6.0) - 3.0));
  float led = segment * (1.0 - smoothstep(0.035, 0.18+ax, abs(shoulder - 0.92)));
  vec3 guide = mix(vec3(1.,0.15,0.02),vec3(0.02,0.76,1.),step(0.,road.x));
  totalEmissiveRadiance += guide * (led * .65 + .18 * exp(-2.7 * abs(shoulder - 0.92))) * (1.-ink);
  totalEmissiveRadiance *= 1.0 - join * 0.55;
`

// 연습장 주행 폭은 그대로 둔다. 매 20m 기준선, 100m 감속선, 미끄럼 연습 원을 모두 평면에 칠한다.
export const RUNWAY = /* glsl */ `
  vec2 aa = clamp(fwidth(road) * 0.63, vec2(0.005), vec2(0.7));
  vec2 grid = abs(mod(road + 10.,20.) - 10.);
  vec2 seams = (1.0-smoothstep(vec2(0.015), vec2(0.036)+aa, grid)) * (1.0 - smoothstep(vec2(0.04),vec2(0.35),aa));
  float seamLine = max(seams.x,seams.y);
  float slab = texture2D(roadGrain,(floor(road/20.)+0.5)/128.).r;
  float x = abs(road.x);
  float y = mod(road.y,100.);
  float lane = abs(x - 13.);
  float border = 1. - smoothstep(0.14-aa.x,0.16+aa.x,lane);
  float center = (1. - smoothstep(0.2-aa.x,0.24+aa.x,x)) *
    (1. - smoothstep(2.8-aa.y,2.8+aa.y,abs(mod(road.y+5.,12.) - 6.)));
  float piano = (1.-smoothstep(0.45-aa.x,0.47+aa.x,abs(mod(x,1.55)-0.775))) *
    smoothstep(2.0,2.4,x)*(1.-smoothstep(11.,11.3,x))*(1.-smoothstep(3.5-aa.y,3.5+aa.y,abs(mod(road.y,500.)-54.)));
  float countdown = (1.-smoothstep(3.0,3.15,abs(x-9.5))) * (1.-smoothstep(0.4-aa.y,0.4+aa.y,abs(y-92.)));
  float diagonal = abs(mod(road.y-0.72*x,6.) - 3.);
  float hatch = (1. - smoothstep(0.64-aa.y,0.64+aa.y,diagonal)) * smoothstep(13.,13.2,x) * (1.-smoothstep(16.,16.2,x));
  float rubber = (1.-smoothstep(0.05,0.55,abs(abs(x-3.0-0.3*patchiness)-0.81))) * (0.4+0.5*grooves);
  float r = length(vec2(x-73.,mod(road.y,180.)-90.));
  float rings = (1.0-smoothstep(0.11,0.26,abs(mod(r,12.)-6.))) * (1.-smoothstep(40.,40.5,r));
  rubber += (1.0-smoothstep(0.05,0.52,abs(mod(r+patchiness,6.)-2.5))) * (1.-smoothstep(35.,36.,r)) * 0.29;
  float stripe = max(max(countdown,center),max(rings,piano));
  float amber = max(hatch, border);
  float studs = max(0.,1.0 - length(vec2(lane*3.,(abs(mod(road.y,12.)-6.))*2.1)));
  diffuseColor.rgb *= (0.87 + slab*0.23 - rubber) * (1. - 0.29*seamLine);
  vec3 pigment = mix(vec3(0.86,0.91,0.89),vec3(1.0,0.43,0.026),amber);
  diffuseColor.rgb = mix(diffuseColor.rgb,pigment,max(stripe,amber)*(0.8 + grit*0.31 + patchiness*0.09));
  totalEmissiveRadiance += vec3(0.035,0.12,0.22) * seamLine + vec3(0.18,0.99,1.0)*studs;
`
