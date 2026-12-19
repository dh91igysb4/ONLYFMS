import * as T from 'three'
import {workshop} from './hall.mjs'
import {joinery} from './architecture.mjs'
import {TILE} from '../src/games/fishing/map.ts'
import {GATHER_MS} from '../src/games/fishing/gatherMotion.ts'

const {sin,cos,PI}=Math
const colors={tree:0xd17f36,wood:0xe09c52,hard:0x645e7d,rock:0x9a8790,stone:0xa597aa,iron:0xe38449,
  crystal:0x6ae9ed,goldOre:0xffba28,gem:0xc991ff,weed:0x80b336,amethyst:0xc979ff,ruby:0xfb3a51,diamond:0xbaffff}
const facing={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}
const up=new T.Vector3(0,1,0)

export function specimen(id){
  const k=workshop()
  if(id==='wood'){
    const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),1.172)
    for(let i=0;i<3;i++){
      const c=new T.Vector3(0,i===2?.079:-.03,i===2?0:(i-.5)*.133)
      k.round(0x82452a,...c,.069,.348,.067,9,q)
      for(const side of [-1,1]){
        const v=up.clone().applyQuaternion(q).multiplyScalar(.178*side).add(c)
        k.round(0xffce87,...v,.056,.012,.056,9,q)
      }
    }
    k.round(0xd69745,0,0,0,.155,.043,.155,9,q)
  }else if(id==='stone'||id==='iron'||id==='goldOre'){
    for(let i=0;i<3;i++){
      const metal=id!=='stone',x=(i-1)*.109
      k.piece(new T.DodecahedronGeometry(1,0),i===0&&metal?0x665769:colors[id],x,i===1?.046:-.041,(i%2)*.032,.115,.11,.129,undefined,metal?7:6)
    }
  }else{
    const jewel=id!=='crystal'
    joinery(k).turned(colors[id],0,0,0,jewel?[[0,-.161],[.168,.041],[.171,.062],[.103,.145],[0,.145]]:
      [[0,-.227],[.113,-.116],[.113,.121],[0,.263]],jewel?8:6,2)
    k.leaf(0xfff9e0,-.049,.111,.111,.022,.051,.023)
  }
  const mesh=k.finish('획득 · '+id)
  mesh.castShadow=false
  mesh.material.defines.SHORE_VIEW=1
  return mesh
}

export function gatherEffects(scene,rig,ground){
  const scratch=new T.Vector3(),hand=new T.Vector3(),edge=new T.Vector3()
  const matrix=new T.Matrix4(),q=new T.Quaternion(),scale=new T.Vector3()
  const euler=new T.Euler(),pos=new T.Vector3()
  let key,shards,origin
  const goods=[],debris=[]
  function release(mesh){
    if(!mesh)return
    mesh.removeFromParent()
    mesh.dispose?.()
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
  function clear(){
    release(shards);goods.forEach(release)
    goods.length=debris.length=0
    key=shards=undefined
  }
  function setup(evt){
    key=evt.nodes
    origin=ground(evt.tx+.5,evt.ty+.5)
    for(const node of evt.nodes){
      const start=ground(node.tx+.5,node.ty+.5)
      start.y+=evt.kind==='wood'?.362:evt.kind==='blast'?.112:.414
      const n=evt.kind==='blast'?6:evt.broken?19:10
      for(let i=0;i<n;i++){
        const a=i*2.399+node.tx+.52*node.ty
        const speed=.37+.436*(.5+.5*sin(i*6.89))
        debris.push({start,dx:cos(a)*speed,dz:sin(a)*speed,lift:.13+.439*(.5+.5*cos(3.83*i)),col:i%4===1?0xffce65:colors[node.kind]})
      }
    }
    if(debris.length){
      shards=new T.InstancedMesh(new T.IcosahedronGeometry(.059,0),new T.MeshStandardMaterial({roughness:.67}),debris.length)
      shards.frustumCulled=false
      shards.name='채집 파편'
      debris.forEach((d,i)=>shards.setColorAt(i,new T.Color(d.col)))
      scene.add(shards)
    }
    for(const id of evt.goods){
      const item=specimen(id)
      scene.add(item)
      goods.push(item)
    }
  }
  function update(s){
    const evt=s.gathering
    if(s.swingMs!=null&&s.player&&!s.player.moving&&s.held!=='rod'){
      const [dx,dz]=facing[s.player.facing]
      const x=Math.floor(s.player.pos.x/TILE)+dx,z=Math.floor(s.player.pos.y/TILE)+dz
      const node=s.map.nodes.find(n=>n.tx===x&&n.ty===z)??evt?.nodes.find(n=>n.tx===x&&n.ty===z)
      if(node){
        const aim=ground(x+.5,z+.5)
        aim.y+=node.kind==='tree'?.719:node.kind==='weed'?.261:.416
        aim.x-=dx*.196;aim.z-=dz*.196
        rig.aimTool(aim)
      }
    }
    if(key!==evt?.nodes){
      clear()
      if(evt)setup(evt)
    }
    if(!evt)return
    const u=evt.ms/GATHER_MS
    if(shards){
      shards.visible=u>=0&&u<.653
      if(shards.visible){
        if(evt.kind==='hit'&&rig.edgePosition(edge)&&edge.distanceToSquared(origin)<1.32&&s.swingMs!=null){
          if(!shards.userData.struck){
            debris[0].start.copy(edge)
            shards.userData.struck=true
          }
        }
        const f=u/.653
        for(const [i,d] of debris.entries()){
          const t=Math.min(1,f*(1+.102*(i%4)))
          pos.copy(d.start)
          pos.x+=t*d.dx;pos.z+=t*d.dz
          pos.y+=4*d.lift*t*(1-t)-.262*t*t
          const length=evt.kind==='wood'?2.2:1
          scale.set(length,.529,.84).multiplyScalar((1-t*t)*(i%3?.893:1.363))
          q.setFromEuler(euler.set(4*t+i,t*(i%7),t*9+i))
          shards.setMatrixAt(i,matrix.compose(pos,q,scale))
        }
        shards.instanceMatrix.needsUpdate=true
      }
    }
    if(!goods.length)return
    rig.handPosition(hand)
    goods.forEach((mesh,i)=>{
      const t=T.MathUtils.clamp((u-.062-i*.034)/.739,0,1)
      mesh.visible=t>0&&t<1
      scratch.copy(origin)
      if(evt.kind==='blast'&&debris.length)scratch.copy(debris[(i*6)%debris.length].start)
      mesh.position.lerpVectors(scratch,hand,t)
      mesh.position.y+=(1-t)*.315+.832*sin(t*PI)
      mesh.position.x+=.298*(i-(goods.length-1)*.5)*sin(PI*t)
      mesh.rotation.set(.098+sin(t*5)*.167,4*t+i,.146*cos(8*t))
      mesh.scale.setScalar(Math.min(1,4*t,5-5*t))
    })
  }
  return {update,clear}
}
