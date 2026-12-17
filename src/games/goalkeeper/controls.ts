import {fly,localFlight,runSize,saves,type Match,type Pad} from './match.ts'
export type Mode='WASD'|'방향키'
export type Scheme='auto'|'height'|'manual'
export type Config={scheme:Scheme;keyboard?:boolean;mode:Mode;codes:string[];eyes:boolean;audio:boolean}
export const defaults:Config={scheme:'auto',keyboard:false,mode:'WASD',codes:['Digit1','Digit2','Digit3','Digit4'],eyes:true,audio:true}
export const labels=['로우','컬랩스','하이','미들']
export const front=['정면 캐칭','1대1 블로킹','공중볼 캐칭','허리 캐칭']
export const directions={WASD:['KeyA','KeyD','KeyW','KeyS'],'방향키':['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']}
export const reserved=['KeyI','KeyO','KeyV']
export function keyboardConfig(c:Config):Config{
  const codes=[...c.codes]
  for(let i=0;i<codes.length;i++){
    if(reserved.includes(codes[i]))codes[i]=defaults.codes.find(k=>!codes.includes(k))!
  }
  return {...c,keyboard:true,codes}
}
export const key=(c:string)=>c.replace(/^(Key|Digit)/,'')
export function manualGuide(c:Config){
  return c.keyboard?'I 미들 · Shift + I 로우 · Space + I 하이 · O 컬랩스':
    labels.map((name,i)=>key(c.codes[i])+' '+name).join(' · ')+' 중 하나를 누른 채 Space로 다이빙'
}
export function valid(c:string,mode:Mode){
  return /^(Digit\d|Key[A-Z]|Numpad\d|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Backquote|Minus|Equal)$/.test(c)&&!directions[mode].includes(c)&&c!=='KeyF'
}
const storage='onlyfms.lastline.1'
export function preferences():Config{
  try{
    const c=JSON.parse(localStorage.getItem(storage)||'null')
    if(!c || typeof c!=='object')return defaults
    if(c.scheme==='distance')c.scheme='auto'
    if(!['auto','height','manual'].includes(c.scheme))c.scheme=c.assisted===false?'manual':'auto'
    delete c.assisted
    if(Array.isArray(c?.codes)&&c.codes.length===3){
      const free=['Digit4','Digit5','Digit6','Digit7'].find(k=>!c.codes.includes(k))
      c.codes.push(free)
    }
    if(Array.isArray(c?.codes)&&c.codes.includes('Space')){
      const free=['Digit1','Digit2','Digit3','Digit4'].find(k=>!c.codes.includes(k))
      c.codes[c.codes.indexOf('Space')]=free
    }
    if((c.mode==='WASD'||c.mode==='방향키')&&Array.isArray(c.codes)&&c.codes.length===4&&new Set(c.codes).size===4&&c.codes.every((code:string)=>valid(code,c.mode)))return c.keyboard?keyboardConfig(c):c
  }catch{ /* Storage may be disabled. */ }
  return defaults
}
export function save(c:Config){
  try{localStorage.setItem(storage,JSON.stringify(c));return true}catch{return false}
}
// Keep the chosen height. Both dives can meet a waist-high shot by adjusting
// the pose, but a low dive never turns into a jump (or the reverse).
function divePose(s:Match,side:number,height:1|3,yaw:number){
  const g={...s.keeper,yaw},b=localFlight(s.ball,g)
  const plane=g.z+(side?.68:.45)
  if(s.time<0 || b.u.z>=0 || b.p.z<=plane)return height
  // Predict from the live ball only, with the same spin and bounce as the match.
  const probe={...b,p:{...b.p},u:{...b.u}}
  for(let i=0;i<240 && probe.p.z>plane;i++)fly(probe)
  const {x,y,z}=probe.p
  if(z>plane || y<.56 || y>=1.54 || (height===1?y>1.20:y<.82))return height
  const dx=x-g.x
  if(side && dx*side>0 && Math.abs(dx)<1.68)return 2
  if(!side && Math.abs(dx)>.40 && Math.abs(dx)<.95 && y<1.18)return 2
  return 4
}

export class Input{
  held=new Set<string>()
  x=0;z=0;brace=true
  // Ctrl is a match toggle. The touch stick controls stance until Ctrl takes over.
  ctrlBrace?:boolean
  touch=false
  pending:Pad|undefined
  clear(){this.held.clear();this.pending=undefined;this.x=this.z=0}
  toggleDefense(c:Config){this.ctrlBrace=!(this.ctrlBrace??this.read(c).brace)}
  read(c:Config):Pad{
    const [l,r,u,d]=directions[c.mode].map(k=>Number(this.held.has(k)))
    const axis=(n:number)=>Math.round(Math.max(-1,Math.min(1,n))*100)/100
    const x=axis(r-l+this.x),z=axis(u-d+this.z)
    if(c.scheme!=='auto')return {x,z,move:0,side:0,brace:this.brace}
    const stick=this.touch&&!c.keyboard&&!l&&!r&&!u&&!d
    const sprint=this.held.has('ShiftLeft')||this.held.has('ShiftRight')||(stick&&Math.hypot(x,z)>.86)
    const brace=!sprint&&(this.ctrlBrace??(stick&&Math.hypot(x,z)<.4))
    return {x,z,move:0,side:0,brace,sprint}
  }
  // Snapshot the angle and direction on keydown, before the next mouse event.
  dive(c:Config,s:Match,yaw:number,shift:boolean){
    if(this.pending)return
    if(c.scheme==='height'){
      const high=shift||this.held.has('ShiftLeft')||this.held.has('ShiftRight')
      this.height(c,s,high?3:1,yaw)
    }else if(c.scheme==='manual'){
      const preset=c.codes.findIndex(k=>this.held.has(k))
      this.press(c,preset<0?4:preset+1,yaw)
    }else this.press(c,saves.dive,yaw)
  }
  private height(c:Config,s:Match,height:1|3,yaw=0){
    if(this.pending)return
    const p=this.read(c)
    const side=Math.abs(p.x)<.25?0:Math.sign(p.x)
    this.pending={...p,side,yaw,move:divePose(s,side,height,yaw)}
  }
  action(c:Config,button:number,s:Match,shift=false){
    if(this.pending||c.scheme==='auto'||(button!==0&&button!==2))return
    if(c.scheme==='height')return this.height(c,s,button===0?1:3)
    const low=shift||this.held.has('ShiftLeft')||this.held.has('ShiftRight')
    this.press(c,button===2?2:this.held.has('Space')?3:low?1:4)
  }
  press(c:Config,move:number,yaw?:number){
    const p=this.read(c)
    this.pending??={...p,move,yaw,side:Math.abs(p.x)<.25?0:Math.sign(p.x)}
  }
  next(c:Config){
    const p=this.pending??this.read(c)
    this.pending=undefined
    return p
  }
}
export function append(data:number[],p:Pad){
  const row=[Math.round(p.x*100),Math.round(p.z*100),p.move,p.side,p.sprint?2:Number(p.brace),Math.round((p.yaw??0)*1000)]
  const i=data.length-runSize
  if(i>=0 && row.every((n,j)=>n===data[i+1+j]))data[i]++
  else data.push(1,...row)
}
