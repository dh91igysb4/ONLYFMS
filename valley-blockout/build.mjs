import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {build} from 'esbuild'
process.chdir(import.meta.dirname)
const license=readFileSync('../node_modules/three/LICENSE','utf8')
mkdirSync('proof/fitting',{recursive:true})
for(const [entry,source,dest] of [['proof/face.js','proof/face-page.html','proof/fitting/face.html'],['proof/fitting.js','proof/fitting-page.html','proof/fitting/index.html'],['proof/motion.js','proof/motion-page.html','proof/motion.html'],['shore.js','shore-page.html','shore.html'],['catalog.js','catalog.html','buildings.html'],['editor.js','page.html','village.html'],['review.js','review.html','hall-D.html']]){
  const result=await build({entryPoints:[entry],bundle:true,write:false,minify:true})
  const page=readFileSync(source,'utf8').replace('/* bundle */',()=> '/*'+license+'*/\n'+result.outputFiles[0].text)
  writeFileSync(dest,page)
  if(entry==='catalog.js')writeFileSync('scenery.html',page)
}
await import('./audit/build-wardrobe.mjs')
await import('./audit/build-fishing.mjs')
await import('./export-buildings.mjs')
await import('./export-forest.mjs')
await import('./export-mine.mjs')
