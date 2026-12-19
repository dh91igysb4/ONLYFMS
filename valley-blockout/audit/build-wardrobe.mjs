import {build} from 'esbuild'
import {resolve} from 'node:path'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'

const cwd=import.meta.dirname
const dir=resolve(cwd,'../proof/remaster')
mkdirSync(dir,{recursive:true})
const bundle=await build({
  absWorkingDir:cwd,entryPoints:['dressing.tsx'],write:false,outdir:dir,bundle:true,
  loader:{'.jpg':'dataurl'},format:'iife',minify:true,jsx:'automatic',
  define:{'process.env.NODE_ENV':'"production"'},legalComments:'inline',
})
const output=ext=>bundle.outputFiles.find(f=>f.path.endsWith(ext)).text
const script=output('.js').replaceAll('</script','<\\/script')
const license=readFileSync(resolve(cwd,'../../node_modules/three/LICENSE'),'utf8')
writeFileSync(resolve(dir,'wardrobe.html'),`<!doctype html><html lang="ko">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>펨타듀 밸리 · 3D 옷장</title>
<style>${output('.css')}</style><body><div id="app"></div>
<script>/*${license}*/\n${script}</script></body></html>`)
