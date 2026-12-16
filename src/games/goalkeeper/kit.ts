import * as T from "three"
export {player} from "./athlete.ts"

// Stitch pattern is defined in object space so the ball has no UV seam.
export function football(){
  const geo=new T.IcosahedronGeometry(.11,9)
  const p=geo.getAttribute('position'),colors=[]
  const centers=new T.IcosahedronGeometry(1,0)
  const base=centers.getAttribute('position')
  const dirs:T.Vector3[]=[]
  for(let i=0;i<base.count;i++){
    const n=new T.Vector3().fromBufferAttribute(base,i)
    if(dirs.every(d=>d.dot(n)<.999))dirs.push(n)
  }
  centers.dispose()
  for(let j=0;j<p.count;j+=3){
    const n=new T.Vector3()
    for(let i=0;i<3;i++)n.add(new T.Vector3().fromBufferAttribute(p,j+i))
    n.normalize()
    const f=Math.max(...dirs.map(d=>d.dot(n)))
    const color=new T.Color(f>.954?0x142040:f>.927?0xff6432:0xfffff5)
    for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const ball=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.52}))
  ball.castShadow=true
  return ball
}
