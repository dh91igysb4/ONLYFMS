import * as T from 'three'
import {materials,surface,level} from './layout.mjs'
import {noise,terrace} from './relief.mjs'
const tone=new T.Color()
const tint=(c,v)=>tone.setHex(c).multiplyScalar(v).getHex()
const ramps=new Set(['step','down'])
const water=t=>t&&(level(t)===0||t==='brook')
const blocked=t=>materials[t]?.[3]
const offshore=new Set(['deep','abyss','slope','shore','surf'])

// All components carry the parent tile ID for brush and walking hit tests.
export function landscape(world,emit){
  const {tiles,id}=world
  const verts=[]
  const width=tiles[0].length
  const tile=(x,z)=>tiles[z]?.[x]
  const at=(x,z)=>tile(x,z)==='mud'&&!world.lowTide?'shore':tile(x,z)
  const shoreLand=(t)=>t&&!water(t)&&!blocked(t)&&!['plank','jetty','deck'].includes(t)
  const shoreDistance=(x,z)=>{
    for(let r=1;r<=3;r++){
      for(let u=-r;u<=r;u++){
        const v=r-Math.abs(u)
        if(shoreLand(at(x+u,z+v))||shoreLand(at(x+u,z-v)))return r
      }
    }
    return 4
  }
  tiles.forEach((row,z)=>row.forEach((_,x)=>{
    const i=z*width+x,t=at(x,z),h=surface(world,x,z),n=noise(x,z)
    const box=(dx,b,dz,w,height,d,c)=>emit(i,x+dx,b,z+dz,w,height,d,c)
    const slab=(b,height,c)=>box(0,b,0,1,height,1,c)
    const north=at(x,z-1),south=at(x,z+1),west=at(x-1,z),east=at(x+1,z)
    const adj=[north,south,west,east]
    const y=h+.017
    verts.push(x,y,z,x+1,y,z,x,y,z,x,y,z+1,x+1,y,z,x+1,y,z+1,x,y,z+1,x+1,y,z+1)
    let color=materials[t][2]
    const rock=t==='ridge'||t==='frost'||t==='cavern'
    const crossing=t==='bridge'||t==='plank'||t==='jetty'
    if(crossing){
      // A clear span with piers, open water underneath and transverse boards.
      const waterline=t==='bridge'?level('brook'):0
      const horizontal=id==='tideflat'||id==='swamp'&&(west==='plank'||east==='plank')
      const base=t==='bridge'?'brook':id==='swamp'?'marsh':t==='jetty'?'shore':'river'
      slab(-1.4,waterline+1.4,materials[base][2])
      slab(h-.14,.14,0x835539)
      for(let j=0;j<3;j++)box(horizontal?j/3:0,h-.04,horizontal?0:j/3,horizontal?.31:1,.045,horizontal?1:.31,tint(color,.94+.12*noise(x+j,z)))
      if((horizontal?x:z)%2===0||t==='bridge')for(const sign of [0,1]){
        const other=horizontal?(sign?south:north):(sign?east:west)
        if(other===t)continue
        box(horizontal?.4:sign*.84,waterline,horizontal?sign*.84:.4,.16,h-waterline+.21,.16,0x75492f)
        if(t==='bridge')box(sign*.87,h+.23,0,.13,.09,1,0x714527)
      }
      return
    }
    if(t==='reef'){
      slab(-1.4,1.4,0x63c6c4)
      slab(0,.12+.08*n,0xcab088)
      box(.03,.11,.09,.66+.28*n,.11+n*.19,.68,tint(color,.91+.17*n))
      if(n>.63)box(.15,.22,.25,.49,.26,.54,0x859690)
      return
    }
    if(water(t)){
      const r=shoreDistance(x,z)
      if(offshore.has(t)&&r<4)color=[0,0x62c6c5,0x4bb4bf,0x389eb5][r]
      else if(['lake','pond','pool','river','marsh'].includes(t)&&r<=2)color=tone.setHex(color).lerp(new T.Color(0x83dada),r===1?.37:.15).getHex()
      if(t==='lava')color=tint(color,.84+.36*n)
      slab(-1.4,h+1.4,tint(color,.96+n*.07))
      if(n>.84)box(.14,h,.35+n*.19,.59,.01,.057,t==='lava'?0xffb330:tint(color,1.47))
      if(r===1&&offshore.has(t)){
        const foam=0xbde7da
        if(shoreLand(north))box(0,h,0,1,.012,.08+.09*n,foam)
        if(shoreLand(south))box(0,h,.89,1,.012,.11,foam)
        if(shoreLand(east))box(.9,h,0,.1,.012,1,foam)
        if(shoreLand(west))box(0,h,0,.1,.012,1,foam)
      }
      if(north==='falls')box(0,h,0,1,.05,.5+n*.35,0xe2fffa)
      return
    }
    if(t==='falls'){
      slab(-1.4,h+1.4,0x58c9dc)
      box(0,h-.06,0,1,.06,1,0x97e8ef)
      const drop=h-(south?surface(world,x,z+1):0)
      if(drop>0)for(const dx of [.13,.62])box(dx,h-drop,.97,.12+n*.12,drop+.02,.06,0xc6f8fa)
      return
    }
    const step=ramps.has(t)||((id==='summit'||id==='lake')&&z>32&&!rock&&terrace(id,z)!==terrace(id,z+1)&&['trail','packed'].includes(t))
    if(step){
      slab(-1.4,h+1.22,0x9c8064)
      const snow=t==='packed'
      for(let j=0;j<3;j++)box(0,h-.18,j/3,1,.30-.11*j,1/3,snow?0xd4e9f5:0xd2b28b)
      return
    }
    if(id==='forest'&&t==='trail'&&north==='ridge'&&west==='ridge'&&east==='ridge'){
      // A recessed mouth at the actual cave exit. Keep the threshold clear.
      box(-.15,h,0,1.3,1.46,.08,0x2e2932)
      for(const dx of [-.32,1])box(dx,h,.06,.32,1.39,.76,0x67594b)
      box(-.5,h+1.35,0,2,.37,.91,0x88715d)
      box(-.17,h+1.72,0,1.34,.24,.86,0x94a36d)
    }
    if(rock){
      const side=t==='cavern'?0x524859:t==='frost'?0x8a9eac:0x917763
      slab(-1.4,h+1.12,tint(side,.86+.19*n))
      slab(h-.28,.28,tint(color,.85+.22*n))
      if(t!=='cavern'&&n>.38)slab(h-.07,.074,t==='frost'?0xe4f5ff:0x9ca270)
      return
    }
    if(t==='deck'){
      slab(-1.4,h+1.28,0x603b2b);slab(h-.12,.12,tint(color,.88+n*.2))
      return
    }
    const indoor=['wall','wood','floor'].includes(t)
    const cap=indoor?.16:.19
    const side=indoor?t==='wall'?0x617685:0xb59275:t==='snow'||t==='ice'?0x91b7cc:t==='stone'?0x605868:
      t==='sand'||t==='beach'||t==='mud'?0xc7a774:0xa77d57
    if(t==='mud'&&adj.some(t=>t==='river'||t==='deep'||t==='shore')){
      // The dry edge is irregular even at ebb tide.
      color=tint(color,.79+n*.13)
      if(west==='river')box(-.09-n*.51,-.16,0,.1+n*.51,.23+.26*n,1,0x90735a)
      if(offshore.has(south))box(0,-.17,1,1,.22+.15*n,.14+.64*noise(x+1,z),0x927960)
    }
    if(t==='ice'&&adj.includes('snow'))color=0xbce1ed
    if(t==='mud'&&adj.includes('creek'))color=0x917761
    if(t==='stone'&&adj.includes('lava'))color=0xae7661
    slab(-1.4,h+1.4-cap,side)
    slab(h-cap,cap,indoor?color:tint(color,.94+.11*n))
    if(t==='flowers'){
      box(.15,h,.27,.24,.18,.24,0xffdf83)
      box(.6,h,.5,.23,.17,.23,0xff9283)
    }
  }))
  for(const key of world.walls||[]){
    const [axis,xy]=key.split(':'),[x,z]=xy.split(',').map(Number)
    emit(z*width+x,x,.65,z,axis==='h'?1:.09,.95,axis==='v'?1:.09,0x8196a7)
  }
  return verts
}
