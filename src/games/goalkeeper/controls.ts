import type {Pad} from './match.ts'
export type Mode='WASD'|'방향키'
export type Config={keyboard?:boolean;mode:Mode;codes:string[];eyes:boolean;audio:boolean}
export const defaults:Config={keyboard:false,mode:'WASD',codes:['Digit1','Digit2','Digit3','Digit4'],eyes:true,audio:true}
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
export function valid(c:string,mode:Mode){
  return /^(Digit\d|Key[A-Z]|Numpad\d|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Backquote|Minus|Equal)$/.test(c)&&!directions[mode].includes(c)&&c!=='KeyF'
}
const storage='onlyfms.lastline.1'
export function preferences():Config{
  try{
    const c=JSON.parse(localStorage.getItem(storage)||'null')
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
export class Input{
  held=new Set<string>()
  x=0;z=0;brace=true
  pending:Pad|undefined
  clear(){this.held.clear();this.pending=undefined;this.x=this.z=0}
  read(c:Config):Pad{
    const [l,r,u,d]=directions[c.mode].map(k=>Number(this.held.has(k)))
    const axis=(n:number)=>Math.round(Math.max(-1,Math.min(1,n))*100)/100
    return {x:axis(r-l+this.x),z:axis(u-d+this.z),move:0,side:0,
      brace:this.brace}
  }
  action(c:Config,button:number,shift=false){
    if(button===2)this.press(c,2)
    if(button===0){
      const low=shift||this.held.has('ShiftLeft')||this.held.has('ShiftRight')
      this.press(c,this.held.has('Space')?3:low?1:4)
    }
  }
  press(c:Config,move:number){
    const p=this.read(c)
    this.pending??={...p,move,side:Math.abs(p.x)<.25?0:Math.sign(p.x)}
  }
  next(c:Config){
    const p=this.pending??this.read(c)
    this.pending=undefined
    return p
  }
}
export function append(data:number[],p:Pad){
  const row=[Math.round(p.x*100),Math.round(p.z*100),p.move,p.side,Number(p.brace)]
  const i=data.length-6
  if(i>=0 && row.every((n,j)=>n===data[i+1+j]))data[i]++
  else data.push(1,...row)
}
