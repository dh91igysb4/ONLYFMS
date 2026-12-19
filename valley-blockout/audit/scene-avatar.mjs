// A renderer input, never a player controller. A WorldScene is a borrowed,
// read-only snapshot. The caller still owns the map, camera, clock and actions.
import * as T from 'three'
import {IMPACT_MS} from '../../src/games/fishing/gatherMotion.ts'
import {TILE} from '../../src/games/fishing/map.ts'
import {screenDir8} from '../../src/games/fishing/rotView.ts'
import {swingPhase,SWING_BEAT_MS} from '../../src/games/fishing/tools.ts'
import {normalizeOutfit} from '../../src/games/fishing/outfit.ts'
import {normalizeFace,decodeFace} from '../portrait-settings.mjs'
import {DEFAULT_OUTFIT,WEAR_SLOTS} from '../../src/games/fishing/wardrobe.ts'
import {makeCandidate} from '../fitting.mjs'
import {fishingMotion,flexRod,releaseMs} from '../fishing-motion.mjs'
import {makeEquipment} from './equipment.mjs'
import {makeWearable} from './wardrobe-models.mjs'

export function visualState({player,phase,held='rod',swingMs,drill,outfit,farmAction},worn=outfit??DEFAULT_OUTFIT){
  const cast=['charging','waiting','bite'].includes(phase)
  const reel=phase==='fighting'
  const walk=!cast&&!reel&&player.moving
  const swing=!walk&&!cast&&!reel?swingPhase(swingMs??-1):null
  // A tool and its target follow the game's facing, even after a diagonal step.
  // Leave view rotation to the camera. Its contribution to world yaw is zero.
  const fishing=cast||reel||phase==='caught'||phase==='lost'
  const heading=fishing||swing||drill||farmAction?undefined:player.heading
  const direction=screenDir8(player.facing,heading,0)
  return {
    x:player.pos.x/TILE,z:player.pos.y/TILE,
    yaw:Math.PI/2-direction*Math.PI/4,
    held,skin:worn.rodSkin,hat:worn.hat,
    motion:cast?'cast':reel?'reel':walk?'walk':swing??'idle',
    walkMs:walk?player.walkMs:0,beat:swing?swingMs/SWING_BEAT_MS:0,
  }
}
function removePart(part){
  if(!part)return
  part.removeFromParent()
  const mats=new Set()
  part.traverse(o=>{if(o.isMesh){o.geometry.dispose();mats.add(o.material)}})
  for(const m of mats)m.dispose()
}
export function sceneAvatar(quality='game',face=null){
  // Keep a stable pivot so re-dressing never detaches the walker, changes
  // its world transform, or replaces the rest of a cached region.
  const pivot=new T.Group(),fallback=normalizeFace(face)
  let rig,socket,shoulder,elbow,state,hat,tool,key,worn,portrait,code
  let revision=0,motionFrame,farm,swingMs
  const blade=new T.Vector3(),targetDir=new T.Vector3(),turn=new T.Quaternion(),identity=new T.Quaternion()
  function refresh(){
    revision++
  }
  function dress(outfit,next){
    tool?.removeFromParent()
    removePart(hat)
    rig?.dispose()
    pivot.clear()
    rig=makeCandidate(next.body,false,quality,'outfit',next,outfit,pivot)
    socket=rig.grip
    elbow=socket.parent.parent
    shoulder=elbow.parent
    if(tool)socket.add(tool)
    hat=makeWearable('hat:'+outfit.hat)
    if(hat)rig.head.add(hat)
    refresh()
  }
  function setFrame(scene){
    const raw=scene.outfit??DEFAULT_OUTFIT
    const changed=!worn||WEAR_SLOTS.some(slot=>raw[slot]!==worn[slot])
    const outfit=changed?normalizeOutfit(raw):worn
    const newFace=!portrait||scene.faceCode!==code
    const next=newFace?decodeFace(scene.faceCode)??fallback:portrait
    if(!rig||next.body!==portrait.body||next.skin!==portrait.skin||
       ['hat','top','bottom','hair','hairColor'].some(slot=>outfit[slot]!==worn[slot])){
      dress(outfit,next)
    }else if(newFace){
      rig.editFeatures(next)
      refresh()
    }
    worn=outfit
    portrait=next
    code=scene.faceCode
    state=visualState(scene,outfit)
    const id=state.held==='rod'?'rodSkin:'+outfit.rodSkin:state.held
    if(id!==key){
      removePart(tool)
      key=id
      tool=makeEquipment(state.held,outfit.rodSkin)
      if(tool)socket.add(tool)
      refresh()
    }
    swingMs=scene.swingMs
    motionFrame=fishingMotion(scene)
    farm=state.motion==='idle'&&!motionFrame?scene.farmAction:null
    socket.visible=!!tool&&!motionFrame?.trophy&&!farm
    flexRod(tool,motionFrame?.flex??0)
    return state
  }
  function pose(offset=0){
    const {motion,walkMs,beat,yaw}=state
    const walk=motion==='walk',swing=motion==='raise'||motion==='strike'
    const travel=walk?1.64+walkMs*.0041:undefined
    const action=swing?{mode:'tool',t:beat<=1.5?Math.max(0,beat-.85)/1.3:beat-1}:
      farm?{mode:'farm',kind:farm.kind,t:farm.t}:motionFrame
    rig.pose(yaw+offset,walk?Math.sin(Math.PI*walkMs/200):0,travel,action)
    if(swing){
      // Wind up with the upper arm and elbow instead of just spinning the
      // tool at the wrist. The original two beats still select each pose.
      const lift=Math.sin(Math.PI*Math.min(1,beat/1.38))**2
      const strike=Math.sin(Math.PI*Math.max(0,beat-1))**2
      shoulder.rotation.x-=.97*lift
      elbow.rotation.x-=.23*lift
      shoulder.rotation.z+=.21*lift
      socket.rotation.x+=1.06*lift+.32*strike
    }else if(!motionFrame&&state.held!=='rod')socket.rotation.x-=.16
  }
  // Rotate the current blade about the wrist, then settle back to the
  // normal carry pose. Account for scale and shoulder rotation in hand space.
  function aimTool(point){
    if(swingMs==null||!tool?.userData.edge)return
    const hit=T.MathUtils.smoothstep(swingMs,92,IMPACT_MS)*(1-T.MathUtils.smoothstep(swingMs,IMPACT_MS+14,286))
    if(!hit)return
    const wrist=socket.parent
    wrist.updateWorldMatrix(true,false)
    wrist.worldToLocal(targetDir.copy(point)).sub(socket.position)
    blade.fromArray(tool.userData.edge).applyQuaternion(socket.quaternion)
    if(targetDir.lengthSq()<.0001)return
    turn.setFromUnitVectors(blade.normalize(),targetDir.normalize())
    socket.quaternion.premultiply(turn.slerp(identity,1-hit))
  }
  // Sample the hand exactly at release. A seek or a dropped frame must
  // yield the same initial point as uninterrupted casting.
  function releasePoint(scene){
    const launch=fishingMotion({...scene,phaseMs:releaseMs})
    rig.pose(state.yaw,0,undefined,launch)
    flexRod(tool,launch.flex)
    const point=tool.localToWorld(new T.Vector3(...tool.userData.lineTip))
    flexRod(tool,motionFrame.flex)
    pose()
    return point
  }
  function draw(scene,height=0){
    const s=setFrame(scene)
    pivot.position.set(s.x,height,s.z)
    pose()
  }
  function dispose(){
    removePart(tool);removePart(hat);rig?.dispose();pivot.clear()
  }
  function walkPose(...args){rig.pose(...args)}
  return {pivot,pose,walkPose,setFrame,draw,dispose,releasePoint,
    handPosition:out=>socket.getWorldPosition(out),
    edgePosition:out=>tool?.userData.edge?tool.localToWorld(out.fromArray(tool.userData.edge)):null,
    aimTool,
    setEye(on){
      rig.head.visible=!on
      // The collar lies just under the eyes. Keep the arms and rod on
      // the normal camera layer without looking through the raincoat.
      const layers=rig.head.parent.layers
      if(on)layers.disable(0)
      else layers.enable(0)
    },
    get head(){return rig.head},get motion(){return motionFrame},get revision(){return revision},get tool(){return tool},get hat(){return hat}}
}
