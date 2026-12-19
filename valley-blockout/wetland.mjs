import * as T from 'three'
import {workshop} from './hall.mjs'
import {randomStream} from './scenery.mjs'
import {joinery} from './architecture.mjs'
import {waterLily,dragonfly,wingBeat,bulrush} from './forest-pond.mjs'
import {limb,leaflet,canopyWind} from './flora-sculpt.mjs'
import {landscapePaint} from './coast-paint.mjs'
import {regionShape} from './region-shape.mjs'
import {weatheredStone} from './strata.mjs'

const {PI,sin,cos}=Math
const tau=PI*2
function stamp(scene,model,copies){
  const batch=new T.InstancedMesh(model.geometry,model.material,copies.length)
  batch.name=model.name;batch.castShadow=batch.receiveShadow=true
  for(let i=0;i<copies.length;i++){
    const [x,y,z,angle,s]=copies[i]
    batch.setMatrixAt(i,new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(s,s,s)).setPosition(x,y,z))
  }
  scene.add(batch)
}
function rootFan(k,r){
  for(let i=0;i<7;i++){
    k.facade(0,0,i*2.39)
    const length=.74+.57*r(),h=.19+.42*r()
    limb(k,i%2?0x684632:0x51392f,[[0,h,.028,.148],[.03,h*.73,.261,.131],
      [.046,.142,.57*length,.11],[.014,-.075,length*.82,.095],[.14,-.173,length,.038]],7)
    for(let j=0;j<3;j++){
      const u=r()*.64-.32,v=length*(.67+r()*.74)
      const height=.05+r()*.224
      limb(k,j?0x724a36:0x885531,[[u,-.15,v,.099],[u+.047,height*.54,v,.069],
        [u+.028,height,v+.054,.046],[u+.032,height+.031,v+.065,.019]],5)
    }
    k.leaf(0x647f38,.03,h*.62,.389,.134,.068,.211)
    if(i%2===0)for(let j=0;j<4;j++)leaflet(k,0x89a443,.02,h*.64,.403,j*1.62,.64,.231,.084)
  }
  k.facade(0,0,0)
}
function blind(k,x,z,r){
  // A small survey stake outside the boardwalk. Its notches continue
  // under the water and show the local high-water mark.
  const {sweep}=joinery(k)
  k.round(0x684536,x,.391,z,.079,1.39,.068,9)
  for(let j=0;j<12;j++){
    const y=.149+j*.071
    k.box(j%4?0xeedbc5:0xbb442e,x,y,z+.068,.118,.061,.031)
    k.box(0x473328,x-.021,y,z+.088,j%2?.039:.074,.013,.009)
  }
  for(let j=0;j<3;j++)k.round(0xd3a75d,x,.987+j*.036,z,.079,.026,.084,10)
  for(let j=0;j<2;j++){
    const v=z+.396+j*.15
    const pts=Array.from({length:18},(_,i)=>[x+.22*sin(i*.62),.057+j*.04+.034*sin(i*.49),v+.21*cos(i*.62)])
    sweep(j?0x9c753c:0x6d5b38,pts,.025)
  }
  for(let j=0;j<5;j++){
    const a=j*2.4
    weatheredStone(k,0x77735b,x+.29*sin(a),-.106,z+.33*cos(a),.124,.196,.18,a,r()*16)
  }
}
function pondEdges(world,scene,time,r){
  const k=workshop(),root=workshop(),reeds=workshop()
  const at=world.items.filter(a=>a.kind==='snag')
  rootFan(root,r)
  stamp(scene,landscapePaint(root.finish('고사목의 숨뿌리')),at.map(({x,z})=>[x+.5,0,z+.5,r()*tau,.79+r()*.36]))
  const clusters=[]
  for(const [x,z] of [[8.8,8.8],[11.5,12.9],[15.7,8.8],[22.68,10.27],[26.1,15],[21.8,18.4],
    [26.4,23.2],[29.5,24.1],[33.61,26.6],[36.62,29.12],[8.42,14.73],[35.41,12.8],[12.78,6.63]]){
    const count=3+Math.floor(5*r())
    for(let i=0;i<count;i++){
      const u=x+.913*sin(i*2.39)*r(),v=z+.723*cos(i*2.39)*r()
      if(world.tiles[Math.floor(v)]?.[Math.floor(u)]!=='marsh')continue
      clusters.push([u,-.039,v,r()*tau,.53+.886*r()])
    }
  }
  bulrush(reeds,3,true)
  const stand=landscapePaint(reeds.finish('물길을 따라 모인 부들'),true)
  canopyWind(stand.material,time,true);stamp(scene,stand,clusters)
  for(const [x,z] of [[13.63,5.34],[24.95,12.46],[8.52,12.23],[35.71,27.28]])blind(k,x,z,r)
  for(const [x,z,a] of [[18.4,8.4,2.16],[11.3,15.7,.946],[31.55,19.23,-.675],[38.3,31.21,1.58]]){
    k.facade(x,z,a)
    limb(k,0x644530,[[0,-.047,-1.34,.178],[.13,.069,-.61,.201],[.158,.14,.266,.178],[.053,.067,1.292,.135]],8)
    limb(k,0x6f4f31,[[.154,.125,.192,.091],[.29,.376,.36,.063],[.289,.506,.414,.037]],6)
    for(let j=0;j<9;j++)k.leaf(j%2?0x849944:0x698434,.144+.072*cos(j*2.4),.262+.024*sin(j),-.427+j*.136,.103,.064,.142)
  }
  const snag=landscapePaint(k.finish('수위표와 고인 물의 쓰러진 버드나무'))
  snag.userData.terrain=true;scene.add(snag)
}

export function wetland(world,scene,time){
  const {id,tiles}=world,fen=id==='swamp'
  if(!fen&&id!=='lake')return
  const r=randomStream(411136),shape=regionShape(id),level=fen?0:2.04
  if(fen)pondEdges(world,scene,time,r)
  const blooms=[],pads=[]
  const points=fen?[[12.33,5.33],[16.26,5.55],[9.46,10.32],[9.22,13.1],[17.37,12.6],
    [22.31,14.14],[26.13,14.72],[30.13,9.51],[24.91,21.62],[20.31,22.28],[32.96,25.15],
    [37.42,27.67],[36.87,25.32],[12.28,24.28],[17.3,28.6],[8.9,18.26],[39.17,18.3],[31.31,31.08]]:
    [[16.11,10.71],[14.62,17.42],[19.72,20.86],[23.66,21.94],[33.63,21.07],[38.62,18.24],[40.4,12.3],[22.8,6.45]]
  for(const [x,z] of points)for(let i=0;i<(fen?7:4);i++){
    const a=i*2.4+z,d=.481*Math.sqrt(i)
    const u=x+d*sin(a),v=z+d*cos(a)
    if(!['marsh','bog','lake'].includes(tiles[Math.floor(v)]?.[Math.floor(u)]))continue
    const s=i?(.56+.26*r()):.96+.391*r()
    const pack=i===0||i===3&&fen?blooms:pads
    pack.push([u,level+.011,v,r()*tau,s])
  }
  stamp(scene,waterLily(true),blooms);stamp(scene,waterLily(false),pads)
  const insect=dragonfly()
  wingBeat(insect,time)
  const flyers=(fen?[[13.3,6.24],[15.22,7.12],[25.63,14.73],[10,13.28],[34.83,26.24]]:[[16.1,18.28],[23.69,21.63],[32.6,21.47]]).map(([x,z],i)=>{
    const m=insect.clone()
    m.scale.setScalar(.62+i*.046);scene.add(m)
    return {x,z,m}
  })
  return t=>flyers.forEach(({x,z,m},i)=>{
    const a=.761*t+i*1.98+.48*sin(1.416*t+i)
    const [u,v]=shape.point(x+.84*sin(a),z+.79*cos(.89*a))
    m.position.set(u,level+.59+.143*sin(a*2.6+i)+.086*cos(t*4.2),v)
    m.rotation.set(.053*sin(a),PI/2+a,.157*cos(a*.68))
  })
}
