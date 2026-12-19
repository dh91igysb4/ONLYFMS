// The same item builder and nameplate as the walkable village.
import * as T from 'three'
import { applyTown, drawTown } from '../live-town.mjs'

export function displayStatue(canvas){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.21,1.21,1.28,-1.28,.1,20)
  const key=new T.DirectionalLight(0xffefdb,2.5),rim=new T.DirectionalLight(0xffeabd,2.3)
  key.position.set(-3,5,6);rim.position.set(4,3,-4)
  scene.add(key,rim,new T.HemisphereLight(0xe9f7ff,0xffdfbb,1.62))
  let last,mesh
  function clear(){
    if(!mesh)return
    mesh.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
    scene.remove(mesh)
  }
  function draw(top,angle){
    if(top!==last){
      clear()
      const frame={map:{id:'village'},vault:{top}},item={kind:'monument',name:'동상'}
      const world=applyTown({items:[item]},frame)
      mesh=item.liveBuild(item)
      mesh.userData.item=item
      scene.add(mesh)
      drawTown(world,scene,{value:0},frame)
      last=top
    }
    const a=angle*Math.PI/180
    camera.position.set(.5+5*Math.sin(a),2.25,.5+5*Math.cos(a))
    camera.lookAt(.5,1.02,.5)
    renderer.render(scene,camera)
  }
  return {draw,dispose(){clear();renderer.dispose()}}
}
