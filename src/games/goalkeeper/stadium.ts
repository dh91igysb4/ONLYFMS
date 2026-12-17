import { hipFov, loadSettings } from '../aim-range/sens.ts'
import {contactShadows} from './pitch.ts'
import {matchGoal} from './goal.ts'
import {matchday} from './matchday.ts'
import {BallFocus,Tracking} from './tracking.ts'
import * as T from 'three'
import {buildCampus} from '../campus-3d/render/campusScene.ts'
import {heightAt} from '../campus-3d/render/data.ts'
import {loadFieldRig} from './fieldRig.ts'
import {loadGear} from './gear.ts'
import {player,football} from './kit.ts'
import {rest,guardPose,strikerPose,duration} from './anatomy.ts'
import {add,ease,limit,mix,rotateYaw,sub,v,type Vec} from './constants.ts'
import {keeperFrame,type Match} from './match.ts'

export type Lens='eyes'|'behind'|'sideline'|'front'|'title'
export async function stadium(host:HTMLElement,progress:(n:number)=>void){
  const [campus,gear,model]=await Promise.all([
    buildCampus(host,{base:'/campus3d/',onProgress:(i,n)=>progress(Math.floor(i*100/n))}),
    loadGear(),loadFieldRig().catch(()=>undefined)
  ])
  const {renderer,scene,m,terrain}=campus
  const field=new T.Group()
  const floor=heightAt(terrain,896,198.4)*m
  field.position.set(896*m,floor,198.4*m)
  field.scale.x=-1
  scene.add(field)
  const goal=matchGoal(scene,field)
  const lights=matchday(scene,field,campus.coarse)
  let orbit=0
  const userFov=hipFov(loadSettings())
  const camera=new T.PerspectiveCamera(60,1,.025,1700)
  const goalie=player(true,gear), shooter=player(false), partner=player(false), ball=football()
  if(model)field.add(model.mesh)
  field.add(goalie.mesh,shooter.mesh,partner.mesh,ball)
  renderer.setPixelRatio(Math.min(campus.coarse?1.4:1.75,window.devicePixelRatio||1))
  function size(){
    const w=host.clientWidth||1,h=host.clientHeight||1
    camera.aspect=w/h
    renderer.setSize(w,h,false)
    camera.updateProjectionMatrix()
  }
  const observer=new ResizeObserver(size)
  observer.observe(host);size()
  const contacts=contactShadows(field)
  const fill=new T.DirectionalLight(0xfff9f0,.82)
  fill.position.set(2,5,7)
  scene.add(fill)
  ball.material.emissive.setHex(0x777f89)
  const line=new T.BufferGeometry()
  const track=new T.BufferAttribute(new Float32Array(1024*3),3)
  line.setAttribute('position',track)
  const trace=new T.Line(line,new T.LineBasicMaterial({color:0xffdf68,transparent:true,opacity:.9}))
  trace.frustumCulled=false
  field.add(trace)
  const pathDots=new T.InstancedMesh(new T.IcosahedronGeometry(.031,1),new T.MeshBasicMaterial({color:0xfffbc1}),180)
  pathDots.frustumCulled=false
  field.add(pathDots)
  const mat=new T.Matrix4()
  function showTrace(frames:Match[],index:number){
    let n=0
    pathDots.count=0
    for(let i=0;i<=index;i++){
      const f=frames[i]
      if(f.finish>=0)break
      if(f.time<0)continue
      const {x,y,z}=f.ball.p
      track.setXYZ(n++,x,y,z)
      if(n%6===1)pathDots.setMatrixAt(pathDots.count++,mat.makeTranslation(x,y,z))
    }
    line.setDrawRange(0,n)
    track.needsUpdate=pathDots.instanceMatrix.needsUpdate=true
  }
  const world=(p:Vec)=>new T.Vector3(field.position.x-p.x,floor+p.y,field.position.z+p.z)
  let tracking:Tracking|undefined
  const focus=new BallFocus()
  function render(s:Match,prev:Match,a:number,lens:Lens,yaw:number,pitch:number,frames?:Match[],index=0,followDt?:number,focusDt?:number,fps=false){
    if(s.round!==prev.round || prev.retry!==s.retry)a=1
    const {g,hold,p:sample}=keeperFrame(prev,s,a)
    // Present mouse deltas immediately, including frames between physics ticks.
    if(fps&&!g.move)g.yaw=yaw
    const title=lens==='title'
    lights.haze.density=title?.074:.016
    if(title){
      orbit=performance.now()*.00043
      Object.assign(g,rest(),{move:3,side:-1,age:.386+.018*Math.sin(orbit),x:-.55})
    }
    const body=guardPose(g,title?0:hold), t=(s.time-1+a)/60
    const shotDirection=s.previousAim&&s.turnAt!==undefined?mix(s.previousAim,s.play.aim,ease(0,10,s.tick-s.turnAt+a)):s.play.aim
    const p=title?add(body.arms[1].end,v(-.14,.035,.14)):sample
    const striker=strikerPose({...s.play,aim:shotDirection},t)
    shooter.mesh.visible=!title
    partner.mesh.visible=!title&&s.round%3===1
    let support:typeof striker|undefined
    if(partner.mesh.visible){
      if(s.first){const first=strikerPose(s.first,1);support=first;partner.draw(first)}
      else{
        const point=mix(prev.partner,s.partner,a)
        const run={origin:point,aim:v(-point.x,0,-point.z),foot:1,kind:'drive'}
        const runner=strikerPose(run,-.32)
        if(s.contact>=0 && s.finish<0){
          const gait=Math.sin(s.tick*.29)
          for(let i=0;i<2;i++){
            const dir=(i===0?1:-1)*gait
            runner.legs[i].end.z+=.3*dir
            runner.legs[i].end.y+=.1*Math.max(0,dir)
            runner.legs[i].mid.z+=.14*dir
            runner.arms[i].end.z-=.3*dir
          }
        }
        support=runner;partner.draw(runner)
      }
    }
    const ready=g.move?1-ease(0,.13,g.age)+ease(duration(g)-.18,duration(g),g.age):1
    goalie.mesh.visible=!model||lens==='eyes'
    if(model){
      model.mesh.visible=!goalie.mesh.visible
      if(model.mesh.visible)model.draw(body,title?undefined:p)
    }
    if(goalie.mesh.visible)goalie.draw(body,lens==='eyes',title?undefined:p,hold,ready*(1-hold))
    shooter.draw(striker)
    ball.position.copy(p)
    ball.material.emissiveIntensity=title?.10:limit((p.z-g.z)/16,.12,.84)
    fill.intensity=title?1.02:.46
    contacts.draw(p,body,title?undefined:striker,support)
    const turn=mix(prev.ball.rotation??v(),s.ball.rotation??v(),a)
    ball.rotation.set(title?orbit:turn.x,turn.y,turn.z)
    trace.visible=pathDots.visible=!!frames
    if(frames)showTrace(frames,index)
    let eye:Vec, aim:Vec
    const small=limit(1.45-camera.aspect)
    let fov=61+small*21
    if(lens==='eyes'){
      // Frame the actual wrists even with a narrow vertical FOV. Move the
      // camera with the keeper so that the ball and the gloves still line up.
      const height=limit(body.head.y-.048,.40,2.12)
      const back=.30+.18*limit((84-userFov)/24)
      const facing=g.yaw??0
      const head=rotateYaw(body.head,-facing,g)
      eye=rotateYaw(v(g.x+(head.x-g.x)*.7,height,g.z-back),facing,g)
      const target=sub(s.play.origin,eye)
      const angle=fps?yaw:frames?facing:Math.atan2(target.x,Math.max(3,target.z))*.76+yaw
      aim=add(eye,v(Math.sin(angle),fps?Math.tan(pitch-.15):pitch-.152,Math.cos(angle)))
      fov=userFov+small*21
    }else if(lens==='behind'){
      eye=v(g.x*.78,3.34,g.z-4.3)
      aim=v(g.x*.51+s.play.origin.x*.16+yaw*6,.84+pitch*4,g.z+2.85)
      fov=55+small*19
    }else if(lens==='title'){
      const narrow=camera.aspect<1.18
      eye=v(-1.45+.36*Math.cos(orbit),.85+.22*Math.sin(orbit),narrow?6.7:5.6)
      aim=v(narrow?-.47:.42,narrow?.62:1.57,1.05)
      fov=narrow?44:32
    }else if(lens==='front'){
      eye=v(s.play.origin.x*.4-2,2.6+small,Math.max(8+small*4,p.z+4))
      aim=v(p.x*.32,.88,p.z*.28)
      fov=51+small*24
    }else{
      const k=s.play.origin
      eye=v((k.x<0?1:-1)*(6+k.z*.6)*(1+small*.85),3+.13*k.z,k.z*.42)
      aim=v(k.x*.22+p.x*.36,.91,k.z*.23+p.z*.44)
      fov=53
    }
    if((lens==='eyes'||lens==='behind')&&!frames){
      if(followDt!==undefined){
        focus.reset()
        tracking??=new Tracking()
        tracking.follow(eye,p,lens==='eyes',s.round,followDt)
        aim=add(eye,v(Math.sin(tracking.yaw),tracking.pitch,Math.cos(tracking.yaw)))
      }else{
        tracking=undefined
        aim=focus.aim(eye,aim,p,lens==='eyes',s.round,(s.tick+a)/60,focusDt)
      }
    }else{
      focus.reset()
      tracking=undefined
    }
    goal.setBehind(lens==='behind')
    camera.fov=fov;camera.updateProjectionMatrix()
    camera.position.copy(world(eye));camera.lookAt(world(aim))
    // Long-lens sideline replay cameras can be outside the near touchline.
    const inStand=lens==='sideline'&&Math.abs(eye.x)>17
    lights.stands.metal.visible=lights.stands.fans.visible=!inStand
    renderer.render(scene,camera)
  }
  return {render,dispose(){
    observer.disconnect()
    model?.dispose()
    for(const mesh of [goalie.mesh,shooter.mesh,partner.mesh,pathDots,goal.frame])mesh.dispose()
    contacts.dispose()
    lights.dispose()
    campus.dispose()
  }}
}
