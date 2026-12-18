// Blender용 본관 바탕. 게임과 같은 좌표 변환 및 상세 도형 삼각분할을 사용한다.
import { build } from 'esbuild'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createRequire } from 'node:module'

const { outputFiles } = await build({
  stdin: { contents: `export {parseMesh} from './data.ts'
    export {detailGeometries} from './materials.ts'`, resolveDir: 'src/games/campus-3d/render' },
  bundle: true, write: false, platform: 'node', format: 'cjs',
})
const api = {}
new Function('module', 'require', outputFiles[0].text)(api, createRequire(import.meta.url))
const { parseMesh, detailGeometries } = api.exports
const read = name => readFileSync('public/campus3d/' + name)
const { voxM, buildings } = JSON.parse(read('scene.json'))
const main = buildings.find(b=>b.id===(process.env.CAMPUS_ORIGIN || 'main'))
const site = process.env.CAMPUS_ORIGIN === 'site'
const parts = []
function add(id,mat,pos,color,index) {
  const triangles = []
  for (let i=0; i<index.length; i+=3) {
    const points = []
    for (let j=i; j<i+3; ++j) {
      const k = index[j]*3
      points.push([pos[k],-pos[k+2],pos[k+1]].map(v=>+v.toFixed(5)))
    }
    triangles.push([points,Array.from(color.slice(index[i]*3,index[i]*3+3),v=>+v.toFixed(5))])
  }
  parts.push({id,mat,triangles})
}
const ids = site ? buildings.map(b=>b.id).filter(id=>!['main','dorm1'].includes(id)) : [main.id, ...process.argv.slice(3)]
for (const id of ids) {
  const b = buildings.find(b=>b.id===id)
  const origin = site ? b : {x:b.x-main.x,y:b.y-main.y,z:b.z-main.z}
  const raw = gunzipSync(read('b-'+b.art+'.bin.gz'))
  const mesh = parseMesh(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),origin,voxM)
  for (const {mat,start,count} of mesh.groups) {
    add(id,mat,mesh.positions,mesh.colors,mesh.index.slice(start,start+count))
  }
  const path='b-'+b.art+'.det.json'
  if (!existsSync('public/campus3d/'+path)) continue
  const details = JSON.parse(read(path)).filter(d=>!(site && id==='study' && d.t==='box' && d.p[0]===113.1 && d.p[1]===281))
  for (const [mat,g] of detailGeometries(details,origin,voxM)) {
    const {position,color}=g.attributes
    add(id,mat,position.array,color.array,Array.from({length:position.count},(_,i)=>i))
  }
}
writeFileSync(process.argv[2],JSON.stringify(parts))
