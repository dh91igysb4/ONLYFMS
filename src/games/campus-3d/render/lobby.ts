import type { DetItem } from './data.ts'
import type { Body, World } from './collide.ts'

// Coordinates in the main building's voxel frame (east, south, up).
export const portals = [
  {left:113,right:130,z:104}, {left:134.5,right:149.5,z:104},
  {left:113,right:130,z:24}, {left:130,right:145,z:24},
]

// Cut the first storey out of the packed shell before both rendering and collision.
// Each record is an axis-aligned quad with six int16 bounds and four material bytes.
export function openLobby(buf:ArrayBuffer) {
  const src=new DataView(buf), count=src.getUint32(0,true)
  const rows:number[][]=[]
  for(let i=0;i<count;i++) {
    const o=4+i*16
    const p=Array.from({length:6},(_,k)=>src.getInt16(o+2*k,true))
    const record=(bounds:number[])=>rows.push([...bounds,src.getUint32(o+12,true)])
    const [x,y,z,X,Y,Z]=p
    const ceiling=y===104 && Y===104 ? 12 : 14
    if(X<=113 || x>=148 || Y<24 || y>104 || z>=ceiling || Z<0) {
      record(p)
      continue
    }
    // Preserve the strips outside the opening on quads that cross its boundary.
    for(const [axis,min,max] of [[0,113,148],[1,24,104],[2,0,ceiling]]) {
      if(p[axis]<min) {
        const strip=p.slice(); strip[axis+3]=min; record(strip); p[axis]=min
      }
      if(p[axis+3]>max) {
        const strip=p.slice(); strip[axis]=max; record(strip); p[axis+3]=max
      }
    }
  }
  const dst=new DataView(new ArrayBuffer(4+rows.length*16))
  dst.setUint32(0,rows.length,true)
  rows.forEach((p,i)=>{
    for(let k=0;k<6;k++) dst.setInt16(4+i*16+2*k,p[k],true)
    dst.setUint32(16+i*16,p[6],true)
  })
  return dst.buffer
}

export function lobbyDetails(hasFacade=false):DetItem[] {
  const parts:DetItem[]=[]
  function box(x:number,z:number,h:number,w:number,d:number,t:number,c:number,m=0) {
    parts.push({t:'box',p:[x,z,h,w,d,t,0,0],c,m})
  }
  const brick=0x6b5953, metal=0xa6afae
  // 21 → 14. Keep the original eastern return above the two adjacent doors.
  box(144,28,17.5,8,8,7,brick,1)
  box(149.5,38,10.5,3,28,21,brick,1)
  box(146.5,24.5,7,3,1,14,brick,1)
  box(132.25,103.5,6,4.5,1,12,brick,1)
  box(130.5,64,-.12,35,80,.48,0xc6bfb1)
  box(130.5,64,14.25,35,80,.5,0xf4f1e6)
  box(130.5,103,13,35,2,2,0x594439)
  for(const x of [112.8,148.2]) {
    box(x,64,7,.4,80,14,0xe2dbca)
    box(x,64,.6,.54,80,1,0x615a52)
    for(const z of [33,62,93]) box(x, z,7,.62,9,14,0x906443)
  }
  for(const {left,right,z} of portals) {
    const mid=(left+right)/2, width=right-left, pitch=width/4, top=z===24?14:12
    // 사진 027의 전면 목재 차양. 높이 변환 때 두께가 0이 된 밑판과 줄눈을 복원한다.
    if(z===104 && !hasFacade){
      box(mid,109.25,11.89,width,10.5,.22,0xdcd6c5)
      for(let i=1;i<6;i++)box(mid,114.57,12+1.5*i,width,.1,.105,0x392921)
      for(const x of [left,right]){
        for(let i=1;i<6;i++)box(x,109.25,12+1.5*i,.13,10.5,.105,0x392921)
      }
      for(let i=1;i<=4;i++)box(left+width*i/5,109.25,11.76,.055,10.4,.045,0x958c7e)
      for(const y of [107.5,111])box(mid,y,11.76,width,.055,.045,0x958c7e)
      box(mid,109.25,11.71,1.35,1.35,.12,0x807b73,4)
      box(mid,109.25,11.63,1.09,1.09,.08,0xf4efdb)
    }
    for(const side of [-1,1]) {
      const cx=mid+side*1.5*pitch
      box(cx,z,5.35,pitch,.2,10.5,0x486c79,2)
      box(cx,z,4.35,pitch,.25,.21,0xc5dad7)
      box(mid+side*pitch,z,5.35,.19,1.25,10.5,metal,4)
      box(mid+side*width/2,z,top/2,.25,.42,top,metal,4)
    }
    box(mid,z,(top+10.5)/2,width,.22,top-10.5,0x547684,2)
    box(mid,z,10.55,width,.65,.64,0x445458,4)
    box(mid,z,top-.15,width,.4,.3,metal,4)
  }
  return parts
}

export function lobbyDoors(world:World, m:number) {
  const doors=portals.map(({left,right,z})=>{
    const x=(581+(left+right)/2)*m, depth=(535.2+z-.35)*m
    const span=(right-left)*m/4
    const panels=[-1,1].map(side=>world.slidingPanel(x,depth,-26*m,-15.7*m,span,side))
    return {x,depth,span,panels,open:0}
  })
  function update(body:Body,dt:number) {
    let changed=false
    for(const door of doors) {
      const dx=Math.abs(body.x-door.x), dz=Math.abs(body.z-door.depth)
      const near=Math.abs(body.feet+26*m)<1.5 && dx<door.span+.55 && dz<(door.open?2.9:2.35)
      const next=Math.min(1,Math.max(0,door.open+(near?2.6:-1.65)*dt))
      if(next===door.open) continue
      door.open=next
      for(const move of door.panels) move(next)
      changed=true
    }
    return changed
  }
  return {doors,update}
}
