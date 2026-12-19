import * as T from 'three'

const {sin,cos,PI}=Math

// Three intersecting fans share one draw call. The brightest part is inside
// the light and the edges dissolve gradually into the air above the water.
export function lighthouseBeam(mesh,motion,lamp){
  const points=[],colors=[],indices=[]
  function fan(angle,cross){
    const base=points.length/3
    for(let i=0;i<=30;i++)for(let j=0;j<=12;j++){
      const t=i/30,u=j/6-1
      const r=.318+1.28*t
      const alpha=(1-u*u)**2*(1-t)**1.44*(cross?.223:.48)
      if(cross)points.push(r*u*cos(angle),r*u*sin(angle),.74+t*6.78)
      else points.push(.55*u,.51*(t*2-1),.836)
      colors.push(1,.72,.316,alpha)
      if(i&&j){
        const n=base+i*13+j
        indices.push(n-14,n-13,n,n-14,n,n-1)
      }
    }
  }
  for(let i=0;i<4;i++)fan(i*PI/4,true)
  fan(0,false)
  // Warm the entire lantern, including the side facing away from the lens.
  const offset=points.length/3
  for(let j=0;j<5;j++)for(let i=0;i<=32;i++){
    const a=i*PI/16
    points.push(.833*cos(a),-.412+.206*j,.833*sin(a))
    colors.push(1,.66,.197,[0,.3,.57,.3,0][j])
    if(i&&j){
      const k=offset+j*33+i
      indices.push(k-34,k-33,k,k-34,k,k-1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  g.setIndex(indices)
  const mat=new T.MeshBasicMaterial({transparent:true,blending:T.AdditiveBlending,vertexColors:true,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false})
  const beam=new T.Mesh(g,mat)
  beam.name='등대 회전 광선'
  beam.position.set(1.5,5.435,1.5)
  mesh.add(beam)
  motion.push(t=>{
    const angle=t/.7
    beam.rotation.set(.065,angle,0,'YXZ')
    lamp.position.set(1.5+sin(angle)*.941,5.435,1.5+cos(angle)*.941)
  })
}

// Soft particles with the same three 1.6 s plumes as the original spring.
// The texture is a radial alpha mask. All the wisps share one point batch.
export function hotMist(mesh,motion){
  const side=32,alpha=new Uint8Array(side*side*4)
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const d=((x+.5)/side*2-1)**2+((y+.5)/side*2-1)**2
    alpha.set([255,255,255,255*Math.max(0,1-d)**2.4],(y*side+x)*4)
  }
  const mask=new T.DataTexture(alpha,side,side)
  mask.colorSpace=T.SRGBColorSpace
  mask.magFilter=mask.minFilter=T.LinearFilter
  mask.needsUpdate=true
  const n=36,pos=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
  const tint=new T.BufferAttribute(new Float32Array(n*4),4).setUsage(T.DynamicDrawUsage)
  const g=new T.BufferGeometry()
  g.setAttribute('position',pos);g.setAttribute('color',tint)
  const mat=new T.PointsMaterial({size:2.11,map:mask,transparent:true,depthWrite:false,vertexColors:true})
  mat.addEventListener('dispose',()=>mask.dispose())
  const fog=new T.Points(g,mat)
  fog.name='온천 수증기'
  fog.position.set(2,.594,1.5)
  fog.frustumCulled=false
  mesh.add(fog)
  motion.push(t=>{
    for(let i=0;i<n;i++){
      const k=i%3,a=(t/1.6+k/3+Math.floor(i/3)/12)%1
      const curl=sin(2*t+7*a+3*k),u=sin(PI*a)
      const drift=.3*a*a+.115*curl+.038*sin(9*a+5*k)
      pos.setXYZ(i,(k-1)*.48+drift,.03+1.48*a,.248*sin(k*3+.83)+.149*cos(6*a-t+k))
      tint.setXYZW(i,.88,.985,1,.22*u**.74*(1.35-a)*(.79+.25*cos(4*PI*a-3*t+k)))
    }
    pos.needsUpdate=tint.needsUpdate=true
  })
}
