import { hipFov, loadSettings } from '../aim-range/sens.ts'
import {matchday} from './matchday.ts'
import {Tracking} from './tracking.ts'
import * as T from 'three'
import {buildCampus} from '../campus-3d/render/campusScene.ts'
import {heightAt} from '../campus-3d/render/data.ts'
import {player,football} from './kit.ts'
import {rest,guardPose,strikerPose} from './anatomy.ts'
import {add,ease,limit,mix,sub,v,type Vec} from './constants.ts'
import {carry,type Match} from './match.ts'

export type Lens='eyes'|'behind'|'sideline'|'front'|'title'
export async function stadium(host:HTMLElement,progress:(n:number)=>void){
  const campus=await buildCampus(host,{base:'/campus3d/',onProgress:(i,n)=>progress(Math.floor(i*100/n))})
  const {renderer,scene,m,terrain}=campus
  const field=new T.Group()
  const floor=heightAt(terrain,896,198.4)*m
  field.position.set(896*m,floor,198.4*m)
  field.scale.x=-1
  scene.add(field)
  const lights=matchday(scene,field)
  let orbit=0
  const userFov=hipFov(loadSettings())
  const camera=new T.PerspectiveCamera(60,1,.025,1700)
  const goalie=player(true), shooter=player(false), partner=player(false), ball=football()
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
  const shadow=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x142618,transparent:true,depthWrite:false}))
  shadow.rotation.x=-Math.PI/2
  field.add(shadow)
  const contacts=[0,1,2].map(()=>{
    const mesh=new T.Mesh(new T.CircleGeometry(1,32),new T.MeshBasicMaterial({color:0x031220,transparent:true,opacity:.42,depthWrite:false}))
    mesh.rotation.x=-Math.PI/2
    field.add(mesh)
    return mesh
  })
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
  function render(s:Match,prev:Match,a:number,lens:Lens,yaw:number,pitch:number,frames?:Match[],index=0,followDt?:number){
    if(followDt===undefined)tracking=undefined
    if(s.round!==prev.round || prev.retry!==s.retry)a=1
    const g={...s.keeper}
    g.x=prev.keeper.x+(g.x-prev.keeper.x)*a
    g.z=prev.keeper.z+(g.z-prev.keeper.z)*a
    const title=lens==='title'
    lights.haze.density=title?.083:.019
    if(title){
      orbit=performance.now()*.00043
      Object.assign(g,rest(),{move:3,side:-1,age:.386+.018*Math.sin(orbit),x:-.55})
    }
    if(!title&&g.move)g.age=Math.max(0,g.age-(1-a)/60)
    if(!title&&g.move){
      const from=prev.keeper.reach,to=g.reach
      if(from||to)g.reach={
        point:from&&to?mix(from.point,to.point,a):(from??to)!.point,
        weight:(from?.weight??0)*(1-a)+(to?.weight??0)*a
      }
    }
    const body=guardPose(g,title?0:carry(s)), t=(s.time-1+a)/60
    const shotDirection=s.previousAim&&s.turnAt!==undefined?mix(s.previousAim,s.play.aim,ease(0,10,s.tick-s.turnAt+a)):s.play.aim
    const striker=strikerPose({...s.play,aim:shotDirection},t)
    shooter.mesh.visible=!title
    partner.mesh.visible=!title&&s.round%3===1
    let support=s.partner
    if(partner.mesh.visible){
      if(s.first){const first=strikerPose(s.first,1);support=first.hip;partner.draw(first)}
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
        partner.draw(runner)
      }
    }
    goalie.draw(body,lens==='eyes')
    shooter.draw(striker)
    const p=title?add(body.arms[1].end,v(-.14,.035,.14)):mix(prev.ball.p,s.ball.p,a)
    ball.position.copy(p)
    ball.material.emissiveIntensity=title?.16:limit((p.z-g.z)/9,.25,1.24)
    fill.intensity=title?1.35:.49
    const actors=[body.hip,striker.hip,support]
    contacts.forEach((disk,i)=>{
      const pos=actors[i]
      disk.visible=!title&&(i!==2||partner.mesh.visible)
      disk.position.set(pos.x,.031,pos.z)
      disk.scale.set(i===0&&g.side?.66:.42,.245,1)
      disk.material.opacity=limit(.57-.20*pos.y,.15,.46)
    })
    ball.rotation.set(title?orbit:t<0?p.z/.11:t*(s.play.kind==='skip'?68:s.play.kind==='lob'?-12:14),
      t*s.ball.spin*75,p.x*2)
    shadow.position.set(p.x,.017,p.z)
    shadow.scale.setScalar(.102+.064*p.y)
    shadow.material.opacity=.56/(1+p.y*1.8)
    trace.visible=pathDots.visible=!!frames
    if(frames)showTrace(frames,index)
    let eye:Vec, aim:Vec
    const small=limit(1.45-camera.aspect)
    let fov=61+small*21, near=.025
    if(lens==='eyes'){
      const height=limit(body.head.y+.03,.42,2.12)
      eye=v(g.x+(body.head.x-g.x)*.7,height,g.z+.135)
      const target=sub(s.play.origin,eye)
      const angle=Math.atan2(target.x,Math.max(3,target.z))*.76+yaw
      aim=add(eye,v(Math.sin(angle),pitch-.128,Math.cos(angle)))
      fov=userFov+small*21
    }else if(lens==='behind'){
      eye=v(g.x*.78,3.34,g.z-4.3)
      aim=v(g.x*.51+s.play.origin.x*.16+yaw*6,.84+pitch*4,g.z+2.85)
      near=limit(4.76-g.z,.06,4.49)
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
    if(followDt!==undefined && (lens==='eyes'||lens==='behind')){
      tracking??=new Tracking()
      tracking.follow(eye,p,lens==='eyes',s.round,followDt)
      aim=add(eye,v(Math.sin(tracking.yaw),tracking.pitch,Math.cos(tracking.yaw)))
    }
    camera.near=near;camera.fov=fov;camera.updateProjectionMatrix()
    camera.position.copy(world(eye));camera.lookAt(world(aim))
    renderer.render(scene,camera)
  }
  return {render,dispose(){
    observer.disconnect()
    for(const mesh of [goalie.mesh,shooter.mesh,partner.mesh,pathDots])mesh.dispose()
    lights.dispose()
    campus.dispose()
  }}
}
