import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Body, World } from './collide.ts'
import { lobbyDoors } from './lobby.ts'

export function buildLobby(scene:T.Scene,world:World,m:number) {
  const controller=lobbyDoors(world,m)
  const group=new T.Group()
  group.name='main-lobby'
  scene.add(group)
  const glass=new T.MeshStandardMaterial({color:0x85bacc,roughness:.1,transparent:true,opacity:.36,depthWrite:false})
  const metal=new T.MeshStandardMaterial({color:0x9eaeb2,metalness:.48,roughness:.26})
  const parts=controller.doors.map(door=>[-1,1].map(side=>{
    const leaf=new T.Group()
    group.add(leaf)
    const w=door.span,H=10*m
    const pane=new T.Mesh(new T.BoxGeometry(w,H,.025),glass)
    pane.position.y=H/2
    leaf.add(pane)
    const bars:T.BufferGeometry[]=[]
    function trim(x:number,y:number,z:number,a:number,b:number,d:number) {
      bars.push(new T.BoxGeometry(a,b,d).translate(x,y,z))
    }
    for(const s of [-1,1]) {
      trim(s*(w/2-.018),H/2,0,.036,H,.05)
      trim(0,H/2+s*(H/2-.035),0,w,.07,.052)
      trim(-side*(w/2-.1),1,s*.055,.027,.52,.028)
      for(const y of [.77,1.23])trim(-side*(w/2-.1),y,s*.028,.027,.03,.058)
    }
    trim(0,.91,0,w,.045,.035)
    leaf.add(new T.Mesh(mergeGeometries(bars),metal))
    bars.forEach(b=>b.dispose())
    leaf.position.set(door.x+side*w/2,-25.78*m,door.depth)
    return leaf
  }))
  const decor:T.BufferGeometry[]=[]
  function slab(x:number,z:number,y:number,w:number,d:number,h:number,color:number) {
    const box=new T.BoxGeometry(w*m,h*m,d*m).translate(x*m,y*m,z*m)
    const attr=new T.BufferAttribute(new Float32Array(box.attributes.position.count*3),3)
    const col=new T.Color(color)
    for(let i=0;i<attr.count;i++)attr.setXYZ(i,col.r,col.g,col.b)
    box.setAttribute('color',attr)
    decor.push(box)
  }
  // Honed tile, brass borders, wood battens and recessed light strips.
  for(let x=695;x<=729;x+=4)slab(x,599,-25.86,.032,79,.012,0x817b70)
  for(let z=560;z<639;z+=4)slab(711.5,z,-25.86,35,.035,.012,0x817b70)
  for(const x of [698,707,716,725])slab(x,599,-25.84,.12,79,.02,0xae854b)
  for(const x of [694.3,728.7])for(const z of [568.2,597.2,628.2]) {
    for(let i=-5;i<=5;i++)slab(x,z+i*.79,-18.55,.28,.43,12.65,0x654029)
  }
  for(const z of [564,633])for(const x of [702.5,z===564?718.5:723])slab(x,z,-25.81,13,6,.05,0x38474b)
  for(const x of [702.5,720.5])for(let z=567;z<=631;z+=8) {
    slab(x,z,-12.06,1.35,7,.1,0x504c45)
    slab(x,z,-12.15,1,6.7,.1,0xfff9d9)
  }
  group.add(new T.Mesh(mergeGeometries(decor),new T.MeshStandardMaterial({vertexColors:true})))
  decor.forEach(g=>g.dispose())
  for(const z of [579,619]) {
    const light=new T.PointLight(0xffefd5,20,9)
    light.position.set(711*m,-13*m,z*m)
    group.add(light)
  }
  return (body:Body,dt:number)=>{
    if(!controller.update(body,dt))return false
    controller.doors.forEach((door,i)=>parts[i].forEach((leaf,j)=>{
      leaf.position.x=door.x+(j?1:-1)*door.span*(.5+door.open)
    }))
    return true
  }
}
