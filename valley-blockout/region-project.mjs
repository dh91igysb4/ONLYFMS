import {rememberTerrain} from './watershed.mjs'
import * as T from 'three'
import {regionShape} from './region-shape.mjs'

// Apply the same graded map to the ground and its fixtures. The roadbed
// has zero shear so even merged bridge boards stay rigid here.
export function projectRegion(scene,world,coast){
  const shape=regionShape(world.id)
  if(['gorge','cape','floe','river','lake','summit','swamp','island','tideflat','farm','crescent','twin'].includes(world.id))
    rememberTerrain(world,coast.geometry,shape)
  if(!shape)return
  const matrix=new T.Matrix4()
  const remodel=new Set()
  for(const m of scene.children){
    if(m.isInstancedMesh){
      for(let i=0;i<m.count;i++){
        m.getMatrixAt(i,matrix)
        const a=matrix.elements
        const [u,v]=shape.point(a[12],a[14])
        matrix.setPosition(u,a[13],v)
        m.setMatrixAt(i,matrix)
      }
      m.boundingSphere=null
    }else if(m===coast||m===coast.userData.detail||m.userData.terrain){
      const g=m.geometry
      if(remodel.has(g))continue
      remodel.add(g)
      const p=g.attributes.position
      for(let i=0;i<p.count;i++){
        const [u,v]=shape.point(p.getX(i),p.getZ(i))
        p.setX(i,u);p.setZ(i,v)
      }
      g.computeVertexNormals()
      g.computeBoundingBox();g.computeBoundingSphere()
    }else{
      const a=m.userData.item
      const x=a?a.x+a.w*.5:m.position.x,z=a?a.z+a.d*.5:m.position.z
      const [u,v]=shape.point(x,z)
      m.position.x+=u-x
      m.position.z+=v-z
    }
  }
}
