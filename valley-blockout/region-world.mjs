import {frontier} from './frontier.mjs'
import {rockFerry} from './ferry.mjs'
import {valleyAir} from './valley-air.mjs'
import {gradeShore} from './seam-ground.mjs'
import {wetland} from './wetland.mjs'
import {homestead} from './region-homestead.mjs'
import {mountainScenery} from './range-sculpt.mjs'
import {mineLight} from './mine-light.mjs'
import {pondLife,pathLitter,driftingLeaves} from './forest-pond.mjs'
import {prepareDetail,packForestFloor} from './scene-detail.mjs'
import {lightWorld} from './shore-look.mjs'
import * as T from 'three'
import {shoreWalker} from './shore-walker.mjs'
import {shoreCover} from './shore-cover.mjs'
import {ground} from './region-ground.mjs'
import {nature} from './region-nature.mjs'
import {life} from './region-life.mjs'
import {mountCollection} from './gallery-collection.mjs'
import {projectRegion} from './region-project.mjs'
import {landmarks} from './region-landmarks.mjs'
import {sea} from './region-sea.mjs'
import {depths,mineHalos} from './region-depths.mjs'
import {randomStream} from './scenery.mjs'

// Vapour in the hot spring and spray along the two waterfall lips. Keep
// particles in world space so the snow bank can occlude the rising plumes.
function mist(scene,id,time){
  const source={gorge:[37.5,.13,6.39,3.14,.84],summit:[41.5,2.19,12.2,3.23,2.42],forest:[23.5,.18,6.62,3.1,.58],
    lake:[29,2.21,4.57,2.23,.72]}[id]
  if(!source)return
  const [x,y,z,w,d]=source,rand=randomStream(753),steam=id==='summit'
  const material=new T.ShaderMaterial({
    uniforms:{time,steam:{value:steam}},transparent:true,depthWrite:false,
    vertexShader:`uniform float time;uniform bool steam;varying vec2 uv0;varying float alpha;
      void main(){
        vec4 origin=instanceMatrix*vec4(0.,0.,0.,1.);
        float seed=fract(sin(origin.x*12.59+origin.z*52.37)*832.72);
        float phase=fract(time*(steam?.26:.58)+seed);
        float size=(.16+.79*phase)*(steam?1.2:.68);
        origin.y+=phase*(steam?1.79:.86);
        origin.x+=phase*(.62+.28*sin(seed*38.+phase*4.));
        uv0=position.xy*2.;
        alpha=sin(phase*3.14159)*.26;
        vec4 eye=modelViewMatrix*origin;
        eye.xy+=position.xy*size;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`varying vec2 uv0;varying float alpha;
      void main(){
        float d=dot(uv0,uv0);
        if(d>1.)discard;
        gl_FragColor=vec4(.88,.99,1.,alpha*(1.-d));
      }`
  })
  const m=new T.InstancedMesh(new T.PlaneGeometry(),material,steam?56:33)
  for(let i=0;i<m.count;i++)m.setMatrixAt(i,new T.Matrix4().makeTranslation(x+w*(rand()-.5),y,z+d*(rand()-.5)))
  scene.add(m)
}

export function buildRegion(world,time,links,inspectSource,rig){
  const {id}=world
  const indoor=/^(hall|home)/.test(id)
  const scene=new T.Scene()
  if(id==='lake'||id==='summit')scene.userData.poolHeight=2.04
  if(indoor)scene.background=new T.Color(0x303139)
  const coast=ground(world,scene,time,links)
  const lots=landmarks(world,scene)
  const models=[...nature(world,scene,time),...life(world,scene,time),...lots.models,
    ...sea(world,scene,time),...depths(world,scene,time),...mountainScenery(world,scene,time)]
  const marshLife=wetland(world,scene,time)
  const household=homestead(world,scene,time)
  frontier(scene,world,models)
  mist(scene,id,time)
  if(id==='forest')pathLitter(scene,world)
  projectRegion(scene,world,coast)
  gradeShore(scene,world,coast)
  inspectSource?.(scene)
  if(['lake','summit','river','swamp','island','tideflat','farm','twin','crescent','wreck'].includes(id))packForestFloor(coast.geometry)
  if(id==='forest'){
    packForestFloor(coast.geometry)
    driftingLeaves(scene,time)
  }
  const pond=id==='forest'?pondLife(scene,time):null
  if(scene.userData.sources){
    packForestFloor(coast.geometry)
    mineHalos(scene,time)
  }
  prepareDetail(scene,models)
  // Only the standalone summit walkthrough uses a permanent snow flurry.
  if(!world.live||id!=='summit')valleyAir(scene,id,time)
  const player=shoreWalker(rig)
  scene.add(player)
  lightWorld(scene,world)
  if(scene.userData.sources)mineLight(scene,world,time)
  const collection=id==='hall2'?mountCollection(scene,models,time):null
  scene.userData.updateCover=shoreCover(scene,models,player)
  const boats=models.filter(m=>m.userData.item.kind==='skiff').map(m=>[m.parent,m.parent.position.y])
  function animate(t){
    time.value=t
    collection?.(t)
    pond?.(t)
    household?.(t)
    scene.userData.isleMotion?.forEach(tick=>tick(t))
    marshLife?.(t)
    lots.animate(t)
    for(const [pivot,rest] of boats)rockFerry(pivot,rest,t)
  }
  return {scene,coast,models,player,animate}
}

// Each resident region owns its GPU resources. Instanced trees close to
// the camera can temporarily share geometry with a separate cover mesh.
export function disposeRegion(scene,player){
  scene.userData.mineLight?.dispose()
  scene.userData.pavement?.dispose()
  scene.remove(player)
  player.dispose()
  const resources=new Set()
  scene.traverse(o=>{
    if(o.isInstancedMesh)resources.add(o)
    if(o.geometry)resources.add(o.geometry)
    if(o.shadow)resources.add(o.shadow)
    if(o.material)for(const m of [o.material].flat())resources.add(m)
  })
  scene.userData.detailResources?.forEach(({far},near)=>{
    resources.add(near)
    if(far)resources.add(far)
  })
  resources.forEach(r=>r.dispose())
}
