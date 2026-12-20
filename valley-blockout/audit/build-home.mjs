import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
const dir=resolve(import.meta.dirname,'../proof/remaster')
mkdirSync(dir,{recursive:true})
const page=await build({absWorkingDir:import.meta.dirname,entryPoints:['home-review.mjs'],bundle:true,
  write:false,format:'iife',minify:true,legalComments:'inline'})
const html=readFileSync(resolve(import.meta.dirname,'home-review.html'),'utf8')
writeFileSync(resolve(dir,'home-kits.html'),html.replace('/* render */',()=>page.outputFiles[0].text.replaceAll('</script','<\\/script')))
