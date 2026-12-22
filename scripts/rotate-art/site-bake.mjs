// Reuse the same 2-voxel survey and grade corrections as the walking scene.
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'

const work = resolve(process.argv[2] || '/tmp/gs')
const { outputFiles } = await build({
  stdin: {
    contents: "export { parseTerrain } from './src/games/campus-3d/render/data.ts'; export { fitStudyLanding } from './src/games/campus-3d/render/siteDetail.ts'",
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, platform: 'node', format: 'cjs',
})
const api = {}
new Function('module', 'require', outputFiles[0].text)(api, createRequire(import.meta.url))
const { parseTerrain } = api.exports
const raw = Uint8Array.from(gunzipSync(readFileSync('public/campus3d/terrain.bin.gz')))
const terrain = parseTerrain(raw.buffer, 2)
if (!terrain.refined || !terrain.heights.every(Number.isFinite)) throw new Error('Expected a refined campus grid')
api.exports.fitStudyLanding(terrain)
mkdirSync(work, { recursive: true })
const path = join(work, 'site-heights.f32')
writeFileSync(path, terrain.heights)
console.log(path, terrain.w, terrain.h)
