import {copy,create,idle,score,tick,type Match} from './match.ts'
import {append,Input,front,labels,type Config} from './controls.ts'
import {limit,wrapAngle} from './constants.ts'
import {pitchSound} from './sound.ts'
import type {stadium,Lens} from './stadium.ts'
export type Phase='menu'|'live'|'pause'|'report'|'review'
export const shotNames={drive:'강슛',bend:'감아차기',lob:'칩슛',skip:'땅볼'}
export const resultNames={goal:'실점',catch:'캐칭',parry:'선방',miss:'골문 밖'}
const surfaces={palm:'손바닥',back:'손등',fingers:'손끝',torso:'몸통',head:'머리',arm:'팔',leg:'다리'}
export function firstContact(frames:Match[]){
  const i=frames.findIndex(s=>s.impact?.tick===s.tick)
  if(i<1)return
  const hit=frames[i].impact!
  return {cursor:i-1+hit.phase,label:surfaces[hit.surface]}
}
const actionLabels={short:'다이빙',long:'다이빙',tackle:'태클'}
const simpleLabels=['낮게','근거리','높게','허리 높이']
export function status(s:Match,simple=false){
  const g=s.keeper
  const direction=g.side<0?'← ':g.side>0?'→ ':'정면 '
  const gesture=!g.move?'':g.action?direction+actionLabels[g.action]:
    simple?direction+simpleLabels[g.move-1]:g.side?direction+labels[g.move-1]:front[g.move-1]
  return {
    n:Math.min(20,s.round+1),score:score(s),results:s.results.join(','),
    speed:s.speed,kind:shotNames[s.play.kind],
    result:s.finish>=0?resultNames[s.results[s.results.length-1]]:s.retry&&s.time<0?'세컨드 볼':'',
    contact:s.finish>=0&&s.impact?surfaces[s.impact.surface]:'',
    gesture,brace:g.brace,sprint:!!g.sprint
  }
}
export class Session{
  s:Match
  before:Match
  phase:Phase
  config:Config
  pad=new Input()
  sound=pitchSound()
  camera={yaw:0,pitch:0}
  demo=create(138)
  archive:Match[][]=[]
  selected=0
  cursor=0
  rate=.5
  playing=false
  angle:Lens='sideline'
  origin:Phase='pause'
  private pending:number[]=[]
  private acc=0
  private last=0
  private send:(a:unknown)=>void
  constructor(initial:Match,c:Config,send:(a:unknown)=>void){
    this.s=copy(initial);this.before=copy(initial);this.config=c;this.send=send
    if(this.fps)this.camera.yaw=initial.keeper.yaw??0
    this.phase=initial.done?'report':'menu'
  }
  get fps(){return this.config.eyes&&!this.config.keyboard&&!this.pad.touch}
  get heading(){return this.fps?Math.round(this.camera.yaw*1000)/1000:0}
  look(dx:number,dy:number){
    if(this.phase!=='live'||this.focusBall||this.config.keyboard)return
    const c=this.camera
    c.yaw=this.fps?wrapAngle(c.yaw+dx):limit(c.yaw+dx,-1,1)
    c.pitch=this.fps?limit(c.pitch-dy,-1.33,1.55):limit(c.pitch-dy,-.6,.6)
  }
  get focusBall(){
    return this.config.scheme==='auto'&&!this.config.keyboard&&this.pad.held.has('KeyR')
  }
  flush(){
    if(this.pending.length){this.send({type:'play',runs:this.pending});this.pending=[]}
  }
  change(p:Phase){
    this.pad.clear()
    this.phase=p
    this.acc=0
    this.last=0
    if(p==='live' && this.config.audio)this.sound.wake()
    if(p!=='live')this.flush()
  }
  replay(round:number){
    if(!this.archive[round]?.length)return
    this.origin=this.phase
    this.selected=round
    this.cursor=0;this.playing=true
    this.change('review')
  }
  advance(){
    const s=this.s, p=this.pad.next(this.config)
    // Quantise before simulation, so the server sees exactly the same heading.
    p.yaw??=this.heading
    this.before=copy(s)
    tick(s,p)
    append(this.pending,p)
    if(s.time>=-64 && !s.done){
      const frames=this.archive[s.round]??=[]
      frames.push(copy(s))
    }
    if(this.config.audio && s.stamp===s.tick)this.sound.play(s.event,s.ball.p.x)
    if(s.round!==this.before.round)this.camera={yaw:0,pitch:0}
    if(s.done)this.change('report')
    else if(s.tick%60===0)this.flush()
  }
  frame(now:number,view:Awaited<ReturnType<typeof stadium>>){
    const dt=this.last?Math.max(0,Math.min(.2,(now-this.last)/1000)):0
    this.last=now
    if(this.phase==='review'){
      const frames=this.archive[this.selected]
      if(this.playing)this.cursor=Math.min(frames.length-1,this.cursor+dt*60*this.rate)
      if(this.cursor===frames.length-1)this.playing=false
      const i=Math.floor(this.cursor)
      view.render(frames[Math.min(i+1,frames.length-1)],frames[i],this.cursor-i,this.angle,0,0,frames,i)
      return
    }
    if(this.phase==='menu'){
      this.acc+=dt*60
      while(this.acc>=1){
        this.acc--
        const d=this.demo
        if(d.done){this.demo=create(138);continue}
        const side=Math.sign(d.play.target.x)
        tick(d,d.time===Math.max(0,Math.round(d.play.seconds*60)-24)?{...idle,side,move:d.play.kind==='skip'?1:3}:idle)
      }
      view.render(this.demo,this.demo,1,'title',0,0)
      return
    }
    if(this.phase==='live'){
      this.acc+=dt*60
      while(this.acc>=1&&!this.s.done){this.acc--;this.advance()}
    }
    const follow=this.config.keyboard||(this.pad.touch&&this.config.scheme!=='manual')
    view.render(this.s,this.before,this.phase==='live'?this.acc:1,this.config.eyes?'eyes':'behind',
      this.camera.yaw,this.camera.pitch,undefined,0,follow?dt:undefined,!follow&&this.focusBall?dt:undefined,this.fps)
  }
}
