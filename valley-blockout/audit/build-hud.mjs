// Use the same component, game rules and renderer as the site. Substitute only
// the account, network services and position store for this offline demo.
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'

const cwd = import.meta.dirname
const dir = resolve(cwd, '../proof/remaster')
mkdirSync(dir, {recursive:true})
const bundle = await build({
  absWorkingDir:cwd, entryPoints:['hud-review.tsx','profile-review.tsx','fame-review.mjs','weather-review.mjs','depth-review.mjs','docks-review.mjs','season-review.mjs','year-review.tsx'], bundle:true, minify:true,
  write:false, outdir:dir, format:'iife', jsx:'automatic', metafile:true,
  loader:{'.webp':'dataurl','.jpg':'dataurl','.woff2':'dataurl'},
  plugins:[{name:'offline-world', setup(b) {
    b.onResolve({filter:/^(\.\.\/\.\.\/(lib\/api|platform\/(auth\/AuthProvider|world\/(presence|room|hallOfFame)|vault\/api|wallet\/useWallet))|\.\.\/index|\.\/position)\.tsx?$/}, a =>
      /\/fishing\/(Game|GalleryVisit)\.tsx$/.test(a.importer) ? {path:resolve(cwd, 'hud-offline.ts')} : null)
  }}],
  define:{'process.env.NODE_ENV':'"production"'}, legalComments:'inline',
})
if (Object.keys(bundle.metafile.inputs).some(k=>/src\/lib\/api\.ts|supabase-js/.test(k))) throw Error('Unexpected online dependency')
const license = readFileSync(resolve(cwd,'../../node_modules/three/LICENSE'),'utf8')
const fonts = readFileSync(resolve(cwd,'../../src/games/fishing/fonts/Galmuri-OFL.md'),'utf8')
for(const [page,title] of [['year','계절 도감'],['season','사계절 희귀 어종'],['docks','선착장'],['depth','가림 확인'],['weather','날씨와 얼음낚시'],['hud','HUD 체험판 (저장되지 않음)'],['profile','프로필과 명예의 전당 (예시 기록)'],['fame','마을회관 1층 (예시 기록)']]){
  const output = ext => bundle.outputFiles.find(f=>f.path.endsWith('/'+page+'-review'+ext)).text
  writeFileSync(resolve(dir,page+'.html'), `<!doctype html><html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>펨타듀 밸리 · ${title}</title>
<style>/*${fonts}*/\n${output('.css')}</style></head>
<body style="margin:0;background:#182f32"><main id="hud-demo"></main>
<script>/*${license}*/\n${output('.js').replaceAll('</script','<\\/script')}</script></body></html>`)
}
