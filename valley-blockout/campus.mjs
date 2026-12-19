import * as T from 'three'
import {parseMesh} from '../src/games/campus-3d/render/data.ts'
import {detailGeometries} from '../src/games/campus-3d/render/materials.ts'
import body from '../public/campus3d/b-dorm2.bin.gz'
import details from '../public/campus3d/b-dorm2.det.json'
import sign from '../public/campus3d/sign-dorm2.png'

// Keep the exact campus proportions (256 × 80 voxel footprint). The source
// already includes the correction from drawing height to physical height.
export function makeHall(redraw){
  const hall=new T.Group(),origin={x:0,y:0,z:0}
  const data=parseMesh(body.buffer,origin,1)
  const geo=new T.BufferGeometry()
  for(const [key,attr] of [['position',data.positions],['normal',data.normals],['color',data.colors]]){
    geo.setAttribute(key,new T.BufferAttribute(attr,3))
  }
  geo.setIndex(new T.BufferAttribute(data.index,1))
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.85})
  function part(g){
    const mesh=new T.Mesh(g,material)
    mesh.castShadow=mesh.receiveShadow=true
    hall.add(mesh)
  }
  part(geo)
  // Rotate the face, 12 ticks and two hands together about the tower axis.
  // Only this instance changes. At the original angle the eave clips the dial.
  const face=details.findIndex(d=>d.t==='sph')
  const clock=details.slice(face,face+15)
  const shell=details.filter(d=>!clock.includes(d))
  for(const g of detailGeometries(shell,origin,1).values())part(g)
  for(const g of detailGeometries(clock,origin,1).values()){
    g.translate(-241,0,-64).rotateY(T.MathUtils.degToRad(19)).translate(241,0,64)
    part(g)
  }
  const [x,z,bottom,top,w]=details.find(d=>d.t==='img').p
  const tex=new T.TextureLoader().load(sign,redraw)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  const plaque=new T.Mesh(new T.PlaneGeometry(w,top-bottom),new T.MeshBasicMaterial({map:tex,alphaTest:.35}))
  plaque.position.set(x,(bottom+top)/2,z)
  hall.add(plaque)
  hall.visible=false
  return hall
}
