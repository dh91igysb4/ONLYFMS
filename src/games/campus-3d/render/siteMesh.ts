import * as THREE from 'three'
import { stairs, flightHeight, walls, type Wall } from './siteGrades.ts'
import type { Terrain } from './data.ts'

type Point = [number,number,number]

// Shared mesh for stone steps, sloping borders and exposed retaining faces.
export function siteMesh(t: Terrain, m: number) {
  const positions: number[] = [], colors: number[] = []
  const c = new THREE.Color()
  function face(color:number, a:Point,b:Point,d:Point,e?:Point) {
    c.setHex(color)
    for(const [x,y,z] of e ? [a,b,d,a,d,e] : [a,b,d]) {
      positions.push(x*m,y*m,z*m)
      colors.push(c.r,c.g,c.b)
    }
  }
  for (const f of stairs) {
    const point = (u:number,v:number,y:number):Point => [f.x+(f.east?u:v),y,f.z+(f.east?v:u)]
    const pitch = f.length/f.steps
    const edge = f.width-2
    for(const v of [0,edge]) {
      face(0xb5afa3,point(0,v,f.from),point(0,v+2,f.from),point(f.length,v+2,f.to),point(f.length,v,f.to))
    }
    for(let i=0;i<=f.steps;i++) {
      const u=i*pitch, a=Math.max(0,u-pitch/2), b=Math.min(f.length,u+pitch/2)
      const h=flightHeight(f,u,2)
      face(i%2?0xcfcac0:0xd3cfc6,point(a,2,h),point(a,edge,h),point(b,edge,h),point(b,2,h))
      if(i<f.steps) {
        const y=flightHeight(f,u+pitch,2), top=Math.max(h,y), bottom=Math.min(h,y)
        face(0xe5e1d9,point(b,2,top),point(b,edge,top),point(b,edge,top-.08),point(b,2,top-.08))
        face(0xa39e93,point(b,2,top-.08),point(b,edge,top-.08),point(b,edge,bottom),point(b,2,bottom))
      }
      for(const v of [2,edge]) for(const s of [a,b]) {
        if(s!==u) face(0x918e88,point(u,v,h),point(s,v,h),point(s,v,flightHeight(f,s,0)))
      }
    }
  }

  // The ends collapse back to the coarse terrain edge, avoiding open seams at corners.
  function section(w:Wall, u:number) {
    const x=w.x+(w.east?u:0), z=w.z+(w.east?0:u)
    const index=(z*t.w+x)/2
    const h=t.heights[index], H=t.heights[index+(w.east?t.w:1)]
    const p=(v:number,y:number):Point=>[x+(w.east?0:v),y,z+(w.east?v:0)]
    const end=u===0||u===w.length
    const a=end?0:.92,b=2-a
    const lip=Math.sign(H-h)*Math.min(.35,Math.abs(H-h)*.25)
    return [p(0,h),p(a,h),p(a+(b-a)*.08,h+lip),p(b-(b-a)*.08,H-lip),p(b,H),p(2,H)]
  }
  for(const w of walls) {
    let prev=section(w,0)
    for(let u=2;u<=w.length;u+=2) {
      const next=section(w,u)
      const shades=[0xb4b1a6,0xd7d2c6,u%12<6?0x908d82:0x928e85,0xd7d2c6,0xb4b1a6]
      for(let i=0;i<5;i++) face(shades[i],prev[i],next[i],next[i+1],prev[i+1])
      prev=next
    }
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide}))
  mesh.castShadow=mesh.receiveShadow=true
  mesh.name='campus-stone'
  return mesh
}
