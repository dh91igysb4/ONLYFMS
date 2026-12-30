import {MAX_HOLES} from '../src/games/fishing/map.ts'
import {highland,uplandPaint,inlandWater} from './range-field.mjs'
import {stream,ease,landings,sharedBank} from './watershed.mjs'
import {pitTrail} from './mine-life.mjs'
import {basinPaint} from './mine-pools.mjs'
import {forestFalls} from './forest-falls.mjs'
import {understory} from './forest-light.mjs'
import * as T from 'three'
import {materials,surface} from './layout.mjs'
import {terrace} from './relief.mjs'
import {workshop} from './hall.mjs'
import {randomStream} from './scenery.mjs'
import {walkingLink} from './seam-view.mjs'
import {trailField} from './region-shape.mjs'
import {ecology,escarpment} from './region-ecology.mjs'
import {colorDefs,motifs,swell,landscapePaint} from './coast-paint.mjs'
import {apron,currents} from './hydrology.mjs'

const wood=new Set(['plank','jetty','deck'])
const crags=new Set(['ridge','frost','cavern'])
const tints={
  deep:0x286daf,shore:0x4bb8c7,river:0x349fc4,pond:0x3aab94,lake:0x347dbc,lagoon:0x1eb9af,
  pool:0x2caaab,marsh:0x38796d,bog:0x243952,lava:0xfc4a20,crystal:0x904cd1,cavepool:0x2b719e,
  snow:0xe7f2fc,packed:0xc0daeb,ice:0x78c7e8,mud:0xbc936c,stone:0x887888,cavern:0x38304c,
  ridge:0xa38972,frost:0xadc6e4,reef:0x9b8675,falls:0x73d6ec,moss:0x799841,abyss:0x123866
}
const colors=new Map()
function value(t){
  if(!colors.has(t))colors.set(t,new T.Color(tints[t]??materials[t][2]))
  return colors.get(t)
}

// Share coastal lighting and water, preserving each basin's pigments,
// the mountain ice, waterfalls and the emissive streams in the mines.
function terrainPaint(time,id){
  const mat=new T.MeshStandardMaterial({roughness:.89})
  if(/^(mine|cave)/.test(id))mat.defines.UNDERGROUND=1
  if(id==='forest')mat.defines.DEEP_FOREST=1
  if(['river','lake','swamp'].includes(id))mat.defines.BANKS=1
  if(['river','lake','summit'].includes(id))mat.defines.RANGE=1
  if(mat.defines.RANGE||id==='gorge'||id==='forest'||id==='tideflat')mat.defines.WATERCOURSE=1
  if(id==='summit'||id==='floe')mat.defines.SNOWFIELD=1
  if(id==='summit'){
    mat.defines.ALPINE=1
    mat.defines.BORE_COUNT=MAX_HOLES
    mat.userData.bores=Array.from({length:MAX_HOLES},()=>new T.Vector2(-100,-100))
  }
  if(id==='swamp')mat.defines.FEN=1
  if(['farm','crescent','twin'].includes(id))mat.defines.DOCK_PATH=1
  mat.onBeforeCompile=s=>{
    s.uniforms.seasonTime=time
    if(mat.userData.bores)s.uniforms.bores={value:mat.userData.bores}
    const shared=(mat.defines.WATERCOURSE?'varying vec3 current; ':'')+'uniform float seasonTime; varying vec3 land; varying vec4 terrain; varying vec4 tone; varying vec4 weather; varying vec3 flowField;\n'
    s.vertexShader=shared+swell+(mat.defines.WATERCOURSE?'attribute vec3 streams; ':'')+'attribute vec4 mask; attribute vec4 ink; attribute vec4 cover; attribute vec3 flow;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef WATERCOURSE
        current=streams;
      #endif
      land=position; terrain=mask; tone=ink; weather=cover; flowField=flow;
      float waves=smoothstep(.56,.97,mask.x)*(1.-smoothstep(.55,.87,ink.r));
      transformed.y+=waves*waveHeight(position.xz,seasonTime);`)
    s.fragmentShader=shared+`
      #ifdef ALPINE
        uniform vec2 bores[BORE_COUNT];
      #endif
    `+colorDefs+'\n'+motifs+(mat.defines.UNDERGROUND?basinPaint:'')+(id==='forest'||mat.defines.BANKS?understory:'')+s.fragmentShader
      .replace('#include <color_fragment>',`
        vec2 p=land.xz;
        #ifdef ALPINE
          // Clear the sloping snow inside each finished bore. Stop under
          // its solid rim, beyond the outermost water vertex.
          for(int i=0;i<BORE_COUNT;i++){
            vec2 v=p-bores[i];
            if(dot(v,v)<.34*.34)discard;
          }
        #endif
        float footprint=length(fwidth(p));
        float edge=terrain.x,aa=min(.14,.55*fwidth(edge));
        vec2 seaUV=seaPoint(p);
        float runup=runupAt(seaUV.x,seasonTime);
        float wet=smoothstep(.384-aa,.496+aa,edge+runup);
        float damp=smoothstep(.008,.251,edge+.5*runup)*(1.-wet)*(1.-terrain.w);
        vec3 wave=vec3(0.,1.,0.);
        float patchTone=meadow(seaUV);
        float ice=smoothstep(.29,.73,weather.z);
        float mud=smoothstep(.38,.69,weather.w);
        float falls=smoothstep(.19,.63,tone.a);
        float relief=0.;
        vec3 ground=vec3(0.);
        // Skip grass, sand and gravel under open water and solid ice.
        if(wet<1.&&ice<1.){
          #ifdef DEEP_FOREST
            ground=forestFloor(seaUV,patchTone,terrain.z,edge,footprint,relief);
          #else
            ground=fieldPaint(seaUV,patchTone,terrain.z,-tone.a,edge,footprint,relief)*(1.-.157*damp);
          #endif
          #ifdef DOCK_PATH
            float packedSand=smoothstep(.38,.62,terrain.z+.1*(coastNoise(p*6.)-.5))*max(0.,-tone.a);
            ground*=1.-.135*packedSand;
            relief-=.039*packedSand;
          #endif
          #ifdef BANKS
            float duff;
            vec3 soil=forestFloor(seaUV,patchTone,terrain.z,edge,footprint,duff);
            float moss=.48*(1.-smoothstep(.02,.81,-tone.a));
            ground=mix(ground,soil,moss);
            relief=mix(relief,duff,moss);
          #endif
        }
        vec3 mineral=tone.rgb*(.9+.16*patchTone);

        #ifdef UNDERGROUND
          // Water seeps from the wall toes into shallow depressions. The
          // mineral floor keeps its roughness between separate damp patches.
          float toe=smoothstep(.16,.96,weather.y)*(1.-smoothstep(.04,.29,edge));
          float shale=coastNoise(p*vec2(1.3,2.37))+.32*coastNoise(p*7.1);
          float seep=toe*(.36*shale+.47*coastNoise(p*.89+4.21));
          vec2 beds=mat2(.54,.22,-.113,.77)*p+.09*shale;
          vec2 split=faults(beds);
          float strand=1.-smoothstep(.004,.021+.47*footprint,split.x);
          float grit=coastNoise(p*12.);
          float envelope=coastNoise(p*1.16);
          mineral*=.89+.18*split.y+.135*(grit-.5);
          mineral*=1.-strand*smoothstep(.31,.68,envelope)*.29;
          mineral*=vec3(.86,.91,.94)+vec3(.176,.111,.054)*patchTone;
          mineral=mix(mineral,mineral*vec3(1.18,1.095,1.048),smoothstep(.13,.84,terrain.z));
          mineral*=1.-.26*toe;
          float dampStone=smoothstep(.354,.57,seep);
          float film=smoothstep(.572,.64,seep);
          mineral*=.94+.089*shale;
          mineral*=mix(vec3(1.),vec3(.51,.57,.68),dampStone);
          vec3 direction=normalize((isOrthographic?vec3(0.,0.,1.):vViewPosition)*mat3(viewMatrix));
          float rim=.19+.81*pow(1.-clamp(direction.y,0.,1.),2.);
          float shine=coastNoise(p*vec2(2.53,10.87)+direction.xz*.82+.081*sin(seasonTime*1.32));
          float spark=smoothstep(.58,.86,shine);
          float fringe=1.-smoothstep(.013,.05,abs(seep-.619));
          totalEmissiveRadiance+=vec3(.061,.128,.163)*rim*(film*(.32+.61*spark)+fringe*.4*spark);
        #endif

        #ifdef SNOWFIELD
        float iceRelief=0.;
        if(ice>0.){
          // Two nearest points give a continuous fracture between ice sheets.
          vec2 warp=vec2(coastNoise(p*.71),coastNoise(p*.83+1.94));
          vec2 st=p*vec2(.248,.324)+.108*warp+.021*coastNoise(p*3.46);
          vec2 grid=floor(st);
          float first=3.,second=3.;
          for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
            vec2 cell=grid+vec2(float(i),float(j));
            vec2 d=st-cell-.15-.7*vec2(coastHash(cell),coastHash(cell+41.3));
            float r=dot(d,d);
            second=min(second,max(first,r));
            first=min(first,r);
          }
          float gap=second-first;
          float tension=smoothstep(.18,.67,warp.y+.24*(warp.x-.5));
          float vein=(1.-smoothstep(.002,.016+.42*footprint,gap))/(1.+9.*footprint);
          float edgeBlue=(1.-smoothstep(.002,.054+.36*footprint,gap))*tension;
          mineral=mix(mineral,mineral*vec3(.56,.81,.97),ice*(1.-patchTone));
          mineral*=1.-vec3(.46,.27,.12)*edgeBlue*ice;
          mineral=mix(mineral,vec3(.81,.974,1.),vein*ice*(.29+.71*tension));
          iceRelief=.006*vein-.009*edgeBlue;
        }
        #endif
        ${uplandPaint}
        if(mud>0.){
          float tide=patchTone+.28*coastNoise(p*vec2(.71,1.37));
          float pools=1.-smoothstep(.35,.49,tide);
          mineral=mix(mineral,vec3(.105,.316,.37),mud*pools*.79);
          relief=mix(relief,.064*(tide-.5)-.034*pools,mud);
        }
        ground=mix(ground,mineral,smoothstep(.33,.65,terrain.w));
        if(wet>0.){
          float lava=step(.75,terrain.y);
          #ifdef UNDERGROUND
            float bank=weather.y;
          #else
            float bank=max(weather.y,terrain.y);
          #endif
          vec3 pool=tone.rgb*vec3(.96,1.1,1.05);
          float foam=.24+.54*smoothstep(.14,.57,pool.g);
          vec3 eye=normalize((isOrthographic?vec3(0.,0.,1.):vViewPosition)*mat3(viewMatrix));
          wave=waveNormal(seaUV,seasonTime,footprint,eye.y);
          #ifdef UNDERGROUND
            wave=normalize(mix(vec3(0.,1.,0.),wave,.57-.39*lava));
            vec3 water;
            if(lava>.4){
              vec3 hot=hotBasin(p,seasonTime,edge,bank,footprint);
              water=.25*hot;
              totalEmissiveRadiance+=hot*wet*.81;
            }else{
              water=seepPool(p,seasonTime,edge,bank,step(.19,terrain.y),eye,wave,footprint);
              totalEmissiveRadiance+=.24*wet*water;
            }
          #elif defined(DEEP_FOREST)
            wave=normalize(mix(vec3(0.,1.,0.),wave,.73));
            vec3 water=forestWater(p,edge,aa,footprint,pool,bank,foam,eye,wave);
          #else
            vec3 water=seaPaint(seaUV,edge,aa,footprint,pool,bank,foam,eye,wave);
          #endif
          ${inlandWater}
          ground=mix(ground,water,wet);
        }
        if(falls>0.){
          // Project along the descent to avoid stretching over the cliff.
          vec2 run=vec2(p.x,p.y-land.y-2.1*seasonTime);
          float streak=coastNoise(run*vec2(3.3,.52));
          float spray=coastNoise(run*vec2(.89,1.54));
          vec3 cascade=mix(vec3(.084,.51,.74),vec3(.48,.93,.94),streak);
          float froth=smoothstep(.69,1.04,streak+.34*spray+edge);
          ground=mix(ground,mix(cascade,tile_white,froth),falls);
        }
        float contact=smoothstep(.02,.88,weather.x);
        diffuseColor.rgb=ground*mix(vec3(1.),vec3(.54,.62,.71),contact);`)
      .replace('#include <opaque_fragment>',`
        #include <opaque_fragment>
        #ifndef UNDERGROUND
          // Water carries half alpha and solid ice approaches zero. Use
          // the actual terrain, since floating ice and sea share a map.
          gl_FragColor.a=1.-max(.5*wet,.94*ice)*(1.-falls);
        #endif`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        #ifdef UNDERGROUND
          roughnessFactor=mix(roughnessFactor,.475,max(wet,damp*.84));
          roughnessFactor=mix(roughnessFactor,.49,dampStone);
          roughnessFactor=mix(roughnessFactor,.297,film);
        #else
          roughnessFactor=mix(roughnessFactor,.43,max(damp,mud*.78));
          roughnessFactor=mix(roughnessFactor,.286+.13*smoothstep(.025,.16,footprint),wet);
          #ifdef SNOWFIELD
            roughnessFactor=mix(roughnessFactor,.249+.16*frostLine,ice);
          #endif
        #endif`)
      .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        #ifndef UNDERGROUND
          normal=groundNormal(-vViewPosition,normal,relief);
        #endif
        normal=normalize(mix(normal,mat3(viewMatrix)*wave,wet*.91));`)
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        #if defined(SNOWFIELD) && NUM_DIR_LIGHTS > 0
          // Approximate the soft forward scattering of loose crystals.
          // Reuse incident light so shaded banks keep their cast shadows
          // and moonlit snow has no independent daytime glow.
          vec3 sunDir=directionalLights[0].direction;
          float grazing=1.-smoothstep(.06,.89,dot(normal,sunDir));
          float forwardGlow=pow(max(0.,dot(-geometryViewDir,sunDir)),3.);
          vec3 scatter=vec3(.72,.91,1.)*(.15+.56*grazing)+vec3(1.,.74,.41)*forwardGlow;
          reflectedLight.directDiffuse+=reflectedLight.directDiffuse*scatter*looseSnow;
          reflectedLight.indirectDiffuse*=1.+looseSnow*vec3(.03,.106,.18)*grazing;
        #endif`)
  }
  return mat
}

// Soft contact bands follow the actual footprint and persist in shadow.
function contactField(world,width,height,pad,n){
  const data=new T.BufferAttribute(new Float32Array(width*height*4),4)
  function stamp(x,z,rx,rz,water){
    const X=(x+pad)*n,Z=(z+pad)*n,R=rx*n,S=rz*n
    for(let v=Math.ceil(Z-S);v<=Z+S;v++)for(let u=Math.ceil(X-R);u<=X+R;u++){
      const q=1-((u-X)/R)**2-((v-Z)/S)**2
      if(q<=0)continue
      const i=v*width+u
      if(water)data.setY(i,Math.max(q,data.getY(i)))
      else data.setX(i,Math.max(q*.83,data.getX(i)))
    }
  }
  for(const a of world.items){
    const leaf=['pine','palm','snag'].includes(a.kind)||['oak','broadleaf','blossom'].includes(a.type)
    const r=leaf?.81:.28
    stamp(a.x+a.w/2,a.z+a.d*.5,a.w*.55+r,a.d*.53+r*.81,false)
  }
  world.tiles.forEach((row,z)=>row.forEach((t,x)=>{
    if(t==='cavern'&&[row[x-1],row[x+1],world.tiles[z-1]?.[x],world.tiles[z+1]?.[x]].includes('stone')){
      stamp(x+.5,z+.5,2.68,2.18,true)
    }
    if(materials[t][1]||![-1,1].some(s=>[row[x+s],world.tiles[z+s]?.[x]].some(a=>a&&materials[a][1]&&!wood.has(a))))return
    stamp(x+.5,z+.5,3.6,3.6,true)
  }))
  return data
}

export function terrainField(world,time,links,distant=false){
  const {tiles,id}=world,H=tiles.length,W=tiles[0].length
  // A short apron keeps the camera on terrain along boundary paths.
  const mine=/^(cave|mine)/.test(id)
  // Dry mine galleries have level floors. Keep the denser sampling at
  // lake banks where height, lamp reflections and the wet edge converge.
  const dry=mine&&!tiles.some(row=>row.some(t=>materials[t][1]===0))
  const pad=6,extent=12,n=distant?1:dry?2:4,sx=(W+2*pad)*n,sz=(H+2*pad)*n
  const g=new T.PlaneGeometry(W+pad*2,H+pad*2,sx,sz)
  g.deleteAttribute('uv')
  g.rotateX(-Math.PI/2);g.translate(W/2,0,H/2)
  const pos=g.attributes.position,ink=new T.BufferAttribute(new Float32Array(pos.count*4),4)
  const mask=new T.BufferAttribute(new Float32Array(pos.count*4),4)
  const lanes=mine?pitTrail(world,links,sx+1,sz+1,pad,n):trailField(id,sx+1,sz+1,pad,n)
  const ranges=['river','lake','summit'].includes(id)
  const streams=(ranges||id==='gorge'||id==='forest'||id==='tideflat')?new T.Float16BufferAttribute(pos.count*3,3):null
  if(streams)g.setAttribute('streams',streams)
  const seat=landings(world,surface)
  const cover=contactField(world,sx+1,sz+1,pad,n)
  const clamp=T.MathUtils.clamp
  const map=tiles.map((row,z)=>row.map((tile,x)=>{
    const t=tile==='mud'&&world.lowTide===false?'creek':wood.has(tile)?(id==='swamp'?'marsh':tile==='plank'?'river':'deep'):tile==='packed'&&id==='summit'?'snow':tile
    const wet=materials[t][1]===0,special=!wet&&!['beach','lawn','trail','flowers'].includes(t)
    const color=wet||special?value(t):new T.Color(0)
    return {wet,special,color,t,y:wood.has(tile)?terrace(id,z):surface(world,x,z),
      sand:t==='beach'?1:t==='falls'?-1:0,path:t==='trail',rock:crags.has(t),depth:t==='shore'||t==='lagoon'}
  }))
  const at=(x,z)=>map[clamp(z,0,H-1)][clamp(x,0,W-1)]
  const smooth=t=>t*t*(3-2*t)
  for(let i=0;i<pos.count;i++){
    const X=apron(pos.getX(i),W,4,pad,extent),Z=apron(pos.getZ(i),H,4,pad,extent)
    // At the cave narrows the former water blend ate into the last dry
    // tile under the eastern rail. Flatten that lip below the sleeper ends.
    const bank=id==='cave'? .77*(1-T.MathUtils.smoothstep(Math.abs(X-25.12),.08,1.34))*
      (1-T.MathUtils.smoothstep(Math.abs(Z-28.42),.53,1.67)):0
    const fx=X-bank-.5+.092*Math.sin(Z*3.7+X*.86)+.051*Math.sin(Z*6.3-X*3)
    const fz=Z-.5+.088*Math.cos(X*3.4-Z*1.32)+.053*Math.sin(X*6+Z*2)
    const x=Math.floor(fx),z=Math.floor(fz),u=smooth(fx-x),v=smooth(fz-z)
    let wet=0,path=0,sand=0,depth=0,special=0,y=0,rock=0,r=0,b=0,green=0
    let ice=0,mud=0,wr=0,wg=0,wb=0
    for(let j=0;j<4;j++){
      const a=at(x+(j&1),z+(j>>1)),k=(j&1?u:1-u)*(j>>1?v:1-v)
      wet+=a.wet*k;path+=a.path*k;sand+=a.sand*k;depth+=a.depth*k
      special+=a.special*k;rock+=a.rock*k;y+=a.y*k
      if(a.t==='ice')ice+=k
      if(a.t==='mud')mud+=k
      if(mine&&a.t==='lava')depth+=k
      if(mine&&a.t==='crystal')depth+=k*.5
      if(a.wet){wr+=a.color.r*k;wg+=a.color.g*k;wb+=a.color.b*k}
      else {r+=a.color.r*k;green+=a.color.g*k;b+=a.color.b*k}
    }
    const level=terrace(id,clamp(Math.floor(Z),0,H-1))
    if(wet>0)y=T.MathUtils.lerp(y,level,T.MathUtils.smoothstep(wet,.14,.53))
    // The rockwork is a complete shell underground. A second wall made
    // from interpolated height samples used to puncture the door and rails.
    if(mine&&rock)y=.68*(1-wet)*(1-T.MathUtils.smoothstep(wet,.14,.53))-.011*rock
    else if(rock)y+=rock*(.06*Math.sin(7*X+Z)+.057*Math.cos(Z*9-X*3))
    if(streams){
      const original=wet
      if(ranges){
        const bed=highland(id,X,Z,wet,rock,ice,sand)
        wet=bed.wet;y=bed.y
        streams.setXYZ(i,bed.flow,bed.across,bed.speed)
        if(id==='lake'&&sand<0)sand=0
      }else if(id==='tideflat'){
        const d=stream(id,X,Z)?.dist??2
        wet=Math.max(wet,1-ease(-.22,.14,d))
        y*=ease(-.15,.33,d)
      }
      if(id==='gorge'){
        if(X<.86&&Z<11.5)y=T.MathUtils.lerp(y,.74+terrace('river',Z-.5),1-ease(.12,.86,X))
        if(wet>.01)streams.setXYZ(i,48-X,Z-17,.82*(1-ease(29,35,X)))
      }
      const bank=sharedBank(id,X,Z)
      if(bank){
        y+=bank.t*(bank.y-y)
        wet+=bank.t*(bank.wet-wet)
        if(wet<original){
          const scale=wet/original
          wr*=scale;wg*=scale;wb*=scale
        }
      }
      if(wet>original){
        const color=value(id==='tideflat'?'creek':id==='lake'&&Z<7?'pool':'river')
        wr+=color.r*(wet-original);wg+=color.g*(wet-original);wb+=color.b*(wet-original)
        const dry=1-ease(.08,.57,wet)
        special*=dry;r*=dry;green*=dry;b*=dry
      }
    }
    if((id==='forest'||id==='tideflat')&&wet>.01){
      const path=id==='forest'?stream('woodland',X,Z):null
      if(path)streams.setXYZ(i,path.s,path.side,.38*(1-ease(1.06,2.84,Math.abs(path.side))))
      if(id==='tideflat')streams.setXYZ(i,Z,X-5,.38*(1-ease(26,32,Z))*(1-ease(2.1,4.5,Math.abs(X-5))))
    }
    if(id==='forest'){
      // Keep the continuous floor under the rockwork instead of running
      // the original slope through the moss caps and the falling water.
      if(rock&&Z>1.7&&Z<6.12&&X>5&&X<43){
        const bank=.74+.086*Math.max(0,5-Z)
        y=Math.min(y,T.MathUtils.lerp(y,bank,T.MathUtils.smoothstep(Z,1.7,4.9)))
      }
      if(Z<1.66&&Math.abs(X-23.5)<1.41){
        const approach=3.46-.182*T.MathUtils.smoothstep(Z,-1.27,1.56)
        y=Math.min(y,approach)
      }
      if(Z<5.9&&Z>=3.21&&Math.abs(X-35.5)<1.13)y=.74
      if(Z>4.9&&Z<6.48&&Math.abs(X-23.5)<1.51)y*=1-T.MathUtils.smoothstep(Z,4.9,6.18)
    }
    // Continue the apron on all four sides. A low, diagonal view can
    // reach well beyond either axis without needing more terrain vertices.
    const u0=X===-extent||X===W+extent?X+Math.sign(X)*80:X
    const v0=Z===-extent||Z===H+extent?Z+Math.sign(Z)*80:Z
    const landing=seat(X,Z,y)
    if(landing){
      y=landing.y
      wet*=1-landing.dry
      wr*=1-landing.dry;wg*=1-landing.dry;wb*=1-landing.dry
    }
    pos.setXYZ(i,u0,y,v0)
    if(lanes){
      path=lanes[i]
      if(id==='summit'&&path&&special){
        r*=1-.32*path;green*=1-.21*path;b*=1-.125*path
      }
      if(id==='swamp'&&path>.38)special=0
    }
    cover.setZ(i,ice);cover.setW(i,mud)
    if(wet>(mine ? .04 : .45)){r=wr/wet;green=wg/wet;b=wb/wet}
    else if(special){r/=special;green/=special;b/=special}
    // Avoid a false bright strip caused by interpolating the shore pigment
    // into the violet pool. The sub-surface bed darkens towards the toe.
    if(mine&&wet>.04&&wet<.72){
      const mix=T.MathUtils.smoothstep(wet,.2,.72)
      r=T.MathUtils.lerp(.103,r,mix);green=T.MathUtils.lerp(.082,green,mix);b=T.MathUtils.lerp(.117,b,mix)
    }
    mask.setXYZW(i,wet,mine&&wet>0?depth/wet:depth,path,special);ink.setXYZW(i,r,green,b,-sand)
  }
  g.setAttribute('mask',mask);g.setAttribute('ink',ink);g.setAttribute('cover',cover);g.computeVertexNormals()
  g.userData.sampleGrid={stride:sx+1,rows:sz+1,margin:pad,res:n}
  g.setAttribute('flow',currents(world,sx+1,sz+1,pad,n))
  const ground=new T.Mesh(g,terrainPaint(time,id))
  ground.name='지형';ground.receiveShadow=true
  return ground
}

// Solid planks, staggered joints and an apron under the cutaway interior.
function room(world){
  const {tiles,id}=world,w=tiles[0].length,d=tiles.length,k=workshop()
  const home=id.startsWith('home'),random=randomStream(7)
  const floor=home?[0xd89356,0xebaf69,0xe1a15f,0xde9c59]:[0xdfb281,0xe4bc89,0xe4b882,0xecc593]
  k.box(0x573336,w/2,.295,d/2,w+.09,.65,d+.09)
  k.box(0xb46535,w/2,.32,d/2,w+.11,.37,d+.11)
  for(let z=0;z<d*3;z++){
    for(let x=0;x<w;){
      const len=Math.min(w-x,!x?.72+(z%3)*.72:2.16)
      k.box(floor[Math.floor(random()*4)],x+len/2,.63,(z+.5)/3,len-.014,.04,1/3-.012,undefined,3)
      x+=len
    }
  }
  return k.finish('마루')
}
function details(world,scene,links){
  const {tiles,id}=world,rand=randomStream(741),k=workshop()
  const {box,round,leaf,beam}=k
  const pick=arr=>arr[Math.floor(rand()*arr.length)]
  const blooms=[0xffebe2,0xff9b3d,0xf35255,0xffce43,0xb688e4]
  const boards=[0xbc7441,0xd18a48,0xa96439,0xcb8549,0xe09a51]
  const flowers=(x,y,z)=>{
    const c=pick(blooms)
    for(let j=0;j<7;j++){
      const u=x+(rand()-.5)*.78,v=z+(rand()-.5)*.78,h=.12+rand()*.18
      box(0x4f8a35,u,y+h*.5,v,.039,h,.039)
      leaf(0x8fbc34,u+.055,y+h*.49,v,.092,.059,.04)
      box(j>4?0xffebac:c,u,y+h,v,.128,.088,.123)
    }
  }
  for(let j=0;j<tiles.length;j++)for(let i=0;i<tiles[j].length;i++){
    const t=tiles[j][i],x=i+.5,z=j+.5,y=surface(world,i,j)
    if(id==='lake'&&t==='lake'||id==='swamp'&&t==='marsh')continue
    if(id==='forest'&&(t==='pond'||t==='falls'))continue
    if(id==='wreck'&&t==='deck')continue
    if(['lake','summit','river'].includes(id)&&(crags.has(t)||t==='falls'||(t==='flowers'&&stream(id,x,z)?.dist<.52)))continue
    if(id==='gorge'&&t==='plank'){
      round(0x514e50,x,.25,z,.58,.8,.505,8)
      round(0x9a9483,x,.661,z,.512,.082,.451,8)
      continue
    }
    if(t==='quay'||t==='breakwater'){
      box(0x726c62,x,.18,z,1,.77,1)
      box(0xbcb5a4,x,.597,z,.985,.085,.988)
    }
    if(wood.has(t)){
      const along=t==='deck'||(id==='swamp'&&j===11?false:tiles[j-1]?.[i]===t||tiles[j+1]?.[i]===t)
      box(0x653826,x,y-.159,z,1.01,.159,1.01)
      for(let n=-2;n<=2;n++){
        const u=x+(along?0:n*.2),v=z+(along?n*.2:0)
        box(pick(boards),u,y-.054+rand()*.009,v,along?.985:.188,.101,along?.188:.985)
        if(n%2===0)for(const f of [-.38,.38])box(0x65412f,u+(along?f:0),y,v+(along?0:f),.042,.016,.042)
      }
      if(t!=='deck')for(const s of [-1,1]){
        if((along?tiles[j][i+s]:tiles[j+s]?.[i])===t)continue
        const u=x+(along?.47*s:0),v=z+(along?0:.47*s)
        const edge=(length,h)=>[u+(along?0:length),y+h,v+(along?length:0)]
        const full=t==='plank'&&id!=='swamp',high=full?.69:.41
        round(0x77452c,u,y+high/2-.53,v,.093,high+1.06,.084,8)
        round(0xe4a05a,u,y+high,v,.101,.063,.095,8)
        for(const h of [high-.093,high-.149,.055])round(h===.055?0x50392f:0xdab56d,u,y+h,v,.101,.037,.101,8)
        const open=along?tiles[j+1]?.[i]===t:tiles[j][i+1]===t
        if(open&&t==='plank'&&!(id==='swamp'&&j===11&&[13,14,23,24].includes(i))){
          if(full){
            beam(0x874027,edge(0,.565),edge(1,.565),.109)
            beam(0xd2914b,edge(0,.615),edge(1,.615),.066)
            beam(0x663e32,edge(0,.079),edge(1,.521),.063)
            beam(0x8a5235,edge(1,.079),edge(0,.521),.063)
          }else if(s===-1){
            beam(0xf2c982,edge(0,.29),edge(.5,.167),.046)
            beam(0xd0a061,edge(.5,.167),edge(1,.29),.046)
          }
          beam(0x643725,edge(0,-.36),edge(1,-.12),.116)
        }
        if(id==='swamp'&&s===-1&&(i+j)%6===2){
          box(0x483532,u,y+.68,v,.192,.678,.192)
          box(0xffcf6e,u,y+.896,v,.218,.273,.211)
          if(world.live)(scene.userData.marshLights??=[]).push([u,y+.896,v])
          round(0x43484e,u,y+1.123,v,.286,.179,.035,4)
        }
      }
    }else if(t==='flowers'&&!['forest','lake','river','swamp','tideflat'].includes(id))flowers(x,y,z)
    else if(t==='reef'||t==='ridge'||t==='frost'){
      if(id==='forest')continue
      escarpment(k,world,x,z,y,t,rand)
    }else if(t==='falls'){
      const low=tiles[j+1]?.[i]!=='falls'
      if(low)for(let n=0;n<8;n++){
        const u=i+.064+n*.125,end=terrace(id,j)
        leaf(0x94e7e9,u,end+.07,z+.93+rand()*.37,.28,.11+rand()*.13,.29)
        leaf(0xe2fcf9,u,end+.12,z+.68+rand()*.19,.22,.19+rand()*.33,.26)
        if(n%2)leaf(0xe5fcff,u,end+.41+rand()*.27,z+.76,.056,.064,.061)
      }
      for(const s of [-1,1])if(tiles[j][i+s]==='ridge'){
        const u=x+s*.67
        leaf(0x876e5c,u,y+.07,z,.39,.37+rand()*.16,.51)
        if(low)leaf(0x6f645b,u,terrace(id,j)+.39,z+.75,.49,.56,.43)
      }
    }else if(['marsh','lake','pond'].includes(t)&&rand()<(t==='marsh'?.084:.027)){
      for(let a=0;a<3;a++){
        const u=x+rand()*.64-.32,v=z+rand()*.64-.32,r=.083+rand()*.154
        round(a?0x78a14c:0x428459,u,y+.025,v,r,.036,r,7)
        if(!a&&rand()>.5)leaf(0xffacb3,u,y+.12,v,.098,.106,.094)
      }
    }else if((t==='beach'||t==='mud'||t==='snow')&&rand()<.064){
      for(let a=0;a<3;a++){
        const r=.04+.076*rand()
        leaf(t==='snow'?0xc7dae9:pick([0xf9dfac,0xcb9973,0xf7ba91]),x+rand()*.49-.25,y+.014,z+rand()*.49-.25,r,r*.71,r*.85)
      }
    }
  }
  for(const e of links){
    const x=e.x+.5,z=e.z+.5,y=surface(world,e.x,e.z)
    // Through paths continue into the next landscape. Reserve the raised
    // direction markers for exits that still trigger a separate journey.
    if(e.kind==='path'&&!walkingLink(world.id,e.to)){
      const yaw=e.x===0?-Math.PI/2:e.z===0?Math.PI:e.z===tiles.length-1?0:Math.PI/2
      k.facade(x,z,yaw)
      for(const dz of [-.29,.065])for(const side of [-1,1]){
        beam(0x9c592a,[0,y+.059,dz+.2],[side*.29,y+.059,dz],.136,.07)
        beam(0xffe8a4,[0,y+.09,dz+.2],[side*.29,y+.09,dz],.088,.038)
      }
      k.facade(0,0,0)
    }
  }
  const model=k.finish('돌과 수변 식물, 잔교')
  landscapePaint(model)
  scene.add(model)
  return model
}

export function ground(world,scene,time,links){
  const inside=/^(hall|home)/.test(world.id)
  const coast=inside?room(world):terrainField(world,time,links)
  scene.add(coast)
  if(!inside){
    coast.userData.detail=details(world,scene,links)
    if(world.id==='forest')forestFalls(scene,time,links.find(e=>e.to==='cave'))
    ecology(world,scene,time,coast.geometry)
  }
  return coast
}
