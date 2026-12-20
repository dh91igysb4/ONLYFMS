import {workshop} from './hall.mjs'
import {CAPE_LIGHTHOUSE} from '../src/games/fishing/maps/cape.ts'
import {randomStream} from './scenery.mjs'
import {weatheredStone} from './strata.mjs'

export function capeLight(k){
  const {tx,ty}=CAPE_LIGHTHOUSE,x=tx+.5,z=ty+.5,red=0xc54430,iron=0x35435b,cream=0xffe6c5
  const ring=(c,y,r,h,top=r)=>k.round(c,x,y,z,r,h,top,24)
  ring(iron,.69,.86,.34,.79)
  ring(cream,.96,.755,.21,.71)
  ring(red,2.38,.71,2.64,.488)
  ring(cream,2.63,.584,.32,.558)
  for(const y of [1.12,3.51])ring(0x96291f,y,y<2?.726:.53,.077)
  ring(iron,3.74,.57,.22,.85)
  ring(cream,3.875,.86,.071)
  ring(red,4.02,.53,.26)
  ring(0xffc55a,4.48,.394,.69)
  ring(0xfff4b2,4.53,.405,.27)
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,at=(t,r,h)=>[x+Math.sin(t)*r,h,z+Math.cos(t)*r]
    k.beam(iron,at(a,.78,3.9),at(a,.78,4.26),.036)
    k.beam(iron,at(a,.78,4.26),at(a+Math.PI/6,.78,4.26),.044)
    if(!(i%2))k.beam(iron,at(a,.424,4.14),at(a,.424,4.83),.049)
  }
  ring(iron,4.83,.58,.11)
  ring(red,5.041,.615,.33,.09)
  ring(iron,5.38,.037,.48)
  k.box(cream,x,1.55,z+.648,.5,1.01,.14)
  k.box(iron,x,1.53,z+.727,.39,.93,.055)
  for(const y of [2.27,3.13])k.box(iron,x,y,z+(y<3?.622:.55),.175,.313,.102)
}

export function frontier(scene,world,models){
  const {id,tiles}=world
  if(!['cape','gorge','floe'].includes(id))return
  const k=workshop(),rand=randomStream(380)
  if(id==='cape'){
    const tower=workshop()
    capeLight(tower)
    const beacon=tower.finish('방파제 등대')
    beacon.material.defines.SHORE_VIEW=1
    beacon.userData.item={kind:'beacon',name:beacon.name,x:CAPE_LIGHTHOUSE.tx,z:CAPE_LIGHTHOUSE.ty,w:1,d:1,h:5}
    scene.add(beacon)
    models.push(beacon)
  }
  tiles.forEach((row,j)=>row.forEach((t,i)=>{
    const x=i+.5,z=j+.5
    if(t==='breakwater'&&!(i===CAPE_LIGHTHOUSE.tx&&j===CAPE_LIGHTHOUSE.ty)){
      for(let n=0;n<4;n++){
        const a=n*2.094+x
        k.beam(n%2?0x96938c:0xa9a7a1,[x,.86,z],n===3?[x+.09,1.44,z]:[x+.54*Math.cos(a),.55,z+.54*Math.sin(a)],.32)
      }
    }
    if(t==='basalt'){
      const rim=[row[i-1],row[i+1],tiles[j+1]?.[i],tiles[j-1]?.[i]].some(a=>a==='deep'||a==='lagoon')
      const tone=[0x787173,0x64646a,0x817c76,0x69666a][Math.floor(rand()*4)]
      const a=.41+rand()*.47
      if(rim)weatheredStone(k,tone,x,-.158,z,.76,.82,.72,a,rand()*16)
      if(rim||rand()<.74){
        weatheredStone(k,tone,x+rand()*.31-.155,.455,z+rand()*.26-.13,.46+rand()*.38,.172+rand()*.058,.36+rand()*.2,a,rand()*16)
        for(let n=0;n<3;n++)k.leaf(n===1?0x968c7b:0x58565b,x+rand()*.64-.32,.626,z+rand()*.64-.32,.028+rand()*.058,.024,.037)
      }
    }
    if(id==='gorge'&&t==='river'&&rand()<.19){
      for(let n=0;n<3;n++)k.leaf(0xc5fbef,x+rand()*.5,.046,z+rand()*.42,.24+rand()*.24,.022,.04)
    }
    if(id==='floe'&&t==='deep'&&rand()<.048){
      const r=.13+rand()*.32
      k.round(0x89d5e4,x,.016,z,r,.14,r*.94,6)
      k.round(0xe3faff,x,.106,z,r*.95,.055,r*.81,6)
    }
  }))
  const mesh=k.finish({cape:'갯바위와 방파제',floe:'유빙 조각',gorge:'여울 물보라'}[id])
  mesh.userData.terrain=true
  mesh.material.defines.SHORE_VIEW=1
  scene.add(mesh)
}
