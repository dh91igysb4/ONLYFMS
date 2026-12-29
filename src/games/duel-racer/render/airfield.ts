import {
  BoxGeometry, Color, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh,
  MeshBasicMaterial, MeshLambertMaterial, Object3D, type BufferGeometry,
} from 'three'
import type { Course } from '../course/types.ts'

// 주행 가능한 너비 400m는 끝까지 비워 둔다. 건물, 관제탑과 풍력 발전기는 모두 바깥에 있다.
export function createAirfield(course: Course) {
  const root = new Group()
  const edge = course.width[0] / 2
  const length = course.centerline.at(-1)!.z
  const unit = new Object3D()
  const matte = new MeshLambertMaterial()
  const lamps = new MeshBasicMaterial()
  const box = new BoxGeometry()
  const sphere = new IcosahedronGeometry(1, 1)
  const mast = new CylinderGeometry(0.33, 0.6, 1, 10)
  type Piece = [x: number, y: number, z: number, w: number, h: number, d: number, color: string, angle?: number]
  const panels: Piece[] = [], posts: Piece[] = [], shrubs: Piece[] = [], glass: Piece[] = []
  function batch(geometry: BufferGeometry, pieces: Piece[], bright = false) {
    const mesh = new InstancedMesh(geometry, bright ? lamps : matte, pieces.length)
    for (const [i, [x,y,z,w,h,d,c,a]] of pieces.entries()) {
      unit.position.set(x,y,z)
      unit.scale.set(w,h,d)
      unit.rotation.z = a ?? 0
      unit.updateMatrix()
      mesh.setMatrixAt(i, unit.matrix)
      mesh.setColorAt(i, new Color(c))
    }
    root.add(mesh)
    return mesh
  }
  let seed = 175
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const white = '#f9faf0', navy = '#24405b', orange = '#f26322'
  function tower(x: number, z: number) {
    panels.push([x,21,z,9,44,10,white], [x,22,z-5,4,44,0.6,navy],
      [x,43,z,13,4,14,orange], [x,46,z,20,1.1,19,white],
      [x,50,z,17,7,16,navy],[x,54,z,21,1.3,20,white], [x,56,z,11,3,9,white])
    for (let k=-2; k<=2; k++) {
      panels.push([x+4*k,50,z-8.25,0.4,7,0.55,white])
    }
    posts.push([x,64,z,0.5,18,0.5,orange], [x+4,60,z,0.32,8,0.32,navy])
    glass.push([x,73,z,1,1,1,'#ff5f29'])
    for (let i=0; i<5; i++) {
      const a = x + (i - 2) * 43
      panels.push([a,6,z+20,40,14,29,white], [a,13,z+20,42,1,32,navy],
        [a,6,z+5,33,11,0.6,'#42627b'], [a,11,z+4.5,34,1.4,0.5,orange])
      for (let j = -2; j <= 2; j++) panels.push([a + j*6,6,z+4.5,0.5,11,0.25,white])
    }
  }
  const turbines: [number,number,number,number][] = []
  for (const k of [-1,1]) {
    for (let i=0; i<3; i++) tower(k*(edge+135), 530 + 1080*i + 215*k)
    for (let i=0; i<14; i++) {
      const x = k * (edge + 214 + rand()*190)
      const z = 360+i*240+100*rand()
      const h = 58 + rand()*38
      posts.push([x,h/2-1,z,6,h+2,6,white])
      panels.push([x,h,z,5.3,5.2,11,white])
      glass.push([x,h+3,z,1.2,1.2,1.2,'#ff573d'])
      turbines.push([x,h,z-6,rand()*4])
    }
    for (let i=0; i<650; i++) {
      const y = 1.6+rand()*9
      shrubs.push([k*(edge+20+rand()*80),0,rand()*length,y*0.65,y,y*0.75,rand()<0.5?'#3a594c':'#567358'])
    }
    for (let i=0; i<100; i++) {
      const x = k * (edge+6), z = 30*i
      panels.push([x,0.4,z,1,1.2,1,orange])
      glass.push([x,1.2,z,0.95,0.5,0.95,'#ffdd9d'])
      if (i % 5 === 0) {
        posts.push([x,9,z,0.55,19,0.55,navy])
        glass.push([x,18,z,4,1.5,2,'#fffce3'])
      }
    }
  }
  tower(0, length+60)
  const spins: Piece[] = []
  for (const [x,y,z] of turbines) for (let j=0; j<3; j++) spins.push([x,y,z,2.35,34,1,white])
  const batches = [batch(box, panels),batch(mast, posts),batch(sphere, shrubs),batch(box, glass, true)]
  const blades = batch(box, spins)
  function update(t: number) {
    for (const [i,[x,y,z,a]] of turbines.entries()) {
      for (let j=0; j<3; j++) {
        const angle = a + t*0.83 + 2*Math.PI*j/3
        unit.position.set(x-16*Math.sin(angle),y+16*Math.cos(angle),z)
        unit.scale.set(2.25,34,0.95)
        unit.rotation.z = angle
        unit.updateMatrix()
        blades.setMatrixAt(3*i+j,unit.matrix)
      }
    }
    blades.instanceMatrix.needsUpdate = true
  }
  update(0)
  blades.computeBoundingSphere()
  return { root, update, dispose() {
    root.clear()
    for (const o of [...batches,blades,matte,lamps,box,mast,sphere]) o.dispose()
  } }
}
