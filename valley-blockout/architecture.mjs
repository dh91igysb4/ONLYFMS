// Geometry in local facade space. All pieces are baked into the parent mesh,
// including curved profiles, so joinery never costs a separate draw call.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'

const axisX=new T.Vector3(1,0,0)
const front=new T.Quaternion().setFromAxisAngle(axisX,Math.PI/2)
const wood=0xad6032,oak=0xca823d,ink=0x593226,honey=0xe8af65
export function joinery(tools,quality){
  const {box,piece}=tools
  const master=quality==='master',far=quality==='far'

  function eased(color,x,y,z,w,h,d,r,finish=0){
    if(far)return box(color,x,y,z,w,h,d)
    const geom=new RoundedBoxGeometry(w,h,d,master?3:1,r)
    piece(mergeVertices(geom.deleteAttribute('uv')),color,x,y,z,1,1,1,undefined,finish)
  }

  // The sampler describes a surface in facade coordinates. The compact mesh
  // and the export are evaluated from the same profile at different density.
  function patch(color,cols,rows,point,reverse=false,finish=0,shade){
    const pos=[],indices=[]
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      pos.push(...point(i/cols,j/rows,i,j))
      if(!i||!j)continue
      const d=pos.length/3-1,a=d-cols-2,b=a+1,c=d-1
      if(reverse)indices.push(a,c,b,b,c,d)
      else indices.push(a,b,c,b,d,c)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setIndex(indices)
    g.computeVertexNormals()
    piece(g,color,0,0,0,1,1,1,undefined,finish,shade?(i=>shade(i%(cols+1),Math.floor(i/(cols+1)))):null)
  }

  // Turned parts use a radius/height section from bottom to top.
  function turned(color,x,y,z,section,sides,finish=0,faceOut=false){
    const profile=section.map(([r,h])=>new T.Vector2(r,h))
    const mesh=new T.LatheGeometry(profile,master?sides*2:far?Math.max(5,sides>>1):sides)
    piece(mesh,color,x,y,z,1,1,1,faceOut?front:undefined,finish)
  }
  function sweep(color,points,radius,finish=0,sides=5){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    const tube=new T.TubeGeometry(curve,(points.length-1)*(master?4:1),radius,master?sides*2:sides)
    piece(tube,color,0,0,0,1,1,1,undefined,finish)
  }
  // Eight mitres per ring keep the moulding substantial from grazing angles.
  // Local z is the back of the frame, with a single opaque inset pane.
  function sash(x,y,z,w,h,cols,rows,glass,small=false){
    const f=Math.min(1,Math.min(w,h)*2.18),b=.078*f,thick=(small?.076:.113)*f
    if(far){
      box(ink,x,y,z+thick*.39,w+.13,h+.13,thick*.83)
      box(glass,x,y,z+thick*.87,w,h,.021)
      if(cols>1)box(wood,x,y,z+thick,.047,h,.03)
      if(rows>1)box(wood,x,y,z+thick,w,.047,.03)
      return
    }
    const contour=[[b,0],[b,.68],[b*.74,.98],[b*.28,1],[0,.63],[0,.25]]
    const corners=[[-1,-1,1,0],[1,-1,-1,0],[1,-1,0,1],[1,1,0,-1],
      [1,1,-1,0],[-1,1,1,0],[-1,1,0,-1],[-1,-1,0,1]]
    patch(wood,8,contour.length-1,(_,v,i,j)=>{
      const [r,d]=contour[j],[a,c,u,t]=corners[i%8],fillet=f*.015+r*.33
      return [x+a*(w/2+r)+u*fillet,y+c*(h/2+r)+t*fillet,z+d*thick]
    },false,3)
    box(ink,x,y,z+thick*.124,w+.015,h+.015,thick*.33)
    box(glass,x,y,z+thick*.341,w+.003,h+.003,thick*.112)
    const bar=f*(small?.031:.04)
    for(let i=1;i<cols;i++)box(ink,x+w*(i/cols-.5),y,z+thick*.54,bar,h,thick*.34)
    for(let j=1;j<rows;j++)box(ink,x,y+h*(j/rows-.5),z+thick*.574,w,bar,thick*.36)
    if(!small){
      box(oak,x,y-h/2-b*.68,z+.061,w+.22,b*1.17,.194)
      box(honey,x,y-h/2-b*.39,z+.088,w+.252,b*.46,.173)
      box(ink,x,y+h/2+b*.72,z+.04,w+.197,b*.81,.143)
    }
  }

  // Curved forged pulls stand off the door by the thickness of both feet.
  function pull(x,y,z,scale=1){
    if(far)return
    const brass=0xf5b742
    for(const s of [-1,1])box(ink,x,y+s*.097*scale,z,.064*scale,.061*scale,.036)
    sweep(brass,[-1,-.87,0,.87,1].map(t=>[x,y+t*.097*scale,z+scale*(.007+.052*Math.sqrt(1-t**6))]),.02*scale,7,7)
  }
  // Relief has a swept belly, forked tail and a carved gill, legible even
  // without the gold finish. The central axis of the fish points east.
  function fishRelief(x,y,z,s,c=0xffc039){
    if(far){
      tools.leaf(c,x,y,z,.61*s,.263*s,.12*s)
      tools.leaf(c,x-.531*s,y,z,.146*s,.223*s,.066*s)
      return
    }
    const shape=new T.Shape()
    shape.moveTo(.59,0)
    shape.bezierCurveTo(.31,.305,-.08,.314,-.413,.064)
    shape.lineTo(-.7,.212);shape.lineTo(-.618,0);shape.lineTo(-.7,-.212);shape.lineTo(-.413,-.064)
    shape.bezierCurveTo(-.147,-.293,.31,-.31,.59,0)
    const g=new T.ExtrudeGeometry(shape,{depth:.066,bevelSegments:master?4:1,
      curveSegments:master?18:7,bevelThickness:.021,bevelSize:.022})
    piece(g,c,x,y,z,s,s,s,undefined,7)
    const eye=new T.CylinderGeometry(.037,.053,.027,master?16:8)
    piece(eye,ink,x+.369*s,y+.061*s,z+.096*s,s,s,s,front)
    sweep(ink,[[x+.185*s,y+.142*s,z+.085*s],[x+.117*s,y,z+.086*s],
      [x+.167*s,y-.129*s,z+.085*s]],.017*s)
  }
  return {eased,patch,turned,sweep,sash,pull,fishRelief,master,far}
}
