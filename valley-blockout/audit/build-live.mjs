import {build} from 'esbuild'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
const cwd=import.meta.dirname
const dir=resolve(cwd,'../proof/remaster')
const license=readFileSync(resolve(cwd,'../../node_modules/three/LICENSE'),'utf8')
for(const name of ['live','gallery','shiny','farm','gather','isle','friends']){
  const bundle=await build({absWorkingDir:cwd,entryPoints:[name+'-review.mjs'],jsx:'automatic',bundle:true,minify:true,write:false,legalComments:'none'})
  const page=readFileSync(resolve(cwd,name==='live'?'live-review.html':name+'.html'),'utf8')
  const doc=name==='friends'?page.replace('/* tags */',readFileSync(resolve(cwd,'../../src/games/fishing/peer3d.css'),'utf8')):page
  writeFileSync(resolve(dir,name+'.html'),doc.replace('/* bundle */',()=> '/*'+license+'*/\n'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')))
}
