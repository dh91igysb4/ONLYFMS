// Adapt a WorldScene, never the preview's example save, to the homestead meshes.
import * as T from 'three'
import {DECOS,decoWalkable} from '../src/games/fishing/deco.ts'
import {FURNITURE} from '../src/games/fishing/home.ts'
import {FACILITY_SIZE} from '../src/games/fishing/facility.ts'
import {FACILITIES} from '../src/games/fishing/gallery.ts'
import {ANIMALS} from '../src/games/fishing/farm/data.ts'
import {FARM_SITE_IDS,FARM_SITES} from '../src/games/fishing/maps/farm.ts'
import {nightLevel} from '../src/games/fishing/clock.ts'
import {joinery} from './architecture.mjs'
import {workshop} from './hall.mjs'
import {regionShape} from './region-shape.mjs'
import {dressIsland,gardenProp} from './isle-garden.mjs'
import {lighthouseBeam,hotMist} from './isle-air.mjs'
import {reef,tentDetails,porchDetails} from './isle-craft.mjs'
import {makeBuilding} from './buildings.mjs'

const plank=0xad6032,cream=0xffe4be,honey=0xe8af65,ink=0x593226,iron=0x35435b,
  brass=0xc48336,red=0xc54934,teal=0x367264,glass=0x427c8b,bulb=0xffdc70
const sides=[-1,1],turn=Math.PI/2,forward=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),turn)
const houses={tent:'텐트',hut:'오두막',cottage:'작은 집',house:'집',manor:'큰 집'}
const matches=(a,p)=>a.x===p.tx&&a.z===p.ty
const inside=(a,p)=>p.tx>=a.x&&p.tx<a.x+a.w&&p.ty>=a.z&&p.ty<a.z+a.d
export function applyHomes(world,frame){
  const {map,farm}=frame
  if(map.id==='farm'){
    for(const a of world.items){
      if(!['bed','machine','house'].includes(a.kind))continue
      const site=FARM_SITE_IDS.find(id=>matches(a,FARM_SITES[id]))
      if(!site&&a.kind!=='bed')continue // storage
      a.site=site
      if(!farm||farm.footprints.some(p=>matches(a,p))){
        a.kind='site'
        a.h=.86
        a.sign=farm?.props.find(p=>p.sprite==='farm-sign'&&inside(a,p))
      }else if(a.kind==='bed'){
        a.crops=Array.from({length:a.w},(_,i)=>farm.crops.find(p=>p.tx===a.x+i&&p.ty===a.z))
      }else if(a.kind==='machine'){
        a.jobs=farm.jobs?.filter(j=>j.id===site)
        a.state=farm.machines.find(m=>m.id===site)?.state
      }else a.animals=farm.animals.filter(v=>ANIMALS[v.kind].facility===site)
    }
  }else if(map.id==='home'||map.id==='isle'){
    const indoor=map.id==='home'
    const house=world.items.find(i=>i.kind==='house')
    if(house)Object.assign(house,{stage:map.buildingSprite,name:houses[map.buildingSprite]})
    world.paving=[]
    if(!indoor){
      world.gardenShape=regionShape(world.id)
      world.garden=frame.island?.deco?.filter(d=>decoWalkable(d.id))
    }
    const fences=new Set(map.props.filter(p=>p.sprite==='deco-fence').map(p=>p.tx+','+p.ty))
    for(const p of map.props){
      const rotated=p.sprite.endsWith('-r')
      const id=indoor?p.id:p.sprite.slice(5).replace(/-r$/,'')
      const def=(indoor?FURNITURE:DECOS).find(v=>v.id===id)
      if(!def)continue
      if(!indoor&&decoWalkable(id)){
        // Dirt, flowers and lawn already live in map.rows. Pavers are a
        // visual overlay only, so never put them into the collision list.
        if(id==='stonePath')world.paving.push(p)
        continue
      }
      const [w,d]=p.span??[1,1]
      const links=id==='fence'?[[1,0],[-1,0],[0,1],[0,-1]].reduce((mask,[dx,dz],i)=>
        fences.has((p.tx+dx)+','+(p.ty+dz))?mask|(1<<i):mask,0):0
      if(indoor)for(let z=0;z<d;z++)for(let x=0;x<w;x++)world.tiles[p.ty+z][p.tx+x]='wood'
      world.items.push({kind:'furniture',name:def.name,x:p.tx,z:p.ty,w,d,h:1,color:plank,
        furnishing:indoor?id:null,deco:indoor?null:id,rotated,links})
    }
    if(!indoor)world.garden??=world.paving.map(({tx,ty})=>({tx,ty,id:'stonePath'}))
  }
  return world
}

export function plannedSite(k,a){
  const {box,beam,round}=k, {sweep}=joinery(k)
  const x=a.sign?a.sign.tx-a.x+.5:a.w*.5,z=a.sign?a.sign.ty-a.z+.5:a.d-.5
  for(const side of sides){
    for(const end of sides){
      const u=side<0?.12:a.w-.12,v=end<0?.13:a.d-.13
      round(plank,u,.21,v,.058,.5,.046,7)
      round(honey,u,.463,v,.046,.022,.047,7)
    }
    const u=side<0?.12:a.w-.12
    sweep(honey,[[u,.343,.13],[u,.238,a.d*.5],[u,.343,a.d-.13]],.023)
    const v=side<0?.13:a.d-.13
    sweep(honey,[[.12,.349,v],[a.w*.5,.2,v],[a.w-.12,.349,v]],.022)
  }
  box(ink,x,.4,z,.105,.84,.11)
  box(plank,x,.73,z,.806,.53,.106)
  box(cream,x,.73,z+.063,.68,.42,.038)
  for(const side of sides)beam(red,[x-side*.143,.579,z+.091],[x+side*.143,.862,z+.091],.054)
}

// All upgrade levels retain the same 5×3 lot and centered exit.
export function liveHouse(k,a,{shell,roof,windowFrame,flowers,lamp,cottage}){
  const {box,round,beam}=k, {patch}=joinery(k)
  if(a.stage==='tent'){
    box(ink,2.5,.067,1.26,4.18,.14,2.24)
    for(const side of sides){
      for(let i=0;i<2;i++)patch(i?0xe7a745:0xeebb68,12,8,(u,v)=>{
        const s=(i+v)/2
        return [2.5+side*2.01*u,2.2-2.07*u-.19*Math.sin(u*Math.PI)-.07*Math.sin(s*Math.PI),.17+2.15*s]
      },side>0)
      beam(plank,[2.5,2.28,2.36],[2.5+side*2.08,.04,2.36],.089)
      beam(honey,[2.5,2.21,2.42],[2.5+side*2.19,.06,2.81],.027)
      for(const z of [.165,2.284]){
        patch(0xffcf7a,6,6,(u,v)=>[2.5+side*v*(.035+u*1.886),2.17-2.07*v,z],(side>0)===(z>.5))
      }
    }
    beam(ink,[2.5,2.212,.016],[2.5,2.212,2.56],.113)
    box(ink,2.5,.616,2.309,.075,1.094,.046)
    tentDetails(k)
    lamp(k,3.835,.612,2.395)
    return
  }
  if(a.stage==='house'||a.stage==='manor'){
    cottage(k,a.stage==='manor')
    if(a.stage==='manor'){
      shell(k,1.101,1.263,1.69,1.97,3.022,cream,ink)
      roof(k,1.101,1.268,2.038,2.436,3.012,1.019,teal)
      windowFrame(k,1.091,2.472,2.318,.905)
      flowers(k,1.057,1.805,2.455,1.194)
      round(brass,1.1,3.36,2.482,.208,.079,.208,12,forward)
    }
    return
  }
  const hut=a.stage==='hut',w=hut?2.938:4.233,h=hut?1.82:2.085
  shell(k,2.5,1.21,w,1.854,h,hut?honey:cream,plank)
  roof(k,2.5,1.205,w+.411,2.29,h,.873,hut?0x6e7452:red,{across:!hut})
  box(ink,2.5,.844,2.186,1.051,1.692,.122)
  for(let i=0;i<5;i++)box(hut?plank:teal,2.139+i*.18,.813,2.269,.17,1.619,.06)
  round(brass,2.779,.717,2.326,.071,.063,.077,8,forward)
  for(const s of sides){
    const x=2.5+s*w*.323
    windowFrame(k,x,1.031,2.196,hut?.579:.868)
    if(!hut)flowers(k,x,.379,2.426,.968)
  }
  porchDetails(k,hut)
  lamp(k,3.149,1.351,2.306)
  for(let i=0;i<3;i++)box(i%2?honey:plank,2.5,.09-i*.026,2.42+.201*i,1.27,.133,.191)
}

// Existing chair, plant, table and bed have dedicated high-detail meshes.
export function liveFurniture(k,a){
  if(a.deco){gardenProp(k,a);return true}
  const id=a.furnishing
  const {box,leaf,round,beam}=k,{turned,eased}=joinery(k)
  if(id==='shelf'||id==='wardrobe'||id==='chest'){
    const h=id==='chest'?.619:1.596
    eased(plank,0,h/2,0,.879,h,.632,.045)
    for(const y of [.1,h-.059])box(honey,0,y,0,.941,.116,.704)
    if(id==='shelf'){
      for(let j=0;j<3;j++){
        const y=.158+j*.454
        box(ink,0,y+.197,.319,.738,.394,.053)
        box(honey,0,y-.024,.348,.781,.054,.181)
        for(let i=0;i<5;i++){
          const height=.223+.045*((i*3+j)%4)
          box([teal,cream,red,brass,glass][(i+j)%5],(i-2)*.137,y+height/2,.381,.111,height,.112)
        }
      }
    }else if(id==='wardrobe')for(const s of sides){
      box(ink,s*.202,.81,.32,.386,1.336,.079)
      box(honey,s*.202,.81,.369,.299,1.232,.036)
      leaf(brass,s*.074,.737,.409,.041,.041,.041)
    }else{
      for(const s of sides)box(iron,s*.318,h/2,0,.082,h+.053,.737)
      box(brass,0,.387,.352,.149,.216,.075)
    }
  }else if(id==='lamp'){
    const h=.98
    turned(iron,0,0,0,[[.223,0],[.228,.108],[.094,.171],[.045,h-.219],[.224,h-.157]],10)
    round(bulb,0,h,0,.163,.314,.139,8)
    round(cream,0,h+.169,0,.266,.199,.072,8)
    leaf(brass,0,h+.292,0,.056,.077,.056)
  }else if(id==='stove'){
    eased(iron,0,.451,0,.8,.868,.68,.066)
    box(ink,0,.438,.347,.596,.581,.046)
    for(let i=-1;i<=1;i++)leaf(i?red:bulb,.134*i,.32,.371,.114,i?.132:.218,.054)
    round(iron,0,1.349,-.132,.123,1.063,.121,12)
    round(brass,0,1.827,-.132,.15,.083,.15,12)
  }else if(id==='clock'){
    box(plank,0,.71,0,.671,1.384,.433)
    box(ink,0,.527,.244,.437,.753,.047)
    box(brass,0,.633,.288,.031,.566,.035)
    leaf(brass,0,.332,.301,.139,.139,.047)
    round(honey,0,1.224,.214,.426,.166,.426,16,forward)
    round(cream,0,1.224,.31,.345,.049,.345,16,forward)
    beam(ink,[0,1.224,.354],[-.16,1.363,.354],.043)
    beam(red,[0,1.224,.362],[.254,1.165,.362],.033)
  }else return false
  return true
}

export function liveCoast(world,scene,models){
  dressIsland(world,scene)
  for(const {id,tx:x,ty:z} of world.live.facilities??[]){
    const {w,h:d}=FACILITY_SIZE[id]
    const name=FACILITIES.find(f=>f.id===id).name
    const k=workshop()
    const beacon=id==='lighthouse',spring=id==='spring'
    k.facade(w/2,d/2,0)
    reef(k,id)
    const mesh=k.finish(name)
    if(beacon){
      const light=makeBuilding('등대')
      light.position.y=.265
      light.material.defines.SHORE_VIEW=1
      mesh.add(light)
    }
    if(spring)hotMist(mesh,scene.userData.isleMotion)
    if(!spring&&nightLevel(world.live.cond?.gameMinute??720)>.2){
      const glow=new T.PointLight(beacon?0xffba55:0x79e0fe,beacon?4.3:2.8,5.5,1.42)
      glow.position.set(w/2,beacon?5.435:1.254,d/2+(beacon?.93:1.276))
      mesh.add(glow)
      if(beacon)lighthouseBeam(mesh,scene.userData.isleMotion,glow)
    }
    mesh.material.defines.SHORE_VIEW=1
    mesh.position.set(x,0,z)
    mesh.userData.item={kind:'beacon',x,z,w,d,name}
    models.push(mesh)
    scene.add(mesh)
  }
}
