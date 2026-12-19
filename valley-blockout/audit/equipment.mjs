// Local grip at (0,0,0), +Y along the shaft, +Z toward the cutting edge.
// These meshes have no notion of tool selection, ownership or power.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {TOOLS} from '../../src/games/fishing/tools.ts'
import {TOOL_COLORS} from '../../src/games/fishing/toolArt.ts'
import {SPRITES} from '../../src/games/fishing/sprites.ts'
import {ROD_ART} from '../../src/games/fishing/wearArt.ts'
import {WEAR} from '../../src/games/fishing/wardrobe.ts'

const ids=new Map(TOOLS.map(tool=>[tool.id,tool.name]))
const skins=new Map(WEAR.filter(row=>row.slot==='rodSkin').map(row=>[row.id,row.name]))
const {w:oak,W:bark,m:edge,M:steel}=TOOL_COLORS
const iron=0x43505b,brass=0xd88f4b,rope=0xe4bc7d
const point=xyz=>new T.Vector3(...xyz)
function builder(group){
  const batches=[[],[]]
  function push(shape,color,metal=false){
    const g=shape.index?shape.toNonIndexed():shape
    if(g!==shape)shape.dispose()
    g.deleteAttribute('uv')
    const rgb=new T.Color(color),attr=new T.BufferAttribute(new Float32Array(3*g.attributes.position.count),3)
    for(let i=0;i<attr.count;i++)attr.setXYZ(i,rgb.r,rgb.g,rgb.b)
    g.setAttribute('color',attr)
    batches[Number(metal)].push(g)
  }
  // Elliptical sections. A change of centre also bows the handle or cups a blade.
  function loft(color,rows,metal=false,axis='y',n=16){
    const v=[],idx=[]
    rows.forEach(([h,a,b=a,z=0,cup=0],i)=>{
      for(let j=0;j<n;j++){
        const t=2*Math.PI*j/n,x=Math.cos(t),y=Math.sin(t),p=z+b*y+cup*x*x
        if(axis==='z')v.push(a*x,p,h)
        else v.push(a*x,h,p)
        if(i){
          const u=i*n+j,l=i*n+(j+1)%n
          if(axis==='z')idx.push(u-n,l-n,l,u-n,l,u)
          else idx.push(u-n,u,l,u-n,l,l-n)
        }
      }
    })
    const top=v.length/3-n
    for(let k=1;k<n-1;k++){
      if(axis==='z')idx.push(0,k+1,k,top,top+k,top+k+1)
      else idx.push(0,k,k+1,top,top+k+1,top+k)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals()
    push(g,color,metal)
  }
  function line(color,r,coords,metal=false){
    const curve=new T.CatmullRomCurve3(coords.map(point))
    push(new T.TubeGeometry(curve,Math.max(5,coords.length*2),r,6),color,metal)
  }
  function collar(color,h,r,len,metal=true,z=0){
    const a=h-len/2,b=h+len/2,d=Math.min(len*.18,r*.14)
    loft(color,[[a,r-d,r-d,z],[a+d,r,r,z],[b-d,r,r,z],[b,r-d,r-d,z]],metal)
  }
  function disc(color,center,r,w,metal=true){
    push(new T.CylinderGeometry(r*.96,r,w,20).rotateZ(Math.PI/2).translate(...center),color,metal)
  }
  function finish(){
    for(const [i,geos] of batches.entries())if(geos.length){
      const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:i?.34:.72,metalness:i?.46:.015})
      const mesh=new T.Mesh(mergeGeometries(geos),mat)
      mesh.name=i?'연마한 쇠와 장식':'손잡이와 몸체'
      mesh.castShadow=mesh.receiveShadow=true
      group.add(mesh)
      geos.forEach(g=>g.dispose())
    }
  }
  return {loft,line,collar,disc,push,finish}
}

function pole(k,skin,group){
  const {loft,collar,line,disc,push}=k
  // Default pixel colours from sprites.ts PLAYER, variants from the actual wardrobe.
  const {r,R,g,rainbow}=ROD_ART[skin]??SPRITES['player-idle'].palette
  loft(R,[[-4.52,.37],[-4.44,.57],[-4.19,.66],[-3.82,.63],[-2.12,.55],[1.94,.55],[2.42,.45]])
  for(const h of [-4.21,-2.62,1.94,2.24])collar(g,h,.64,.16)
  const rad=h=>.515-h*.0166
  const stops=rainbow??[r,r,r,r,r,r]
  stops.forEach((color,i)=>{
    const a=2.25+i*3.6,b=a+3.6
    loft(color,[[a,rad(a)],[b,rad(b)]],skin==='silver'||skin==='gold')
  })
  // Spool with separate side plates, a crank, and guides on the line side.
  line(iron,.157,[[0,2.32,0],[0,2.6,.84],[0,3.2,1.27]],true)
  disc(iron,[0,3.2,1.31],1.11,1.16)
  for(const s of [-1,1]){
    disc(g,[s*.64,3.2,1.31],1.29,.22)
    disc(R,[s*.81,3.2,1.31],.85,.16)
    disc(brass,[s*.93,3.2,1.31],.38,.2)
  }
  line(steel,.134,[[1,3.2,1.31],[1.34,3.2,1.31],[1.48,2.28,1.47],[1.82,2.26,1.48]],true)
  disc(R,[2,2.26,1.48],.32,.75,false)
  const guides=[[0,3.8,1.98]]
  for(const h of [5.42,9.4,14.3,19.48,23.81]){
    const r=rad(h),eye=r*.64+.094
    collar(R,h-.21,r+.054,.55,false)
    collar(g,h-.08,r+.071,.14)
    push(new T.TorusGeometry(eye,.066,6,12).rotateX(Math.PI/2).translate(0,h,r+eye),g,true)
    guides.push([0,h,r+eye])
  }
  line(rope,.041,guides)
  group.userData.lineTip=guides.at(-1)
}
function wood(k,held){
  const {loft,collar,line,disc}=k
  const end=held==='shovel'?6.5:held==='axe'?9.27:9.95
  const lean=held==='axe'?-.62:0
  loft(oak,[[-4.54,.41,.52,.15],[-4.32,.64,.83,.11],[-3.85,.69,.84],[-2.52,.54,.68],[-.83,.51,.67],[2.46,.58,.71],[5,.55,.74,lean*.67],[end,.66,.83,lean]])
  for(const i of [-1,1])line(bark,.038,[[.52*i,1.42,.25],[.54*i,2.8,.27],[.49*i,4.92,lean*.66+.32],[.54*i,end-.55,lean+.3]])
  collar(bark,-3.3,.86,1.65,false)
  for(let j=0;j<4;j++)collar(j===3?brass:rope,-3.99+j*.48,.892,.134,j===3)
  if(held==='shovel'){
    // A forged, rolled socket leads into the concave shoulder of the spade.
    loft(iron,[[4.76,.68,.81],[4.95,.76,.87],[6.38,.73,.84],[7.59,1.03,.54,-.14],[9,.58,.29,-.1]],true)
    collar(brass,5.05,.91,.24)
    const blade=[[7.05,2.1,.113,-.35,.8],[7.21,2.74,.171,-.36,.86],[7.58,2.83,.19,-.48,.86],[9.74,2.62,.196,-.61,.88],[10.79,2.16,.152,-.49,.63],[11.6,1.52,.122,-.29,.37]]
    loft(steel,blade,true,'y',28)
    loft(edge,[blade.at(-1),[12.39,.64,.092,-.11,.14],[12.69,.102,.049]],true,'y',28)
    for(const s of [-1,1])line(iron,.176,[[s*.77,7.21,-.25],[s*1.72,7.19,-.06],[s*2.59,7.22,.38]],true)
    loft(steel,[[7.43,.62,.32,-.12],[8.18,.52,.33,-.22],[10.26,.074,.1,-.36]],true)
    line(bark,.39,[[0,-3.92,0],[-1.56,-5.49,0],[-1.44,-6.28,0],[1.44,-6.28,0],[1.56,-5.49,0],[0,-3.92,0]])
  }else{
    const axe=held==='axe',h=axe?8.37:9.12
    collar(iron,h-1.49,.86,.78,true,lean)
    collar(brass,h-1.85,.91,.23,true,lean)
    const body=axe
      ?[[-2.53,.69,.97,h],[-2.38,.88,1.08,h],[-1.31,1.04,1.12,h],[-.42,1.07,1.34,h],[.63,.89,1.18,h],[1.36,.69,1.24,h-.1],[2.22,.55,1.74,h-.43],[3.57,.42,2.43,h-.72]]
      :[[-5.41,.96,.31,h-1.53],[-4.05,.75,.51,h-.87],[-2.32,.72,.66,h-.29],[-1,.98,.88,h],[0,1.06,1.03,h],[1,.93,.9,h],[2.47,.71,.71,h-.28],[4.55,.42,.46,h-1.18]]
    loft(steel,body,true,'z')
    if(axe){
      loft(edge,[body.at(-1),[4.02,.21,2.49,h-.71],[4.24,.085,1.94,h-.64],[4.42,.04,.44,h-.45]],true,'z')
    }else{
      loft(edge,[body.at(-1),[5.58,.24,.27,h-1.84],[6.22,.048,.06,h-2.4]],true,'z')
      loft(edge,[[-6.36,1.19,.055,h-2.27],[-6.09,1.18,.15,h-2],body[0]],true,'z')
    }
    for(const s of [-1,1]){
      disc(iron,[s*1.014,h,lean],.49,.18)
      disc(brass,[s*1.134,h,lean],.292,.12)
    }
  }
}
export function makeEquipment(held='rod',skin='bamboo'){
  if(!ids.has(held)||(held==='rod'&&!skins.has(skin)))return null
  const group=new T.Group(),k=builder(group)
  group.name=held==='rod'?skins.get(skin)+' 낚싯대':ids.get(held)
  group.userData.id=held==='rod'?'rodSkin:'+skin:held
  if(held==='rod')pole(k,skin,group)
  else wood(k,held)
  if(held==='axe'||held==='pick')group.userData.edge=held==='axe'?[0,7.92,4.42]:[0,6.72,6.22]
  k.finish()
  return group
}
