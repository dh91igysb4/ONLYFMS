import * as T from 'three'
import {surface,cells} from './layout.mjs'
import {workshop} from './hall.mjs'
import {landscapePaint} from './coast-paint.mjs'
import {randomStream} from './scenery.mjs'
import {canopyWind,sprout} from './flora-sculpt.mjs'

const {sin,cos,PI}=Math
const lawn=new Set(['grass','high'])
const blades=[0x598a49,0x609649,0x7ca644,0x9bb859,0xb6cc62]
const fern=[0x316746,0x387444,0x559744,0x78b352]
const leaves=[0xd79548,0x9b9939,0xc2ac51,0x91a944,0xdba35b,0xebbf71]

// Ground-cover prototypes have their root at zero. Ferns are limited to the
// feet of tall trees; the shorter blades follow patches across the meadow.
function vergePlant(kind,rand){
  const k=workshop()
  if(kind==='fern'){
    for(let j=0;j<7;j++){
      const a=j*2.4,l=.29+rand()*.22,rise=.47+rand()*.62
      const color=fern[j%4]
      sprout(k,color,0,-.018,0,a,rise,l,.068,.3*sin(a),true)
      for(const side of [-1,1]){
        const d=l*.43*cos(rise)-l*.046
        sprout(k,color,sin(a)*d,l*.43*sin(rise),cos(a)*d,
          a+side*.536,rise*.56,l*.436,.059,-side*.19,true)
      }
    }
  }else if(kind==='litter'){
    for(let j=0;j<9;j++){
      const a=j*2.4,d=rand()*.35
      sprout(k,leaves[j%6],d*cos(a),.016,d*sin(a),a,.013,.083+rand()*.095,.045)
    }
  }else{
    for(let j=0;j<12;j++){
      const a=j*2.4,d=rand()*.293
      sprout(k,blades[j%5],d*cos(a),-.023,d*sin(a),a,
         .55+rand()*.938,.117+rand()*.174,.029+rand()*.017,.42*sin(j),true)
    }
  }
  return landscapePaint(k.finish(kind),true)
}

export function villageVerge(scene,world,time){
  const {items,tiles}=world,w=tiles[0].length
  const rand=randomStream(31491),occupied=new Set()
  const patches={grass:[],fern:[],litter:[]}
  for(const a of items)for(const [x,z] of cells(a))occupied.add(z*w+x)
  function place(kind,x,z,r){
    const u=Math.floor(x),v=Math.floor(z)
    if(!lawn.has(tiles[v]?.[u])||occupied.has(v*w+u))return
    // A root lies on the flat part of its bank, clear of the actual slope.
    if((x-u<.26&&!lawn.has(tiles[v][u-1]))||(x-u>.74&&!lawn.has(tiles[v][u+1])))return
    if((z-v<.32&&!lawn.has(tiles[v-1]?.[u]))||(z-v>.68&&!lawn.has(tiles[v+1]?.[u])))return
    const m=new T.Matrix4().makeRotationY(rand()*2*PI).scale(new T.Vector3(r,r,r))
    patches[kind].push(m.setPosition(x,surface(world,u,v),z))
  }
  for(const item of items){
    if(item.kind!=='tree'&&item.kind!=='oak')continue
    const x=item.x+item.w*.5,z=item.z+item.d*.5
    const d=item.kind==='oak'?1.85:.71
    for(let j=0;j<8;j++){
      const a=j*2.4+rand()*.69,r=d+rand()*.642
      place(j%2?'litter':'fern',x+sin(a)*r,z+cos(a)*r,.56+rand()*.463)
    }
  }
  for(let i=0;i<tiles.length*w*.48;i++){
    const x=rand()*w,z=rand()*tiles.length
    const light=sin(.78*x+.37*z)+.57*cos(1.3*z-.51*x)
    if(light<-.41)continue
    for(let j=0;j<4;j++){
      const a=j*2.4,d=.11+.124*j
      place('grass',x+d*sin(a),z+d*cos(a),.313+.514*rand()+.156*light)
    }
  }
  for(const [kind,points] of Object.entries(patches)){
    if(!points.length)continue
    const src=vergePlant(kind,rand)
    if(kind!=='litter')canopyWind(src.material,time,true)
    const batch=new T.InstancedMesh(src.geometry,src.material,points.length)
    batch.name=kind
    batch.receiveShadow=true
    points.forEach((matrix,i)=>batch.setMatrixAt(i,matrix))
    scene.add(batch)
  }
}
