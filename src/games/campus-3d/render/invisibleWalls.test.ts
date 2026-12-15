import { openLobby } from './lobby.ts'
// 투명벽 검사: 캠퍼스 전체를 3 m 격자로 훑어 자리마다 8방향으로 걸어 보고, 멈춘 곳 앞(몸 폭·키 안, 0.65 m 안)에
// 화면에 그려지는 것(건물 면·진짜 도형·나무 줄기·땅)이 하나도 없으면 투명벽으로 센다. 화면 재질은 모두 앞면만 그리므로(FrontSide) 광선도 앞면만 맞힌다.
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { HEIGHT, R, World, addDetBoxes, addMeshFaces } from './collide.ts'
import { terrainGeometry } from './campusScene.ts'
import { rearMesh } from './rearMesh.ts'
import { siteMesh } from './siteMesh.ts'
import { placeTrees,siteDetails,heightAt, parseMesh, parseTerrain, type DetItem, type Scene } from './data.ts'
import { detailGeometries } from './materials.ts'

const DIR = resolve(__dirname, '../../../../public/campus3d')
const bin = (f: string) => {
  const b = gunzipSync(readFileSync(resolve(DIR, f)))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}

describe.skipIf(!existsSync(resolve(DIR, 'scene.json')))('캠퍼스 걷기 투명벽', () => {
  it('어디서 어느 쪽으로 걸어도 보이는 것 없이 막히는 곳이 없다', () => {
    const scene = JSON.parse(readFileSync(resolve(DIR, 'scene.json'), 'utf8')) as Scene
    const m = scene.voxM
    const terrain = parseTerrain(bin('terrain.bin.gz'), scene.step)
    placeTrees(scene, terrain)
    const W = scene.size[0] * m, H = scene.size[1] * m
    const w = new World(W, H, (x, z) => heightAt(terrain, x / m, z / m) * m)
    const mat = new THREE.MeshBasicMaterial({ side: THREE.FrontSide })
    const vis: THREE.Mesh[] = []
    const meshOf = (pos: ArrayLike<number>, idx: ArrayLike<number>) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1))
      return new THREE.Mesh(g, mat)
    }
    // viewer.ts와 같은 판정 자료
    for (const b of scene.buildings) {
      const raw = bin(`b-${b.art}.bin.gz`)
      const buf = b.art==='main' ? openLobby(raw) : raw
      addMeshFaces(w, buf, b, m)
      const a = parseMesh(buf, b, m)
      vis.push(meshOf(a.positions, a.index))
      if (b.det) {
        const det = siteDetails(b.art, JSON.parse(readFileSync(resolve(DIR, `b-${b.art}.det.json`), 'utf8')) as DetItem[], terrain)
        addDetBoxes(w, det, b, m)
        for (const [, dg] of detailGeometries(det, b, m)) vis.push(new THREE.Mesh(dg, mat))
      }
    }
    for (const [x, y, z, k] of scene.trees) {
      const X = x * m, Z = y * m, Y = z * m
      w.addBox(X - 0.2, X + 0.2, Y - 0.5, Y + (k === 'shrub' ? 1 : k === 'pine' ? 2.6 : 3.4), Z - 0.2, Z + 0.2)
      // foliage.ts 줄기(아래 반지름 0.26, 크기 0.8배 나무도 2.08 m 넘게 선다)
      vis.push(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 2, 9).translate(X, Y + 1, Z), mat))
    }
    w.finish()
    // 실제 화면과 동일한 구멍, 디딤판, 옹벽을 광선으로 검사한다.
    // 지형 전체의 삼각형을 매번 순회하지 않도록 원래 인덱스를 32×32칸씩 묶는다.
    const ground = terrainGeometry(terrain, scene.size, m)
    const index = ground.getIndex()!.array
    const blocks = new Map<number, number[]>()
    for (let i=0;i<index.length;i+=3) {
      const k=index[i]
      const id=Math.floor(k/terrain.w/32)*terrain.w+Math.floor((k%terrain.w)/32)
      if (!blocks.has(id)) blocks.set(id,[])
      blocks.get(id)!.push(k,index[i+1],index[i+2])
    }
    const points=ground.getAttribute('position')
    for (const indices of blocks.values()) {
      const geometry=new THREE.BufferGeometry()
      geometry.setAttribute('position',points)
      geometry.setIndex(indices)
      const box=new THREE.Box3(), v=new THREE.Vector3()
      for (const i of indices) box.expandByPoint(v.fromBufferAttribute(points,i))
      geometry.boundingSphere=box.getBoundingSphere(new THREE.Sphere())
      geometry.boundingBox=box
      vis.push(new THREE.Mesh(geometry,mat))
    }
    if (terrain.refined) vis.push(rearMesh(m),siteMesh(terrain,m))
    for (const o of vis) o.updateMatrixWorld()

    const rc = new THREE.Raycaster()
    const bad: string[] = []
    let stops = 0
    for (let x = 2; x < W; x += 3) for (let z = 2; z < H; z += 3) {
      const s0 = w.spawn(x, z, 0)
      if (!s0) continue
      for (let k = 0; k < 8; k++) {
        const dx = Math.cos((k * Math.PI) / 4), dz = Math.sin((k * Math.PI) / 4)
        const b = { ...s0 }
        for (let i = 0; i < 80; i++) {
          const px = b.x, pz = b.z
          w.step(b, dx * 0.05, dz * 0.05, false, 1 / 60)
          if ((b.x - px) * dx + (b.z - pz) * dz > 0.02 || !b.grounded) continue
          const edge = (b.x <= R + 0.01 && dx < -0.1) || (b.x >= W - R - 0.01 && dx > 0.1) || (b.z <= R + 0.01 && dz < -0.1) || (b.z >= H - R - 0.01 && dz > 0.1)
          if (edge) break
          stops++
          let seen = false
          for (let h = 0.05; h < HEIGHT && !seen; h += 0.1) {
            for (const off of [-R, 0, R]) {
              rc.set(new THREE.Vector3(b.x - dz * off, b.feet + h, b.z + dx * off), new THREE.Vector3(dx, 0, dz))
              rc.far = R + 0.35
              if (rc.intersectObjects(vis, false).length) { seen = true; break }
            }
          }
          if (!seen) bad.push(`(${b.x.toFixed(2)}, ${b.feet.toFixed(2)}, ${b.z.toFixed(2)}) 방향 (${dx.toFixed(2)}, ${dz.toFixed(2)})`)
          break
        }
      }
    }
    expect(stops).toBeGreaterThan(2000) // 막는 판정이 통째로 사라지지 않았는지
    expect(bad).toEqual([])
  }, 120000)
})
