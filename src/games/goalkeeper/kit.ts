import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {type Body} from './anatomy.ts'
import {type Vec,add,sub,mix,unit,len,sides,v} from './constants.ts'

const point=(p:Vec)=>new T.Vector3(p.x,p.y,p.z)
const yAxis=new T.Vector3(0,1,0)
const ink=0x0a1229,white=0xf6fcfa, lime=0x52ffad,green=0x6543ed
// One dynamic batch per athlete. Local Y follows each bone, Z faces the pitch.
export function player(keeper:boolean){
  const mesh=new T.InstancedMesh(new RoundedBoxGeometry(1,1,1,1,.16),
    new T.MeshStandardMaterial({roughness:.81}),120)
  mesh.frustumCulled=false
  mesh.castShadow=mesh.receiveShadow=true
  const o=new T.Object3D(), tint=new T.Color()
  const shirt=keeper?green:0xff3928, trim=keeper?lime:0xffce74
  const skin=keeper?0xb87351:0xe6a071
  const q=new T.Quaternion(), matrix=new T.Matrix4()
  function box(p:Vec,w:number,h:number,d:number,c:number,rotation=q){
    o.position.copy(point(p));o.quaternion.copy(rotation);o.scale.set(w,h,d);o.updateMatrix()
    mesh.setMatrixAt(mesh.count,o.matrix)
    mesh.setColorAt(mesh.count++,tint.setHex(c))
  }
  function bone(a:Vec,b:Vec,w:number,c:number,d=w){
    const line=sub(b,a)
    box(mix(a,b,.5),w,len(line)+.046,d,c,new T.Quaternion().setFromUnitVectors(yAxis,point(unit(line))))
  }
  function draw(body:Body,eye=false){
    mesh.count=0
    const {hip,chest,arms,legs,head}=body
    const Y=point(unit(sub(chest,hip))),Z=point(body.across).cross(Y).normalize(),X=Y.clone().cross(Z)
    q.setFromRotationMatrix(matrix.makeBasis(X,Y,Z))
    const local=(p:Vec,x:number,y:number,z:number)=>add(p,new T.Vector3(x,y,z).applyQuaternion(q))
    if(!eye){
      box(local(hip,0,.04,0),.358,.21,.257,ink)
      box(local(hip,0,.215,0),.372,.228,.247,shirt)
      box(local(chest,0,-.11,0),.448,.327,.266,shirt)
      box(local(chest,0,-.16,.126),.427,.058,.021,trim)
      box(local(chest,.117,-.07,.136),.053,.069,.012,white)
      box(local(chest,0,.046,0),.21,.049,.212,trim)
      box(local(chest,0,.084,0),.144,.1,.142,skin)
      box(head,.248,.29,.244,skin)
      box(local(head,0,.126,-.012),.276,.105,.268,0x211d26)
      box(local(head,0,.05,-.104),.256,.18,.073,0x211d26)
      for(const k of sides){
        box(local(head,k*.129,-.008,0),.037,.074,.044,skin)
        box(local(head,k*.052,.006,.123),.026,.032,.014,ink)
        box(local(head,k*.055,.036,.124),.057,.012,.012,0x36222b)
        box(local(head,k*.086,.156,.02),.11,.066,.213,0x211d26)
        box(local(chest,k*.135,.014,0),.14,.055,.256,trim)
      }
      box(local(head,.024,.093,.115),.151,.056,.047,0x211d26)
      box(local(head,0,-.075,.121),.063,.012,.01,0x814831)
      // Jersey number on the back.
      box(local(chest,0,-.14,-.137),.051,.206,.018,white)
      box(local(chest,-.021,-.055,-.137),.084,.046,.018,white)
      box(local(chest,0,-.247,-.138),.123,.029,.019,white)
    }
    for(const i of [0,1]){
      const k=sides[i], a=arms[i], l=legs[i]
      if(!eye){
        bone(l.joint,mix(l.joint,l.mid,.59),.18,ink,.198)
        bone(mix(l.joint,l.mid,.59),l.mid,.14,skin)
        bone(mix(l.mid,l.end,.105),l.end,.123,keeper?ink:white)
        bone(l.mid,mix(l.mid,l.end,.115),.138,trim)
        const yaw=new T.Quaternion().setFromAxisAngle(yAxis,Math.atan2(body.forward.x,body.forward.z)+k*.115)
        const boot=add(l.end,body.forward,.059)
        box(boot,.143,.142,.275,keeper?0x63ffb1:ink,yaw)
        box(add(boot,v(0,-.061,0)),.15,.04,.284,white,yaw)
        bone(a.joint,mix(a.joint,a.mid,.62),.146,shirt)
        bone(mix(a.joint,a.mid,.62),a.mid,.114,keeper?ink:skin)
        bone(mix(a.joint,a.mid,.58),mix(a.joint,a.mid,.65),.149,trim)
      }
      bone(a.mid,a.end,.106,keeper?ink:skin)
      if(keeper){
        const axis=unit(sub(a.end,a.mid))
        const rot=new T.Quaternion().setFromUnitVectors(yAxis,point(axis))
        const hand=(x:number,y:number,z:number)=>add(a.end,new T.Vector3(x,y,z).applyQuaternion(rot))
        box(hand(0,-.107,0),.146,.072,.133,lime,rot)
        box(a.end,.178,.186,.117,white,rot)
        box(hand(0,-.021,-.056),.126,.078,.021,green,rot)
        box(hand(-k*.088,.007,0),.061,.121,.102,trim,rot)
        for(let j=0;j<4;j++)box(hand((j-1.5)*.043,.096,0),.04,.093-Math.abs(j-1)*.011,.085,white,rot)
      }else box(a.end,.106,.159,.115,skin)
    }
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
  return {mesh,draw}
}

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
