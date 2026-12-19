import {shelf,stream,channelHeight,trailRise,ease} from './watershed.mjs'
const {abs,cos,sin,max}=Math
// A common continuous floor under the talus, snow and water. Cliffs are
// solid rock masses added separately, so their interpolation can't rise
// through the approaches to a pass or leave a wall across the spillway.
export function highland(id,x,z,wet,rock,ice,sand){
  const run=stream(id,x,z),snow=id==='summit'
  const rising=trailRise(id,x,z),level=shelf(id,z)
  const land=level+rising+(snow?.8-.26*ice:.74-.22*max(0,sand))
  const bankNoise=.064*sin(x*1.32+z*.8)+.035*sin(z*2.8-x*.37)
  const steep=rock*rock*(.43+.24*sin(x*.83+z*.21)+bankNoise)
  let elevation=land+steep
  if(z<7&&id!=='river'){
    const back=(1-ease(0,5.7,z))*rock
    elevation+=back*(1.5+.44*cos(x*.58))
  }
  if(id==='lake'&&abs(x-29)<1.42&&z<4.4)elevation=channelHeight('spill',z)+.21
  if(wet>0)elevation+=(level-elevation)*ease(.035,.59,wet)
  // At the cataract the old tile marked "falls" ends above the basin.
  // Interpolate the same centreline right to the normal water level.
  let flow=0,across=0,speed=0
  if(run){
    const {s,side,key,dist}=run
    const cut=1-ease(-.12,.54,dist)
    const h=channelHeight(key,z)
    elevation+=(h-elevation)*cut
    speed=1-ease(-.2,.48,dist)
    if(key==='spill')speed*=1-ease(2.4,4.21,z)
    if(id==='lake'&&key==='lake')speed*=ease(21.5,23.5,z)
    if(id==='summit')speed*=ease(24.15,25.24,z)
    if(id==='river')speed*=1-ease(10.2,12.5,z)
    flow=s;across=side
    wet=max(wet,1-ease(-.24,.13,dist))
  }
  if(id==='river'&&z>10.2){
    const mix=ease(10.2,12.5,z)
    flow=flow*(1-mix)+(50-x)*mix
    across=across*(1-mix)+(z-16.5-2.24*cos(.135*x-.3))*mix
    speed=max(speed,.32*mix)
  }
  return {wet,y:elevation,flow,across,speed}
}
export const uplandPaint=`
  #ifdef ALPINE
    float shelfNoise=coastNoise(p*.83)+.29*coastNoise(p*3.7);
    float frostLine=smoothstep(.39,1.12,shelfNoise+.52*weather.x);
    float powder=1.-smoothstep(.17,.92,weather.z);
    vec2 cut=p*vec2(.58,.89)+coastNoise(p*.356)*.64;
    float underIce=coastNoise(cut)+.23*coastNoise(cut*4.6);
    vec3 blue=mix(vec3(.061,.305,.464),vec3(.286,.671,.788),smoothstep(.08,1.14,underIce));
    float fracture=abs(coastNoise(2.68*cut)-.5);
    float glaze=(1.-smoothstep(.002,.023+.23*footprint,fracture))*smoothstep(.47,.79,underIce);
    mineral=mix(mineral,blue+vec3(.13,.27,.31)*glaze,ice*.57);
    vec3 snow=mix(vec3(.623,.776,.897),vec3(.953,.979,.992),frostLine);
    mineral=mix(mineral,snow,.69*powder*(1.-.64*terrain.z));
    float tread=smoothstep(.32,.68,terrain.z+.12*(coastNoise(p*4.)-.5));
    mineral=mix(mineral,vec3(.411,.588,.741)*(.87+.2*patchTone),.51*tread*powder);
  #endif
  #ifdef FEN
    vec2 fen=p*vec2(1.,.76);
    float groundPeat=.45+coastNoise(fen*.57)*.39+.129*coastNoise(3.51*fen);
    mineral*=vec3(.79,1.04,.87)*groundPeat;
  #endif
`
export const inlandWater=`
  #ifdef WATERCOURSE
    float rush=current.z;
    if(rush>.003){
      vec2 along=vec2(current.y+.047*sin(4.6*current.x-2.4*seasonTime),current.x-seasonTime*(.697+.49*rush));
      float thread=coastNoise(along*vec2(9.1,2.93));
      float milk=coastNoise(along*vec2(3.2,1.29));
      float slate=coastNoise(vec2(current.y*3.21,current.x*2.87));
      vec3 bed=mix(vec3(.039,.216,.284),vec3(.164,.492,.489),.29+.68*slate);
      float spate=smoothstep(.68,1.06,thread+.31*milk);
      float lace=(.035+.39*spate)*rush/(1.+3.*footprint);
      water=mix(water,bed,.64*rush);
      water=mix(water,vec3(.8,.977,1.),lace);
    }
  #endif
  #ifdef FEN
    vec2 fen=p+.084*sin(2.*p.yx+.63*seasonTime);
    float peat=coastNoise(fen*.52)+.35*coastNoise(fen*1.97);
    float speck=coastNoise(fen*19.);
    float weed=smoothstep(.87,1.04,peat+.14*speck+.11*bank);
    water=mix(water,mix(vec3(.015,.062,.094),vec3(.048,.224,.181),peat),.72);
    water=mix(water,mix(vec3(.117,.242,.067),vec3(.49,.624,.135),speck),.8*weed);
  #endif
`
