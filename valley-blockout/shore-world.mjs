import {moor,rockFerry} from './ferry.mjs'
import {valleyAir} from './valley-air.mjs'
import {gradeShore} from './seam-ground.mjs'
import {prepareDetail} from './scene-detail.mjs'
import {seaBreeze} from './harbor-craft.mjs'
import {canopyWind,backgroundTree} from './flora-sculpt.mjs'
import {villageVerge} from './flora-verge.mjs'
import {headlandReefs} from './strata.mjs'
import {lightWorld} from './shore-look.mjs'
import {shoreWalker} from './shore-walker.mjs'
import {shoreCover} from './shore-cover.mjs'
import * as T from 'three'
import {floorAt,surface} from './layout.mjs'
import {landscapePaint} from './coast-paint.mjs'
import {makeCoast,makeBanks,dressing} from './coast.mjs'
import {propVariant,propLibrary,propId,placeProp,randomStream} from './scenery.mjs'
import {makeHall,workshop} from './hall.mjs'
import {makeBuilding} from './buildings.mjs'

const V=(...v)=>new T.Vector3(...v)
const {sin,cos,PI}=Math
// Decorative woodland outside of the editable 48 x 36 play area. Reuse a
// handful of lightweight trees rather than cloning whole high detail canopies.
function woodland(scene){
  const rand=randomStream(619)
  for(let variant=0;variant<4;variant++){
    const k=workshop()
    backgroundTree(k,variant)
    const model=landscapePaint(k.finish('마을 뒤 숲'),true),points=[]
    for(let z=-9;z<=23;z+=1.89)for(let x=-9;x<=57;x+=1.91){
      const u=x+.56*sin(z*17+x*7),v=z+.57*cos(z*14+x)
      if(u>-.26&&u<48.29&&v>-.47||u>23.48&&u<27.21&&v>-6)continue
      const f=Math.abs(Math.sin(z*12+x*391))
      if(variant!==(f<.369?0:f<.695?1:f<.788?2:3))continue
      const s=.84+.44*rand()
      const h=v<0?1.68-v*.146:v<12?1.77:v<20?1.07:.31
      points.push(new T.Matrix4().makeRotationY(rand()*6.28).scale(V(s,s,s)).setPosition(u,h-.24,v))
    }
    const trees=new T.InstancedMesh(model.geometry,model.material,points.length)
    trees.name='woodland'
    trees.userData.margin=36
    points.forEach((m,i)=>trees.setMatrixAt(i,m))
    trees.castShadow=trees.receiveShadow=true
    scene.add(trees)
  }
}

// A soft contact patch under large land props. Water has a flow field of its own.
function contact(scene,world){
  const spots=[]
  for(const a of world.items){
    const x=a.x+a.w/2,z=a.z+a.d/2,y=floorAt(world,a)
    if(a.kind==='rock'&&y===0||['boat','pier','lantern','fence','pad'].includes(a.kind))continue
    const r=['tree','oak'].includes(a.kind)?1.79:1.02
    spots.push([x,y+.023,z,a.w*.56*r+.21,a.d*.55*r+.17])
  }
  const geo=new T.PlaneGeometry(2,2)
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 st;
    void main(){st=position.xy;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;
    void main(){gl_FragColor=vec4(.043,.031,.054,.32*(1.-smoothstep(.28,1.,length(st))));}`
  })
  const mesh=new T.InstancedMesh(geo,mat,spots.length)
  spots.forEach(([x,y,z,w,d],i)=>mesh.setMatrixAt(i,new T.Matrix4().makeRotationX(-PI/2).scale(V(w,d,1)).setPosition(x,y,z)))
  scene.add(mesh)
}

export function buildShore(world,time,links,inspectSource,rig){
  const scene=new T.Scene(),prop=propLibrary(),models=[],canopies=new Map()
  const coast=makeCoast(world,6,11,time),cover=dressing(world,prop,time)
  scene.background=new T.Color(0x0c82aa)
  scene.add(coast,makeBanks(world),cover)
  woodland(scene);contact(scene,world)
  let ferry
  world.items.forEach((a,i)=>{
    const key=propId(a),y=a.kind==='pier'?0:floorAt(world,a)
    const model=a.liveBuild?a.liveBuild(a):key?prop(key,propVariant(a,i)).clone():a.kind==='hall'?makeHall('game',a.liveHall):makeBuilding(a.name)
    if(!key||['ferry','jetty','landing','fence','lantern','bench'].includes(key))model.material.defines.SHORE_VIEW=1
    if(key)placeProp(model,a,i,y)
    else model.position.set(a.x,y,a.z)
    if(a.kind==='lantern'&&propVariant(a,i))seaBreeze(model.material,time)
    if(a.kind==='boat'){
      seaBreeze(model.material,time)
      ferry=moor(scene,model,world.tiles,a,y)
    }else scene.add(model)
    model.userData.item=a
    models.push(model)
  })
  // Rock shelves at the headlands. Their projections remain outside the walk grid.
  for(const [x,z,size] of headlandReefs){
    if(surface(world,Math.floor(Math.min(47,x)),Math.floor(z))>0)continue
    const rock=prop('rocks',Math.floor(x)%4).clone()
    rock.rotation.y=x*2.19
    rock.scale.set(size,size*.939,size)
    rock.position.copy(V(x,-.092,z)).sub(V(.5,0,.5).multiplyScalar(size).applyQuaternion(rock.quaternion))
    scene.add(rock)
  }
  scene.traverse(m=>{
    if(m.material?.defines?.SOFT_FOLIAGE)canopies.set(m.material,m.name==='flowers')
  })
  for(const [mat,herb] of canopies)canopyWind(mat,time,herb)
  villageVerge(scene,world,time)
  gradeShore(scene,world,coast)
  // A distant construction site must not switch to a finished tower.
  prepareDetail(scene,models.filter(m=>!m.userData.item.liveBuild),true)
  valleyAir(scene,world.id,time)
  const player=shoreWalker(rig)
  scene.add(player)
  lightWorld(scene,world)
  scene.userData.updateCover=shoreCover(scene,models,player)
  const rest=ferry.position.y
  function animate(t){
    time.value=t
    rockFerry(ferry,rest,t)
  }
  return {scene,coast,models,player,animate}
}
