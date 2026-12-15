import { lobbyDoors, openLobby } from './lobby.ts'
import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Raycaster, Vector3 } from 'three'
import { World, addDetBoxes, addMeshFaces } from './collide.ts'
import { parseTerrain, heightAt, siteDetails, placeTrees, type Scene } from './data.ts'
import { stairs, walls } from './siteGrades.ts'
import { siteMesh } from './siteMesh.ts'

const raw = gunzipSync(readFileSync(resolve(__dirname, '../../../../public/campus3d/terrain.bin.gz')))
const terrain = parseTerrain(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength) as ArrayBuffer,2)
const h = (x:number,z:number) => heightAt(terrain,x,z)
const mesh = siteMesh(terrain,1)
const ray = new Raycaster()
const m = 3.5/16

it.each(stairs)('$name 계단과 경사면의 렌더링 높이가 실제 발 위치와 일치한다',f=>{
  for (let u=.12;u<f.length;u+=.37) {
    for (const v of [1, f.width/2, f.width-1]) {
      const x=f.x+(f.east?u:v),z=f.z+(f.east?v:u)
      ray.set(new Vector3(x,30,z),new Vector3(0,-1,0))
      expect(ray.intersectObject(mesh)[0].point.y).toBeCloseTo(h(x,z),4)
    }
  }
})

it.each(stairs)('$name 계단 중심선을 양방향으로 걸을 수 있다', f=>{
  const w = new World(1344*m,1120*m,(x,z)=>h(x/m,z/m)*m)
  w.finish()
  for (const dir of [-1,1]) {
    const u=dir===1?0:f.length
    const x=f.x+(f.east?u:f.width/2), z=f.z+(f.east?f.width/2:u)
    const body=w.spawn(x*m,z*m,0)!
    for (let i=0;i<f.length*5;i++) w.step(body,f.east?dir*m/5:0,f.east?0:dir*m/5,false,1/60)
    expect((f.east?body.x:body.z)/m).toBeCloseTo((f.east?x:z)+dir*f.length,3)
  }
})

it('교문·창조관·연구센터 경사로에는 수직 단차가 없다',()=>{
  for (const [x,z,dx,dz,n] of [[872,798,0,1,296],[990,200,1,0,98],[356,784,0,1,206]]) {
    for(let i=1;i<=n;i++) {
      const a=h(x+dx*(i-1),z+dz*(i-1)), b=h(x+dx*i,z+dz*i)
      expect(Math.abs(a-b)).toBeLessThan(.4)
    }
  }
})

it('옹벽 양쪽 면과 지도 높이가 이어진다',()=>{
  for(const wall of walls) {
    for(let u=2;u<wall.length;u+=2) for(const v of [.4,1.6]) {
      const x=wall.x+(wall.east?u:v),z=wall.z+(wall.east?v:u)
      ray.set(new Vector3(x,30,z),new Vector3(0,-1,0))
      expect(ray.intersectObject(mesh)[0].point.y).toBeCloseTo(h(x,z),4)
    }
  }
})

it.each([702.5,718.5])('본관 뒤 계단에서 후문 x=%d까지 경사로로 접근한다',x=>{
  const world=new World(1344*m,1120*m,(a,b)=>h(a/m,b/m)*m)
  addDetBoxes(world,siteDetails('main',[],terrain),{x:581,y:535.2,z:-26},m)
  lobbyDoors(world,m)
  world.finish()
  const body=world.spawn(705*m,542*m,0)!
  for(let i=0;i<25;i++) world.step(body,0,.2*m,false,1/60)
  for(let i=0;i<100;i++) world.step(body,(x-705)*m/100,0,false,1/60)
  for(let i=0;i<70;i++) world.step(body,0,.2*m,false,1/60)
  expect(body.x/m).toBeCloseTo(x,2)
  expect(body.z/m).toBeGreaterThan(556)
  expect(body.z/m).toBeLessThan(559)
  expect(h(x,body.z/m)).toBeCloseTo(-26)
})

it.each([1,-1])('앞마당과 계단 상단 사이를 점프 없이 걷는다 (%i)',dir=>{
  const w=new World(1344*m,1120*m,(a,b)=>h(a/m,b/m)*m)
  const path=(file:string)=>resolve(__dirname,'../../../../public/campus3d',file)
  const at={x:581,y:535.2,z:-26}
  const bytes=gunzipSync(readFileSync(path('b-main.bin.gz')))
  addMeshFaces(w,openLobby(Uint8Array.from(bytes).buffer),at,m)
  addDetBoxes(w,siteDetails('main',JSON.parse(readFileSync(path('b-main.det.json'),'utf8')),terrain),at,m)
  const controller=lobbyDoors(w,m)
  w.finish()
  const start=dir===1?488:659, end=dir===1?659:488
  const body=w.spawn(702.5*m,start*m,0)!
  for(let i=0;i<Math.abs(end-start)*5;i++){
    controller.update(body,1/60)
    w.step(body,0,dir*.2*m,false,1/60)
  }
  expect(body.z/m).toBeCloseTo(end,2)
  for(let i=0;i<90;i++)controller.update(body,1/60)
  expect(controller.doors.every(d=>d.open===0)).toBe(true)
})

it.each([918, 922])('연구센터 동쪽 길에서 열린 층까지 왕복한다 (z=%i)',z=>{
  const w=new World(1344*m,1120*m,(x,y)=>h(x/m,y/m)*m)
  const bytes=gunzipSync(readFileSync(resolve(__dirname,'../../../../public/campus3d/b-research.bin.gz')))
  addMeshFaces(w,Uint8Array.from(bytes).buffer,{x:144,y:800,z:-79},m)
  const items=JSON.parse(readFileSync(resolve(__dirname,'../../../../public/campus3d/b-research.det.json'),'utf8'))
  addDetBoxes(w,siteDetails('research',items,terrain),{x:144,y:800,z:-79},m)
  w.finish()
  const body=w.spawn(340*m,z*m,0)!
  for(const dir of [-1,1]){
    for(let i=0;i<160;i++) w.step(body,dir*.2*m,0,false,1/60)
    expect(body.x/m).toBeCloseTo(dir<0?308:340,2)
    expect(body.feet/m).toBeCloseTo(dir<0?-37:-41.5,2)
  }
})

it.each([
  {art:'main',at:{x:581,y:535.2,z:-26},points:[[843,694,-38],[843,677,-38],[868,677,-38],[871,669,-38],[887,669,-38],[889,677,-38],[914,677,-38],[914,694,-38]]},
  {art:'research',at:{x:144,y:800,z:-79},points:[[239,900,-48],[265,862,-39],[302,832,-39.5]]},
  {art:'dining',at:{x:488,y:388,z:-18},points:[[540,586,-28.25],[540,540,-18]]},
  {art:'library',at:{x:444,y:596.2,z:-28.3},points:[[558,668,-28.25],[538,668,-28.25]]},
  {art:'study',at:{x:607.2,y:252,z:-5},points:[[724,350,10],[695,350,12]]},
])('$art 현관 계단과 연결로를 왕복한다',({art,at,points})=>{
  const w=new World(1344*m,1120*m,(x,y)=>h(x/m,y/m)*m)
  const path=(ext:string)=>resolve(__dirname,'../../../../public/campus3d/b-'+art+ext)
  addMeshFaces(w,Uint8Array.from(gunzipSync(readFileSync(path('.bin.gz')))).buffer,at,m)
  addDetBoxes(w,siteDetails(art,JSON.parse(readFileSync(path('.det.json'),'utf8')),terrain),at,m)
  w.finish()
  const [x,z,y]=points[0]
  const body={x:x*m,z:z*m,feet:y*m,vy:0,grounded:true}
  for(const [X,Z,Y] of [...points.slice(1),...points.slice(0,-1).reverse()]){
    const dx=X*m-body.x,dz=Z*m-body.z,n=Math.ceil(Math.hypot(dx,dz)/(.16*m))
    for(let i=0;i<n;i++)w.step(body,dx/n,dz/n,false,1/60)
    for(let i=0;i<30;i++)w.step(body,0,0,false,1/60)
    expect(body.x/m).toBeCloseTo(X,2)
    expect(body.z/m).toBeCloseTo(Z,2)
    expect(body.feet/m).toBeCloseTo(Y,1)
  }
})

// 오프라인 걷기 미리보기와 같은 경로. 도착점마다 방향을 바꿔 역방향도 검사한다.
it('전체 건물과 수목이 있는 장면에서 본관과 학습관 사이를 왕복한다',()=>{
  const path=(file:string)=>resolve(__dirname,'../../../../public/campus3d',file)
  const json=(file:string)=>JSON.parse(readFileSync(path(file),'utf8'))
  const scene:Scene=json('scene.json')
  placeTrees(scene,terrain)
  const w=new World(1344*m,1120*m,(x,z)=>h(x/m,z/m)*m)
  for(const b of scene.buildings){
    const bytes=Uint8Array.from(gunzipSync(readFileSync(path('b-'+b.art+'.bin.gz')))).buffer
    addMeshFaces(w,b.art==='main'?openLobby(bytes):bytes,b,m)
    if(b.det)addDetBoxes(w,siteDetails(b.art,json('b-'+b.art+'.det.json'),terrain),b,m)
  }
  for(const [x,z,y] of scene.trees)w.addBox(x*m-.2,x*m+.2,y*m-.5,y*m+3.4,z*m-.2,z*m+.2)
  const controller=lobbyDoors(w,m)
  w.finish()
  const body=w.spawn(702.5*m,659*m,0)!
  for(const [x,z] of [[702.5,488],[712,451],[712,350],[695,350],[712,350],[712,451],[702.5,488],[702.5,659],
    // 두 번째 출입구는 앞·뒤 문 중심이 4복셀 다르다.
    [723,659],[723,610],[718.5,582],[718.5,546],[718.5,582],[723,610],[723,659]]){
    const dx=x*m-body.x,dz=z*m-body.z,n=Math.ceil(Math.hypot(dx,dz)/.05)
    for(let i=0;i<n;i++){
      controller.update(body,1/60)
      w.step(body,dx/n,dz/n,false,1/60)
    }
    expect(body.x/m,'x at '+z).toBeCloseTo(x,2)
    expect(body.z/m,'z at '+x).toBeCloseTo(z,2)
  }
})
