// First-floor record cabinets. The two interactable halves of the biggest
// catch share one continuous mount. Everything is local to its cabinet or wall.
import * as T from 'three'
import {joinery} from './architecture.mjs'
import {catchModel} from './catch-model.mjs'
import {portraitBust} from './portrait-model.mjs'
import {decodeAvatar} from '../src/games/fishing/outfit.ts'
import {mobileProfile} from './render-budget.mjs'

const walnut=0x593226,oak=0xca823d,wood=0xad6032,brass=0xc48336,edge=0xf0c172
const faceZ=-.095,plateY=1.059
const plateWidth=mount=>mount?1.32:.65
const plateFront=f=>f.look==='mount'?.066:f.ty===0?.184:.298

export function award(k,a){
  const {box}=k,{eased,pull}=joinery(k),f=a.record
  if(!a.wall){
    box(walnut,0,.414,0,.998,.828,.886)
    eased(oak,0,.841,0,.996,.094,.949,.018,3)
    eased(wood,0,.433,.45,.868,.653,.046,.021,3)
    box(0x87442a,0,.433,.475,.764,.552,.022)
    eased(wood,0,.433,.49,.727,.516,.034,.016,3)
    pull(0,.59,.497,.88)
  }
  if(!f)return
  const mount=f.look==='mount',w=mount?1.858:.858,x=mount?.5:0
  eased(walnut,x,1.452,-.211,w,1.048,.136,.03,3)
  eased(brass,x,1.452,-.14,w-.057,.99,.046,.018,7)
  box(0x122939,x,1.452,-.118,w-.084,.957,.026)
  box(mount?0x204460:0x245250,x,1.452,faceZ-.014,w-.111,.932,.028)
  for(const sign of [-1,1]){
    for(const side of [-1,1]){
      k.leaf(edge,x+sign*(w/2-.061),1.452+side*.459,-.091,.023,.023,.012)
    }
  }
  if(f.empty)return
  const plate=plateWidth(mount),front=plateFront(f)
  if(!mount&&f.avatar){
    const z=(front-.11)/2
    eased(walnut,0,1.147,z,.735,.066,front+.118,.02,3)
    eased(brass,0,1.175,z,.712,.027,front+.1,.011,7)
  }
  eased(brass,x,plateY,(front-.1)/2,plate,.146,front+.1,.015,7)
  box(0x33231e,x,plateY,front+.001,plate-.036,.116,.009)
  for(const s of [-1,1])k.leaf(edge,x+s*(plate/2-.043),plateY,front+.006,.011,.011,.007)
}

// Long fins, coiled dragons and broad shells need different display depths.
// Tilt flat species toward the visitor and measure the complete posed model.
export function mountedFish(species){
  const fish=catchModel(species,true)
  if(!fish)return null
  const {model,size}=fish
  if(size.z>size.y*1.3)model.rotation.x=Math.PI*.42
  const box=new T.Box3().setFromObject(model,true)
  const center=box.getCenter(new T.Vector3()),span=box.getSize(new T.Vector3())
  const scale=Math.min(1.625/span.x,.649/span.y,.497/span.z)
  model.scale.setScalar(scale)
  model.position.set(-center.x*scale,1.54-center.y*scale,faceZ-.004-box.min.z*scale)
  model.traverse(o=>{if(o.isMesh)o.castShadow=true})
  return model
}

// All 19 captions use one texture. Keep the public handles in canvas text,
// including long names. The two-column catch plate gets twice the pixel width.
function lettering(){
  if(typeof document==='undefined')return
  const atlas=document.createElement('canvas')
  atlas.width=1024;atlas.height=1024
  const ctx=atlas.getContext('2d')
  if(!ctx)return
  ctx.fillStyle='#33231e'
  ctx.fillRect(0,0,1024,1024)
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='bold 67px system-ui,sans-serif'
  ctx.fillStyle='#ffe3a2'
  const map=new T.CanvasTexture(atlas)
  map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshBasicMaterial({map})
  material.addEventListener('dispose',()=>map.dispose())
  let slot=2
  return (parent,f)=>{
    const mount=f.look==='mount',i=mount?0:slot++
    const x=(i%2)*512,y=Math.floor(i/2)*98,w=mount?1024:512
    ctx.fillText(f.caption,x+w/2,y+48,w-22)
    const g=new T.PlaneGeometry(plateWidth(mount)-.118,.106),uv=g.attributes.uv
    for(let j=0;j<4;j++)uv.setXY(j,(x+w*uv.getX(j))/1024,1-(y+98*(1-uv.getY(j)))/1024)
    const label=new T.Mesh(g,material)
    label.name='명판 · '+f.caption
    label.position.set(0,plateY,plateFront(f)+.007)
    parent.add(label)
  }
}

// At walking zoom a face occupies only a few dozen pixels. Share the full
// vertex buffers, collapsing subpixel triangles within similar colour groups.
function distantPortrait(near){
  const {position:p,color:c}=near.attributes
  const cells=new Map(),map=new Uint32Array(p.count)
  for(let i=0;i<p.count;i++){
    const x=Math.round(40*p.getX(i)),y=Math.round(40*p.getY(i)),z=Math.round(56*p.getZ(i))
    const tint=Math.round(4*c.getX(i))+8*Math.round(4*c.getY(i))+64*Math.round(4*c.getZ(i))
    const key=x+64*(y+64*(z+64*tint))
    if(!cells.has(key))cells.set(key,i)
    map[i]=cells.get(key)
  }
  const idx=near.index.array,faces=[]
  for(let i=0;i<idx.length;i+=3){
    const a=map[idx[i]],b=map[idx[i+1]],c=map[idx[i+2]]
    if(a!==b&&b!==c&&c!==a)faces.push(a,b,c)
  }
  const far=new T.BufferGeometry()
  for(const [key,value] of Object.entries(near.attributes))far.setAttribute(key,value)
  far.setIndex(faces)
  return far
}

export function mountFame(scene,frames=[]){
  const portraits=new Map(),entries=[]
  let label,material
  for(const f of frames){
    if(f.empty)continue
    const wall=f.ty===0,mount=f.look==='mount'
    const parent=wall?scene.getObjectByName('북쪽 벽'):
      scene.children.find(m=>m.userData.item?.name==='명예의 전당'&&m.userData.item.x===f.tx)
    if(!parent)continue
    const display=new T.Group()
    display.name=mount?'최대어 박제':'기록 액자'
    // workshop.finish moves the whole front 0.015 back into the fixture.
    display.position.set(wall?f.tx+.5:mount?1:.5,0,(wall?.977:.5)-.015)
    parent.add(display)
    if(mount){
      const specimen=mountedFish(f.species)
      if(specimen)display.add(specimen)
    }else if(f.avatar){
      const look=decodeAvatar(f.avatar)
      const {hat,top,hair,hairColor}=look.outfit
      const key=JSON.stringify([look.faceCode,hat,top,hair,hairColor])
      if(!portraits.has(key))portraits.set(key,portraitBust(look))
      material??=new T.MeshStandardMaterial({vertexColors:true,roughness:.75,side:T.DoubleSide})
      const near=portraits.get(key)
      const bust=new T.Mesh(near,material)
      bust.name='기록 보유자 흉상'
      bust.position.set(0,1.181,faceZ-.018)
      // The last frame hangs directly above the walkable northern approach.
      if(wall)bust.scale.z=Math.min(1,.285/near.boundingBox.max.z)
      bust.castShadow=bust.receiveShadow=true
      display.add(bust)
      entries.push({bust,near})
    }
    if(f.caption){
      label??=lettering()
      label?.(display,f)
    }
  }
  if(!entries.length)return
  const levels=scene.userData.detailResources??=new Map()
  const view=new T.Vector3()
  scene.userData.galleryDetail=(camera,height)=>{
    const pixels=.685*height*camera.projectionMatrix.elements[5]/2
    for(const {bust,near} of entries){
      const depth=camera.isPerspectiveCamera?-bust.getWorldPosition(view).applyMatrix4(camera.matrixWorldInverse).z:1
      const threshold=(mobileProfile?75:56)*(bust.geometry===near?.92:1)
      if(depth<=0||pixels/depth>=threshold){
        bust.geometry=near
      }else{
        if(!levels.has(near))levels.set(near,{far:distantPortrait(near)})
        bust.geometry=levels.get(near).far
      }
    }
  }
}
