import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
const cwd=import.meta.dirname,dir=resolve(cwd,'../proof/remaster')
mkdirSync(dir,{recursive:true})
const result=await build({absWorkingDir:cwd,entryPoints:['fishing-review.mjs'],bundle:true,
  write:false,format:'iife',minify:true,legalComments:'none'})
const page=readFileSync(resolve(cwd,'fishing.html'),'utf8')
const license=readFileSync(resolve(cwd,'../../node_modules/three/LICENSE'),'utf8')
const sheet=readFileSync(resolve(cwd,'catch-tiles.jpg')).toString('base64')
const frontier=readFileSync(resolve(cwd,'frontier-tiles.jpg')).toString('base64')
writeFileSync(resolve(dir,'fishing.html'),page.replace('/* sheet */','data:image/jpeg;base64,'+sheet)
  .replace('/* frontier */','data:image/jpeg;base64,'+frontier)
  .replace('/* bundle */',()=> '/*'+license+'*/\n'+result.outputFiles[0].text.replaceAll('</script','<\\/script')))
