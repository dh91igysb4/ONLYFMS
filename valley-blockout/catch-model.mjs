import * as T from 'three'
import {dyeShiny} from './catch-shiny.mjs'
import {regalia,enamel} from './catch-lustre.mjs'
import {SPECIES} from '../src/games/fishing/data.ts'
import {fishDisplayName} from '../src/games/fishing/fishName.ts'
import {seasonalFish,seasonIds} from './catch-season.mjs'
import {finfish,finfishIds} from './catch-finfish.mjs'
import {myth,mythIds} from './catch-myth.mjs'
import {coast,coastIds} from './catch-coast.mjs'

// Register by the same IDs the server uses. Only a fish on screen costs
// geometry memory. No guessed fallback species, including for old peer data.
const factories=new Map(),records=new Map(SPECIES.map(s=>[s.id,s]))
for(const [make,ids] of [[finfish,finfishIds],[myth,mythIds],[coast,coastIds],[seasonalFish,seasonIds]]){
  for(const id of ids){
    if(factories.has(id)||!records.has(id))throw Error('어종 ID 확인 '+id)
    factories.set(id,make)
  }
}
export const catchIds=[...factories.keys()]
const longBody=new Set('mottled-eel striped-loach eel-catfish imugi white-dragon fire-dragonfish hairtail conger eel lamprey moray oarfish swamp-eel lava-eel ribbon-eel white-cave-eel loach'.split(' '))
const mantle=new Set('bigfin-squid cuttlefish squid octopus giant-squid small-octopus vampire-squid firefly-squid'.split(' '))

// Sample a travelling wave by distance along the coils. Claws, horns,
// armour and the pearl follow their own parent instead of bending by X.
const kingWave=`
  float arc=max(spine,0.);
  float phase=swimClock.x-arc*9.;
  float pearl=max(0.,-spine);
  float angle=swimClock.y*(.16+.81*arc)*sin(phase);
  mat2 roll=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
  float bend=swimClock.y*(.22+.56*arc)*cos(phase);
  float drift=swimClock.y*pearl*.39;
  vec2 current=drift*vec2(.62*cos(phase),sin(phase*1.57));`
function header(kind){
  return 'uniform vec2 swimClock;\n'+(kind==='king'?'attribute float spine;\n':'')
}
function deflection(kind){
  if(kind==='king')return kingWave
  const distance=kind==='arms'?'0.26-position.y':kind==='squid'?'0.26-position.y*.37-position.x*.93':'position.x+0.42'
  return `float u=clamp(${distance},0.,1.);
    float phase=swimClock.x-${kind==='ribbon'?'8.4':'4.8'}*u;
    float weight=swimClock.y*u*u;
    float bend=weight*sin(phase);`
}

// Flex the tail progressively behind the gills. Shells and carapaces stay
// rigid, tentacles trail the mantle. Normals follow the same bend.
function swim(material,clock,kind){
  material.customProgramCacheKey=()=>kind
  material.onBeforeCompile=shader=>{
    shader.uniforms.swimClock=clock
    if(kind==='king'){
      shader.vertexShader=header(kind)+shader.vertexShader
        .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
          ${kingWave}
          objectNormal.xy=roll*objectNormal.xy;`)
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          transformed.xy=roll*transformed.xy+current;
          transformed.z+=bend;`)
      return
    }
    shader.vertexShader=header(kind)+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        ${deflection(kind)}
        float slope=swimClock.y*u*2.*sin(phase)-${kind==='ribbon'?'8.4':'4.8'}*weight*cos(phase);
        objectNormal.${kind==='arms'?'y+=':kind==='squid'?'x+=':'x-='}slope*objectNormal.z;`)
      .replace('#include <begin_vertex>','#include <begin_vertex>\n transformed.z+=bend;')
  }
}
// The inspection light casts a soft shadow from the posed fins onto the
// body. World trophies and their sparkles never enter the sun's shadow map.
export function exhibitDepth(fish){
  const part=fish.model.children[0],{motion,clock}=fish
  part.castShadow=true
  if(motion==='rigid')return
  const depth=part.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  depth.customProgramCacheKey=()=>motion+'-depth'
  depth.onBeforeCompile=shader=>{
    shader.uniforms.swimClock=clock
    shader.vertexShader=header(motion)+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        ${deflection(motion)}
        ${motion==='king'?'transformed.xy=roll*transformed.xy+current;':''}
        transformed.z+=bend;`)
  }
}

export function catchModel(id,detail=false,shiny=false){
  const make=factories.get(id)
  if(!make)return null
  const info=records.get(id),profile=regalia(info),seconds={value:0}
  shiny=!!profile&&shiny===true
  const group=make(id,detail&&(!!profile||make===seasonalFish))
  // Bake to a common centred scale so scale, turntable, camera fit and
  // swimming all agree even for very wide fins and long whiskers.
  const box=new T.Box3().setFromObject(group),centre=box.getCenter(new T.Vector3())
  const size=box.getSize(new T.Vector3()),span=Math.max(size.x,size.y,size.z)
  const normalize=new T.Matrix4().makeScale(1/span,1/span,1/span)
    .multiply(new T.Matrix4().makeTranslation(-centre.x,-centre.y,-centre.z))
  size.divideScalar(span)
  const motion=id==='dragon-king'?'king':id==='giant-squid'?'squid':longBody.has(id)?'ribbon':mantle.has(id)?'arms':make===coast?'rigid':'fish'
  const clock={value:new T.Vector2()}
  const model=new T.Group()
  model.name=shiny?fishDisplayName(info.name,true):'어획 · '+info.name
  const parts=[]
  group.traverse(o=>{if(o.isMesh)parts.push(o)})
  for(const part of parts){
    const g=part.geometry
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(normalize,part.matrixWorld))
    part.position.setScalar(0);part.scale.setScalar(1);part.quaternion.identity()
    if(motion!=='rigid')swim(part.material,clock,motion)
    if(profile){
      if(shiny)dyeShiny(id,g,profile)
      enamel(part.material,profile,seconds)
    }
    part.receiveShadow=true
    g.computeBoundingSphere()
    g.boundingSphere.radius+=.14
    model.add(part)
  }
  const speed=motion==='king'?1.81:motion==='ribbon'?4.7:motion==='arms'?4:6.3
  function animate(t,energy=1){
    seconds.value=t
    clock.value.set(speed*t,energy*(motion==='king'?.058:motion==='ribbon'?.142:motion==='arms'?.08:.099))
  }
  function dispose(){
    model.removeFromParent()
    for(const p of parts){p.geometry.dispose();p.material.dispose();p.customDepthMaterial?.dispose()}
    model.clear()
  }
  return {id,shiny,model,info,size,profile,clock,motion,animate,dispose}
}
