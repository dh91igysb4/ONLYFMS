// The north goal of the campus pitch. Local x points right on the keeper's screen.
export const TICK_HZ=60, GRAVITY=9.81
export const WIDTH=16.75*.21875, HEIGHT=11*.21875, PIPE=.065625
export const R=.11, COUNT=20
export type Vec={x:number;y:number;z:number}
export const v=(x=0,y=0,z=0):Vec=>({x,y,z})
export const add=(a:Vec,b:Vec,k=1)=>v(a.x+k*b.x,a.y+k*b.y,a.z+k*b.z)
export const sub=(a:Vec,b:Vec)=>add(a,b,-1)
export const dot=(a:Vec,b:Vec)=>a.x*b.x+a.y*b.y+a.z*b.z
export const len=(a:Vec)=>Math.sqrt(dot(a,a))
export const unit=(a:Vec)=>add(v(),a,1/(len(a)||1))
export const limit=(x:number,a=0,b=1)=>Math.max(a,Math.min(b,x))
export const mix=(a:Vec,b:Vec,t:number)=>add(a,sub(b,a),t)
export function ease(a:number,b:number,x:number){
  const t=limit((x-a)/(b-a))
  return t*t*(3-2*t)
}
export const sides=[-1,1] as const
