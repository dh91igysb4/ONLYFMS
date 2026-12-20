import {moor} from './ferry.mjs'
import {stream} from './watershed.mjs'
import {mineFixture} from './mine-fixtures.mjs'
import {seaBreeze} from './harbor-craft.mjs'
import * as T from 'three'
import {forestStand,makeForestTree,mossRock} from './forest-grove.mjs'
import {growTree} from './region-flora.mjs'
import {canopyWind,sprout} from './flora-sculpt.mjs'
import {workshop} from './hall.mjs'
import {landscapePaint} from './coast-paint.mjs'
import {makeProp,randomStream} from './scenery.mjs'
import {floorAt,surface} from './layout.mjs'
import {weatheredStone} from './strata.mjs'
import {liveAnchor} from './region-lots.mjs'

const tau=Math.PI*2
const tilt=(x,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,0,z))

// Local +Y is up and the trunk is at the centre of its source tile.
// The crowns reach past the tile edges, but leave space at ground level.
function treeStyle(world,a){
  if(a.name==='눈 소나무')return 'snow'
  if(a.name==='벌목 나무')return 'timber'
  if(world.id==='swamp')return 'willow'
  if(world.id==='forest'||(world.id==='lake'&&a.color!==0x558f4c))return 'fir'
  return a.color===0x36765c?'fir':'oak'
}

function rushes(k,snow,weed){
  const {beam,leaf,facade}=k
  const straw=snow?0xc0cbd4:0xd8b866
  for(let i=0;i<10;i++){
    facade(0,0,i*2.4)
    const h=.35+.039*i
    sprout(k,weed?0x8ab547:i%2?0x697a3f:0x93a449,0,-.03,.094,0,.86+.391*Math.cos(i),h*1.23,.082,.29*Math.sin(i),true)
    if(weed||i%2)continue
    beam(straw,[0,0,.115],[0,h+.266,.234],.032)
    leaf(snow?0xe0eef1:i%4?0x9a502a:straw,0,h+.265,.234,.065,.145,.065,tilt(.132,0))
  }
}

// Larger weathered faces, loose scree and colour-specific mineral seams.
function stone(k,a,id,variant){
  if(id==='forest'&&a.kind==='rock')return mossRock(k,variant)
  const {leaf,round,facade}=k
  const ore=a.kind==='ore',snow=id==='summit'||id==='floe',rand=randomStream(27831+variant*71)
  const colors=snow?[0x43586b,0x688397,0x99b6c9,0xdff4ff]:
    a.name==='단단한 돌'?[0x2f2e42,0x45465a,0x61647c,0x9195a9]:
    ore||id==='cave'?[0x41394c,0x685d76,0x84758c,0xab9eab]:[0x39424c,0x727f89,0x9eabb3,0xc8d1d6]
  for(let i=0;i<7;i++){
    const r=i?.101+.213*rand():.583,d=i?.459+.146*rand():0
    facade(0,0,i*2.4)
    const q=tilt(rand()*.34,.53*rand()-.29)
    weatheredStone(k,colors[i%2+1],-.052*r,-.08,d,r,.08+r*(i?1.31:1.439),r*.934,rand()*.73,rand()*16)
    if(snow)leaf(0xf6fbff,.051*r,1.35*r,d,.649*r,.243*r,r*.59,q)
    else if(i%2&&!ore&&['forest','swamp','river','lake'].includes(id)){
      leaf(0x4e7747,.036,.36,.422,.143,.091,.121,q)
      leaf(0x83a858,-.034,.443,.397,.112,.055,.126,q)
    }
  }
  if(!ore||a.name==='돌'||a.name==='단단한 돌')return
  const crystal=a.name==='수정'||a.name==='보석'
  const shine=crystal?0xe0fcff:a.name==='철광석'?0xffb16a:0xffef94
  for(let i=0;i<7;i++){
    facade(0,0,i*2.4)
    const d=.239+.198*rand()
    if(crystal){
      const h=.31+.356*rand(),s=.28+.265*rand(),q=tilt(s)
      const r=.072+.053*rand()
      round(a.color,0,.509+.5*h*Math.cos(s),d,r*.87,h,r,5,q)
      round(shine,0,.509+(h+.147)*.5*Math.cos(s),d+(h+.147)*.5*Math.sin(s),r,.15,0,5,q)
    }else{
      const y=.87-.75*d
      leaf(a.color,0,y,d,.14,.127,.131,tilt(.415,.16))
      leaf(shine,-.021,y+.096,d,.076,.047,.069)
      leaf(a.color,.121,y-.132,d+.121,.089,.079,.071)
    }
  }
}

// Crossarms and frayed pennants mark the two masts of the wreck.
function mast({round,beam,box}){
  round(0x623529,0,1.78,0,.173,3.76,.071,9)
  round(0x472c25,0,.159,0,.283,.31,.265,8)
  for(let i=0;i<4;i++)round(0xc19558,0,.301+i*.054,0,.193,.042,.193,9)
  beam(0x894a2b,[-1.038,2.39,0],[1.04,2.61,0],.122)
  for(const s of [-1,1])beam(0x765233,[0,3.38,0],[s*.964,2.5+s*.102,0],.028)
  for(let j=0;j<6;j++){
    const h=.16+.114*(j%3),x=.174+j*.142
    box(j<4?0xc65238:0x9d392e,x,3.6-h/2,.035*Math.sin(j),.15,h,.046)
    box(0xe6cc91,x,2.46+.1*x-h*.77,.044,.152,h*1.54,.036)
  }
}

function rail({box,facade},mask,hull){
  const dark=hull?0x593325:0x754325
  box(dark,0,.31,0,.177,.71,.177)
  box(0xd99c55,0,.628,0,.209,.082,.209)
  for(let i=0;i<4;i++)if(mask&(1<<i)){
    facade(0,0,i*tau/4)
    if(hull)box(0x814431,0,.246,.262,.128,.511,.489)
    else box(dark,0,.233,.262,.085,.108,.489)
    box(0xb7763c,0,.492,.262,.132,.135,.489)
  }
}

// The ground apron repeats its nearest boundary tile. Extend the matching
// stands into that apron without adding obstacles to the playable grid.
function woodlandMargin(world,edge,treeBatch){
  const {id,tiles}=world,w=tiles[0].length,h=tiles.length
  if(!['river','forest','lake','summit','swamp','tideflat'].includes(id))return
  const rand=randomStream(97823),reach=15
  const distant={river:'oak',forest:'fir',lake:'fir',summit:'snow',swamp:'willow',tideflat:'oak'}
  for(let z=-reach;z<h+reach;z++)for(let x=-reach;x<w+reach;x++){
    const i=T.MathUtils.clamp(x,0,w-1),j=T.MathUtils.clamp(z,0,h-1)
    const distance=Math.hypot(x-i,z-j)
    if(!distance||distance>reach)continue
    // Low side views show the reverse bank too. Let groves continue
    // behind the clearings, leaving the near shore free for the walker.
    const style=edge.get(j*w+i)||(distance>=3&&distant[id])
    if(!style||!['lawn','snow','moss'].includes(tiles[j][i]))continue
    const y=surface(world,i,j)
    // Keep breaks at the ends of paths, streams and steep terraces.
    const clear=[-1,1].every(d=>{
      const u=T.MathUtils.clamp(i+(z!==j?d:0),0,w-1)
      const v=T.MathUtils.clamp(j+(x!==i?d:0),0,h-1)
      return tiles[v][u]===tiles[j][i]&&Math.abs(surface(world,u,v)-y)<.2
    })
    const grove=.13*Math.sin(x*.79+z*.48)+.1*Math.cos(z*.94-x*.26)
    const density=distance<4?.49-.072*distance:.18-.008*(distance-4)
    if(stream(id,x+.5,z+.5)?.dist<.64)continue
    if(!clear||rand()>density+grove)continue
    const radius=.647+rand()*.521+Math.min(.36,distance*.035),height=radius*(.74+.43*rand())
    const matrix=new T.Matrix4().makeRotationY(rand()*tau).scale(new T.Vector3(radius,height,radius))
    const batch=id==='forest'?treeBatch('horizon',grove<0?1:0):treeBatch(style,3)
    batch.matrices.push(matrix.setPosition(x+.16+.68*rand(),y,z+.16+.68*rand()))
  }
}

export function nature(world,scene,time){
  const models=[],batches=new Map(),streamRand=randomStream(42873)
  const headroom={value:0}
  scene.userData.treeClearance=headroom
  const width=world.tiles[0].length,depth=world.tiles.length,edge=new Map()
  const rails=new Set(world.items.filter(a=>a.kind==='rail').map(a=>a.z*width+a.x))
  function treeBatch(style,variant){
    const key=style+variant
    if(!batches.has(key)){
      let mesh
      if(style==='grove'||style==='horizon')mesh=makeForestTree(variant,style==='grove'?'game':'far')
      else {
        const k=workshop()
        growTree(k,style,variant)
        mesh=landscapePaint(k.finish('나무'),true)
      }
      if(style==='willow')mesh.material.defines.WILLOW=1
      if(style!=='snag')canopyWind(mesh.material,time,false,headroom)
      batches.set(key,{mesh,tree:true,matrices:[]})
    }
    return batches.get(key)
  }
  for(const a of world.items){
    const {kind,x,z,h}=a
    const rand=world.live?.map.id==='isle'?randomStream(42873+x*13613+z*3389):streamRand
    if(world.id==='wreck'&&(kind==='mast'||kind==='rail'))continue
    if(!['pine','palm','snag','reed','rock','ore','rail','mast','skiff','pad'].includes(kind))continue
    const y=floorAt(world,a)
    if(kind==='skiff'||kind==='pad'||kind==='mast'){
      let mesh
      if(kind==='mast'){
        const k=workshop()
        mast(k)
        mesh=k.finish(a.name)
        mesh.position.set(x+.5,y,z+.5)
      }else if(kind==='pad'){
        mesh=makeProp('portal')
        mesh.position.set(x,y,z)
      }else{
        mesh=makeProp('ferry',undefined,false,0,['cape','floe'].includes(world.id))
        seaBreeze(mesh.material,time)
        moor(scene,mesh,world.tiles,a,y)
      }
      mesh.material.defines.SHORE_VIEW=1
      mesh.userData.item=kind==='mast'?{...a,kind:'tree'}:a
      if(kind!=='skiff')scene.add(mesh)
      models.push(mesh)
      continue
    }
    const tree=['pine','palm','snag'].includes(kind)
    const anchor=world.live&&(tree||kind==='rock'||kind==='reed')?liveAnchor(world,a):null
    const style=kind==='pine'?treeStyle(world,a):kind
    const weed=kind==='ore'&&a.name==='잡초'
    const mask=kind==='rail'?[width,1,-width,-1].reduce((m,step,i)=>
      rails.has(z*width+x+step)?m|1<<i:m,0):0
    // Keep the trunks inside their source obstruction. Break up the long
    // tile borders with lower saplings, mature stands and offset crowns.
    const border=kind==='pine'&&Math.min(x,z,width-x-1,depth-z-1)
    if(world.id==='forest'&&kind==='pine'){
      if(a.stump)continue
      const stand=forestStand(a,border,treeBatch)
      if(anchor)[stand.x,stand.z]=anchor
      if(a.trim)stand.m.scale(new T.Vector3().setScalar(a.trim))
      if(a.harvestReady){
        const s=stand.m.elements[5],height=Math.max(1.305,Math.min(1.407,s))
        const radius=Math.hypot(stand.m.elements[0],stand.m.elements[2])
        const width=Math.min(.956,Math.max(.798,radius))/radius
        stand.m.scale(new T.Vector3(width,height/s,width))
        a.harvestOrigin=[stand.x,stand.z,height]
      }
      if(border===0)edge.set(z*width+x,style)
      stand.batch.matrices.push(stand.m.setPosition(stand.x,y,stand.z))
      continue
    }
    if((world.id==='river'||world.id==='lake')&&kind==='pine'&&border>0){
      const climate=Math.sin(x*.52+z*.72)+.74*Math.cos(z*.42-x*.37)
      const variant=climate>(world.id==='river'?.18:.94)?(rand()<.38?3:4):climate<-.6?1:rand()<.46?2:0
      const edgeTrail=world.id==='lake'&&(x>=42&&z<19||x>14&&x<24&&z>21)||world.id==='river'&&x>=10&&x<=19&&z>17&&z<24
      const size=(.45+.32*h/2.4+.12*rand())*(edgeTrail?.67:1)*(a.trim??1)
      const scale=new T.Vector3(.16+.72*size,size,.16+.72*size)
      const m=new T.Matrix4().makeRotationY(rand()*tau).scale(scale)
      const [u,v]=anchor??[x+.357+.29*rand(),z+.366+.28*rand()]
      treeBatch('grove',variant).matrices.push(m.setPosition(u,y-.054,v))
      continue
    }
    const young=kind==='pine'&&style!=='timber'&&(rand()<(border===0?.42:border===1?.31:.073))
    const mineral=(kind==='rock'||kind==='ore')&&/^(cave|mine)/.test(world.id)
    const variant=mineral?(x*7+z*17)%3:young?2:tree||kind==='rock'?Math.floor(rand()*2):0
    const key=mineral?a.name+variant+':'+(a.node?.hp??''):kind==='ore'?a.name:kind==='rail'?'rail'+mask:style+variant
    if(tree)treeBatch(style,variant)
    else if(mineral&&!batches.has(key)){
      const mesh=mineFixture(a,world,'game',variant)
      mesh.geometry.userData.farMine=()=>mineFixture(a,world,'far',variant)
      batches.set(key,{mesh,tree,matrices:[]})
    }else if(!batches.has(key)){
      const k=workshop()
      if(kind==='reed'||weed)rushes(k,world.id==='summit',weed)
      else if(kind==='rail')rail(k,mask,a.name==='선체')
      else stone(k,a,world.id,variant)
      const mesh=k.finish(a.name)
      const plants=kind==='reed'||weed
      landscapePaint(mesh,plants)
      if(plants)canopyWind(mesh.material,time,true)
      batches.set(key,{mesh,tree,matrices:[]})
    }
    if(border===0)edge.set(z*width+x,style)
    const slender=style==='snag'||style==='palm'
    const size=tree?h/(slender?2.59:2.38)*(.896+.253*rand()):kind==='rail'?1:h/(kind==='reed'||weed?1:.85)
    const radius=kind==='rail'?1:tree?.523+.433*size+.126*rand():anchor&&kind==='rock'?.62:.767+.25*size
    // Removing ore must not re-roll the position of every remaining node.
    const pose=a.node?randomStream(2743+x*421+z*593):rand
    const yaw=kind==='rail'?0:pose()*tau
    const spread=a.node&&mineral?.086:tree?(border===0?.624:.413):kind==='rail'?0:.229
    const lee=world.id==='summit'&&tree?(x>18&&x<26&&z>30&&z<=35?.56:.78+.31*rand()):a.trim??1
    const lost=a.damage??0
    const matrix=new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(radius*lee*(1-lost*.128),size*lee*(1-lost*.386),radius*lee*(1-lost*.128)))
    const [u,v]=anchor??[x+.5+(pose()-.5)*spread,z+.5+(pose()-.5)*spread]
    if(a.node)a.oreOrigin=[u,v,y]
    batches.get(key).matrices.push(matrix.setPosition(u,y,v))
  }
  woodlandMargin(world,edge,treeBatch)
  for(const {mesh,tree,matrices} of batches.values()){
    const batch=new T.InstancedMesh(mesh.geometry,mesh.material,matrices.length)
    batch.name=tree?'pine':mesh.name
    if(tree&&['river','forest','swamp','tideflat'].includes(world.id))batch.userData.margin=depth
    batch.castShadow=batch.receiveShadow=true
    matrices.forEach((matrix,i)=>batch.setMatrixAt(i,matrix))
    scene.add(batch)
  }
  return models
}
