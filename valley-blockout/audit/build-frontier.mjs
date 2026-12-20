import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const {outputFiles}=await build({entryPoints:['audit/frontier-review.mjs'],bundle:true,minify:true,write:false,
  loader:{'.png':'dataurl','.jpg':'dataurl','.webp':'dataurl'},plugins:[{name:'review',setup(b){
    b.onLoad({filter:/fishing\/regions\.ts$/},a=>({loader:'ts',contents:readFileSync(a.path,'utf8')
      .replace(/(gorge|cape|floe): false/g,'$1: true')}))
    if(process.env.BASELINE)b.onLoad({filter:/shipwright\.mjs$/},()=>({contents:readFileSync(process.env.BASELINE,'utf8')}))
  }}]})
mkdirSync('proof/remaster',{recursive:true})
writeFileSync('proof/remaster/'+(process.env.BASELINE?'before':'frontier')+'.html',`<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>펨타듀 밸리 · 북쪽 물길</title>
<style>*{box-sizing:border-box}body{margin:0;background:#10253a;color:#ffefcf;font:16px system-ui}canvas{display:block}nav{max-width:96%;overflow-x:auto;white-space:nowrap;display:flex;position:fixed;top:12px;left:2%;gap:6px}a{font-size:14px;padding:7px 12px;background:#13283ceb;border-radius:16px;color:#ffecca;text-decoration:none}dialog::backdrop{background:#071528cc}button{padding:6px 12px;border:0;background:#ffcf75;border-radius:8px;cursor:pointer}a.active{background:#ffce75;color:#102137}</style>
<body><nav></nav><canvas></canvas><script>onerror=(m,s,l,c,e)=>document.body.innerText=m+' '+e?.stack</script>
<script>${outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script')}</script>`)
