// node valley-blockout/audit/build-items.mjs builds a self-contained, offline
// turntable. Open items.html#bake and save the generated sheet beside this file.
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
const dir=import.meta.dirname,out=resolve(dir,'../proof/remaster')
mkdirSync(out,{recursive:true})
const bundle=await build({absWorkingDir:dir,entryPoints:['items-review.mjs'],bundle:true,write:false,minify:true,legalComments:'none'})
const html=readFileSync(resolve(dir,'items.html'),'utf8')
const license=readFileSync(resolve(dir,'../../node_modules/three/LICENSE'),'utf8')
const tiles=resolve(dir,'item-tiles.webp')
const atlas=existsSync(tiles)?'data:image/webp;base64,'+readFileSync(tiles).toString('base64'):''
writeFileSync(resolve(out,'items.html'),html.replace('/* bundle */',()=>'/*'+license+'*/\n'+bundle.outputFiles[0].text.replace('/* atlas */',atlas).replaceAll('</script','<\\/script')))
