import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import * as T from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

// GLTFExporter uses FileReader for local Blobs in the binary path.
if(!globalThis.FileReader)globalThis.FileReader=class {
  async readAsArrayBuffer(blob){
    this.result=await blob.arrayBuffer()
    this.onloadend()
  }
}
const exporter=new GLTFExporter(),loader=new GLTFLoader()
// Keep materials portable. Bake the enamel and lamp colours into the vertices.
function portable(geo){
  const {position,paint,color,normal}=geo.attributes
  // A zero-area triangle at each tip of the hall ridge has no normal.
  for(let i=0;i<normal.count;i++){
    if(normal.getX(i)===0&&normal.getY(i)===0&&normal.getZ(i)===0)normal.setXYZ(i,0,1,0)
  }
  if(paint)for(let i=0;i<position.count;i++){
    if(paint.getX(i)===1){
      const h=T.MathUtils.smoothstep(position.getY(i),.25,4.4)
      color.setXYZ(i,.026+.038*h,.098+.113*h,.128+.119*h)
    }else if(paint.getX(i)===4)color.setXYZ(i,1,.74,.265)
  }
  for(const key of ['paint','boxEdges','coast','flow','school','fabric','stream'])geo.deleteAttribute(key)
}
function triangles(root){
  let count=0
  root.traverse(m=>{
    if(!m.isMesh)return
    if(m.material.transparent||!m.material.vertexColors||!m.geometry.attributes.color)throw Error(m.name+' color')
    count+=m.geometry.index.count/3
  })
  return count
}
async function save(root,path){
  const bytes=await exporter.parseAsync(root,{binary:true})
  const restored=(await loader.parseAsync(bytes,'')).scene
  const bounds=r=>new T.Box3().setFromObject(r)
  const a=bounds(root),b=bounds(restored)
  if(triangles(root)!==triangles(restored)||a.min.distanceTo(b.min)>.0001||a.max.distanceTo(b.max)>.0001)
    throw Error(path+' GLB round trip')
  writeFileSync(path,new Uint8Array(bytes))
  return path
}
function pack(name,paths){
  execFileSync('zip',['-q','-j','-X',name,...paths])
  console.log('Verified',paths.length,'GLB models in',name)
}
export {portable,triangles,save,pack}
